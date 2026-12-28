// Rule entry point: lint one file's source with the right rule set, then apply
// `design-qa-ignore` comments and per-rule severities from config.
import { collectCssDefinitions, lintCss } from "./css.mjs";
import { applyIgnores, DOC_REFS, parseIgnores } from "./shared.mjs";
import { collectTsxDefinitions, lintTsx } from "./tsx.mjs";

export const RULE_IDS = Object.keys(DOC_REFS);

export function collectDefinitions(source, file) {
  return file.endsWith(".css") ? collectCssDefinitions(source, file) : collectTsxDefinitions(source);
}

/** ctx = { standard, config, definedVars } */
export function lintSource(source, file, ctx) {
  let found = [];
  try {
    found = file.endsWith(".css") ? lintCss(source, file, ctx) : lintTsx(source, file, ctx);
  } catch (err) {
    return [{ rule: "meta/parse-error", line: 1, col: 1, snippet: String(err.message).slice(0, 160), message: "could not parse file", suggestion: null, docRef: "", file }];
  }
  const ignores = parseIgnores(source);
  found = applyIgnores(found, ignores).concat(ignores.problems);
  return found
    .filter((v) => (ctx.config.rules[v.rule] ?? "error") !== "off")
    .map((v) => ({ ...v, file }))
    .sort((a, b) => a.line - b.line || a.col - b.col);
}
