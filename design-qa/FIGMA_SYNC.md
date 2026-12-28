# Refreshing the Figma snapshot

`design-qa/standards/figma-snapshot.json` is a committed copy of the Krowe Design System
Figma file. The checks read the snapshot, never Figma itself, so they run offline and in CI
with no Figma token. Refresh it when the Figma file changes, or when you point the checks at a new file.

The snapshot only feeds the parity report (`npm run design:parity`). It never fails a build:
DESIGN.md is what the lint enforces.

## 1. Point at the file

Edit `design-qa/config.mjs` → `figma.fileKey`, `figma.fileUrl`, and the `figma.nodes`
page IDs (from each page's `?node-id=` in the URL; `361-809` → `361:809`).

The Figma account the MCP is signed in as needs at least view access to the file. If
the MCP reports "could not access the requested file", share the file with that account or
duplicate it into a team the account belongs to.

## 2. Pull the data (Figma MCP, read-only)

Ask Claude Code something like:

> Refresh design-qa/standards/figma-snapshot.json from the Figma file in design-qa/config.mjs,
> following design-qa/FIGMA_SYNC.md.

The refresh runs these read-only `use_figma` scripts, one call each. None of them writes to
the file.

**Variables, kept per collection.** Don't use `get_variable_defs` for this: it flattens
names across collections, so Spacing `SM` (4) and Radius `SM` (6) collide.

```js
const collections = await figma.variables.getLocalVariableCollectionsAsync();
const hex = (c) => { const h = (x) => Math.round(x*255).toString(16).padStart(2,'0'); return '#'+h(c.r)+h(c.g)+h(c.b)+(c.a!==undefined&&c.a<1?h(c.a):''); };
const out = {};
for (const c of collections) {
  const modeId = c.modes[0].modeId; const rows = [];
  for (const id of c.variableIds) {
    const v = await figma.variables.getVariableByIdAsync(id);
    let val = v.valuesByMode[modeId];
    if (val && typeof val === 'object' && val.type === 'VARIABLE_ALIAS') val = { alias: (await figma.variables.getVariableByIdAsync(val.id))?.name };
    else if (v.resolvedType === 'COLOR') val = hex(val);
    rows.push([v.name, val]);
  }
  out[c.name] = rows;
}
return out;
```

**Text and effect styles.** Figma stores `letterSpacing` as a **percent of font size**. The
snapshot keeps it as `letterSpacingPct`, and parity converts it to px.

```js
const ts = await figma.getLocalTextStylesAsync();
const es = await figma.getLocalEffectStylesAsync();
return {
  text: ts.map(s => ({ name: s.name, family: s.fontName.family, style: s.fontName.style, size: s.fontSize, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing })),
  effects: es.map(s => ({ name: s.name, effects: s.effects.map(e => ({ color: e.color, x: e.offset?.x, y: e.offset?.y, blur: e.radius, spread: e.spread })) })),
};
```

**Durations.** These come from the text cards on the Animations page (`nodes.animations`).
Switch to the node's page first. **Button specs** come from the instances on the Buttons page
(`nodes.buttons`): height, padding, fills, radius and text per variant and size. **Color
System 2.0** comes from the `Row / --color-*` frames on `nodes.color2`, as name + hex.

## 3. Write the snapshot

Keep the existing JSON shape: `meta`, `variables`, `textStyles`, `effectStyles`, `motion`, `motifs`,
`components.button`, `color2`. Set `meta.syncedAt` to today's date.

If Figma renames a variable, update `design-qa/standards/figma-map.mjs`. An unmapped
variable shows up as "Figma-only" in the parity report. It is never silently matched to
the wrong token.

## 4. Review

```bash
npm run design:parity   # console summary + design-qa/out/parity.md
npm test                # parser + rule tests
```
