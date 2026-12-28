// Load every source once and expose the normalised Standard the rules lint against.
import fs from "node:fs";
import path from "node:path";
import config from "../config.mjs";
import { parseDesignMd } from "./parse-design-md.mjs";
import { parseGlobals } from "./parse-globals.mjs";
import { parseColor, parseLength, parseShadow } from "./normalize.mjs";

export function loadSources(cwd = process.cwd(), cfg = config) {
  const read = (p) => fs.readFileSync(path.join(cwd, p), "utf8");
  const designMd = parseDesignMd(read(cfg.sources.designMd));
  const css = parseGlobals(read(cfg.sources.tokensCss), cfg.sources.tokensCss);
  let figma = null;
  try {
    figma = JSON.parse(read(cfg.sources.figmaSnapshot));
  } catch {
    figma = null; // snapshot is optional — parity just skips the Figma column
  }
  return { designMd, css, figma };
}

/**
 * The lint standard. DESIGN.md values win; code-only tokens (defined in globals.css
 * but undocumented) are still accepted as "a token exists" so literals equal to them
 * get a use-token suggestion rather than an off-palette error.
 */
export function buildStandard(sources) {
  const { designMd, css } = sources;
  const resolveVar = (n) => {
    const d = designMd.tokens.get(n)?.value;
    // Prefer DESIGN.md for documented tokens, but only when it is a concrete value.
    if (d && !/^(—|-)$/.test(d) && !/\s{2,}/.test(d)) return d;
    return css.resolveVar(n);
  };

  const colors = []; // [{name, color, documented}]
  const seen = new Set();
  const addColor = (name, raw, documented) => {
    if (seen.has(name)) return;
    const c = parseColor(raw, resolveVar);
    if (c && c.a > 0) {
      colors.push({ name, color: c, documented });
      seen.add(name);
    }
  };
  for (const [name, t] of designMd.tokens) addColor(name, t.value, true);
  for (const [name, t] of css.tokens) addColor(name, t.raw, false);

  const scale = (prefix) => {
    const out = [];
    for (const [name, t] of designMd.tokens) {
      if (name.startsWith(prefix)) {
        const px = parseLength(t.value);
        if (px != null) out.push({ name, px });
      }
    }
    return out;
  };

  const shadows = [];
  for (const [name] of css.tokens) {
    if (/^--shadow-\d$/.test(name)) shadows.push({ name, layers: parseShadow(css.resolve(name), resolveVar) });
  }
  for (const [name, t] of designMd.tokens) {
    if (/^--shadow-\d$/.test(name)) shadows.push({ name, layers: parseShadow(t.value, resolveVar), source: "DESIGN.md" });
  }

  const definedVars = new Set([...css.tokens.keys(), ...designMd.tokens.keys()]);

  return {
    colors,
    space: scale("--space-"),
    radius: scale("--radius-"),
    shadows,
    easing: designMd.easing ?? "cubic-bezier(0.16, 1, 0.3, 1)",
    buttonSizes: designMd.buttonSizes,
    buttonGlow: designMd.buttonGlow ? parseShadow(designMd.buttonGlow, resolveVar) : [],
    definedVars,
    resolveVar,
    anchors: designMd.sectionAnchors,
  };
}

export function loadStandard(cwd, cfg) {
  const sources = loadSources(cwd, cfg);
  return { sources, standard: buildStandard(sources) };
}
