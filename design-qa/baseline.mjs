// Baseline + ratchet. Existing violations are recorded as counts per
// file → rule → snippet (no line numbers, so unrelated edits don't churn the file).
// A check fails only when a (file, rule, snippet) count goes UP.

export function keyOf(v) {
  return v.snippet;
}

/** violations → { file: { rule: { snippet: count } } } with sorted keys (stable diffs). */
export function toCounts(violations) {
  const counts = {};
  for (const v of violations) {
    const f = (counts[v.file] ??= {});
    const r = (f[v.rule] ??= {});
    r[keyOf(v)] = (r[keyOf(v)] ?? 0) + 1;
  }
  return sortDeep(counts);
}

function sortDeep(o) {
  if (typeof o !== "object" || o === null) return o;
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, sortDeep(o[k])]));
}

/**
 * Compare current violations against a baseline. `scope` (optional Set of files)
 * limits "fixed" accounting to files that were actually scanned.
 * Returns { added: violation[], fixed: [{file, rule, snippet, count}] }.
 */
export function diffBaseline(violations, baseline, scope = null) {
  const base = baseline?.counts ?? {};
  const added = [];
  const groups = new Map();
  for (const v of violations) {
    const k = `${v.file}\u0000${v.rule}\u0000${keyOf(v)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(v);
  }
  for (const [k, list] of groups) {
    const [file, rule, snippet] = k.split("\u0000");
    const allowed = base[file]?.[rule]?.[snippet] ?? 0;
    if (list.length > allowed) {
      // We can't know which instance is new; report the last ones (usually the latest-added lines).
      added.push(...list.slice(allowed).map((v) => ({ ...v, newOf: list.length - allowed, total: list.length })));
    }
  }
  const current = toCounts(violations);
  const fixed = [];
  for (const [file, rules] of Object.entries(base)) {
    if (scope && !scope.has(file)) continue;
    for (const [rule, snippets] of Object.entries(rules)) {
      for (const [snippet, count] of Object.entries(snippets)) {
        const now = current[file]?.[rule]?.[snippet] ?? 0;
        if (now < count) fixed.push({ file, rule, snippet, count: count - now });
      }
    }
  }
  return { added, fixed };
}

export function makeBaseline(violations) {
  const byRule = {};
  for (const v of violations) byRule[v.rule] = (byRule[v.rule] ?? 0) + 1;
  return {
    version: 1,
    note: "Existing design-system debt. `npm run design:check` fails only when a count here goes up. Regenerate with `npm run design:baseline` after fixing violations — never to hide new ones.",
    total: violations.length,
    byRule: Object.fromEntries(Object.entries(byRule).sort()),
    counts: toCounts(violations),
  };
}
