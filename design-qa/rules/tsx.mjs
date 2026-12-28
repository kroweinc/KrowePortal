// TSX rules: Tailwind class strings (className / cn / clsx / cva), style={{…}} objects,
// and JSX structure (icon buttons, tabIndex, CTA copy).
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { COLOR_LITERAL_RE, parseColor } from "../standards/normalize.mjs";
import { checkDecl } from "./css.mjs";
import { classifyColor, familyOf, isExternalVar, nearestColor, roleOf, violation } from "./shared.mjs";

const CLASS_FNS = new Set(["cn", "clsx", "cva", "twMerge", "cx", "classNames", "classnames"]);
const TW_PALETTE = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const TW_COLOR_RE = new RegExp(
  `^(bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow|inset-shadow|inset-ring)-(${TW_PALETTE})-(50|[1-9]00|950)(?:\\/[\\w.\\[\\]]+)?$`,
);
const TW_BLACK_RE = /^(bg|text|border|ring|fill|stroke|from|via|to|divide|outline)-black(?:\/[\w.[\]]+)?$/;
const SPACE_PREFIX = /^-?(p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-\[(.+)\]$/;
const ALLOWED_VARIANTS = new Set(["primary", "secondary", "ghost", "destructive"]);
const BUTTON_HEIGHTS = new Set([32, 40, 48]);
const TYPED_TAGS = /^(input|textarea|Input|Textarea|[A-Z]\w*(Input|Textarea|Search|Composer))$/;
const BUTTON_TAGS = /^(button|Button)$/;
const BANNED_CTA = /^(submit|click here|next)$/i;
const UNITLESS = /^(opacity|z-index|flex|flex-grow|flex-shrink|font-weight|line-height|order|zoom|scale)$/;

// Tailwind's default palette, read from the installed theme so suggestions name the nearest Krowe token.
let twPalette = null;
function tailwindPalette() {
  if (twPalette) return twPalette;
  twPalette = new Map();
  try {
    const css = fs.readFileSync(path.join(process.cwd(), "node_modules/tailwindcss/theme.css"), "utf8");
    for (const m of css.matchAll(/--color-([a-z]+-\d+):\s*(oklch\([^)]*\)|#[0-9a-f]+)/g)) twPalette.set(m[1], parseColor(m[2]));
  } catch {
    /* no suggestion then */
  }
  return twPalette;
}

const kebab = (s) => (s.startsWith("--") ? s : s.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()));

/** Split a Tailwind class into [variants…, base], respecting brackets. */
export function splitClass(cls) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of cls) {
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (ch === ":" && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  const base = parts.pop().replace(/^!|!$/g, "");
  return { variants: parts, base };
}

const arbitrary = (base) => {
  const m = base.match(/^[\w-]+?-\[(.+)\]$/);
  return m ? m[1].replace(/_/g, " ") : null;
};

/** Custom properties defined from TSX (style keys, [--x:…] classes, setProperty). */
export function collectTsxDefinitions(source) {
  const names = new Set();
  for (const m of source.matchAll(/["'`](--[\w-]+)["'`]\s*[:,)\]]/g)) names.add(m[1]);
  for (const m of source.matchAll(/\[(--[\w-]+):/g)) names.add(m[1]);
  return names;
}

export function lintTsx(source, file, ctx) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  const pos = (p) => {
    const lc = sf.getLineAndCharacterOfPosition(p);
    return { line: lc.line + 1, col: lc.character + 1 };
  };
  const decl = (d, at, extra = {}) => checkDecl({ ...d, ...at, ...extra }, ctx).map((v) => ({ ...v, snippet: d.snippet ?? v.snippet }));

  // lucide-react (and similar) icon imports — used to spot icon-only buttons.
  const iconNames = new Set();
  sf.statements.forEach((s) => {
    if (ts.isImportDeclaration(s) && /lucide|icons?/i.test(s.moduleSpecifier.text ?? "")) {
      s.importClause?.namedBindings?.elements?.forEach((e) => iconNames.add(e.name.text));
    }
  });

  const tagName = (el) => el.tagName?.getText(sf) ?? "";
  const attrs = (el) => el.attributes?.properties ?? [];
  const attr = (el, name) => attrs(el).find((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
  const attrString = (a) => {
    const init = a?.initializer;
    if (!init) return null;
    if (ts.isStringLiteral(init)) return init.text;
    if (ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)) return init.expression.text;
    return null;
  };

  /** Find the context a class-string literal belongs to. */
  function ownerOf(node) {
    let path = [];
    for (let p = node.parent; p; p = p.parent) {
      if (ts.isPropertyAssignment(p)) path.unshift(p.name.getText(sf).replace(/["']/g, ""));
      if (ts.isBinaryExpression(p) && /^(===|!==|==|!=)$/.test(p.operatorToken.getText(sf))) return null;
      if (ts.isJsxAttribute(p)) {
        const name = p.name.getText(sf);
        if (name !== "className" && name !== "class") return null;
        const el = p.parent.parent; // JsxAttributes → element
        return { kind: "jsx", tag: tagName(el), el };
      }
      if (ts.isCallExpression(p)) {
        const callee = p.expression.getText(sf);
        if (callee === "cva") {
          let varName = "";
          for (let q = p.parent; q; q = q.parent) {
            if (ts.isVariableDeclaration(q)) {
              varName = q.name.getText(sf);
              break;
            }
          }
          return { kind: "cva", varName, path, call: p };
        }
        if (CLASS_FNS.has(callee)) continue;
        return null;
      }
      if (ts.isBlock(p) || ts.isSourceFile(p)) return null;
    }
    return null;
  }

  // ── class strings ────────────────────────────────────────────────────────
  const classStrings = []; // {text, start, owner}
  const cvaCalls = new Set();
  function visit(node) {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      // Object keys in cn({ "a b": cond }) and import specifiers are not class strings.
      if (!(ts.isPropertyAssignment(node.parent) && node.parent.name === node) && !ts.isImportDeclaration(node.parent)) {
        const owner = ownerOf(node);
        if (owner) {
          classStrings.push({ text: node.text, start: node.getStart(sf) + 1, owner });
          if (owner.kind === "cva") cvaCalls.add(owner.call);
        }
      }
    }
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) jsxChecks(node);
    ts.forEachChild(node, visit);
  }

  function jsxChecks(node) {
    const opening = ts.isJsxElement(node) ? node.openingElement : node;
    const tag = tagName(opening);

    // tabIndex > 0
    const tab = attr(opening, "tabIndex");
    if (tab?.initializer) {
      const raw = ts.isStringLiteral(tab.initializer) ? tab.initializer.text : tab.initializer.expression?.getText(sf);
      if (raw != null && Number(raw) > 0) {
        out.push(violation("a11y/positive-tabindex", { ...pos(tab.getStart(sf)), snippet: tab.getText(sf), message: "positive tabIndex breaks reading-order focus", suggestion: "tabIndex={0} or reorder the DOM" }));
      }
    }

    // style={{…}}
    const style = attr(opening, "style");
    const obj = style?.initializer && ts.isJsxExpression(style.initializer) ? style.initializer.expression : null;
    if (obj && ts.isObjectLiteralExpression(obj)) {
      for (const p of obj.properties) {
        if (!ts.isPropertyAssignment(p)) continue;
        const key = kebab(p.name.getText(sf).replace(/["']/g, ""));
        const init = p.initializer;
        let value = null;
        if (ts.isStringLiteralLike(init)) value = init.text;
        else if (ts.isNumericLiteral(init) && !UNITLESS.test(key) && Number(init.text) !== 0) value = `${init.text}px`;
        if (value == null) continue;
        out.push(...decl({ prop: key, value, snippet: p.getText(sf) }, pos(p.getStart(sf)), { isButton: BUTTON_TAGS.test(tag), buttonKind: tag === "Button" ? "component" : "element" }));
      }
    }

    if (BUTTON_TAGS.test(tag)) {
      // <Button variant="outline">
      const variant = attrString(attr(opening, "variant"));
      if (tag === "Button" && variant && !ALLOWED_VARIANTS.has(variant) && variant !== "default") {
        const a = attr(opening, "variant");
        out.push(violation("button/variants", { ...pos(a.getStart(sf)), snippet: a.getText(sf), message: `\`${variant}\` is not one of the four button variants`, suggestion: "primary | secondary | ghost | destructive" }));
      }
      if (ts.isJsxElement(node)) {
        const kids = node.children.filter((c) => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces));
        const labelled = ["aria-label", "aria-labelledby", "title"].some((n) => attr(opening, n));
        const spread = attrs(opening).some((a) => ts.isJsxSpreadAttribute(a));
        const isIcon = (c) => {
          if (!(ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c))) return false;
          const t = tagName(ts.isJsxElement(c) ? c.openingElement : c);
          return t === "svg" || iconNames.has(t) || /Icon$/.test(t);
        };
        if (kids.length && kids.every(isIcon) && !labelled && !spread) {
          out.push(violation("a11y/icon-button-label", { ...pos(opening.getStart(sf)), snippet: opening.getText(sf), message: "icon-only button has no accessible name", suggestion: 'aria-label="<what it does>"' }));
        }
        if (kids.length === 1 && ts.isJsxText(kids[0])) {
          const text = kids[0].getText(sf).trim();
          if (BANNED_CTA.test(text)) {
            out.push(violation("copy/cta", { ...pos(kids[0].getStart(sf)), snippet: text, message: `"${text}" doesn't say what happens`, suggestion: "lead with a verb, end with an outcome — e.g. “Save changes”" }));
          }
        }
      }
    }
  }

  visit(sf);

  // ── cva button variant names ─────────────────────────────────────────────
  for (const call of cvaCalls) {
    let varName = "";
    for (let q = call.parent; q; q = q.parent) if (ts.isVariableDeclaration(q)) { varName = q.name.getText(sf); break; }
    if (!/button/i.test(varName)) continue;
    const cfgObj = call.arguments[1];
    if (!cfgObj || !ts.isObjectLiteralExpression(cfgObj)) continue;
    const variants = cfgObj.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(sf) === "variants");
    const variant = variants?.initializer?.properties?.find((p) => p.name?.getText(sf) === "variant");
    for (const p of variant?.initializer?.properties ?? []) {
      const key = p.name.getText(sf).replace(/["']/g, "");
      if (!ALLOWED_VARIANTS.has(key)) {
        out.push(
          violation("button/variants", {
            ...pos(p.getStart(sf)),
            snippet: `${varName}.variant.${key}`,
            message: key === "default" ? "`default` — DESIGN.md calls this variant `primary`" : `\`${key}\` is not one of the four button variants`,
            suggestion: "primary | secondary | ghost | destructive",
          }),
        );
      }
    }
  }

  // ── per-class checks ─────────────────────────────────────────────────────
  for (const cs of classStrings) {
    const { owner } = cs;
    const isButton = (owner.kind === "jsx" && BUTTON_TAGS.test(owner.tag)) || (owner.kind === "cva" && /button/i.test(owner.varName));
    // The Button component (and its cva) must always be a pill; a raw <button> with a
    // card radius is a clickable card (Selection Card), so only small radii are flagged there.
    const buttonKind = owner.kind === "jsx" && owner.tag === "button" ? "element" : "component";
    const focusRing = [];
    let isTyped = owner.kind === "jsx" && TYPED_TAGS.test(owner.tag);
    if (isTyped) {
      const type = attrString(attr(owner.el, "type"));
      if (type && /^(checkbox|radio|range|button|submit|color|file)$/.test(type)) isTyped = false;
    }

    let transitionTok = null;
    let hasSystemEase = false;
    let offset = 0;
    for (const raw of cs.text.split(/(\s+)/)) {
      const tokOffset = offset;
      offset += raw.length;
      if (!raw.trim()) continue;
      const at = pos(cs.start + tokOffset);
      const { variants, base } = splitClass(raw);
      const v = (rule, message, suggestion) => out.push(violation(rule, { ...at, snippet: raw, message, suggestion }));
      const arb = arbitrary(base);

      // var() references inside arbitrary values, and v4 `(--x)` shorthand.
      for (const m of raw.matchAll(/(?:var\(|\()\s*(--[\w-]+)/g)) {
        if (!ctx.definedVars.has(m[1]) && !isExternalVar(m[1], ctx.config)) v("token/unknown", `\`${m[1]}\` is not defined anywhere`, "use a token from app/globals.css");
      }

      // colours
      let m;
      if ((m = base.match(TW_COLOR_RE))) {
        const twc = tailwindPalette().get(`${m[2]}-${m[3]}`);
        const near = twc ? nearestColor(twc, ctx.standard, roleOf(m[1]), familyOf(m[2])) : null;
        v("color/off-palette", `\`${base}\` is Tailwind's default palette, not Krowe's`, near ? `${m[1]}-[var(${near.token})]` : "a palette token");
      } else if (TW_BLACK_RE.test(base)) {
        v("color/off-palette", "pure black is off-palette — neutrals are warm", `${base.split("-black")[0]}-[var(--foreground)]`);
      } else if (arb && !/^(shadow|rounded)/.test(base)) {
        for (const lit of arb.replace(/var\([^)]*\)/g, "").match(COLOR_LITERAL_RE) ?? []) {
          const c = classifyColor(lit, ctx.standard, ctx.config.colorTolerance, roleOf(base));
          if (c) v(c.rule, c.message, c.suggestion ? `${base.split("-[")[0]}-[${c.suggestion}]` : null);
        }
      }

      // radius / pill
      if ((m = base.match(/^rounded(?:-([trblse]{1,2}))?(?:-(xs|sm|md|lg|xl|2xl|3xl|4xl|full|none))?$/))) {
        const size = m[2];
        const cardSize = /^(lg|xl|2xl|3xl|4xl)$/.test(size ?? "") && buttonKind === "element";
        if (isButton && size !== "full" && !cardSize) v("button/pill", "buttons are always pills — never rectangular", "rounded-full");
        else if (!size || /^(xs|2xl|3xl|4xl)$/.test(size)) v("radius/use-token", `\`${base}\` is Tailwind's scale, not a Krowe radius token`, "rounded-sm | rounded-md | rounded-lg | rounded-xl | rounded-full");
      } else if (/^rounded(-[trblse]{1,2})?-\[/.test(base) && arb && !/^var\(/.test(arb)) {
        out.push(...decl({ prop: "border-radius", value: arb, snippet: raw }, at, { isButton, buttonKind }));
      }

      // spacing
      if ((m = base.match(SPACE_PREFIX)) && !/^var\(/.test(m[2])) {
        out.push(...decl({ prop: "padding", value: m[2], snippet: raw }, at));
      }

      // shadows
      if (/^shadow(-(2xs|xs|sm|md|lg|xl|2xl))?$/.test(base)) {
        v("shadow/use-token", `\`${base}\` is Tailwind's shadow, not Krowe's warm elevation`, "shadow-[var(--shadow-1)] … shadow-[var(--shadow-4)]");
      } else if (/^shadow-\[/.test(base) && arb && !/^var\(/.test(arb)) {
        out.push(...decl({ prop: "box-shadow", value: arb, snippet: raw }, at));
      }

      // motion
      if (/^ease-(in|out|in-out|linear)$/.test(base)) v("motion/easing", `\`${base}\` — one easing only`, "ease-[var(--ease-out-smooth)]");
      if (/^ease-\[/.test(base)) {
        if (/--ease-out-smooth|cubic-bezier\(0\.16,\s*1,\s*0\.3,\s*1\)/.test(arb ?? "")) hasSystemEase = true;
        else v("motion/easing", `\`${base}\` is not the system curve`, "ease-[var(--ease-out-smooth)]");
      }
      if (/^transition(-(all|colors|opacity|shadow|transform|\[.+\]))?$/.test(base) && !transitionTok) transitionTok = { raw, at };
      if (/^transition-\[/.test(base) && arb) {
        for (const p of arb.split(",")) {
          if (/^(width|height|min-width|max-width|min-height|max-height|margin|padding|top|left|right|bottom|inset)/.test(p.trim())) v("motion/property", `transitions \`${p.trim()}\` — forces layout every frame`, "animate transform/opacity");
        }
      }

      // font family
      if (/^font-\[/.test(base) && arb && !/^\d+$/.test(arb) && !/^var\(\s*--font-/.test(arb)) v("type/font-family", "font family written out", "font-sans | font-serif | font-mono");

      // button heights
      if (isButton) {
        const h = base.match(/^(?:h|size)-(\d+(?:\.\d+)?)$/);
        const hArb = base.match(/^(?:h|size)-\[(\d+)px\]$/);
        const px = h ? parseFloat(h[1]) * 4 : hArb ? parseFloat(hArb[1]) : null;
        if (px != null && !BUTTON_HEIGHTS.has(px)) v("button/size", `${px}px button height — sizes are S 32 / M 40 / L 48`, "h-8 | h-10 | h-12");
      }

      // focus on typed-into controls
      if (isTyped && variants.some((x) => /^focus(-visible|-within)?$/.test(x))) {
        const ring = /^ring(-|$)/.test(base) && base !== "ring-0";
        const orange = /primary|orange/.test(base) || (arb && /^(border|outline)/.test(base) && /--primary|#f97316/i.test(arb));
        const shadow = /^shadow/.test(base) && base !== "shadow-none";
        if (ring || orange || shadow) focusRing.push({ raw, at });
      }
    }
    // One finding per element: `focus:ring-2 focus:ring-x focus:ring-offset-1` is one mistake.
    if (focusRing.length) {
      const all = focusRing.map((f) => f.raw).join(" ");
      out.push(violation("focus/typed-input", { ...focusRing[0].at, snippet: all, message: `\`${all}\` — typed-into controls get a quiet border step, never a ring`, suggestion: "focus:border-[var(--border-focus)] and no ring" }));
    }
    if (transitionTok && !hasSystemEase) {
      out.push(violation("motion/easing", { ...transitionTok.at, snippet: transitionTok.raw, message: "Tailwind transition without the system easing (defaults to cubic-bezier(0.4,0,0.2,1))", suggestion: "add ease-[var(--ease-out-smooth)]" }));
    }
  }

  const seen = new Set();
  return out.filter((x) => {
    const k = `${x.rule}|${x.line}|${x.col}|${x.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
