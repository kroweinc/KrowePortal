/* eslint-disable @typescript-eslint/no-explicit-any -- the design-qa modules are untyped ESM */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import * as _normalize from "../../design-qa/standards/normalize.mjs";
const { deltaE, parseColor, parseShadow, shadowsEqual, splitTopLevel, toHex } = _normalize as any;
import * as _parse_design_md from "../../design-qa/standards/parse-design-md.mjs";
const { parseDesignMd } = _parse_design_md as any;
import * as _parse_globals from "../../design-qa/standards/parse-globals.mjs";
const { parseGlobals } = _parse_globals as any;
import * as _load from "../../design-qa/standards/load.mjs";
const { buildStandard, loadSources } = _load as any;

describe("normalize", () => {
  it("parses hex, rgb, oklch and named colours to the same sRGB", () => {
    expect(toHex(parseColor("#f97316"))).toBe("#f97316");
    expect(toHex(parseColor("#FFF"))).toBe("#ffffff");
    expect(toHex(parseColor("rgb(249, 115, 22)"))).toBe("#f97316");
    expect(toHex(parseColor("rgb(249 115 22 / 50%)"))).toBe("#f9731680");
    expect(deltaE(parseColor("oklch(99% 0.003 60)"), parseColor("#fdfbfa"))).toBeLessThan(1);
    expect(parseColor("transparent")?.a).toBe(0);
  });

  it("resolves var() and color-mix() chains", () => {
    const vars: Record<string, string> = { "--primary": "#f97316", "--soft": "color-mix(in srgb, var(--primary) 12%, white)" };
    const resolve = (n: string) => vars[n];
    expect(toHex(parseColor("var(--soft)", resolve))).toBe("#feeee3");
    expect(toHex(parseColor("color-mix(in srgb, #000 50%, transparent)"))).toBe("#00000080");
    expect(parseColor("var(--missing, #fff)", resolve)).toEqual({ r: 255, g: 255, b: 255, a: 1 });
  });

  it("splits and compares shadow lists", () => {
    expect(splitTopLevel("0 1px rgba(0,0,0,.1), 0 2px red")).toEqual(["0 1px rgba(0,0,0,.1)", "0 2px red"]);
    const a = parseShadow("0 1px 3px 0 rgba(42,31,26,0.1), 0 1px 2px -1px rgba(42,31,26,0.1)");
    const b = parseShadow("0 1px 3px 0 #2a1f1a1a, 0 1px 2px -1px #2a1f1a1a");
    expect(shadowsEqual(a, b)).toBe(true);
    expect(shadowsEqual(a, parseShadow("0 2px 3px 0 #2a1f1a1a"))).toBe(false);
  });
});

describe("DESIGN.md parser", () => {
  const md = parseDesignMd(fs.readFileSync("DESIGN.md", "utf8"));

  it("reads token tables", () => {
    expect(md.tokens.get("--space-2xl")?.value).toBe("24px");
    expect(md.tokens.get("--radius-full")?.value).toBe("9999px");
    expect(md.tokens.get("--primary")?.value).toBe("#f97316");
    expect(md.tokens.get("--info-soft")?.value).toBe("#f0f9ff"); // inline `--name: value` cell
  });

  it("reads the type scale, button sizes and easing", () => {
    expect(md.typeScale.length).toBeGreaterThanOrEqual(14);
    expect(md.typeScale.find((t: { name: string }) => t.name === "H1")).toMatchObject({ size: 30, weight: "600", family: "Geist" });
    expect(md.buttonSizes.medium).toMatchObject({ height: 40, paddingY: 8, paddingX: 20 });
    expect(md.easing).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
  });

  it("records names mentioned without a value", () => {
    expect(md.mentioned.has("--danger-soft")).toBe(true);
  });
});

describe("globals.css parser", () => {
  it("reads :root tokens and resolves var chains", () => {
    const g = parseGlobals(":root { --a: #f97316; --b: var(--a); } @media (max-width: 1px) { :root { --a: red; } }");
    expect(g.tokens.get("--a")?.raw).toBe("#f97316");
    expect(g.resolve("--b")).toBe("#f97316");
    expect(g.overrides).toEqual([{ name: "--a", raw: "red", media: "(max-width: 1px)" }]);
  });

  it("builds a standard from the real sources", () => {
    const standard = buildStandard(loadSources());
    const names = standard.colors.map((c: { name: string }) => c.name);
    expect(names).toContain("--primary");
    expect(names).toContain("--builder-text"); // code-only tokens still count as tokens
    expect(standard.space.map((s: { px: number }) => s.px)).toEqual([2, 4, 8, 12, 16, 24, 32, 48, 64, 96]);
    expect(standard.radius.map((s: { px: number }) => s.px)).toEqual([6, 10, 16, 24, 9999]);
  });

  it("loads the Figma snapshot", () => {
    const { figma } = loadSources();
    expect(figma.meta.fileKey).toMatch(/^[0-9a-zA-Z]{22,}$/);
    expect(figma.variables.Spacing).toContainEqual(["2XL", 24]);
    expect(figma.variables.Radius).toContainEqual(["SM", 6]); // collections kept separate (no SM collision)
  });
});
