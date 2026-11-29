# Frontend Styles and Theming

This document describes the stylesheets, theme tokens and the rules that decide where styling lives.

## Table of Contents

- [Overview](#overview)
- [Files](#files)
- [Theme and tokens](#theme-and-tokens)
- [The shell](#the-shell)
- [Accessibility and layout rules](#accessibility-and-layout-rules)
- [Core Logic / Flow](#core-logic--flow)
- [Dependencies](#dependencies)

## Overview

Styling has five layers:

1. **Theme tables.** `styles/themes/retro80/theme.css` and `styles/themes/retro70/theme.css` each declare one era's palette. `retro80` also carries `:root`, so the default palette works before `data-theme` is set. Both tables declare the same names in the same order.
2. **Theme base.** `styles/theme-base.css` imports the two tables in order. The order decides the default because both selectors have the same specificity.
3. **Application CSS.** `styles/app.css` paints the `html, body` shell from `--shell-image`, sets the focus and selection baseline, defines scroll and page-fit helpers, and holds the few rules that need a stylesheet.
4. **Tailwind and home layout.** `index.css` imports Tailwind, sets base element styles and holds the Home page layout rules.
5. **Shared utilities.** `styles/tw.ts` holds long Tailwind class strings used by more than one component.

Theme switching is CSS-only for colour. No component checks which theme is active when it picks a colour. `theme.ts` holds data only: `COL`, `SEAT_COLORS`, `BOARD_QUADRANTS`, `COLOR_KEYS`, `BOT_POOL` and `STATUS_STYLE`. The theme registry selects the piece set, hero scene, dice era and shell flavour.

Fonts are self-hosted. `scripts/vendor-fonts.mjs` downloads the Atkinson Hyperlegible Next and Mono WOFF2 files into `public/fonts/` and writes the `@font-face` rules in `styles/fonts.css`. `main.tsx` imports that file first, so every heading, display and mono token resolves to a bundled face.

## Files

| File | Role |
| --- | --- |
| [`src/styles/fonts.css`](../../frontend/src/styles/fonts.css) | Generated `@font-face` rules for the self-hosted font families |
| [`src/styles/themes/index.ts`](../../frontend/src/styles/themes/index.ts) | Theme registry: `THEMES`, `THEME_BY_ID`, `DEFAULT_THEME` and `HERO_SCENES` |
| [`src/styles/themes/types.ts`](../../frontend/src/styles/themes/types.ts) | `ThemeType` and `ThemeDefinition` |
| [`src/styles/themes/retro80/index.ts`](../../frontend/src/styles/themes/retro80/index.ts) | The 80s theme row |
| [`src/styles/themes/retro70/index.ts`](../../frontend/src/styles/themes/retro70/index.ts) | The 70s theme row |
| [`src/styles/themes/retro80/theme.css`](../../frontend/src/styles/themes/retro80/theme.css) | The default token table on `:root, [data-theme='retro80']` |
| [`src/styles/themes/retro70/theme.css`](../../frontend/src/styles/themes/retro70/theme.css) | The 70s token table on `[data-theme='retro70']` |
| [`src/styles/themes/retro70/pieces/index.ts`](../../frontend/src/styles/themes/retro70/pieces/index.ts) | The 70s piece set and `RETRO_70_PIECES` |
| [`src/styles/themes/retro80/pieces/index.ts`](../../frontend/src/styles/themes/retro80/pieces/index.ts) | The 80s piece set and `RETRO_80_PIECES` |
| [`src/game/pieceTypes.ts`](../../frontend/src/game/pieceTypes.ts) | Shared piece vocabulary and `PieceSetDefinition` |
| [`src/game/piecePaint.ts`](../../frontend/src/game/piecePaint.ts) | Palette ladder and gradient boxes |
| [`src/game/pieceGeometry.ts`](../../frontend/src/game/pieceGeometry.ts) | `CREW_TURN`, `poseTurn` and `cutAtNeck` |
| [`src/styles/theme-base.css`](../../frontend/src/styles/theme-base.css) | Imports the two theme tables in order |
| [`src/styles/app.css`](../../frontend/src/styles/app.css) | Shell, focus, selection, scroll, page-fit and keyframe rules |
| [`src/index.css`](../../frontend/src/index.css) | Tailwind import, base elements and Home layout rules |
| [`src/styles/tw.ts`](../../frontend/src/styles/tw.ts) | Shared Tailwind class constants |
| [`src/theme.ts`](../../frontend/src/theme.ts) | Theme data and the `PresenceStatus` type |
| [`src/store/store.tsx`](../../frontend/src/store/store.tsx) | Owns `theme`, persists `retro_theme` and sets `data-theme` |
| [`frontend/scripts/vendor-fonts.mjs`](../../frontend/scripts/vendor-fonts.mjs) | Vendors the font files and regenerates `styles/fonts.css` |

## Theme and tokens

Two themes ship: **Retrowave '80** on `:root, [data-theme='retro80']` and **Retro 70's** on `[data-theme='retro70']`. The store writes `data-theme` onto `<html>` and `<body>` on boot and on every switch, writes `THEME_BY_ID[theme].themeColor` into the `theme-color` meta tag, and stores the choice as `retro_theme`. An unknown value falls back to `DEFAULT_THEME`, which is `retro80`.

The token set includes:

```css
--bg-primary, --bg-secondary, --bg-card
--accent-cyan, --accent-pink, --accent-yellow, --accent-purple
--text-main, --text-muted, --text-soft
--border-color, --box-shadow, --card-border-style
--font-heading, --font-display, --font-mono
--crt-scanline-opacity, --crt-flicker-opacity
--window-header-bg, --window-header-text
--state-on, --state-on-ink, --state-off
--dice-face, --dice-face-shade, --dice-edge, --dice-hi, --dice-pip, --dice-pip-shade, --dice-pip-alt, --dice-shadow
--accent-*-rgb, --state-on-rgb, --state-off-rgb, --ink-rgb, --shade-rgb, --bg-primary-rgb
```

The `-rgb` values hold `r g b` channels and are read as `rgb(var(--x-rgb) / a)`. Components reference the token, not a literal.

**The die's eight tokens.** `--dice-face` and `--dice-face-shade` are the cube body stops, `--dice-edge` is its border, `--dice-hi` is the highlight, `--dice-pip` and `--dice-pip-shade` are the two pip stops, `--dice-pip-alt` is the second pip colour on faces 4 and 6, and `--dice-shadow` is the drop shadow. `components/diceParts70.ts` and `diceParts80.ts` name a slot rather than a colour, and `Die.tsx` maps the slots to these tokens.

**The state pair.** `--state-on` and `--state-off` report condition: on/off, joined/muted, valid/refused, met/missed, in/out. They are not seat or mode colours. `--state-on-ink` is the text on a lit pill. `--accent-yellow` is the caution colour for a warning, a caution or an in-progress row; it is not a third state token.

**The navy grounds.** `--bg-void-rgb`, `--bg-panel-rgb`, `--bg-raise-rgb` and `--bg-card-rgb` form the surface ramp behind the chrome. The 70s values keep their own lightness steps because a cold navy reads purple over walnut.

## The shell

`app.css` paints `html, body` from `--shell-image` with `background-size: cover`, centred, no-repeat and fixed. Each theme table supplies its own plate. No route paints a full-viewport opaque background, because that would hide the one layer the eras differ in.

`--shell-image` must stay a valid background. The dim gradient comes first, since the first layer paints on top. `to bottom` is two words; `to_bottom` is the Tailwind class spelling and is invalid CSS here.

## Accessibility and layout rules

`app.css` is unlayered, so its global block beats every Tailwind utility:

- `:root { color-scheme: dark; }` keeps native controls and scrollbars dark.
- `:focus-visible` draws a 2 px `--accent-cyan` ring with a 2 px offset.
- `:focus:not(:focus-visible)` removes the ring for a pointer press.
- `::selection` uses the pink accent at 35 percent over `--text-main`.

An inline `outline: 'none'` would still win, so it is limited to two programmatic dialog shells (`LobbyChat`'s portaled card and `ChatCard`) whose focus moves to a visible child.

The five decorative keyframes (`arcade-start-pulse`, `printVendingTicketJitter`, `cyberModalFullGlitch`, `cyberBtnGlitch`, `cyberModalFlicker`) use Tailwind's `motion-safe:` variant. The clash card's text carries every fact the animation shows, and `captureFx` is the room's animation gate.

`.scroll-surface` adds a stable scrollbar gutter, contained overscroll and a thin Firefox bar. `.page-fit-shell` and `.page-fit-column` make the Profile, Friends, Leaderboard and Rooms panels a `100dvh` flex column with one scrolling child inside a `min-width: 1024px` block. `.game-fit` starts at 1280 px and repeats from 1024 px in landscape, matching the game's three-column grid. `Game.tsx` owns the board's measured cap and the 480 px floor; the stylesheet owns the shell.

## Core Logic / Flow

```mermaid
sequenceDiagram
    participant Store as store/store.tsx
    participant HTML as html data-theme
    participant CSS as styles/themes/*/theme.css
    Store->>Store: read retro_theme (default retro80)
    Store->>HTML: set data-theme on html and body
    HTML->>CSS: the matching table supplies every token
```

1. The store reads `retro_theme` and sets `data-theme` on `document.documentElement` and `document.body`.
2. `retro80/theme.css` declares the tokens on `:root, [data-theme='retro80']`, so the values resolve with or without the attribute.
3. `retro70/theme.css` declares the same names in the same order under `[data-theme='retro70']`.
4. Components and `tw.ts` constants reference tokens or plain Tailwind utilities.

## Dependencies

| Dependency | Purpose |
| --- | --- |
| [`store/store.tsx`](../../frontend/src/store/store.tsx) | `theme` and `setTheme`, persistence and the `data-theme` attributes |
| [`styles/tw.ts`](../../frontend/src/styles/tw.ts) | Shared utility class strings that consume the tokens |
| Tailwind CSS | Imported by `index.css` through `@import 'tailwindcss'` |
| Atkinson Hyperlegible Next and Mono | Self-hosted font families declared in `styles/fonts.css` |
