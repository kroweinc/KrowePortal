// Helpers shared by the CSS and TSX rule sets.
import { deltaE, parseColor, toHex } from "../standards/normalize.mjs";

// Each rule's home in DESIGN.md — printed with every violation so the fix is one click away.
export const DOC_REFS = {
  "color/off-palette": "DESIGN.md#colors",
  "color/use-token": "DESIGN.md#colors",
  "radius/use-token": "DESIGN.md#border-radius",
  "space/use-token": "DESIGN.md#spacing-scale-4pt-grid",
  "shadow/use-token": "DESIGN.md#elevation-shadows",
  "motion/easing": "DESIGN.md#easing",
  "motion/property": "DESIGN.md#animation",
  "motion/reduced-motion": "DESIGN.md#motion",
  "focus/typed-input": "DESIGN.md#focus-ring",
  "focus/hand-rolled-shell": "DESIGN.md#focus-ring",
  "button/pill": "DESIGN.md#shape",
  "button/variants": "DESIGN.md#variants",
  "button/size": "DESIGN.md#sizes",
  "type/font-family": "DESIGN.md#typography",
  "token/unknown": "CLAUDE.md#hard-rules",
  "a11y/icon-button-label": "DESIGN.md#focus--keyboard",
  "a11y/positive-tabindex": "DESIGN.md#focus--keyboard",
  "copy/cta": "DESIGN.md#voice--tone",
  "meta/ignore-reason": "DESIGN.md#automated-design-checks",
};

export function violation(rule, { line, col = 1, snippet, message, suggestion }) {
  return {
    rule,
    line,
    col,
    snippet: String(snippet).replace(/\s+/g, " ").trim().slice(0, 160),
    message,
    suggestion: suggestion ?? null,
    docRef: DOC_REFS[rule] ?? "DESIGN.md",
  };
}

// Which tokens make sense for which job — so text never gets pointed at a border token.
const ROLE_TOKENS = {
  text: /foreground|-text$|^--(primary|primary-hover|primary-accent|success|warning|danger|info)$/,
  border: /border|^--(primary|success|warning|danger|info|callout-border|foreground)$/,
  bg: /background|surface|soft|softer|tint|callout-bg|^--(primary|primary-hover|success|warning|danger|info|foreground)$/,
};

/** Tailwind palette hue → the Krowe token family that carries that meaning. */
export function familyOf(twHue) {
  if (/^(red|rose|pink|fuchsia)$/.test(twHue)) return /danger/;
  if (/^orange$/.test(twHue)) return /primary|callout|heat/;
  if (/^(amber|yellow)$/.test(twHue)) return /warning|callout/;
  if (/^(green|emerald|lime|teal)$/.test(twHue)) return /success/;
  if (/^(blue|sky|cyan|indigo)$/.test(twHue)) return /info|builder/;
  if (/^(violet|purple)$/.test(twHue)) return /operator/;
  return /background|surface|^--(foreground|muted-foreground|faint-foreground)$|border/; // neutrals
}

/** Tailwind utility prefix / CSS property → role. */
export function roleOf(utilOrProp = "") {
  if (/^(text|placeholder|decoration|caret|color$|fill|stroke)/.test(utilOrProp)) return "text";
  if (/^(border|ring|outline|divide|accent)/.test(utilOrProp)) return "border";
  if (/^(bg|from|via|to|background)/.test(utilOrProp)) return "bg";
  return null;
}

/**
 * Nearest palette colour → {token, dE}. Documented (DESIGN.md) tokens win ties and
 * near-ties (within 2 ΔE); `role` restricts candidates to tokens meant for that job.
 */
export function nearestColor(color, standard, role = null, family = null) {
  const byRole = (c) => !role || ROLE_TOKENS[role].test(c.name);
  const byFamily = (c) => !family || family.test(c.name);
  // Narrowest non-empty pool wins: role ∩ family → family → role → everything.
  const pools = [standard.colors.filter((c) => byRole(c) && byFamily(c)), standard.colors.filter(byFamily), standard.colors.filter(byRole), standard.colors];
  const pool = pools.find((p) => p.length) ?? [];
  let best = null;
  for (const c of pool) {
    const dE = deltaE(color, c.color);
    const score = dE - (c.documented ? 2 : 0);
    if (!best || score < best.score) best = { token: c.name, dE, documented: c.documented, score };
  }
  return best;
}

