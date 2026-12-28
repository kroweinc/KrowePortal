// Token parity: DESIGN.md ↔ app/globals.css ↔ Figma snapshot.
// Report-only — never fails a build. DESIGN.md is the intent (CLAUDE.md), so every
// row says which sources agree and which one is the outlier.
import fs from "node:fs";
import path from "node:path";
import { COLOR_MAP, DURATION_MAP, RADIUS_MAP, SPACE_MAP, TEXT_STYLE_MAP } from "./standards/figma-map.mjs";
import { deltaE, normalizeEasing, parseColor, parseDuration, parseLength, parseShadow, shadowToString, shadowsEqual, toHex } from "./standards/normalize.mjs";

const SOURCES = ["DESIGN.md", "code", "Figma"];

/** Given values from the three sources + an equality fn, describe agreement. */
function verdict(vals, eq) {
  const present = SOURCES.filter((s) => vals[s] != null);
  if (present.length < 2) return { status: "single", agree: present };
  const groups = [];
  for (const s of present) {
    const g = groups.find((g) => eq(vals[g[0]], vals[s]));
    if (g) g.push(s);
    else groups.push([s]);
  }
  if (groups.length === 1) return { status: "match", agree: present };
  groups.sort((a, b) => b.length - a.length);
  return { status: "drift", groups };
}

function describe(v) {
  if (v.status === "match") return "✅ match";
  if (v.status === "single") return `only in ${v.agree.join("")}`;
  const g = v.groups;
  if (g.length === 2 && g[0].length === 1) return `⚠️ ${g[0][0]} ≠ ${g[1][0]}`;
  if (g.length === 2 && g[0].length === 2) {
    const outlier = g[1][0];
    return outlier === "DESIGN.md" ? `⚠️ ${g[0].join(" = ")} — DESIGN.md is the outlier` : `⚠️ ${outlier} differs from ${g[0].join(" + ")}`;
  }
  return "⚠️ all differ";
}

const colorEq = (a, b) => {
  const ca = parseColor(a), cb = parseColor(b);
  return ca && cb && deltaE(ca, cb) <= 1.5 && Math.abs(ca.a - cb.a) < 0.03;
};
const numEq = (tol) => (a, b) => Math.abs(a - b) <= tol;

