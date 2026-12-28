#!/usr/bin/env node
// Design QA CLI.
//
//   node design-qa/run.mjs check     [--changed] [--json] [files…]   fail on NEW violations
//   node design-qa/run.mjs baseline                                  record current debt
//   node design-qa/run.mjs parity                                    DESIGN.md ↔ code ↔ Figma report
//   node design-qa/run.mjs report                                    full markdown report (check + parity)
//
// Exit codes: 0 ok, 1 new violations, 2 usage/internal error.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import config from "./config.mjs";
import { diffBaseline, makeBaseline } from "./baseline.mjs";
import { buildParity, parityMarkdown } from "./parity.mjs";
import { collectDefinitions, lintSource } from "./rules/index.mjs";
import { loadSources, buildStandard } from "./standards/load.mjs";

const cwd = process.cwd();
const BASELINE = path.join(cwd, "design-qa/baseline.json");
const OUT = path.join(cwd, "design-qa/out");

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith("-") ? args.shift() : "check";
const flags = new Set(args.filter((a) => a.startsWith("--")));
const explicitFiles = args.filter((a) => !a.startsWith("--"));

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = c(31), green = c(32), yellow = c(33), dim = c(2), bold = c(1), cyan = c(36);

function walk(dir, acc = []) {
  const abs = path.join(cwd, dir);
  if (!fs.existsSync(abs)) return acc;
  for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.posix.join(dir, ent.name);
    if (config.exclude.some((e) => rel === e || rel.startsWith(e + "/") || ent.name === e)) continue;
    if (ent.isDirectory()) walk(rel, acc);
    else if (config.extensions.includes(path.extname(ent.name))) acc.push(rel);
  }
  return acc;
}

