/* eslint-disable @typescript-eslint/no-explicit-any -- the design-qa modules are untyped ESM */
import { beforeAll, describe, expect, it } from "vitest";
import * as _configMod from "../../design-qa/config.mjs";
const config = (_configMod as any).default;
import * as _index from "../../design-qa/rules/index.mjs";
const { lintSource } = _index as any;
import * as _load from "../../design-qa/standards/load.mjs";
const { buildStandard, loadSources } = _load as any;

type V = { rule: string; line: number; snippet: string; suggestion: string | null; message: string };
let ctx: unknown;

beforeAll(() => {
  const standard = buildStandard(loadSources());
  ctx = { standard, config, definedVars: new Set([...standard.definedVars, "--card-bg"]) };
});

const css = (src: string): V[] => lintSource(src, "components/x/fixture.css", ctx);
const tsx = (src: string): V[] => lintSource(src, "components/x/fixture.tsx", ctx);
const rules = (vs: V[]) => vs.map((v) => v.rule);

describe("CSS rules", () => {
  it("passes token-clean CSS", () => {
    const clean = `
      .card { background: var(--surface-subtle); border-radius: var(--radius-lg); padding: var(--space-2xl);
              box-shadow: var(--shadow-2); transition: transform var(--duration-normal) var(--ease-out-smooth);
              font-family: var(--font-sans); color: white; }
      .krowe-btn-x { border-radius: var(--radius-full); }
      .field:focus { border-color: var(--border-focus); box-shadow: none; }`;
    expect(css(clean)).toEqual([]);
  });

  it("flags colours: token value → use-token, unknown → off-palette", () => {
    const vs = css(`.a { color: #f97316; } .b { color: #123456; } .c { background: rgba(249,115,22,0.1); }`);
    expect(vs[0]).toMatchObject({ rule: "color/use-token", suggestion: "var(--primary)" });
    expect(vs[1].rule).toBe("color/off-palette");
    expect(vs[2].suggestion).toBe("color-mix(in srgb, var(--primary) 10%, transparent)");
  });

  it("flags radius and spacing literals with the matching token", () => {
    const vs = css(`.a { border-radius: 10px; padding: 16px 13px; scroll-margin-top: 60px; }`);
    expect(vs.map((v) => v.suggestion)).toEqual(["var(--radius-md)", "var(--space-xl)", "nearest step: var(--space-lg)", "var(--topbar-height)"]);
  });

  it("requires pills on buttons, but not on card-radius clickable cards", () => {
    expect(rules(css(`.krowe-btn-primary { border-radius: var(--radius-md); }`))).toEqual(["button/pill"]);
    expect(css(`.krowe-btn-primary { border-radius: 999px; }`)[0].suggestion).toBe("var(--radius-full)");
    expect(css(`button.choice { border-radius: var(--radius-lg); }`)).toEqual([]);
  });

  it("flags custom shadows and suggests the matching token", () => {
    const vs = css(`.a { box-shadow: 0 2px 4px rgba(0,0,0,.2); } .b { box-shadow: 0 0 0 4px rgba(249,115,22,.1); }`);
    expect(rules(vs)).toEqual(["shadow/use-token"]); // the spread-only focus ring is not elevation
  });

  it("enforces the single easing and transform/opacity-only motion", () => {
    const vs = css(`
      .a { transition: width 200ms ease; }
      .b { transition: opacity 200ms; }
      .c { transition: transform 200ms var(--ease-spring); }
      @keyframes k { from { left: 0 } to { left: 10px } }
      @media (prefers-reduced-motion: reduce) { .a { transition: none; } }`);
    expect(rules(vs)).toEqual(["motion/easing", "motion/property", "motion/easing", "motion/easing", "motion/property", "motion/property"]);
    expect(vs[2].message).toMatch(/default is `ease`/);
  });

  it("requires a reduced-motion block when a stylesheet animates", () => {
    expect(rules(css(`.a { animation: spin 1s var(--ease-out-smooth); }`))).toContain("motion/reduced-motion");
    expect(rules(css(`.a { animation: spin 1s var(--ease-out-smooth); } @media (prefers-reduced-motion: reduce) { .a { animation: none } }`))).not.toContain("motion/reduced-motion");
  });

  it("forbids halos and orange focus on typed-into controls, allows them on click controls", () => {
    const vs = css(`
      .search input:focus { box-shadow: 0 0 0 4px rgba(249,115,22,.1); }
      .composer textarea:focus-visible { border-color: var(--primary); }
      .wz-check:has(input:focus-visible) .box { box-shadow: 0 0 0 4px rgba(249,115,22,.1); }`);
    expect(rules(vs).filter((r) => r.startsWith("focus/"))).toEqual(["focus/typed-input", "focus/typed-input"]);
  });

  it("flags a hand-rolled :focus-within shell with an inner zeroing rule", () => {
    const vs = css(`.pill:focus-within { border-color: var(--border-focus); } .pill input:focus { outline: none; }`);
    expect(rules(vs)).toContain("focus/hand-rolled-shell");
    expect(rules(css(`.krowe-field-shell:focus-within { border-color: var(--border-focus); }`))).toEqual([]);
  });

  it("flags undefined custom properties and literal font families", () => {
    const vs = css(`.a { border-color: var(--ring, #94a3b8); font-family: "Inter", sans-serif; }`);
    expect(rules(vs)).toEqual(["token/unknown", "type/font-family"]);
  });

  it("does not lint the token definitions in globals.css :root", () => {
    expect(lintSource(":root { --primary: #f97316; --radius-md: 10px; }", "app/globals.css", ctx)).toEqual([]);
  });
});

