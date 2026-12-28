// Design QA configuration.
//
// Sources of truth, in precedence order for LINTING: DESIGN.md wins (CLAUDE.md:
// "DESIGN.md is LAW"). globals.css and the Figma snapshot are compared against it
// in the parity report, never used to fail a build.
//
// To point at a new Figma file: change `figma.fileKey` / `figma.nodes`, then follow
// design-qa/FIGMA_SYNC.md to regenerate standards/figma-snapshot.json.

const config = {
  precedence: "design-md",

  sources: {
    designMd: "DESIGN.md",
    tokensCss: "app/globals.css",
    figmaSnapshot: "design-qa/standards/figma-snapshot.json",
  },

  figma: {
    fileKey: "4MSRqRcqX6U7u7lcM1O8Q3",
    fileUrl: "https://www.figma.com/design/4MSRqRcqX6U7u7lcM1O8Q3/Krowe-Design-System",
    nodes: {
      overview: "361:809",
      buildingBlocks: "259:347",
      guidelines: "259:333",
      color2: "54832:206", // "Color System 2.0" — a proposal; report-only, never linted against
      typography: "183:597",
      animations: "190:463",
      spaceElevation: "190:494",
      motifs: "399:1800",
      logos: "446:195",
      buttons: "190:176",
    },
  },

  // What gets scanned. Paths are repo-relative directories walked recursively.
  include: ["app", "components"],
  extensions: [".css", ".tsx"],
  // Data maps of third-party brand colours (e.g. components/repo-page/colors.ts) need no
  // exclusion: TSX colours are only checked inside className strings and style={{}} props.
  exclude: ["node_modules", ".next"],

  // Severity per rule: "error" (counts toward the ratchet) or "off".
  rules: {
    "color/off-palette": "error",
    "color/use-token": "error",
    "radius/use-token": "error",
    "space/use-token": "error",
    "shadow/use-token": "error",
    "motion/easing": "error",
    "motion/property": "error",
    "motion/reduced-motion": "error",
    "focus/typed-input": "error",
    "focus/hand-rolled-shell": "error",
    "button/pill": "error",
    "button/variants": "error",
    "button/size": "error",
    "type/font-family": "error",
    "token/unknown": "error",
    "a11y/icon-button-label": "error",
    "a11y/positive-tabindex": "error",
    "copy/cta": "error",
    "meta/ignore-reason": "error",
  },

  // Custom properties that are legitimately defined outside our CSS: Tailwind's
  // runtime variables and next/font's family variables (set on <html>).
  externalVarPrefixes: ["--tw-", "--font-geist", "--font-instrument", "--color-", "--default-", "--spacing", "--radix-"],

  // ΔE (OKLab ×100) under which two colours count as the same token value.
  colorTolerance: 1.5,
};

export default config;