function changedFiles() {
  const run = (c) => {
    try {
      return execSync(c, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
    } catch {
      return [];
    }
  };
  return new Set([
    ...run("git diff --name-only --diff-filter=ACMR main...HEAD"),
    ...run("git diff --name-only --diff-filter=ACMR"),
    ...run("git diff --name-only --diff-filter=ACMR --cached"),
    ...run("git ls-files --others --exclude-standard"),
  ]);
}

function scan(files) {
  const sources = loadSources(cwd, config);
  const standard = buildStandard(sources);
  const every = config.include.flatMap((d) => walk(d));
  // Custom properties are global: collect definitions from every file, not just the scanned subset.
  const definedVars = new Set(standard.definedVars);
  const texts = new Map();
  for (const f of every) {
    const src = fs.readFileSync(path.join(cwd, f), "utf8");
    texts.set(f, src);
    collectDefinitions(src, f).forEach((n) => definedVars.add(n));
  }
  const ctx = { standard, config, definedVars };
  const violations = [];
  for (const f of files) {
    const src = texts.get(f) ?? fs.readFileSync(path.join(cwd, f), "utf8");
    violations.push(...lintSource(src, f, ctx));
  }
  return { sources, violations, every };
}

function resolveTargets() {
  const every = config.include.flatMap((d) => walk(d));
  if (explicitFiles.length) return explicitFiles.map((f) => path.posix.normalize(f)).filter((f) => config.extensions.includes(path.extname(f)));
  if (flags.has("--changed")) {
    const changed = changedFiles();
    return every.filter((f) => changed.has(f));
  }
  return every;
}

function readBaseline() {
  try {
    return JSON.parse(fs.readFileSync(BASELINE, "utf8"));
  } catch {
    return null;
  }
}

function printViolation(v) {
  const tail = v.newOf > 1 ? dim(` (${v.newOf} new of ${v.total} identical)`) : "";
  console.log(`  ${dim(`${v.line}:${v.col}`)}  ${red(v.rule)}  ${v.message}${tail}`);
  console.log(`        ${dim(v.snippet)}`);
  if (v.suggestion) console.log(`        ${green("→")} ${v.suggestion}  ${dim(v.docRef)}`);
  else console.log(`        ${dim(v.docRef)}`);
}

function groupByFile(list) {
  const m = new Map();
  for (const v of list) {
    if (!m.has(v.file)) m.set(v.file, []);
    m.get(v.file).push(v);
  }
  return m;
}

function summaryByRule(list) {
  const m = {};
  for (const v of list) m[v.rule] = (m[v.rule] ?? 0) + 1;
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

function ensureOut() {
  fs.mkdirSync(OUT, { recursive: true });
}

function cmdCheck() {
  const targets = resolveTargets();
  const { violations } = scan(targets);
  const baseline = readBaseline();
  if (!baseline) console.error(yellow("No design-qa/baseline.json yet — every violation counts as new. Run `npm run design:baseline` once to record existing debt."));
  const scope = explicitFiles.length || flags.has("--changed") ? new Set(targets) : null;
  const { added, fixed } = diffBaseline(violations, baseline, scope);

  if (flags.has("--json")) {
    console.log(JSON.stringify({ scanned: targets.length, total: violations.length, new: added, fixed }, null, 2));
    return added.length ? 1 : 0;
  }

  console.log(bold(`Design QA — ${targets.length} file(s) scanned, ${violations.length} violation(s), ${baseline ? `${added.length} new` : "no baseline"}`));
  if (added.length) {
    console.log("");
    for (const [file, list] of groupByFile(added)) {
      console.log(cyan(file));
      list.forEach(printViolation);
      console.log("");
    }
    console.log(red(bold(`✖ ${added.length} new design-system violation(s).`)) + " Fix them, or — for a real exception — add");
    console.log(dim("  /* design-qa-ignore <rule-id>: <reason> */  (CSS)   or   // design-qa-ignore <rule-id>: <reason>  (TSX)"));
    console.log(dim("  on the line above. By rule: ") + summaryByRule(added).map(([r, n]) => `${r} ${n}`).join(", "));
  } else {
    console.log(green("✔ No new design-system violations."));
  }
  if (fixed.length) {
    const n = fixed.reduce((s, f) => s + f.count, 0);
    console.log(green(`★ ${n} baselined violation(s) fixed`) + dim(" — run `npm run design:baseline` to lock in the improvement."));
  }
  return added.length ? 1 : 0;
}

function cmdBaseline() {
  if (explicitFiles.length || flags.has("--changed")) {
    console.error("design:baseline always scans everything (a partial baseline would drop other files' debt).");
    return 2;
  }
  const targets = resolveTargets();
  const { violations } = scan(targets);
  const prev = readBaseline();
  const next = makeBaseline(violations);
  fs.writeFileSync(BASELINE, JSON.stringify(next, null, 2) + "\n");
  console.log(bold(`Baseline written: ${next.total} violation(s) across ${Object.keys(next.counts).length} file(s).`));
  if (prev) {
    const delta = next.total - prev.total;
    console.log(delta <= 0 ? green(`  ${-delta} fewer than before.`) : yellow(`  ${delta} MORE than before — make sure you meant to accept new debt.`));
  }
  for (const [r, n] of Object.entries(next.byRule).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(5)}  ${r}`);
  return 0;
}

function cmdParity() {
  const sources = loadSources(cwd, config);
  const p = buildParity(sources, cwd);
  const md = parityMarkdown(p);
  ensureOut();
  fs.writeFileSync(path.join(OUT, "parity.md"), md);
  fs.writeFileSync(path.join(OUT, "parity.json"), JSON.stringify(p, null, 2));
  if (flags.has("--json")) {
    console.log(JSON.stringify(p, null, 2));
    return 0;
  }
  console.log(bold("Token parity — DESIGN.md ↔ code ↔ Figma") + dim(`  (Figma snapshot ${p.figmaSyncedAt ?? "missing"})`));
  for (const s of p.sections) {
    const drift = s.rows.filter((r) => r.verdict.status === "drift");
    const only = s.rows.filter((r) => r.verdict.status === "single");
    console.log(`\n${cyan(s.title)}  ${drift.length ? yellow(`${drift.length} drift`) : green("in sync")}${only.length ? dim(`, ${only.length} single-source`) : ""}`);
    for (const r of drift) {
      const vals = ["DESIGN.md", "code", "Figma"].map((k) => `${k}=${r[k] ?? "—"}`).join("  ");
      console.log(`  ${yellow("⚠")} ${r.token}  ${dim(vals)}${r.note ? `\n      ${r.note}` : ""}`);
    }
  }
  if (p.conflicts.length) {
    console.log(`\n${cyan("Rule conflicts")}`);
    p.conflicts.forEach((x) => console.log(`  ${yellow("⚠")} ${x}`));
  }
  if (p.color2.length) {
    const by = (st) => p.color2.filter((x) => x.status === st).length;
    console.log(`\n${cyan("Color System 2.0 (proposal)")}  ${by("exact")} exact · ${by("close")} close · ${by("new value")} new`);
  }
  console.log(dim(`\nFull table: design-qa/out/parity.md`));
  return 0;
}

function cmdReport() {
  const targets = resolveTargets();
  const { sources, violations } = scan(targets);
  const baseline = readBaseline();
  const { added, fixed } = diffBaseline(violations, baseline);
  const p = buildParity(sources, cwd);
  const lines = [
    "# Design QA report",
    "",
    `Scanned ${targets.length} files · ${violations.length} violations · ${baseline ? `${added.length} new vs baseline` : "no baseline"} · ${fixed.reduce((s, f) => s + f.count, 0)} fixed since baseline`,
    "",
    "## Violations by rule",
    "",
    "| Rule | Count | DESIGN.md |",
    "|---|---|---|",
    ...summaryByRule(violations).map(([r, n]) => `| \`${r}\` | ${n} | ${violations.find((v) => v.rule === r)?.docRef ?? ""} |`),
    "",
    "## Files with the most violations",
    "",
    "| File | Count |",
    "|---|---|",
    ...[...groupByFile(violations)].sort((a, b) => b[1].length - a[1].length).slice(0, 25).map(([f, l]) => `| \`${f}\` | ${l.length} |`),
    "",
  ];
  if (added.length) {
    lines.push("## New since baseline", "");
    for (const v of added) lines.push(`- \`${v.file}:${v.line}\` **${v.rule}** — ${v.message}${v.suggestion ? ` → \`${v.suggestion}\`` : ""}`);
    lines.push("");
  }
  lines.push(parityMarkdown(p).replace(/^# /m, "## ").replace(/^## (?!Design token)/gm, "### "));
  ensureOut();
  fs.writeFileSync(path.join(OUT, "report.md"), lines.join("\n"));
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ violations, added, fixed, parity: p }, null, 2));
  console.log(`Report written to ${bold("design-qa/out/report.md")} (+ report.json)`);
  return 0;
}

const commands = { check: cmdCheck, baseline: cmdBaseline, parity: cmdParity, report: cmdReport };
if (!commands[cmd]) {
  console.error(`Unknown command "${cmd}". Use: check | baseline | parity | report`);
  process.exit(2);
}
try {
  process.exit(commands[cmd]());
} catch (err) {
  console.error(red("design-qa crashed:"), err);
  process.exit(2);
}