export function buildParity(sources, cwd = process.cwd()) {
  const { designMd, css, figma } = sources;
  const dm = designMd.tokens;
  const resolveVar = (n) => css.resolveVar(n);
  const sections = [];

  // ── Colours ────────────────────────────────────────────────────────────
  {
    const fig = new Map();
    const figOnly = [];
    for (const [name, value] of figma?.variables?.Color ?? []) {
      if (COLOR_MAP[name]) fig.set(COLOR_MAP[name], value);
      else figOnly.push(`${name} ${value}`);
    }
    const names = new Set();
    for (const [n, t] of dm) if (parseColor(t.value)) names.add(n);
    for (const [n] of css.tokens) if (/^--(primary|background|surface|foreground|muted|faint|border|success|warning|danger|info|callout|builder|operator|heat)/.test(n) && parseColor(css.resolve(n), resolveVar)) names.add(n);
    for (const n of fig.keys()) names.add(n);
    const rows = [];
    for (const n of [...names].sort()) {
      const cssC = css.tokens.has(n) ? parseColor(css.tokens.get(n).raw, resolveVar) : null;
      const vals = { "DESIGN.md": dm.get(n)?.value ?? null, code: cssC ? toHex(cssC) : null, Figma: fig.get(n) ?? null };
      const v = verdict(vals, colorEq);
      const note =
        !vals["DESIGN.md"] && vals.code
          ? designMd.mentioned?.has(n)
            ? "named in DESIGN.md, but no value given"
            : "undocumented in DESIGN.md"
          : !vals.code && vals["DESIGN.md"]
            ? "missing in code"
            : "";
      rows.push({ token: n, ...vals, verdict: v, note });
    }
    sections.push({ title: "Colors", rows, extra: figOnly.length ? { label: "Figma-only colour variables (no mapped token)", items: figOnly } : null });
  }

  // ── Spacing & radius ───────────────────────────────────────────────────
  for (const [title, prefix, figKey, map] of [
    ["Spacing", "--space-", "Spacing", SPACE_MAP],
    ["Radius", "--radius-", "Radius", RADIUS_MAP],
  ]) {
    const fig = new Map((figma?.variables?.[figKey] ?? []).map(([n, v]) => [map(n), v]));
    const names = new Set([...dm.keys(), ...css.tokens.keys(), ...fig.keys()].filter((n) => n.startsWith(prefix)));
    const rows = [...names].map((n) => {
      const vals = { "DESIGN.md": parseLength(dm.get(n)?.value), code: parseLength(css.tokens.get(n)?.raw), Figma: fig.get(n) ?? null };
      return { token: n, ...vals, verdict: verdict(vals, numEq(0.01)) };
    });
    sections.push({ title, rows, unit: "px" });
  }

  // ── Shadows ────────────────────────────────────────────────────────────
  {
    const rows = [];
    for (const i of [1, 2, 3, 4]) {
      const n = `--shadow-${i}`;
      const figStr = figma?.effectStyles?.[`Shadow ${i}`];
      const L = {
        "DESIGN.md": dm.get(n) ? parseShadow(dm.get(n).value, resolveVar) : null,
        code: css.tokens.get(n) ? parseShadow(css.resolve(n), resolveVar) : null,
        Figma: figStr ? parseShadow(figStr) : null,
      };
      const v = verdict(L, (a, b) => shadowsEqual(a, b, 3));
      // Same offsets/blur/spread but a different tint is a much smaller decision than a different shadow.
      const geo = (a, b) => a && b && a.length === b.length && a.every((l, j) => ["x", "y", "blur", "spread"].every((k) => l[k] === b[j][k]));
      const sameGeo = [["code", "Figma"], ["DESIGN.md", "code"], ["DESIGN.md", "Figma"]].filter(([a, b]) => geo(L[a], L[b]) && !shadowsEqual(L[a], L[b], 3));
      const note = sameGeo.map(([a, b]) => `${a} and ${b} share geometry; only the tint differs (${L[a][0].color ? toHex(L[a][0].color) : "?"} vs ${L[b][0].color ? toHex(L[b][0].color) : "?"})`).join("; ");
      rows.push({ token: n, "DESIGN.md": L["DESIGN.md"] && shadowToString(L["DESIGN.md"]), code: L.code && shadowToString(L.code), Figma: L.Figma && shadowToString(L.Figma), verdict: v, note });
    }
    if (css.tokens.has("--shadow-panel") && !dm.has("--shadow-panel")) rows.push({ token: "--shadow-panel", "DESIGN.md": null, code: "defined", Figma: null, verdict: { status: "single", agree: ["code"] }, note: "undocumented in DESIGN.md" });
    sections.push({ title: "Shadows", rows });
  }

  // ── Motion ─────────────────────────────────────────────────────────────
  {
    const figD = figma?.motion?.durations ?? {};
    const names = new Set([...dm.keys(), ...css.tokens.keys()].filter((n) => n.startsWith("--duration-")));
    Object.keys(figD).forEach((k) => names.add(DURATION_MAP(k)));
    const rows = [...names].sort().map((n) => {
      const k = n.replace("--duration-", "");
      const vals = { "DESIGN.md": parseDuration(dm.get(n)?.value ?? ""), code: parseDuration(css.tokens.get(n)?.raw ?? ""), Figma: figD[k] ? parseDuration(figD[k]) : null };
      return { token: n, ...vals, verdict: verdict(vals, numEq(0)) };
    });
    const ease = { "DESIGN.md": designMd.easing, code: css.tokens.get("--ease-out-smooth")?.raw ?? null, Figma: figma?.motion?.easing ?? null };
    rows.push({ token: "--ease-out-smooth", ...ease, verdict: verdict(ease, (a, b) => normalizeEasing(a) === normalizeEasing(b)) });
    for (const n of ["--ease-spring", "--ease-anticipate"]) {
      if (css.tokens.has(n)) rows.push({ token: n, "DESIGN.md": null, code: css.tokens.get(n).raw, Figma: null, verdict: { status: "single", agree: ["code"] }, note: "second easing — DESIGN.md allows one" });
    }
    sections.push({ title: "Motion", rows, unit: "ms" });
  }

  // ── Typography ─────────────────────────────────────────────────────────
  {
    const WEIGHT = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, Italic: 400 };
    const figByName = new Map();
    for (const s of figma?.textStyles ?? []) if (TEXT_STYLE_MAP[s.name]) figByName.set(TEXT_STYLE_MAP[s.name], s);
    const rows = [];
    for (const t of designMd.typeScale) {
      const f = figByName.get(t.name);
      const fmt = (x) => x && `${x.family} ${x.weight}${x.italic ? " italic" : ""} ${x.size}/${x.lineHeight} ${x.letterSpacing}px`;
      const dmv = { family: t.family, weight: parseInt(t.weight, 10), italic: /italic/i.test(t.weight), size: t.size, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing };
      const fv = f && { family: f.family, weight: WEIGHT[f.style] ?? 400, italic: /italic/i.test(f.style), size: f.size, lineHeight: +(f.lineHeightPct / 100).toFixed(2), letterSpacing: +((f.letterSpacingPct / 100) * f.size).toFixed(2) };
      const diffs = [];
      if (fv) {
        for (const k of ["family", "weight", "italic", "size", "lineHeight"]) if (dmv[k] !== fv[k]) diffs.push(`${k}: ${dmv[k]} → ${fv[k]}`);
        if (Math.abs(dmv.letterSpacing - fv.letterSpacing) > 0.05) diffs.push(`tracking: ${dmv.letterSpacing}px → ${fv.letterSpacing}px`);
      }
      rows.push({
        token: t.name,
        "DESIGN.md": fmt(dmv),
        code: "—",
        Figma: fv ? fmt(fv) : null,
        verdict: !fv ? { status: "single", agree: ["DESIGN.md"] } : diffs.length ? { status: "drift", groups: [["DESIGN.md"], ["Figma"]] } : { status: "match" },
        note: diffs.join("; "),
      });
    }
    const serif = css.tokens.get("--font-serif")?.raw ?? "";
    const codeDisplay = (serif.match(/"([^"]+)"/) ?? [])[1];
    if (codeDisplay) rows.unshift({ token: "Display family", "DESIGN.md": designMd.typeScale[0]?.family, code: codeDisplay, Figma: figByName.get("Display XL")?.family ?? null, verdict: verdict({ "DESIGN.md": designMd.typeScale[0]?.family, code: codeDisplay, Figma: figByName.get("Display XL")?.family ?? null }, (a, b) => a === b) });
    sections.push({ title: "Typography", rows, note: "Figma letter-spacing is a percentage of font size; converted to px before comparing (±0.05px)." });
  }

  // ── Buttons ────────────────────────────────────────────────────────────
  {
    let codeSizes = {};
    try {
      const src = fs.readFileSync(path.join(cwd, "components/ui/button.tsx"), "utf8");
      const block = src.match(/size:\s*\{([\s\S]*?)\}/)?.[1] ?? "";
      for (const m of block.matchAll(/(\w+):\s*"[^"]*?\bh-(\d+)/g)) codeSizes[m[1]] = parseInt(m[2], 10) * 4;
    } catch {
      codeSizes = {};
    }
    const codeKey = { small: "sm", medium: "default", large: "lg" };
    const rows = ["small", "medium", "large"].map((s) => {
      const vals = { "DESIGN.md": designMd.buttonSizes[s]?.height ?? null, code: codeSizes[codeKey[s]] ?? null, Figma: figma?.components?.button?.sizes?.[s]?.height ?? null };
      const pad = (o) => o && `${o.paddingY}×${o.paddingX}`;
      const dmPad = pad(designMd.buttonSizes[s]);
      const figPad = pad(figma?.components?.button?.sizes?.[s]);
      return { token: `button ${s} height`, ...vals, verdict: verdict(vals, numEq(0)), note: dmPad !== figPad ? `padding DESIGN.md ${dmPad} vs Figma ${figPad}` : "" };
    });
    sections.push({ title: "Buttons", rows, unit: "px", note: "code = components/ui/button.tsx cva sizes (sm/default/lg)" });
  }

  // ── Motifs ─────────────────────────────────────────────────────────────
  {
    const stops = (g) => (g?.match(/#[0-9a-f]{6}/gi) ?? []).map((h) => h.toLowerCase());
    const sun = { "DESIGN.md": designMd.motifs.sunriseGradient, code: css.tokens.get("--sunrise-gradient")?.raw ?? null, Figma: figma?.motifs?.sunriseGradient ?? null };
    const sunEq = (a, b) => {
      const sa = stops(a), sb = stops(b);
      // Figma's snapshot abbreviates the middle stops ("…"); compare first + last stop then.
      if (sa.length < 5 || sb.length < 5) return sa[0] === sb[0] && sa.at(-1) === sb.at(-1);
      return sa.join() === sb.join();
    };
    const grid = { "DESIGN.md": designMd.motifs.blueprintGridSize ?? null, code: parseLength((css.tokens.get("--blueprint-grid-size")?.raw ?? "").split(" ")[0]), Figma: null };
    sections.push({
      title: "Motifs",
      rows: [
        { token: "sunrise gradient", "DESIGN.md": stops(sun["DESIGN.md"]).join(" "), code: stops(sun.code).join(" "), Figma: sun.Figma, verdict: verdict(sun, sunEq) },
        { token: "blueprint grid size", ...grid, verdict: verdict(grid, numEq(0)) },
        { token: "blueprint grid opacity", "DESIGN.md": `20–30%, ≤${designMd.motifs.blueprintGridMaxOpacity ?? "?"}%`, code: "5% line mix", Figma: figma?.motifs?.blueprintGridOpacity ?? null, verdict: { status: "single", agree: ["DESIGN.md"] }, note: "not machine-comparable; listed for review" },
      ],
    });
  }

  // ── Rule conflicts between the written standards ───────────────────────
  const conflicts = [];
  try {
    const claude = fs.readFileSync(path.join(cwd, "CLAUDE.md"), "utf8");
    const design = fs.readFileSync(path.join(cwd, sources.designMdPath ?? "DESIGN.md"), "utf8");
    if (/never `width`\/`height`\/`margin`\/`color`/.test(claude) && /`color` and `border-color` \*\*may\*\* ease/.test(design)) {
      conflicts.push("CLAUDE.md forbids animating `color`; DESIGN.md (Animation → Global rule) allows `color`/`border-color` to ease on hover and focus. The lint follows DESIGN.md.");
    }
    if (/Fill: `--primary` color, animates width/.test(design)) {
      conflicts.push("DESIGN.md Progress Stepper says the fill \"animates width\", but the Animation global rule forbids animating width. Suggest `transform: scaleX()` on the fill.");
    }
    if (/All values derive from `app\/globals.css`/.test(design)) {
      conflicts.push("DESIGN.md's header says all values derive from app/globals.css, but CLAUDE.md makes DESIGN.md the intent that code reconciles toward. The drift rows above are where the two disagree.");
    }
  } catch {
    /* optional */
  }

  // ── Color 2.0 migration readiness ──────────────────────────────────────
  const color2 = [];
  if (figma?.color2?.tokens) {
    const current = [];
    for (const [n] of css.tokens) {
      const c = parseColor(css.tokens.get(n).raw, resolveVar);
      if (c && c.a === 1 && !/^--(shadow|ink|heat)/.test(n)) current.push({ n, c });
    }
    for (const [name, hex] of figma.color2.tokens) {
      const c = parseColor(hex);
      let best = null;
      for (const cur of current) {
        const d = deltaE(c, cur.c);
        if (!best || d < best.d) best = { n: cur.n, d };
      }
      const status = best && best.d <= 1.5 ? "exact" : best && best.d <= 5 ? "close" : "new value";
      color2.push({ token: name, value: hex.toLowerCase(), nearest: best?.n ?? null, dE: best ? +best.d.toFixed(1) : null, status });
    }
  }

  return { sections, conflicts, color2, figmaSyncedAt: figma?.meta?.syncedAt ?? null, figmaFileKey: figma?.meta?.fileKey ?? null };
}

export function parityMarkdown(p) {
  const fmt = (x, unit = "") => (x == null ? "—" : typeof x === "number" ? `${x}${unit}` : `\`${x}\``);
  const lines = [];
  lines.push("# Design token parity — DESIGN.md ↔ code ↔ Figma", "");
  lines.push(`Precedence: **DESIGN.md wins** for linting. Drift below is for a human to decide — it never fails a build.`);
  lines.push(`Figma snapshot: \`${p.figmaFileKey ?? "none"}\` synced ${p.figmaSyncedAt ?? "never"} (refresh: design-qa/FIGMA_SYNC.md).`, "");
  const drift = p.sections.flatMap((s) => s.rows.filter((r) => r.verdict.status === "drift").map((r) => `${s.title}: ${r.token}`));
  lines.push(`**${drift.length} drift item(s)**, ${p.conflicts.length} rule conflict(s).`, "");
  for (const s of p.sections) {
    lines.push(`## ${s.title}`, "");
    if (s.note) lines.push(`_${s.note}_`, "");
    lines.push("| Token | DESIGN.md | code | Figma | Status | Note |", "|---|---|---|---|---|---|");
    const rows = [...s.rows].sort((a, b) => (a.verdict.status === "drift" ? 0 : 1) - (b.verdict.status === "drift" ? 0 : 1));
    for (const r of rows) {
      lines.push(`| \`${r.token}\` | ${fmt(r["DESIGN.md"], s.unit)} | ${fmt(r.code, s.unit)} | ${fmt(r.Figma, s.unit)} | ${describe(r.verdict)} | ${r.note ?? ""} |`);
    }
    if (s.extra) lines.push("", `${s.extra.label}: ${s.extra.items.map((i) => `\`${i}\``).join(", ")}`);
    lines.push("");
  }
  if (p.conflicts.length) {
    lines.push("## Rule conflicts", "");
    p.conflicts.forEach((c) => lines.push(`- ${c}`));
    lines.push("");
  }
  if (p.color2.length) {
    const by = (st) => p.color2.filter((c) => c.status === st).length;
    lines.push("## Color System 2.0 — migration readiness (proposal, not linted)", "");
    lines.push(`${p.color2.length} proposal tokens: **${by("exact")} exact** match an existing token, ${by("close")} close (ΔE ≤ 5), ${by("new value")} are new values.`, "");
    lines.push("| Proposal token | Value | Nearest current token | ΔE | Status |", "|---|---|---|---|---|");
    for (const c of p.color2) lines.push(`| \`${c.token}\` | \`${c.value}\` | ${c.nearest ? `\`${c.nearest}\`` : "—"} | ${c.dE ?? "—"} | ${c.status} |`);
    lines.push("");
  }
  return lines.join("\n");
}
