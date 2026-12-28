/* eslint-disable @typescript-eslint/no-explicit-any -- the design-qa modules are untyped ESM */
import { describe, expect, it } from "vitest";
import * as _baseline from "../../design-qa/baseline.mjs";
const { diffBaseline, makeBaseline } = _baseline as any;
import * as _parity from "../../design-qa/parity.mjs";
const { buildParity, parityMarkdown } = _parity as any;
import * as _parse_design_md from "../../design-qa/standards/parse-design-md.mjs";
const { parseDesignMd } = _parse_design_md as any;
import * as _parse_globals from "../../design-qa/standards/parse-globals.mjs";
const { parseGlobals } = _parse_globals as any;

const v = (file: string, rule: string, snippet: string, line = 1) => ({ file, rule, snippet, line, col: 1, message: "", suggestion: null, docRef: "" });

describe("baseline ratchet", () => {
  const baseline = makeBaseline([v("a.css", "space/use-token", "gap: 8px", 1), v("a.css", "space/use-token", "gap: 8px", 9)]);

  it("ignores line moves and counts identical snippets", () => {
    const { added, fixed } = diffBaseline([v("a.css", "space/use-token", "gap: 8px", 40), v("a.css", "space/use-token", "gap: 8px", 50)], baseline);
    expect(added).toEqual([]);
    expect(fixed).toEqual([]);
  });

  it("fails only on the extra occurrence", () => {
    const { added } = diffBaseline(
      [v("a.css", "space/use-token", "gap: 8px"), v("a.css", "space/use-token", "gap: 8px"), v("a.css", "space/use-token", "gap: 8px"), v("b.tsx", "copy/cta", "Submit")],
      baseline,
    );
    expect(added.map((x: { file: string }) => x.file)).toEqual(["a.css", "b.tsx"]);
  });

  it("reports fixes, scoped to scanned files", () => {
    expect(diffBaseline([v("a.css", "space/use-token", "gap: 8px")], baseline).fixed).toEqual([{ file: "a.css", rule: "space/use-token", snippet: "gap: 8px", count: 1 }]);
    expect(diffBaseline([], baseline, new Set(["other.css"])).fixed).toEqual([]);
  });
});

describe("token parity", () => {
  const designMd = parseDesignMd(`
### Space & Elevation
| Token | Value |
|---|---|
| \`--space-md\` | \`8px\` |
| \`--shadow-1\` | \`0 1px 2px rgba(0,0,0,0.1)\` |
### Animation
| Token | Value | Usage |
|---|---|---|
| \`--duration-fast\` | \`100ms\` | x |
#### Easing
Single system easing: \`cubic-bezier(0.16, 1, 0.3, 1)\`
`);
  const css = parseGlobals(`:root { --space-md: 8px; --duration-fast: 180ms; --ease-out-smooth: cubic-bezier(0.16, 1, 0.3, 1); --shadow-1: 0 1px 3px 0 #2a1f1a1a; --builder-text: #1d4ed8; }`);
  const figma = {
    meta: { fileKey: "x", syncedAt: "2026-01-01" },
    variables: { Spacing: [["MD", 8]], Color: [["Data Visualization/Blue", "#0ea5e9"]] },
    effectStyles: { "Shadow 1": "0 1px 3px 0 #2a1f1a1a" },
    motion: { durations: { fast: "100ms" }, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    color2: { tokens: [["--color-border-1", "#1d4ed8"], ["--color-x", "#00ff00"]] },
  };
  const p = buildParity({ designMd, css, figma });
  const row = (section: string, token: string) =>
    p.sections.find((s: { title: string }) => s.title === section).rows.find((r: { token: string }) => r.token === token);

  it("marks agreement and names the outlier", () => {
    expect(row("Spacing", "--space-md").verdict.status).toBe("match");
    expect(row("Motion", "--duration-fast").verdict).toEqual({ status: "drift", groups: [["DESIGN.md", "Figma"], ["code"]] });
    expect(row("Shadows", "--shadow-1").verdict.groups).toEqual([["code", "Figma"], ["DESIGN.md"]]);
  });

  it("lists undocumented code tokens and Figma-only variables", () => {
    expect(row("Colors", "--builder-text").note).toBe("undocumented in DESIGN.md");
    const colors = p.sections.find((s: { title: string }) => s.title === "Colors");
    expect(colors.extra.items).toEqual(["Data Visualization/Blue #0ea5e9"]);
  });

  it("maps Color 2.0 proposal tokens to the nearest current token", () => {
    expect(p.color2[0]).toMatchObject({ token: "--color-border-1", nearest: "--builder-text", status: "exact" });
    expect(p.color2[1].status).toBe("new value");
    expect(parityMarkdown(p)).toContain("DESIGN.md is the outlier");
  });
});
