# Krowe Design System

> Single source of truth for tokens, components, patterns, and guidance. All values derive from `app/globals.css`.

---

## Table of Contents

1. [Tokens](#tokens)
   - [Colors](#colors)
   - [Typography](#typography)
   - [Animation](#animation)
   - [Space & Elevation](#space--elevation)
   - [Motifs](#motifs)
2. [UI](#ui)
   - [Buttons](#buttons)
   - [Cards](#cards)
   - [Components](#components)
3. [Patterns](#patterns)
4. [Guidance](#guidance)
   - [Voice & Tone](#voice--tone)
   - [Accessibility](#accessibility)
   - [Corner Radius & Padding](#corner-radius--padding)
   - [Automated Design Checks](#automated-design-checks)

---

## Tokens

### Colors

#### Primary Palette

| Token | Hex | OKLCH | Usage |
|---|---|---|---|
| `--primary` | `#f97316` | `oklch(70% 0.17 40)` | CTAs, active states, links |
| `--primary-hover` | `#ea580c` | `oklch(63% 0.18 40)` | Hover state for primary |
| `--primary-soft` | `#ffedd5` | `oklch(95% 0.05 60)` | Tinted backgrounds, chips |
| `--primary-accent` | `#ff6a4d` | `oklch(72% 0.19 27)` | Gradient accent, EmberGlyph fill |

#### Neutral Palette

| Token | Hex | Usage |
|---|---|---|
| `--background` | `#fdfbfa` | Page canvas |
| `--surface-subtle` | `#fbf8f5` | Card / panel backgrounds |
| `--surface-sunken` | `#f7f3ef` | Recessed fills — meter tracks, glyph medallions |
| `--foreground` | `#1a1512` | Body text, icons |
| `--muted-foreground` | `#68625e` | Secondary text, placeholders |
| `--faint-foreground` | `#908b87` | Hints, counters, empty-state copy |
| `--border` | `#e7e4e1` | Dividers, input borders |
| `--border-strong` | `#d4d0cd` | Hover borders, dashed affordances |
| `--border-soft` | `#ebeae9` | Neutral chip fills that sit on white |
| `--border-focus` | `#7f7974` | Keyboard focus on a typed-into surface — the only non-orange focus colour. 4.29:1 on white |

#### Semantic Palette

The soft variant is a 12% wash of its base over white. `--success` additionally
carries a brighter mint pair for success states that must hold their own against
white rather than whisper — a Verified pill, a recommendation panel.

| Token | Hex | Soft Variant | Usage |
|---|---|---|---|
| `--success` | `#15803d` | `--success-soft` | Confirmations |
| `--warning` | `#b45309` | `--warning-soft` | Caution states |
| `--danger` | `#b91c1c` | `--danger-soft` | Errors, destructive actions |
| `--info` | `#1269a8` | `--info-soft: #f0f9ff` | Neutral-positive states — a chosen tag, an advisory note |
| — | — | `--success-tint: #d0fae5` | Verified pills, recommendation chips |
| — | — | `--success-surface: #f5fbf6` | Recommendation panel fill |

`--info` is not `--builder-text`. The builder/operator accents identify *who is
looking*; `--info` describes *what a thing is*. Never substitute one for the other.

#### Extras

| Token | Value | Usage |
|---|---|---|
| `--callout-bg` | `#fef5ed` | Informational callout fill |
| `--callout-border` | `#edcfb9` | Informational callout stroke |
| `--gradient-primary` | `linear-gradient(135deg, #f97316 0%, #ff6a4d 100%)` | Hero accents, EmberGlyph backgrounds |

---

### Typography

**Typefaces**

| Role | Family | Notes |
|---|---|---|
| Display / Editorial | Instrument Serif | Italic weight for hero headlines |
| UI / Body | Geist | 400 Regular + 600 SemiBold |
| Code / Mono | Geist Mono | Data, timestamps, IDs |

**Scale**

| Name | Size | Line Height | Letter Spacing | Weight | Family |
|---|---|---|---|---|---|
| Display XL | 80px | 1.10 | −3px | 400 Italic | Instrument Serif |
| Display L | 56px | 1.15 | −1.12px | 400 Italic | Instrument Serif |
| Display M | 36px | 1.25 | −0.54px | 400 Italic | Instrument Serif |
| H1 | 30px | 1.30 | −0.3px | 600 | Geist |
| H2 | 24px | 1.35 | −0.2px | 600 | Geist |
| H3 | 20px | 1.40 | −0.1px | 600 | Geist |
| H4 | 16px | 1.45 | 0px | 600 | Geist |
| H5 | 14px | 1.50 | 0.1px | 600 | Geist |
| Body L | 18px | 1.65 | 0px | 400 | Geist |
| Body M | 16px | 1.65 | 0px | 400 | Geist |
| Body S | 14px | 1.65 | 0.1px | 400 | Geist |
| Caption | 12px | 1.50 | 0.2px | 400 | Geist |
| Caption Strong | 12px | 1.50 | 0.2px | 600 | Geist |
| Mono | 12px | 1.60 | 0px | 400 | Geist Mono |

---

### Animation

#### Duration Tokens

| Token | Value | Usage |
|---|---|---|
| `--duration-fast` | `100ms` | Micro-interactions (checkbox, toggle) |
| `--duration-normal` | `200ms` | Hover transitions, tooltips |
| `--duration-slow` | `350ms` | Panel slides, dropdowns |
| `--duration-slower` | `500ms` | Page-level entrances |
| `--duration-slowest` | `850ms` | Hero sequences |

#### Easing

Single system easing: `cubic-bezier(0.16, 1, 0.3, 1)`

This spring-like curve decelerates quickly after an initial burst — use it for every transition. Never use `ease-in-out` or `linear` for UI motion.

#### Entrance Patterns

**Headline clip (Display + H1 on marketing pages)**
```css
@keyframes clip-in {
  from { clip-path: inset(0 100% 0 0); }
  to   { clip-path: inset(0 0% 0 0); }
}
```
Duration: `--duration-slowest`. Trigger: page load or section scroll-into-view.

**Staggered question list (onboarding)**
Each question card fades up `(translateY 16px → 0, opacity 0 → 1)`.
Stagger offset: `80ms` per item. Duration per item: `--duration-slower`.

**Supporting line fade**
Subtitle text beneath a hero headline fades in at `--duration-slower` with a `200ms` delay after the headline clip completes.

**Side panel / sheet (task detail, drawers)**
The panel slides in from its edge `(translate 100% → 0, opacity 0 → 1)` at `--duration-normal`, over a backdrop that fades in across the same beat; the direction comes from `data-side` via `--sheet-from-x` / `--sheet-from-y`.

Leaving is a dissolve, not a reversal: the panel fades out while drifting only `16%` back toward its edge, and the backdrop fades on the same clock so the dim never clears out from under it. Same `--duration-normal` — the easing front-loads the change, so an exit already reads faster than an entrance of equal length; shortening it to `--duration-fast` spends the fade inside ~70ms and reads as a blink. A full slide-out is wrong here: once opacity has carried the panel away, the remaining travel is just a yank across the screen.

Trigger: opening the panel (e.g. clicking a task card). The panel keeps its content until the exit finishes; never slide an emptied shell off screen.

**Sidebar rail entrance (app shell)**
The rail slides in from the left edge `(translateX -100% → 0, opacity 0 → 1)` at `--duration-slow`; brand, section cap, nav links, and footer items then fade up behind it (`fade-up-in`) at `--duration-normal` with a `40ms` stagger starting at `120ms`. Desktop only — below `768px` the same translate is the off-canvas drawer's resting position, so the entrance is suppressed to avoid flashing the menu open. Trigger: page load (the rail lives in the layout, so client-side navigation doesn't replay it).

**Global rule:** Animate `transform` and `opacity` for anything that moves or reveals. Never animate `width`, `height`, or `margin` — they force layout on every frame; use pseudo-element overlays or CSS variable transitions instead.

`color` and `border-color` **may** ease, on hover and focus only, and only on the element already under the pointer — a link tinting to `--primary`, a button's border warming, a tab label lifting to full contrast. They compose, not lay out, so they cost nothing per frame, and a swatch that snaps while everything around it eases reads as a bug. Everything else about a colour change is still off-limits: never ease a colour to signal state (loading, error, success), and never ease `background-color` across a large surface.

---

### Space & Elevation

#### Spacing Scale (4pt grid)

| Token | Value |
|---|---|
| `--space-xs` | `2px` |
| `--space-sm` | `4px` |
| `--space-md` | `8px` |
| `--space-lg` | `12px` |
| `--space-xl` | `16px` |
| `--space-2xl` | `24px` |
| `--space-3xl` | `32px` |
| `--space-4xl` | `48px` |
| `--space-5xl` | `64px` |
| `--space-6xl` | `96px` |

#### Shell Dimensions

| Token | Value | Usage |
|---|---|---|
| `--sidebar-width` | `260px` | Sidebar rail width. `216px` at ≤860px, `64px` when the rail is collapsed (set on `.krowe-app` via `:has()`, so the topbar can read it too). |
| `--topbar-height` | `60px` | Topbar height. The topbar is sticky, so this is also the offset a scrolled-to anchor must clear — use it for `scroll-margin-top`, never a literal. |

The rail and the topbar are the shell's two pinned surfaces: both stick to the
window (the page itself is the scroll container), and the topbar sits at `z-30`
— above a page's own sticky bits, below sheets, dialogs and menus. A page gets
one pinned header, and the topbar is it; don't add a second sticky bar beneath
it.

The topbar renders inside the content column, to the right of the rail — so
centering something in the topbar makes it read right of the window's true
centerline. To center against the whole window, give the topbar's right-hand
slot a flex-basis of `var(--sidebar-width)`; the extra basis shifts the centered
item left by half a rail. Prefer this over a transform offset, so the item
reflows instead of sliding under the rail when space runs short. The global
search pill is the reference case.

#### Border Radius

| Token | Value | Usage |
|---|---|---|
| `--radius-sm` | `6px` | Tags, badges, tooltips |
| `--radius-md` | `10px` | Inputs, small cards |
| `--radius-lg` | `16px` | Cards, panels |
| `--radius-xl` | `24px` | Modals, large surfaces |
| `--radius-full` | `9999px` | Pills, avatars, buttons |

#### Elevation (Shadows)

All shadows carry 8% orange warmth (`rgba(249, 115, 22, 0.08)`) baked in.

| Token | Value |
|---|---|
| `--shadow-1` | `0 1px 2px rgba(249,115,22,0.04), 0 1px 4px rgba(0,0,0,0.06)` |
| `--shadow-2` | `0 2px 8px rgba(249,115,22,0.06), 0 4px 16px rgba(0,0,0,0.08)` |
| `--shadow-3` | `0 4px 16px rgba(249,115,22,0.08), 0 8px 32px rgba(0,0,0,0.10)` |
| `--shadow-4` | `0 8px 32px rgba(249,115,22,0.10), 0 16px 64px rgba(0,0,0,0.12)` |

**Button glow recipe (primary button active/hover)**
```css
box-shadow:
  0 0 0 4px rgba(249, 115, 22, 0.10),
  0 2px 8px rgba(249, 115, 22, 0.20);
```

---

### Motifs

Three decorative elements give Krowe its visual identity. Use each in its designated context — never mix all three on a single screen.

#### Ember Glyph

```jsx
<EmberGlyph size={24} />  // sizes: 12 | 16 | 24 | 48
```

- **Fill:** `--primary-accent` (`#ff6a4d`) or white when on dark/orange backgrounds
- **Opacity:** 100% when used as a standalone accent; 20–40% when tiled or layered
- **Do:** Place in hero sections as a single large glyph (48px), or use 12px variants in UI chips and badges
- **Don't:** Animate the glyph itself — surrounding elements may animate, but the glyph stays static
- **Don't:** Use more than one size on a single component; pick one and be consistent

#### Blueprint Grid

```css
background-image: var(--blueprint-grid);
/* --blueprint-grid = repeating-linear-gradient lines at 20px intervals */
```

- **Opacity:** 20–30% over page backgrounds; never above 40%
- **Do:** Use as a full-bleed section background on auth, onboarding, and dashboard containers
- **Do:** Pair with a white or `--surface-subtle` card layered on top for contrast
- **Don't:** Show the grid beneath dark-background sections — it vanishes and adds noise
- **Don't:** Use the grid inside cards; it belongs to the page layer, not the component layer

#### Sunrise Wash

5-stop gradient applied as a full-bleed section fill or as a `::before` pseudo-element:

```css
background: linear-gradient(
  180deg,
  #fff9f5 0%,
  #ffedd5 25%,
  #fed7aa 50%,
  #fdba74 75%,
  #fdfbfa 100%
);
```

- **Do:** Use on marketing hero sections and empty-state backgrounds to add warmth
- **Do:** Fade the wash out with a white overlay at the bottom so it transitions cleanly into the page background
- **Don't:** Use Sunrise Wash and Blueprint Grid on the same section — pick one
- **Don't:** Apply the wash to small surfaces (cards, inputs) — it reads as a mistake at small scale

---

## UI

### Buttons

#### Variants

| Variant | Background | Text | Border | Usage |
|---|---|---|---|---|
| Primary | `--primary` | White | None | Single primary action per view |
| Secondary | `--surface-subtle` | `--foreground` | `--border` | Secondary actions alongside primary |
| Ghost | Transparent | `--primary` | None | Tertiary actions, icon-only buttons |
| Destructive | `--danger` | White | None | Irreversible actions (delete, revoke) |

Use primary buttons for main actions such as submitting - no more than 2 in one screen.
Use secondary buttons for smaller actions that don't need to bring too much attention to themselves, such as saving a draft.
Use ghost buttons for tertiary actions that don't need icons.
Use destructive buttons sparingly when there is an option to delete something significant.

#### Sizes

| Size | Font | Padding (V × H) | Height |
|---|---|---|---|
| Small | 14px / 600 | 6px × 16px | 32px |
| Medium | 16px / 600 | 8px × 20px | 40px |
| Large | 20px / 600 | 10px × 24px | 48px |

#### Shape

All buttons use `--radius-full` (pill). Never use a rectangular button.

#### Focus Ring

Two treatments, split by how the control is operated. **Which one applies is not
a judgment call** — pick by the verb, not by how the control looks.

**Click / pick / toggle it** — buttons, links, `<select>`, checkbox, radio:

```css
outline: none;
box-shadow: 0 0 0 4px rgba(249, 115, 22, 0.10);
border: 1px solid var(--primary);
```

**Type into it** — `<input>` (text-ish), `<textarea>`, composers, search fields:

```css
outline: none;
border-color: var(--border-focus);
box-shadow: none;               /* never a halo, never orange */
```

The orange halo is an *attention* signal. On a text surface it reads as an error
state on an idle field, so a typed-into control gets a quiet neutral border step
instead. `--border-focus` clears 3:1 against white (WCAG 1.4.11) so this is still
a real focus indicator — never remove it entirely, and never substitute a
different neutral. It is one token, used everywhere.

**Composed fields — the two-ring rule.** When a bordered shell wraps a
borderless control (comment composer, search pill, prefixed-link input group),
the shell carries `.krowe-field-shell`. The shell draws the one focus treatment;
the control inside draws nothing. Otherwise the shell's `:focus-within` and the
control's own `:focus-visible` stack into two concentric rings.

```jsx
<div className="krowe-field-shell krowe-cm-composer">
  <textarea />        {/* draws no focus treatment of its own */}
</div>
```

Do **not** hand-roll a `:focus-within` rule plus an inner zeroing rule in a
feature stylesheet — that reinvention is exactly what this class replaces. A
shell wrapping a *picker* keeps the halo instead and does not take this class.

This applies to Tailwind class strings too, not just `app/globals.css`. A
`focus:ring-2 focus:ring-[color-mix(…var(--primary)…)]` on an `<input>` is the
same violation written somewhere a CSS search won't find it — use
`focus:border-[var(--border-focus)]` and no ring.

Sanctioned exceptions, all narrow: a shell may keep a **mode** colour through
focus (the composer's amber `.flagged` border signals request-a-change, not
focus), may keep a **surface lift** (`background` change) on focus, and may keep
**resting elevation** by declaring `--field-shell-shadow` next to its own
`box-shadow`. None of the three may reintroduce a focus ring — no orange border,
no halo.

#### States

```
default → hover (darken 8%) → active (scale 0.97) → focus (ring) → disabled (40% opacity, no pointer)
```

Transition: `all var(--duration-normal) cubic-bezier(0.16, 1, 0.3, 1)`

---

### Cards

#### Selection Card

Used in onboarding question flows where the user picks from a grid of options.

| Property | Value |
|---|---|
| Size | 214 × 214 px |
| Radius | `--radius-lg` (16px) |
| Background | `--surface-subtle` |
| Border (default) | 1px `--border` |
| Shadow (default) | `--shadow-1` |
| Shadow (hover) | `--shadow-2` |
| Border (selected) | 2px `--primary` |
| Checkmark (selected) | 20px circle, `--primary` fill, top-right corner |
| Transition | `box-shadow`, `border-color` at `--duration-normal` |

Content layout: centered icon (48px) + label (Body M, `--foreground`) stacked vertically with `--space-lg` gap.
The variants are selected, unselected, and null.

#### Task Card ("Signal")

The build-board card. Dense by design — a column has to show many at once — so it
takes `--radius-md`, not the `--radius-lg` a roomy card gets. **This is the rule for
any list-dense card: `--radius-md` at or below ~44px of vertical padding, `--radius-lg`
above it.** A card at `--radius-lg` in a tight column reads as an over-rounded pill.

| Property | Value |
|---|---|
| Radius | `--radius-md` (10px) |
| Padding | 11px 12px |
| Background | `--card-bg` (white; `color-mix(--surface-subtle 70%, white)` on hover) |
| Border | 1px `--border` → `--border-strong` on hover |
| Shadow | none — the card lifts by border and fill, never by elevation |
| Gutter | `--card-gutter`, 24px (53px when the board offers multi-select) |

**Internal structure (top to bottom):**

1. Title row — state glyph (15px: dashed ring / solid ring / half disc / filled check),
   title, then pin + approval pill
2. Description — 2-line clamp, indented to `--card-gutter`
3. Callout blocks (changes requested, commit match) — full-bleed, they carry their own edge
4. Delivery chips — indented to the gutter
5. Meta line — priority bars · type chip · labels ……… date · submitter avatar

The meta line is **one line**. Hover actions are lifted out of flow and painted over the
line's slack with a `--card-bg` fade, so revealing them never reflows the card.

Status is carried by the state glyph, not by tinting the card: a done card mutes its
title so a full Done column stays quiet.

#### Verdict Card

Displayed on the report/results screen to communicate the AI's recommendation.

| Property | Value |
|---|---|
| Width | Full-width within container (max 720px) |
| Radius | `--radius-xl` (24px) |
| Background | White |
| Shadow | `--shadow-3` |
| Padding | `--space-4xl` (48px) |

Ensure that the user has actions to take upon seeing this card.

**Internal structure (top to bottom):**

1. Semantic badge — pill label in one of three states:
   - **Proceed** → `--success-soft` background, `--success` text
   - **Pivot** → `--warning-soft` background, `--warning` text
   - **Rethink** → `--danger-soft` background, `--danger` text
2. Verdict headline — Display L (56px) Instrument Serif Italic
3. Summary body — Body L (18px) Geist, `--muted-foreground`
4. Divider — 1px `--border`
5. Action buttons — Primary + Ghost pair, right-aligned

---

### Components

#### Form Inputs

Show green for acceptable input and red for inacceptable. Gray is default.

| Property | Value |
|---|---|
| Height | 40px (medium), 32px (small) |
| Radius | `--radius-md` (10px) |
| Border | 1px `--border` |
| Background | White |
| Padding | 0 `--space-xl` |
| Font | Body M (16px), `--foreground` |
| Placeholder | Body M, `--muted-foreground` |
| Focus border | `--border-focus` |
| Focus ring | None — a typed-into surface never gets a halo (see Focus Ring) |
| Error border | `--danger` |
| Error ring | 4px `rgba(185,28,28,0.10)` |

#### Checkbox

Opt-in/opt-out for a single choice inside a form. A real `<input type="checkbox">`
kept focusable but visually replaced by the box, wrapped in a `<label>` so the
text is part of the hit target. Implemented as `.wz-check` in `app/globals.css`.

| Property | Value |
|---|---|
| Box | 20×20px, `--radius-sm` (6px) |
| Border (unchecked) | 2px `--border` |
| Border (hover) | 2px `--primary` at 55% |
| Checked | `--primary` fill + border, white check glyph |
| Row height | 44px min (touch target) |
| Gap (box → text) | `--space-lg` (12px) |
| Label | Body S (14.5px), weight 500, `--foreground` |
| Hint (optional) | Caption (12.5px), `--muted-foreground`, below the label |
| Focus ring | 4px `rgba(249,115,22,0.10)` + `--primary` border, on the box via `:has(input:focus-visible)` |
| Transition | `background` + `border-color`, `--duration-fast`, `--ease-out-smooth` |

Never a bare checkbox with no `<label>`. When the choice changes what the primary
button does, restate it in the button ("Create client" vs "Create client & invite link").

#### Progress Stepper

Used in onboarding to show completion progress across question sets.

- Track: 4px height, `--border` color, `--radius-full`
- Fill: `--primary` color, animates width with `--duration-slow`
- Step dots: 8px circles; completed = `--primary` fill, active = white fill + `--primary` border, upcoming = `--border` fill
- Label (optional): Caption, `--muted-foreground`, centered below track

#### AI Interaction Panel

Two states: **empty** and **rewrite**.

**Empty state**
- Background: `--surface-subtle`
- Border: 1px dashed `--border`
- Radius: `--radius-lg`
- Content: EmberGlyph 24px (centered) + "Your analysis will appear here" (Body M, `--muted-foreground`)
- Padding: `--space-4xl`

**Rewrite state**
- Background: White
- Border: 1px `--border`
- Shadow: `--shadow-2`
- Header row: AI label (Caption Strong) + Rewrite button (Ghost, Small)
- Body: scrollable Body M text, max-height 320px
- Footer: copy/share action row (Ghost buttons)

#### Empty & Error Shells

Full-section states that replace primary content when data is absent or broken.

**Error shell**
- Background: `--danger-soft`
- Border: 1px `--danger` at 30% opacity
- Icon: 24px warning icon, `--danger`
- Heading: H3, `--danger`
- Body: Body M, `--muted-foreground`
- Action: Secondary button ("Try again")

**Warning shell**
- Background: `--warning-soft`
- Border: 1px `--warning` at 30% opacity
- Icon: 24px info icon, `--warning`
- Heading: H3, `--warning`
- Body: Body M, `--muted-foreground`
- Action: Secondary button

---

## Patterns

Each screen pattern names its motif, layout structure, and key component composition. Motifs are assigned per pattern — do not substitute.

### Marketing Landing

**Motif:** Sunrise Wash (hero section) + EmberGlyph 48px (hero accent)

**Layout:**
- Full-bleed hero with Sunrise Wash background, max-height 640px
- Headline: Display XL Instrument Serif Italic, centered
- Subhead: Body L `--muted-foreground`, centered, 480px max-width
- CTA pair: Primary (large) + Ghost (large), horizontally stacked with `--space-lg` gap
- Below the fold: content sections on `--background`, Blueprint Grid optional at 20% opacity

**Component composition:**
Nav → Hero (Sunrise Wash + EmberGlyph) → Feature grid (3-column) → Social proof row → CTA banner → Footer

---

### Auth Split

**Motif:** Blueprint Grid (left panel only)

**Layout:**
- 50/50 horizontal split on desktop; single column on mobile (form on top)
- Left panel: `--surface-subtle` + Blueprint Grid at 25% opacity, brand mark centered
- Right panel: White, vertically centered form (max-width 400px)
- Form: Email + Password inputs, Primary button (full-width), divider, OAuth options

**Component composition:**
Left (brand) panel → Right (form) panel → Input fields → Primary button → Error shell (inline, below submit)

---

### Onboarding

**Motif:** None (keep the screen clean; the question cards are the visual focus)

**Layout:**
- Single-column centered (max-width 640px)
- Progress Stepper pinned below the top nav
- One question per screen: Display M headline + supporting Body M subhead
- Answer grid: 2×2 or 2×3 Selection Cards with `--space-2xl` gap
- Navigation: "Back" (Ghost) + "Continue" (Primary) pair, bottom-right aligned

**Entrance animation:** Staggered question cards fade up (80ms stagger, `--duration-slower` per card).

**Component composition:**
Progress Stepper → Question headline → Selection Card grid → Navigation buttons

---

### Dashboard

**Motif:** Blueprint Grid (page background, 20% opacity)

**Layout:**
- Sidebar nav (240px fixed) + main content area
- Main: 12-column grid; stat cards span 3 cols, content panels span 6 or 12
- Stat cards: `--surface-subtle` bg, `--shadow-1`, H2 metric + Caption label
- AI Interaction Panel occupies a full-width slot in the content area

**Component composition:**
Sidebar → Top bar (breadcrumb + user avatar) → Stat card row → Content panels → AI Interaction Panel

---

### Report / Verdict

**Motif:** Sunrise Wash (full-bleed section behind the Verdict Card)

**Layout:**
- Single-column centered (max-width 720px)
- Sunrise Wash fills the viewport height for the verdict section
- Verdict Card floats centered over the wash with `--shadow-3`
- Below: expandable detail sections (accordion pattern) on `--background`

**Component composition:**
Verdict Card (Proceed/Pivot/Rethink badge + Display L headline + action buttons) → Detail accordion → Share / Export actions

---

### Ideas Browse

**Motif:** EmberGlyph 12px as a decorative bullet in list items

**Layout:**
- Two-column layout: filter sidebar (280px) + results grid
- Results: masonry or 3-column card grid
- Each idea card: `--radius-lg`, `--shadow-1`, image or gradient thumbnail + H4 title + Body S excerpt + tag row
- Filter sidebar: grouped checkboxes, range sliders, "Clear all" Ghost button at top

**Component composition:**
Filter sidebar → Sort bar → Idea card grid → Pagination or infinite scroll trigger → Empty shell (when no results)

---

## Guidance

### Voice & Tone

**Tone:** Confident, precise, never breathless. Krowe speaks like a trusted advisor — direct but warm. Avoid extreme enthusiasm ("Amazing!", "Super easy!") and corporate hedging ("leverage", "synergize") to come off warm and honest, like a senior friend.

**Cadence:** Short sentences in UI copy. Long-form content (reports, explanations) may use longer sentences, but each paragraph must have one clear point.

**Honesty:** When uncertain, say so directly using: (Maybe/worth/not yet)
- "This might be worth exploring..."
- "Worth considering..."
- "Not yet clear, but..."

**CTAs:** Lead with a verb, end with an outcome.
- Good: "Analyze my idea", "See your report", "Start building"
- Avoid: "Click here", "Submit", "Next"

**Errors:** State what happened, then what to try. (Provide a solution)
- Good: "We couldn't load your report. Check your connection and try again."
- Avoid: "An error occurred. Please try again later."

---

### Accessibility

#### Contrast
- Body text: WCAG AA minimum (4.5:1 ratio)
- Large text / UI components: WCAG AA large (3:1 ratio)
- Use `--foreground` (#1a1512) on `--background` (#fdfbfa): passes AA at all sizes
- Never place `--muted-foreground` text on `--surface-subtle` without checking contrast

#### Focus & Keyboard
Every interactive element carries a visible focus treatment — but which one depends on how the control is operated (full spec in Buttons → Focus Ring). Tab order should follow reading order; modals must trap focus until dismissed.
- Click / pick / toggle controls: 4px `rgba(249,115,22,0.10)` halo + 1px `--primary` border
- Typed-into controls (input, textarea, composers, search): 1px `--border-focus`, no halo, never orange
- Composed fields: the `.krowe-field-shell` wrapper owns the focus treatment; the control inside draws none — two stacked rings is a bug, not a style choice
- Tab order: follows DOM order; never use positive `tabindex` values
- Modals: trap focus within the modal while open; return focus to the trigger on close
- Icon-only buttons: always include `aria-label`
- Disclosure patterns: use `aria-expanded` + `aria-controls`

#### Touch Targets
- Minimum size: 44 × 44 px for all interactive elements
- Keep spacing between adjacent tappable items so they are easy to hit on phones
- If the visual element is smaller (e.g., a 16px icon button), expand the tap area via padding or `::after` pseudo-element

#### Motion
- Respect `prefers-reduced-motion`:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
  ```
- Only animate `transform` and `opacity` — these are GPU-composited and do not cause layout or paint
- Avoid other animations
- Never auto-play looping animations without a pause control

#### Content Structure
- Use semantic HTML landmarks (`<header>`, `<main>`, `<nav>`, `<aside>`, `<footer>`)
- Heading levels must be sequential — never skip from H1 to H3
- Images: meaningful images need `alt` text; decorative images use `alt=""`
- Form inputs: every input must have an associated `<label>` (not just a placeholder)

---

### Corner Radius & Padding

**Rule:** `inner-radius = outer-radius − padding`

When a card (outer element) uses `--radius-lg` (16px) with `--space-2xl` (24px) padding, the inner element should use a radius of at most `16 − 24 = negative` — meaning inner elements flush to or without radius. When padding is smaller than the outer radius, apply: `inner-radius = outer-radius − padding`.

**Example:**

```
Outer card:     radius-lg (16px),  padding 8px
└─ Inner image: radius = 16 − 8 = 8px  ✓

Outer card:     radius-lg (16px),  padding 4px
└─ Inner chip:  radius = 16 − 4 = 12px ✓

Outer modal:    radius-xl (24px),  padding 24px
└─ Inner input: radius-md (10px)   ✓ (padding ≥ outer radius, use standard component radius)
```

When outer padding equals or exceeds the outer radius, inner elements may use their own standard radii freely. (all its branches too)

---

### Automated Design Checks

Most of this document is checked automatically by `design-qa/`. Run it before finishing any UI work:

```bash
npm run design:check            # fails on NEW violations only (existing debt is baselined)
npm run design:check -- --changed   # only files changed vs main, plus uncommitted ones
npm run design:parity           # DESIGN.md ↔ app/globals.css ↔ Figma drift report (never fails)
npm run design:report           # full markdown report → design-qa/out/report.md
```

**How it judges.** This document wins. Code is linted against the values written here. Where
`app/globals.css` or the Figma file disagree with this document, `design:parity` lists the
disagreement for a human to decide, and names which source is the outlier. The Color System 2.0
proposal in Figma is reported (as migration readiness), never enforced.

**Ratchet.** `design-qa/baseline.json` records the debt that existed when a rule was introduced.
A check fails only when a count for a file goes up. After fixing violations, run
`npm run design:baseline` to lock in the improvement. Never run it to absorb new violations.

| Rule | Checks | Section |
|---|---|---|
| `color/off-palette` | hex/rgb/oklch literals and Tailwind default-palette classes (`text-neutral-500`) outside the palette | Colors |
| `color/use-token` | a literal that equals a token's value | Colors |
| `radius/use-token` | numeric radii, `rounded-[…]`, Tailwind-only radii (`rounded`, `rounded-2xl`) | Border Radius |
| `space/use-token` | px padding/margin/gap literals, on or off the 4pt scale | Spacing Scale |
| `shadow/use-token` | literal elevation shadows and Tailwind `shadow-sm/md/…` | Elevation |
| `motion/easing` | any easing but the system curve, including Tailwind `transition-*` without it | Easing |
| `motion/property` | transitions/keyframes on width, height, margin, top/left… | Animation |
| `motion/reduced-motion` | a stylesheet that animates without a `prefers-reduced-motion` block | Accessibility → Motion |
| `focus/typed-input` | rings, halos or orange focus on inputs, textareas, composers, search | Focus Ring |
| `focus/hand-rolled-shell` | `:focus-within` shell plus an inner zeroing rule instead of `.krowe-field-shell` | Focus Ring |
| `button/pill` | buttons that aren't `--radius-full` (a raw `<button>` at card radius counts as a clickable card) | Shape |
| `button/variants` | variants outside Primary / Secondary / Ghost / Destructive | Variants |
| `button/size` | button heights outside 32 / 40 / 48px | Sizes |
| `type/font-family` | font families written out instead of the font tokens | Typography |
| `token/unknown` | `var()` references to custom properties defined nowhere | — |
| `a11y/icon-button-label` | icon-only buttons without `aria-label` | Focus & Keyboard |
| `a11y/positive-tabindex` | `tabIndex` greater than 0 | Focus & Keyboard |
| `copy/cta` | buttons labelled "Submit", "Click here", "Next" | Voice & Tone |

**Exceptions.** Put a comment on the line above (or the same line), and give a reason:

```css
/* design-qa-ignore color/off-palette: GitHub's brand green, not a Krowe surface */
```
```tsx
// design-qa-ignore copy/cta: step label inside the stepper, not the action button
```

An ignore without a reason is itself a violation (`meta/ignore-reason`).

**Figma.** The Krowe Design System file is snapshotted into
`design-qa/standards/figma-snapshot.json`. To refresh it, or to point at a new file, follow
`design-qa/FIGMA_SYNC.md`.
