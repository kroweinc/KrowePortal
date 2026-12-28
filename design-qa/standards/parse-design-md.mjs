// Extract machine-checkable standards from DESIGN.md: token tables, the type scale,
// button sizes and the motif values. Only structure DESIGN.md already uses is
// relied on (### headings + pipe tables + backticked `--tokens`).

/** Split markdown into sections keyed by their heading path ("Tokens > Colors > Primary Palette"). */
export function sections(md) {
  const out = [];
  const stack = [];
  let cur = { path: "", heading: "", level: 0, lines: [], startLine: 1 };
  md.split("\n").forEach((line, i) => {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      out.push(cur);
      const level = h[1].length;
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      stack.push({ level, text: h[2].trim() });
      cur = { path: stack.map((s) => s.text).join(" > "), heading: h[2].trim(), level, lines: [], startLine: i + 1 };
    } else cur.lines.push(line);
  });
  out.push(cur);
  return out;
}

/** Parse every pipe table in a block of lines → [{ header:[], rows:[[]] }]. */
export function tables(lines) {
  const out = [];
  let i = 0;
  const cells = (l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  while (i < lines.length) {
    if (/^\s*\|/.test(lines[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const header = cells(lines[i]);
      const rows = [];
      i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push({ header, rows });
    } else i++;
  }
  return out;
}

const untick = (s) => (s ?? "").replace(/`/g, "").trim();
const anchor = (heading) =>
  "#" + heading.toLowerCase().replace(/[^\w\s&-]/g, "").replace(/&/g, "").trim().replace(/\s+/g, "-");

/**
 * Returns {
 *   tokens: Map<name, {value, section, anchor}>,
 *   typeScale: [{name,size,lineHeight,letterSpacing,weight,family}],
 *   buttonSizes: {small:{height,paddingY,paddingX,fontSize}, ...},
 *   easing, motifs: {sunriseGradient, blueprintGridSize}, buttonGlow, sectionAnchors
 * }
 */
export function parseDesignMd(md) {
  const tokens = new Map();
  const typeScale = [];
  const buttonSizes = {};
  const sectionAnchors = {};
  let easing = null;
  let buttonGlow = null;
  const motifs = {};

  for (const sec of sections(md)) {
    const top = sec.path.split(" > ").slice(0, 3).pop() ?? "";
    sectionAnchors[sec.heading] = anchor(sec.heading);
    const where = { section: sec.path, anchor: anchor(sec.path.split(" > ")[1] ?? sec.heading) };

    for (const t of tables(sec.lines)) {
      const head = t.header.map((h) => h.toLowerCase());
      // Token tables: first column is `--token`, value in the second column.
      for (const row of t.rows) {
        const first = untick(row[0]);
        if (/^--[\w-]+$/.test(first) && row[1] && !/^--/.test(untick(row[1]))) {
          tokens.set(first, { value: untick(row[1]), ...where });
        }
        // Inline `--name: value` pairs in any cell (Semantic "Soft Variant" column).
        for (const cell of row) {
          for (const m of cell.matchAll(/`(--[\w-]+):\s*([^`]+)`/g)) tokens.set(m[1], { value: m[2].trim(), ...where });
        }
      }
      // Type scale.
      if (head[0] === "name" && head.includes("size") && head.includes("family")) {
        for (const r of t.rows) {
          const [name, size, lh, ls, weight, family] = r.map(untick);
          typeScale.push({
            name,
            size: parseFloat(size),
            lineHeight: parseFloat(lh),
            letterSpacing: parseFloat(ls.replace("−", "-")),
            weight,
            family,
          });
        }
      }
      // Button sizes.
      if (head[0] === "size" && head.includes("height") && /buttons/i.test(sec.path)) {
        for (const r of t.rows) {
          const [name, font, padding, height] = r.map(untick);
          const [py, px] = padding.split("×").map((p) => parseFloat(p));
          buttonSizes[name.toLowerCase()] = { height: parseFloat(height), paddingY: py, paddingX: px, fontSize: parseFloat(font) };
        }
      }
    }

    const body = sec.lines.join("\n");
    if (/^Easing$/i.test(sec.heading)) {
      const m = body.match(/cubic-bezier\([^)]*\)/);
      if (m) easing = m[0];
    }
    if (/Elevation/.test(top) || /Shadows/.test(sec.heading)) {
      const m = body.match(/Button glow recipe[\s\S]*?box-shadow:\s*([\s\S]*?);/);
      if (m) buttonGlow = m[1].replace(/\s+/g, " ").trim();
    }
    if (/^Sunrise Wash$/i.test(sec.heading)) {
      const m = body.match(/linear-gradient\(([\s\S]*?)\);/);
      if (m) motifs.sunriseGradient = "linear-gradient(" + m[1].replace(/\s+/g, " ").trim() + ")";
    }
    if (/^Blueprint Grid$/i.test(sec.heading)) {
      const m = body.match(/at (\d+)px intervals/);
      if (m) motifs.blueprintGridSize = parseInt(m[1], 10);
      const o = body.match(/never above (\d+)%/);
      if (o) motifs.blueprintGridMaxOpacity = parseInt(o[1], 10);
    }
  }

  // Every `--token` DESIGN.md names, even without a value (e.g. `--danger-soft` in the Semantic table).
  const mentioned = new Set([...md.matchAll(/`(--[\w-]+)/g)].map((m) => m[1]));

  return { tokens, mentioned, typeScale, buttonSizes, easing, buttonGlow, motifs, sectionAnchors };
}