/**
 * Classify a colour literal. Returns null when it is allowed (white / transparent),
 * otherwise a violation payload for color/use-token or color/off-palette.
 */
export function classifyColor(literal, standard, tolerance = 1.5, role = null) {
  const c = parseColor(literal);
  if (!c) {
    return { rule: "color/off-palette", message: `\`${literal}\` can't be verified against the palette`, suggestion: "use a palette token" };
  }
  if (c.a === 0) return null; // transparent
  if (c.r === 255 && c.g === 255 && c.b === 255) return null; // white is a DESIGN.md surface ("White")
  // Exact-value match is role-independent (any token with that value); suggestions are role-aware.
  const exact = nearestColor(c, { colors: standard.colors.filter((x) => deltaE(c, x.color) <= tolerance) });
  const near = exact && exact.dE <= tolerance ? exact : nearestColor(c, standard, role);
  if (near && near.dE <= tolerance) {
    const pct = Math.round(c.a * 100);
    const suggestion = c.a < 1 ? `color-mix(in srgb, var(${near.token}) ${pct}%, transparent)` : `var(${near.token})`;
    const rel = near.dE < 0.5 ? "is the value of" : `≈ (ΔE ${near.dE.toFixed(1)})`;
    return { rule: "color/use-token", message: `\`${literal}\` ${rel} \`${near.token}\``, suggestion };
  }
  return {
    rule: "color/off-palette",
    message: `\`${literal}\` (${toHex(c)}) is not in the DESIGN.md palette`,
    suggestion: near ? `nearest token: var(${near.token}) (ΔE ${near.dE.toFixed(1)})` : null,
  };
}

/** Scale lookup → token name for an exact px match. */
export function scaleToken(px, scale) {
  return scale.find((s) => s.px === px)?.name ?? null;
}

/** Nearest scale step → token name (ties go to the smaller step). */
export function nearestScaleToken(px, scale) {
  let best = null;
  for (const s of scale) if (!best || Math.abs(s.px - px) < Math.abs(best.px - px)) best = s;
  return best?.name ?? null;
}

// ── ignore comments ────────────────────────────────────────────────────────
// `/* design-qa-ignore rule/id, other/id: reason */` or `// design-qa-ignore rule/id: reason`
// suppresses the listed rules on the comment's own line and the line after it.
const IGNORE_RE = /design-qa-ignore\s+([\w/*-]+(?:\s*,\s*[\w/*-]+)*)(?:\s*:\s*([^*}\n]*?))?\s*(?:\*\/|\}|$)/;

export function parseIgnores(source) {
  const map = new Map(); // line → Set(rule)
  const problems = [];
  source.split("\n").forEach((text, i) => {
    const m = text.match(IGNORE_RE);
    if (!m) return;
    const line = i + 1;
    const rules = m[1].split(",").map((s) => s.trim());
    if (!m[2] || !m[2].trim()) {
      problems.push(
        violation("meta/ignore-reason", {
          line,
          snippet: text.trim(),
          message: "design-qa-ignore needs a reason after a colon",
          suggestion: `/* design-qa-ignore ${rules.join(", ")}: <why this is an exception> */`,
        }),
      );
    }
    for (const l of [line, line + 1]) {
      if (!map.has(l)) map.set(l, new Set());
      rules.forEach((r) => map.get(l).add(r));
    }
  });
  return { map, problems };
}

export function applyIgnores(violations, ignores) {
  return violations.filter((v) => {
    const set = ignores.map.get(v.line);
    return !(set && (set.has(v.rule) || set.has("*")));
  });
}

export function isExternalVar(name, cfg) {
  return cfg.externalVarPrefixes.some((p) => name.startsWith(p));
}
