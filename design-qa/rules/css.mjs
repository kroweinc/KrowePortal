// CSS rules. `checkDecl` is exported so TSX style={{…}} objects reuse the exact same
// checks (they are converted to {prop, value} pairs first).
import postcss from "postcss";
import {
  COLOR_LITERAL_RE,
  normalizeEasing,
  parseColor,
  parseLength,
  parseShadow,
  shadowsEqual,
  splitSpaces,
  splitTopLevel,
  deltaE,
} from "../standards/normalize.mjs";
import { classifyColor, isExternalVar, nearestScaleToken, roleOf, scaleToken, violation } from "./shared.mjs";

const RADIUS_PROPS = /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/;
const SPACE_PROPS = /^(padding|margin|scroll-margin|scroll-padding)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$|^(gap|row-gap|column-gap)$/;
const LAYOUT_PROPS = /^(width|height|min-width|max-width|min-height|max-height|margin(-\w+)?|padding(-\w+)?|top|left|right|bottom|inset(-\w+)?|flex-basis|font-size|line-height|border-width|gap)$/;
const EASE_KEYWORDS = new Set(["ease", "ease-in", "ease-out", "ease-in-out", "linear", "step-start", "step-end"]);
const NON_SYSTEM_EASE_VARS = /var\(\s*--ease-(spring|anticipate)\b/;
const BUTTON_SEL = /(^|[\s>+~(,])button\b|\.[\w-]*btn\b|\.btn-[\w-]+|\.[\w-]*-btn-[\w-]+|\.[\w-]*button[\w-]*/i;
const TYPED_SEL = /(^|[\s>+~(,.])(input|textarea)\b|contenteditable|role=["']?textbox|search|composer|[\w-]-(field|input|textarea)\b/i;
const CLICK_SEL = /check|radio|range|switch|toggle|type=["']?(button|submit|color|file)|\bselect\b|krowe-field-shell/i;
const PRIMARY_HEX = { r: 249, g: 115, b: 22 };

const stripVars = (v) => {
  // Remove var(...) expressions (including nested fallbacks) so their contents aren't re-linted.
  let out = "";
  let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (depth === 0 && v.startsWith("var(", i)) {
      depth = 1;
      i += 3;
      continue;
    }
    if (depth > 0) {
      if (v[i] === "(") depth++;
      else if (v[i] === ")") depth--;
      continue;
    }
    out += v[i];
  }
  return out;
};

const isOrange = (value) => {
  if (/var\(\s*--primary\b/.test(value)) return true;
  for (const lit of value.match(COLOR_LITERAL_RE) ?? []) {
    const c = parseColor(lit);
    if (c && deltaE(c, PRIMARY_HEX) < 12) return true;
  }
  return false;
};

/**
 * Lint one declaration. `d` = { prop, value, line, col, selector, inKeyframes, isButton }.
 * Returns violations (without file).
 */
export function checkDecl(d, ctx) {
  const { standard, config: cfg } = ctx;
  const out = [];
  const prop = d.prop.toLowerCase();
  const value = d.value;
  const snippet = `${d.prop}: ${value}`;
  const at = { line: d.line, col: d.col ?? 1, snippet };

  // ── token/unknown ────────────────────────────────────────────────────────
  for (const m of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
    const name = m[1];
    if (!ctx.definedVars.has(name) && !isExternalVar(name, cfg)) {
      out.push(violation("token/unknown", { ...at, message: `\`${name}\` is not defined anywhere — the fallback (or nothing) renders`, suggestion: "use a token from app/globals.css, or define this one there and in DESIGN.md" }));
    }
  }

  if (prop.startsWith("--")) return out; // custom property definitions are checked where used

  // ── colours (box-shadow colours belong to the shadow rule) ──────────────
  if (!/box-shadow|^filter$|text-shadow/.test(prop)) {
    for (const lit of stripVars(value).match(COLOR_LITERAL_RE) ?? []) {
      const c = classifyColor(lit, standard, cfg.colorTolerance, roleOf(prop));
      if (c) out.push(violation(c.rule, { ...at, message: c.message, suggestion: c.suggestion }));
    }
  }

  // ── radius / button pill ─────────────────────────────────────────────────
  if (RADIUS_PROPS.test(prop)) {
    const v = value.trim();
    const pill = v === "var(--radius-full)" || v === "50%" || /^9{3,}px$/.test(v) || /^calc\(infinity/.test(v) || v === "inherit";
    // A raw <button>/.btn styled with a card radius (lg/xl, ≥14px) is a clickable card
    // (e.g. DESIGN.md's Selection Card), not a button. The Button component never is.
    const cardRadius = /^var\(--radius-(lg|xl)\)$/.test(v) || ((parseLength(v) ?? 0) >= 14 && (parseLength(v) ?? 0) < 999);
    if (d.isButton && !pill && !(cardRadius && d.buttonKind !== "component")) {
      out.push(violation("button/pill", { ...at, message: "buttons are always pills — never rectangular", suggestion: "border-radius: var(--radius-full)" }));
    } else {
      for (const tok of splitSpaces(v.replace("/", " "))) {
        const px = parseLength(tok);
        if (px == null || px === 0) continue;
        if (px >= 999) {
          out.push(violation("radius/use-token", { ...at, message: `\`${tok}\` is the full radius`, suggestion: "var(--radius-full)" }));
          continue;
        }
        const name = scaleToken(px, standard.radius);
        out.push(
          violation("radius/use-token", {
            ...at,
            message: name ? `\`${tok}\` is the value of \`${name}\`` : `\`${tok}\` is not a radius token (6/10/16/24/full)`,
            suggestion: name ? `var(${name})` : "a --radius-* token, or calc(var(--radius-lg) - var(--space-md)) when nesting",
          }),
        );
      }
    }
  }

  // ── spacing ──────────────────────────────────────────────────────────────
  if (SPACE_PROPS.test(prop)) {
    for (const tok of splitSpaces(value)) {
      const px = parseLength(tok);
      if (px == null || Math.abs(px) <= 1 || !tok.endsWith("px")) continue;
      if (/^scroll-margin/.test(prop) && Math.abs(px) === 60) {
        out.push(violation("space/use-token", { ...at, message: "scroll offsets clear the sticky topbar", suggestion: "var(--topbar-height)" }));
        continue;
      }
      const name = scaleToken(Math.abs(px), standard.space);
      out.push(
        violation("space/use-token", {
          ...at,
          message: name ? `\`${tok}\` is the value of \`${name}\`` : `\`${tok}\` is off the 4pt spacing scale`,
          suggestion: name ? (px < 0 ? `calc(-1 * var(${name}))` : `var(${name})`) : `nearest step: var(${nearestScaleToken(Math.abs(px), standard.space)})`,
        }),
      );
    }
  }

  // ── shadows ──────────────────────────────────────────────────────────────
  if (/^(-webkit-)?box-shadow$/.test(prop) && !/^(none|inherit|initial|unset)$/.test(value.trim())) {
    const onlyVar = /^var\([^]*\)$/.test(value.trim()) && splitTopLevel(value).length === 1;
    if (!onlyVar) {
      const layers = parseShadow(value, standard.resolveVar);
      const elevation = layers.filter((l) => !l.inset && !(l.x === 0 && l.y === 0 && l.blur === 0));
      const isGlow = standard.buttonGlow.length && shadowsEqual(layers, standard.buttonGlow);
      if (elevation.length && !isGlow) {
        const match = standard.shadows.find((s) => shadowsEqual(layers, s.layers));
        out.push(
          violation("shadow/use-token", {
            ...at,
            message: match ? `this is \`${match.name}\` written out` : "custom elevation shadow — elevation comes from --shadow-1…4",
            suggestion: match ? `var(${match.name})` : "var(--shadow-1) … var(--shadow-4)",
          }),
        );
      }
    }
  }

  // ── motion ───────────────────────────────────────────────────────────────
  if (/^(transition|animation)$/.test(prop)) {
    const isTransition = prop === "transition";
    for (const layer of splitTopLevel(value)) {
      if (/^(none|inherit|initial|unset)$/.test(layer) || /^var\([^]*\)$/.test(layer)) continue;
      const toks = splitSpaces(layer);
      const fn = toks.find((t) => EASE_KEYWORDS.has(t) || /^(cubic-bezier|steps|linear)\(/.test(t) || /^var\(\s*--ease/.test(t));
      const hasDuration = toks.some((t) => /^\d*\.?\d+m?s$/.test(t) || /^var\(\s*--duration/.test(t));
      if (fn) {
        const ok = fn === "var(--ease-out-smooth)" || normalizeEasing(fn) === normalizeEasing(standard.easing);
        if (!ok) {
          out.push(
            violation("motion/easing", {
              ...at,
              message: NON_SYSTEM_EASE_VARS.test(fn) ? `\`${fn}\` is not the system curve` : `\`${fn}\` — one easing only`,
              suggestion: "var(--ease-out-smooth)",
            }),
          );
        }
      } else if (hasDuration && !toks.some((t) => /^var\(/.test(t) && !/^var\(\s*--duration/.test(t))) {
        out.push(violation("motion/easing", { ...at, message: "no easing given — the browser default is `ease`", suggestion: "add var(--ease-out-smooth)" }));
      }
      if (isTransition) {
        const p = toks[0];
        if (p && LAYOUT_PROPS.test(p)) {
          out.push(violation("motion/property", { ...at, message: `transitions \`${p}\` — forces layout every frame`, suggestion: "animate transform/opacity (scale, translate, or a pseudo-element overlay)" }));
        }
      }
    }
  }
  if (/^(transition|animation)-timing-function$/.test(prop)) {
    for (const fn of splitTopLevel(value)) {
      if (fn === "var(--ease-out-smooth)" || normalizeEasing(fn) === normalizeEasing(standard.easing) || /^(inherit|initial|unset)$/.test(fn)) continue;
      out.push(violation("motion/easing", { ...at, message: `\`${fn}\` — one easing only`, suggestion: "var(--ease-out-smooth)" }));
    }
  }
  if (prop === "transition-property") {
    for (const p of splitTopLevel(value)) {
      if (LAYOUT_PROPS.test(p)) out.push(violation("motion/property", { ...at, message: `transitions \`${p}\` — forces layout every frame`, suggestion: "animate transform/opacity" }));
    }
  }
  if (d.inKeyframes && LAYOUT_PROPS.test(prop)) {
    out.push(violation("motion/property", { ...at, message: `keyframes animate \`${prop}\` — forces layout every frame`, suggestion: "animate transform/opacity" }));
  }

  // ── font family ──────────────────────────────────────────────────────────
  if (prop === "font-family" && !/var\(\s*--font-/.test(value) && !/^(inherit|initial|unset)$/.test(value.trim())) {
    out.push(violation("type/font-family", { ...at, message: "font family written out", suggestion: "var(--font-sans) / var(--font-serif) / var(--font-mono)" }));
  }
  if (prop === "font" && /["']|serif|sans|mono|geist|instrument/i.test(value) && !/var\(\s*--font-/.test(value)) {
    out.push(violation("type/font-family", { ...at, message: "font shorthand names a family", suggestion: "font-family: var(--font-*)" }));
  }

  return out;
}

/** Collect custom property names defined in a stylesheet (for token/unknown). */
export function collectCssDefinitions(source, file) {
  const names = new Set();
  try {
    postcss.parse(source, { from: file }).walkDecls((d) => {
      if (d.prop.startsWith("--")) names.add(d.prop);
    });
    postcss.parse(source, { from: file }).walkAtRules("property", (a) => names.add(a.params.trim()));
  } catch {
    /* unparsable files surface in lintCss */
  }
  return names;
}

/** Lint a whole stylesheet. */
export function lintCss(source, file, ctx) {
  const root = postcss.parse(source, { from: file });
  const out = [];
  const isTokenFile = file === ctx.config.sources.tokensCss;

  let firstAnimation = null;
  let hasReducedMotion = false;
  const focusWithin = []; // [{rule, base}]
  const zeroing = []; // [{base}]

  root.walkAtRules((a) => {
    if (a.name === "media" && /prefers-reduced-motion/.test(a.params)) hasReducedMotion = true;
  });

  root.walkDecls((decl) => {
    const rule = decl.parent;
    // Token definitions themselves (top-level :root / @theme in globals.css) are the source, not a violation.
    if (rule?.type === "rule" && rule.selectors?.includes(":root") && isTokenFile && rule.parent?.type === "root") return;
    if (rule?.type === "atrule" && /^(theme|property|font-face)$/.test(rule.name)) return;

    let inKeyframes = false;
    let inReducedMotion = false;
    for (let p = decl.parent; p; p = p.parent) {
      if (p.type === "atrule" && /keyframes$/.test(p.name)) inKeyframes = true;
      if (p.type === "atrule" && p.name === "media" && /prefers-reduced-motion/.test(p.params)) inReducedMotion = true;
    }
    if (inReducedMotion) return; // reduced-motion blocks intentionally override motion

    const selector = rule?.type === "rule" ? rule.selector : "";
    const selectors = rule?.type === "rule" ? rule.selectors : [];
    const isButton = selectors.some((s) => BUTTON_SEL.test(s) && !/::?(before|after|placeholder)/.test(s));

    out.push(
      ...checkDecl(
        { prop: decl.prop, value: decl.value, line: decl.source?.start?.line ?? 0, col: decl.source?.start?.column ?? 1, selector, inKeyframes, isButton },
        ctx,
      ),
    );

    if (/^animation(-name)?$/.test(decl.prop) && !/^(none|inherit|initial|unset)$/.test(decl.value.trim()) && !firstAnimation) {
      firstAnimation = decl;
    }

    // ── focus on typed-into controls ──────────────────────────────────────
    if (rule?.type === "rule") {
      const typedFocus = selectors.filter((s) => /:focus/.test(s) && TYPED_SEL.test(s) && !CLICK_SEL.test(s));
      if (typedFocus.length) {
        const prop = decl.prop.toLowerCase();
        const v = decl.value;
        const at = { line: decl.source?.start?.line ?? 0, col: decl.source?.start?.column ?? 1, snippet: `${selector} { ${decl.prop}: ${v} }` };
        // Resting elevation (DESIGN.md's --field-shell-shadow exception) is fine; a ring or orange is not.
        if (/box-shadow/.test(prop) && !/^(none|0)$/.test(v.trim())) {
          const layers = parseShadow(v, ctx.standard.resolveVar);
          const halo = layers.some((l) => l.x === 0 && l.y === 0 && l.blur === 0 && l.spread > 0) || isOrange(v) || /--tw-ring/.test(v);
          if (halo) out.push(violation("focus/typed-input", { ...at, message: "halo on a typed-into control — reads as an error on an idle field", suggestion: "border-color: var(--border-focus); box-shadow: none" }));
        }
        if (/^(outline|outline-color|border|border-color|border-(top|right|bottom|left)(-color)?)$/.test(prop) && isOrange(v)) {
          out.push(violation("focus/typed-input", { ...at, message: "orange focus on a typed-into control", suggestion: "border-color: var(--border-focus)" }));
        }
      }

      // hand-rolled shell bookkeeping
      for (const s of selectors) {
        const base = s.trim().split(/[\s>+~:]/)[0];
        if (/:focus-within/.test(s) && !/krowe-field-shell/.test(s) && /^(box-shadow|border-color|border|outline)$/.test(decl.prop)) {
          focusWithin.push({ decl, base, selector: s });
        }
        if (/(input|textarea)[^,]*:focus/.test(s) && /^(outline|box-shadow|border|border-color)$/.test(decl.prop) && /^(none|0|transparent)$/.test(decl.value.trim())) {
          zeroing.push({ base });
        }
      }
    }
  });

  for (const fw of focusWithin) {
    if (zeroing.some((z) => z.base === fw.base)) {
      out.push(
        violation("focus/hand-rolled-shell", {
          line: fw.decl.source?.start?.line ?? 0,
          snippet: `${fw.selector} { ${fw.decl.prop}: ${fw.decl.value} }`,
          message: "hand-rolled :focus-within shell plus an inner zeroing rule",
          suggestion: "put .krowe-field-shell on the wrapper and delete both rules",
        }),
      );
    }
  }

  if (firstAnimation && !hasReducedMotion) {
    out.push(
      violation("motion/reduced-motion", {
        line: firstAnimation.source?.start?.line ?? 0,
        snippet: `${firstAnimation.prop}: ${firstAnimation.value}`,
        message: "stylesheet animates but has no prefers-reduced-motion block",
        suggestion: "@media (prefers-reduced-motion: reduce) { …animation: none }",
      }),
    );
  }

  // De-duplicate identical findings on the same line (e.g. two literals of the same colour).
  const seen = new Set();
  return out.filter((v) => {
    const k = `${v.rule}|${v.line}|${v.snippet}|${v.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
