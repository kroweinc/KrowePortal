// Read the :root custom properties out of app/globals.css (the token implementation).
import postcss from "postcss";

/**
 * Returns {
 *   tokens: Map<name, {raw, line}>   top-level :root declarations only
 *   overrides: [{name, raw, media}]  :root re-declarations inside @media
 *   resolveVar(name) → raw value (for parseColor/parseShadow)
 *   resolve(name) → value with var() references substituted
 * }
 */
export function parseGlobals(css, from = "app/globals.css") {
  const root = postcss.parse(css, { from });
  const tokens = new Map();
  const overrides = [];

  root.walkRules((rule) => {
    if (!rule.selectors?.some((s) => s.trim() === ":root")) return;
    const inMedia = rule.parent?.type === "atrule" ? rule.parent : null;
    rule.each((node) => {
      if (node.type !== "decl" || !node.prop.startsWith("--")) return;
      const raw = node.value.replace(/\s+/g, " ").trim();
      if (inMedia) overrides.push({ name: node.prop, raw, media: inMedia.params });
      else tokens.set(node.prop, { raw, line: node.source?.start?.line });
    });
  });

  const resolveVar = (name) => tokens.get(name)?.raw;
  const resolve = (name, depth = 0) => {
    const raw = resolveVar(name);
    if (raw == null || depth > 12) return raw;
    return raw.replace(/var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)/g, (m, n) => resolve(n, depth + 1) ?? m);
  };

  return { tokens, overrides, resolveVar, resolve };
}
