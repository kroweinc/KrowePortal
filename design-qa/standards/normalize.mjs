// Value normalisation shared by the standards loaders, parity diff and rules.
// Colours resolve to sRGB {r,g,b,a} (0–255, a 0–1) so hex, rgb(), oklch() and
// color-mix() written for the same colour compare equal.

/** Split on a separator at paren depth 0 (e.g. a shadow list or transition list). */
export function splitTopLevel(str, sep = ",") {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of str) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === sep && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Split on whitespace at paren depth 0. */
export function splitSpaces(str) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of str.trim()) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

const NAMED = {
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
};

const clamp255 = (x) => Math.max(0, Math.min(255, x));

function parseHex(h) {
  let s = h.replace("#", "");
  if (s.length === 3 || s.length === 4) s = [...s].map((c) => c + c).join("");
  if (s.length !== 6 && s.length !== 8) return null;
  const n = (i) => parseInt(s.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: s.length === 8 ? +(n(6) / 255).toFixed(3) : 1 };
}

function num(tok, scale = 1) {
  if (tok == null) return NaN;
  if (tok.endsWith("%")) return (parseFloat(tok) / 100) * scale;
  return parseFloat(tok);
}

// OKLCH → sRGB (CSS Color 4 reference matrices).
export function oklchToRgb(L, C, H) {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const gam = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const [r, g, bb] = lin.map((x) => clamp255(Math.round(gam(x) * 255)));
  return { r, g, b: bb };
}

export function rgbToOklab({ r, g, b }) {
  const lin = (c) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToRgb({ L, a, b }) {
  const C = Math.hypot(a, b);
  const H = (Math.atan2(b, a) * 180) / Math.PI;
  return oklchToRgb(L, C, H);
}

/** ΔE in OKLab, scaled ×100 (≈1 is a just-noticeable difference). */
export function deltaE(c1, c2) {
  const a = rgbToOklab(c1);
  const b = rgbToOklab(c2);
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b) * 100;
}

export function toHex(c) {
  if (!c) return null;
  const h = (x) => Math.round(x).toString(16).padStart(2, "0");
  return `#${h(c.r)}${h(c.g)}${h(c.b)}${c.a < 1 ? h(c.a * 255) : ""}`;
}

/**
 * Parse a CSS colour. `resolveVar(name)` returns the raw value of a custom property
 * (or undefined) so var() and color-mix() chains resolve. Returns null when the
 * input is not a resolvable colour.
 */
