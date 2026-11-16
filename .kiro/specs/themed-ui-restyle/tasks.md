# Implementation Plan: Themed UI Restyle

Order: shared tokens and type first, then component skins, then sticker plates, then backdrop and banner, then the accessibility pass. After each step the app builds and plays in both themes. Pure modules are tested with Vitest (node env); visuals are checked by running the game with the checklist in design.md section 8. Do not edit `src/core/`.

Prerequisite: theme-foundation is complete (variables, `themeStore`, `ThemeToggle`, species names).

- [x] 1. Type, tokens and ornament scaffolding
  - [x] 1.1 Install the pinned display font package (exact version), import it in `main.tsx`, set `--font-display` and `--font-body`; confirm the fallback has no layout jump on the header
    - _Requirements: 1.1-1.3_
  - [x] 1.2 Add shared shape tokens (radius, border width, shadow geometry) and the "Theme ornaments" section skeleton in `src/index.css` with `[data-theme]` selectors
    - _Requirements: 1.5, 2.2_
  - [x] 1.3 Add `uiContrastPairs.ts` and `uiContrast.test.ts` for component-level pairs in both themes; tune palette values in the foundation palettes if needed
    - _Requirements: 6.1, 7.3_

- [x] 2. Component skins (behavior unchanged)
  - [x] 2.1 Header, territory bar, lock chip, level button, round progress, theme toggle spacing
    - _Requirements: 2.1, 2.5_
  - [x] 2.2 Belt and slots: next marker, selected/lifted, searching, empty, with non-color cues
    - _Requirements: 2.4_
  - [x] 2.3 Toybox cards, long-press info bubble, nudge bubble, notice
    - _Requirements: 2.1, 2.5, 5.3_
  - [x] 2.4 Slot popover, D-pad, drag ghost and trash zone
    - _Requirements: 2.1, 2.5_
  - [x] 2.5 Controls and the primary Play button (themed ornament, most prominent control), levels sheet, undo toast, sandbox panel
    - _Requirements: 2.3, 5.3_
  - [x] 2.6 Check: `npm run build`, `npm run lint`, `npm test`; the foundation style contract test still passes (no raw hex)
    - _Requirements: 2.6, 7.2_
  - [x] 2.7 Read `src/core/presets.ts` (preset id type and text), then create `src/ui/levelCopy.ts` with `levelCopy.test.ts` (design section 10, text approved in decision D14) and switch every display use of level/opponent names and descriptions (LevelButton, LevelsSheet, Dock hints, SandboxPanel, WinnerBanner, aria-labels) to `levelName` / `levelDescription`; update tests that assert the old names. Sticker text is NOT touched
    - _Requirements: 8.1-8.6_

- [x] 3. Sticker glyphs (emoji stay, decision D13; the plate idea was dropped, D20)
  - [x] 3.1 ~~Put each sticker emoji on a themed rounded plate~~ **Dropped (D20):** tried, then removed at the owner's request; the emoji stay directly on the slot or card fill, at their original size
    - _Requirements: 3.1, 3.4 (3.3 superseded)_
  - [x] 3.2 Check: sticker names, tooltips and accessible names are unchanged ("Add Frog Peek"); the emoji codepoints are unchanged; both themes look right at 64 px and 40 px
    - _Requirements: 3.1, 3.2_
- [x] 4. Backdrop and banner
  - [x] 4.1 Create `backdropConfig.ts` (seeded layout) with a determinism test
    - _Requirements: 4.2, 7.3_
  - [x] 4.2 Create `ArenaBackdrop.tsx` (dark: sky, moon, stars, wisps; light: gradient, bubbles, sun glow) with anime.js ambient motion on refs, cleanup on unmount and theme change, pause when hidden, none under reduced motion; set the Canvas to `alpha: true` with no scene background (decision D12, confirmed); mount the backdrop in `AppLayout` behind the canvas
    - _Requirements: 4.1-4.4_
  - [x] 4.3 **Ask the owner first** (open question 2: do they want to supply the winner art?). If they say no or do not answer, create `WinnerArt.tsx` (four simple inline SVGs) and rework `WinnerBanner.tsx` (pop-in animation on refs, reduced-motion bypass, themed names)
    - _Requirements: 5.1, 5.2, 5.4_
  - [x] 4.4 Check: layout unchanged at 1366x768, 1024x768, 768x1024, 390x844; list any size not checked
    - _Requirements: 4.5_

- [x] 5. Accessibility pass
  - [x] 5.1 Add the `prefers-reduced-motion` and `forced-colors` blocks; verify ornaments stop and controls keep borders
    - _Requirements: 6.4, 6.5_
  - [x] 5.2 Run the manual checklist (design section 8) in both themes and both orientations, including a keyboard-only tour
    - _Requirements: 6.2, 6.3, 7.4_
  - [x] 5.3 Add a note to `docs/assets-required.md`: final sticker art is owner-supplied and may have a dark and a light variant; the emoji are still the placeholders
    - _Requirements: 3.5_
  - [x] 5.4 Fix findings; re-run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 7.1, 7.2_
