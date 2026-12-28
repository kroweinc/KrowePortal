// Figma variable / style names → the CSS token or DESIGN.md name they correspond to.
// Explicit, so a renamed Figma variable shows up as "Figma-only" in the parity
// report instead of silently matching the wrong token.

export const COLOR_MAP = {
  "Primary/Default": "--primary",
  "Primary/Hover": "--primary-hover",
  "Primary/Soft": "--primary-soft",
  "Primary/Accent": "--primary-accent",
  "Neutral/Foreground": "--foreground",
  "Neutral/Muted Foreground": "--muted-foreground",
  "Neutral/Faint Foreground": "--faint-foreground",
  "Neutral/Border Strong": "--border-strong",
  "Neutral/Border": "--border",
  "Neutral/Border Soft": "--border-soft",
  "Neutral/Surface Sunken": "--surface-sunken",
  "Neutral/Surface Subtle": "--surface-subtle",
  "Neutral/Background": "--background",
  "Neutral/White": "--primary-foreground",
  "Semantic/Success": "--success",
  "Semantic/Warning": "--warning",
  "Semantic/Danger": "--danger",
  "Semantic/Success Light": "--success-soft",
  "Semantic/Warning Light": "--warning-soft",
  "Semantic/Danger Light": "--danger-soft",
  "Design System Building Blocks/Card Background": "--callout-bg",
  "Design System Building Blocks/Card Border": "--callout-border",
  "Card/Background/Green": "--success-surface",
  "Card/Text/Blue": "--info",
  "Card/Background/Blue": "--info-soft",
};

export const SPACE_MAP = (name) => `--space-${name.toLowerCase()}`;
export const RADIUS_MAP = (name) => `--radius-${name.toLowerCase()}`;
export const SHADOW_MAP = (name) => `--shadow-${name.replace(/\D/g, "")}`;

// Figma text style → DESIGN.md type-scale name.
export const TEXT_STYLE_MAP = {
  "Display/XL": "Display XL",
  "Display/L": "Display L",
  "Display/M": "Display M",
  "Heading/H1": "H1",
  "Heading/H2": "H2",
  "Heading/H3": "H3",
  "Heading/H4": "H4",
  "Heading/H5": "H5",
  "Body/L": "Body L",
  "Body/M": "Body M",
  "Body/S": "Body S",
  "Caption/Default": "Caption",
  "Caption/Bold": "Caption Strong",
  "Mono/Body": "Mono",
};

export const DURATION_MAP = (name) => `--duration-${name}`;