describe("TSX rules", () => {
  it("passes token-clean markup", () => {
    const clean = `
      export function A() {
        return <div className="rounded-lg bg-[var(--surface-subtle)] p-4 text-[var(--foreground)] shadow-[var(--shadow-1)] transition-opacity ease-[var(--ease-out-smooth)]">
          <Button variant="primary" className="rounded-full h-10">Save changes</Button>
          <button aria-label="Close"><XIcon /></button>
        </div>;
      }`;
    expect(tsx(clean)).toEqual([]);
  });

  it("flags Tailwind default palette with a role-aware suggestion", () => {
    const vs = tsx(`const a = <p className="text-neutral-500 bg-red-50 border-neutral-200">x</p>;`);
    expect(vs.map((v) => v.suggestion)).toEqual([
      "text-[var(--muted-foreground)]",
      "bg-[var(--danger-soft)]",
      "border-[var(--border)]",
    ]);
  });

  it("checks arbitrary values and style objects with the CSS rules", () => {
    const vs = tsx(`const a = <div className="bg-[#f97316] p-[13px] rounded-[10px]" style={{ borderRadius: 6, color: "#171717" }} />;`);
    expect(rules(vs).sort()).toEqual(["color/use-token", "color/use-token", "radius/use-token", "radius/use-token", "space/use-token"].sort());
  });

  it("enforces button shape, size and variants (component vs element)", () => {
    const src = `
      const buttonVariants = cva("rounded-md h-9", { variants: { variant: { default: "", outline: "" }, size: { sm: "h-7", lg: "h-12" } } });
      const a = <><Button variant="outline">Go</Button><button className="rounded-lg w-full p-6 text-left">Card</button></>;`;
    const vs = tsx(src);
    expect(rules(vs).sort()).toEqual(["button/pill", "button/size", "button/size", "button/variants", "button/variants", "button/variants"].sort());
  });

  it("flags rings on typed-into inputs once per element, not on checkboxes", () => {
    const vs = tsx(`const a = <><input className="focus:ring-2 focus:ring-[var(--border)] focus:ring-offset-1" /><input type="checkbox" className="focus:ring-2" /></>;`);
    expect(rules(vs)).toEqual(["focus/typed-input"]);
    expect(vs[0].snippet).toBe("focus:ring-2 focus:ring-[var(--border)] focus:ring-offset-1");
  });

  it("flags Tailwind transitions without the system easing", () => {
    expect(rules(tsx(`const a = <div className="transition-colors" />;`))).toEqual(["motion/easing"]);
    expect(rules(tsx(`const a = <div className="transition-colors ease-[var(--ease-out-smooth)]" />;`))).toEqual([]);
    expect(rules(tsx(`const a = <div className="transition-[width] ease-[var(--ease-out-smooth)]" />;`))).toEqual(["motion/property"]);
  });

  it("checks accessibility and CTA copy", () => {
    const src = `
      import { Trash2 } from "lucide-react";
      const a = <>
        <button onClick={f}><Trash2 /></button>
        <div tabIndex={3} />
        <Button>Submit</Button>
      </>;`;
    expect(rules(tsx(src))).toEqual(["a11y/icon-button-label", "a11y/positive-tabindex", "copy/cta"]);
  });

  it("ignores non-class strings in className comparisons", () => {
    expect(tsx(`const a = <div className={tab === "bg-red-50" ? "a" : "b"} />;`)).toEqual([]);
  });
});

describe("design-qa-ignore", () => {
  it("suppresses the named rule on the next line when a reason is given", () => {
    expect(css(`/* design-qa-ignore color/off-palette: third-party brand colour */\n.a { color: #123456; }`)).toEqual([]);
    expect(tsx(`// design-qa-ignore copy/cta: wizard step label\nconst a = <Button>Next</Button>;`)).toEqual([]);
  });

  it("requires a reason", () => {
    const vs = css(`/* design-qa-ignore color/off-palette */\n.a { color: #123456; }`);
    expect(rules(vs)).toEqual(["meta/ignore-reason"]);
  });
});