export function parseColor(input, resolveVar = () => undefined, depth = 0) {
  if (input == null || depth > 12) return null;
  const s = String(input).trim().toLowerCase();
  if (NAMED[s]) return { ...NAMED[s] };
  if (s.startsWith("#")) return parseHex(s);

  let m = s.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/);
  if (m) {
    const v = resolveVar(m[1]);
    if (v != null) return parseColor(v, resolveVar, depth + 1);
    return m[2] ? parseColor(m[2], resolveVar, depth + 1) : null;
  }

  m = s.match(/^rgba?\((.+)\)$/);
  if (m) {
    const parts = m[1].replace(/\//g, " ").replace(/,/g, " ").split(/\s+/).filter(Boolean);
    const [r, g, b] = parts.slice(0, 3).map((p) => (p.endsWith("%") ? num(p, 255) : parseFloat(p)));
    const a = parts[3] != null ? num(parts[3], 1) : 1;
    if ([r, g, b, a].some(Number.isNaN)) return null;
    return { r: clamp255(r), g: clamp255(g), b: clamp255(b), a };
  }

  m = s.match(/^oklch\((.+)\)$/);
  if (m) {
    const [main, alpha] = m[1].split("/");
    const [Lt, Ct, Ht] = main.trim().split(/\s+/);
    const L = Lt.endsWith("%") ? parseFloat(Lt) / 100 : parseFloat(Lt);
    const C = Ct.endsWith("%") ? (parseFloat(Ct) / 100) * 0.4 : parseFloat(Ct);
    const H = parseFloat(Ht) || 0;
    if ([L, C].some(Number.isNaN)) return null;
    return { ...oklchToRgb(L, C, H), a: alpha ? num(alpha.trim(), 1) : 1 };
  }

  m = s.match(/^color-mix\(\s*in\s+(srgb|oklch|oklab)\s*,(.+)\)$/);
  if (m) {
    const space = m[1];
    const args = splitTopLevel(m[2]);
    if (args.length !== 2) return null;
    const parseStop = (arg) => {
      const toks = splitSpaces(arg);
      let pct = null;
      const colorToks = toks.filter((t) => {
        if (/^\d+(\.\d+)?%$/.test(t)) {
          pct = parseFloat(t) / 100;
          return false;
        }
        return true;
      });
      return { color: parseColor(colorToks.join(" "), resolveVar, depth + 1), pct };
    };
    const A = parseStop(args[0]);
    const B = parseStop(args[1]);
    if (!A.color || !B.color) return null;
    let pa = A.pct, pb = B.pct;
    if (pa == null && pb == null) pa = pb = 0.5;
    else if (pa == null) pa = 1 - pb;
    else if (pb == null) pb = 1 - pa;
    const total = pa + pb;
    const wa = pa / total;
    // Alpha-premultiplied interpolation (CSS Color 5) so mixing with transparent fades.
    const alpha = A.color.a * wa + B.color.a * (1 - wa);
    if (space === "srgb") {
      const ch = (k) =>
        alpha === 0 ? 0 : (A.color[k] * A.color.a * wa + B.color[k] * B.color.a * (1 - wa)) / alpha;
      return { r: Math.round(ch("r")), g: Math.round(ch("g")), b: Math.round(ch("b")), a: +(alpha * Math.min(1, total)).toFixed(3) };
    }
    const la = rgbToOklab(A.color), lb = rgbToOklab(B.color);
    const w1 = A.color.a * wa, w2 = B.color.a * (1 - wa);
    const mix = (k) => (alpha === 0 ? 0 : (la[k] * w1 + lb[k] * w2) / alpha);
    return { ...oklabToRgb({ L: mix("L"), a: mix("a"), b: mix("b") }), a: +(alpha * Math.min(1, total)).toFixed(3) };
  }

  return null;
}

/** Regex matching colour literals inside a CSS value (hex, rgb[a], hsl[a], oklch). */
export const COLOR_LITERAL_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\([^()]*\)/g;

/** "16px" → 16, "1rem" → 16, "0" → 0, otherwise null. */
export function parseLength(v) {
  if (v == null) return null;
  const s = String(v).trim();
  if (s === "0") return 0;
  let m = s.match(/^(-?\d*\.?\d+)px$/);
  if (m) return parseFloat(m[1]);
  m = s.match(/^(-?\d*\.?\d+)rem$/);
  if (m) return parseFloat(m[1]) * 16;
  return null;
}

/** "200ms" → 200, "0.2s" → 200. */
export function parseDuration(v) {
  const m = String(v).trim().match(/^(\d*\.?\d+)(ms|s)$/);
  if (!m) return null;
  return m[2] === "s" ? parseFloat(m[1]) * 1000 : parseFloat(m[1]);
}

/** Parse a box-shadow list into [{inset,x,y,blur,spread,color}] (color resolved). */
export function parseShadow(value, resolveVar = () => undefined) {
  if (!value || value.trim() === "none") return [];
  return splitTopLevel(value).map((layer) => {
    const toks = splitSpaces(layer);
    const lengths = [];
    let color = null;
    let inset = false;
    for (const t of toks) {
      if (t === "inset") inset = true;
      else if (parseLength(t) != null) lengths.push(parseLength(t));
      else color = parseColor(t, resolveVar);
    }
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { inset, x, y, blur, spread, color };
  });
}

export function shadowsEqual(a, b, tol = 1.5) {
  if (a.length !== b.length) return false;
  return a.every((la, i) => {
    const lb = b[i];
    const geo = la.inset === lb.inset && la.x === lb.x && la.y === lb.y && la.blur === lb.blur && la.spread === lb.spread;
    if (!geo) return false;
    if (!la.color || !lb.color) return la.color === lb.color;
    return deltaE(la.color, lb.color) <= tol && Math.abs(la.color.a - lb.color.a) <= 0.03;
  });
}

export function shadowToString(layers) {
  return layers
    .map((l) => `${l.inset ? "inset " : ""}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${toHex(l.color) ?? "?"}`)
    .join(", ");
}

/** Normalise an easing string for comparison. */
export function normalizeEasing(v) {
  return String(v).replace(/\s+/g, "").toLowerCase();
}
