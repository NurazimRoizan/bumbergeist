> **Partly superseded by kid-friendly-ui-revamp.** The dock layout, slot actions, restart warning and Toybox described here were replaced (select a slot to get a floating popover, one-tap direction, Undo instead of the restart prompt, drag and drop). The sticker catalog now has 8 stickers, not 7. Kept for history.

# Requirements: Sticker Belt & Toybox UI

## Introduction

This spec lets the player build their own Critter program. It adds a **Sticker Toybox** (palette of the 7 stickers) and a **Sticker Belt** (up to 6 slots) to the bottom dock, next to the existing playback controls. It builds on `game-board-playback`: the store already exposes `addSticker`, `removeStickerAt` and `setPlayerBelt`, and the dock already reserves space for this UI. Almost all new work is in `src/ui/` plus a few primitive selectors in `src/store/`.

Included:
- Toybox palette: one tappable button per sticker (emoji placeholder icon, name).
- Belt: 6 slots showing the current Player belt; tap a filled slot to remove it.
- "Critter Size: X Tiles" counter (equals belt length, because body length = belt length).
- A friendly hint when the belt has no hammer.
- Kid-friendly sticker descriptions (from the engine's `tooltip` text), usable on touch screens.
- Highlighting the belt slot the Player Critter will run next while a match is playing.

Out of scope: audio, confetti, campaign progression/persistence, drag-and-drop reordering, editing the Enemy's belt, replacing emoji with final art (see `docs/assets-required.md`), engine changes.

Constraints from the project rules apply throughout: strict TypeScript with no `any`; `src/core` is not touched; the UI reads and writes only through the Zustand store; no animated transforms bound to reactive state.

## Glossary

- **Belt**: the ordered list of stickers (2 to 6) a species runs, one per action, looping.
- **Slot**: one of the 6 positions on the Belt display; filled or empty.
- **Toybox**: the palette of all 7 sticker types.
- **Hammer**: the `BONK_HAMMER` sticker. A belt without it can never knock out an enemy.

## Requirements

### Requirement 1: Sticker Toybox

**User Story:** As a player, I want to see every sticker and tap one to add it, so that I can build my Critter's program.

#### Acceptance Criteria

1. THE Toybox SHALL show all 7 stickers from the engine catalog (`STICKER_TYPES` order), each as a native `<button>` with the sticker emoji and name.
2. EACH Toybox button SHALL have a hit target of at least 64×64 px and an accessible name (e.g. "Add Frog Peek").
3. WHEN a Toybox button is pressed, THE UI SHALL call the store's `addSticker(type)` and the sticker SHALL appear in the first empty Belt slot.
4. THE same sticker type SHALL be addable more than once (duplicates allowed).
5. WHEN the Belt already has 6 stickers, ALL Toybox buttons SHALL be disabled.
6. THE Toybox SHALL be usable by touch and keyboard.

### Requirement 2: Sticker Belt

**User Story:** As a player, I want to see my belt as a row of slots, so that I know exactly what my Critter will do.

#### Acceptance Criteria

1. THE Belt SHALL always show 6 Slots in order; filled Slots show the sticker emoji, empty Slots show an empty outline.
2. THE Belt SHALL reflect the store's Player belt at all times, including after Reset, opponent change and any belt action.
3. WHEN a filled Slot is pressed, THE UI SHALL call `removeStickerAt(index)` for that Slot.
4. WHEN the Belt has only 2 stickers (the engine minimum), filled Slots SHALL be disabled so the Belt can never become invalid from the UI.
5. EACH Slot SHALL be at least 64×64 px, a native `<button>` when filled, with an accessible name (e.g. "Slot 2: Mega Bonk. Remove").
6. Slots SHALL be labelled with their position number (1 to 6) so run order is clear without reading.

### Requirement 3: Critter Size counter

**User Story:** As a player, I want to know how big my Critter is, because longer belts make a longer body.

#### Acceptance Criteria

1. THE UI SHALL show the text `Critter Size: X Tiles` where X is the current Player belt length.
2. WHEN the belt changes, THE counter SHALL update immediately.
3. THE counter SHALL be derived through a primitive-returning selector (Requirement 5).
4. WHEN X is 1, THE text SHALL still read correctly (`1 Tile`); this cannot occur with a valid belt but the formatter SHALL be correct.

### Requirement 4: Belt edits and match state

**User Story:** As a player, I want belt changes to behave predictably while a match is running.

#### Acceptance Criteria

1. EVERY belt edit SHALL go through the existing store actions, which apply `setBelt`, stop the clock and return the match to `idle` (existing behavior, Requirement 4.4 of `game-board-playback`).
2. WHEN a belt edit (add or remove) is requested while a match is in progress (`playing`, or `paused` after at least one tick), THE UI SHALL NOT apply it at once. It SHALL first show an inline confirmation in the dock ("This restarts the match!") with two native buttons, **Restart** and **Keep playing**, each at least 64×64 px.
   - WHILE the confirmation is open and the match was `playing`, THE UI SHALL pause the match; **Keep playing** SHALL resume it, **Restart** SHALL apply the edit.
   - **Restart** SHALL apply the pending edit through the store action (which resets to `idle`).
   - THE confirmation SHALL use no native `window.confirm`, SHALL be keyboard reachable, and SHALL move focus to **Restart** when it opens.
   - WHEN the confirmation is open, THE Toybox and Belt buttons SHALL be disabled; the only way forward is one of the two choices.
   - WHEN the match is `idle` or `finished`, THE edit SHALL apply immediately with no confirmation.
3. WHEN the belt is edited in `idle`, THE board SHALL show the resized Player Critter immediately (existing behavior; verified manually).
4. THE UI SHALL NOT keep its own copy of the belt; the store is the single source of truth.

### Requirement 5: Selectors

**User Story:** As a developer, I want the new UI to re-render only when its values change.

#### Acceptance Criteria

1. THE store module `selectors.ts` SHALL gain primitive-returning selectors: `selectBeltLength`, `selectHasHammer`, and a selector for the Player belt as a stable key such as a joined string of types (so components can derive the list without re-rendering on unrelated state changes).
2. THE Belt component SHALL re-render when the belt contents change or the next-slot highlight changes, and not on every tick of unrelated state.
3. ALL new selectors SHALL be unit-tested in Vitest without a DOM.

### Requirement 6: No-hammer hint

**User Story:** As a young player, I want a gentle nudge when my Critter cannot win by bonking.

#### Acceptance Criteria

1. WHEN the Player belt contains no `BONK_HAMMER`, THE UI SHALL show a short kid-friendly hint such as "Add a 🔨 to bonk bad guys!".
2. WHEN the belt contains a Hammer, THE hint SHALL not be shown.
3. THE hint SHALL be informational only; it SHALL NOT block Play or any belt edit.
4. THE hint SHALL be announced politely to assistive technology (`role="status"`).

### Requirement 7: Sticker descriptions on touch

**User Story:** As an iPad player, I want to learn what a sticker does without a mouse hover.

#### Acceptance Criteria

1. THE UI SHALL show the engine `tooltip` text for a sticker in a visible caption line when that sticker's Toybox button is focused, hovered, or pressed, and for the most recently added sticker otherwise. (Decided.)
2. THE caption SHALL use the existing kid-friendly engine text and SHALL NOT introduce new rules wording.
3. THE caption area SHALL have a fixed height so the layout never jumps.

### Requirement 8: Next-slot highlight (during playback)

**User Story:** As a player, I want to see which sticker my Critter runs next, so that I can follow its program.

#### Acceptance Criteria

1. THE Belt SHALL highlight the Slot at the `pc` of the Player Critter that is next in the turn queue; if no Player Critter is alive, no Slot is highlighted.
2. THE highlight SHALL use the existing `--peek` yellow outline, plus a non-color cue (thicker border), so it does not rely on color alone.
3. THE highlight SHALL update on every tick, through a primitive selector (Requirement 5).
4. IN `idle` THE highlight SHALL point at Slot 1 (every fresh Critter starts at pc 0). (Decided: show Slot 1.)

### Requirement 9: Layout and styling

**User Story:** As an iPad player, I want everything reachable without scrolling.

#### Acceptance Criteria

1. THE dock (35% of `100dvh`) SHALL fit, without vertical scrolling, in this order: caption / hint line, Belt row (with Critter Size counter), Toybox row, playback controls. (The dock may be tightened but the global header 10% / arena 55% / dock 35% split is unchanged.)
2. THE layout SHALL work on desktop and on iPad portrait and landscape; on narrow screens, the Toybox MAY wrap onto two rows, and the controls MAY sit beside the belt in landscape.
3. THE styling SHALL follow the neobrutalist tokens: `3px solid #111111` borders, `4px 4px 0 #111111` hard shadows, pressed state translating `2px, 2px` with a `2px 2px 0 #111111` shadow.
4. DISABLED buttons SHALL follow the existing disabled style (reduced opacity, no shadow).
5. ANIMATIONS (if any, e.g. slot pop-in) SHALL be disabled under `prefers-reduced-motion`.
6. THE Toybox and Belt SHALL be visible but the Toybox and Belt buttons SHALL not be hidden when `finished`; editing from `finished` resets to `idle` through the existing actions.

### Requirement 10: Verification

**User Story:** As a developer, I want the logic tested without a browser.

#### Acceptance Criteria

1. NEW pure helpers (belt slot model, Critter Size text, next-slot lookup, hammer check) SHALL live outside React components and be unit-tested.
2. TESTS SHALL cover: slot model for 2, 3 and 6 stickers; duplicates; add disabled at 6 and remove disabled at 2 (as derived flags); Critter Size text for 1, 2 and 6; hammer present / absent; the restart-warning rule (no warning in `idle` or `finished`; warning when `playing` or `paused`); next-slot lookup with a living Player Critter, with none, and after the Critter's belt loops.
3. `npx tsc -b`, `npm test`, `npm run lint` and `npm run build` SHALL pass.
4. MANUAL check with `npm run dev`: add and remove stickers; limits at 2 and 6; Critter Size on the board matches the counter; hint appears and disappears; next-slot highlight tracks a playing match; no scroll on iPad portrait and landscape.

## Open Questions

| # | Question | Decision |
|---|---|---|
| Q1 | Warn before a belt edit restarts a running match? | **Yes**: inline confirmation (Requirement 4.2). |
| Q2 | How do descriptions appear on touch? | **Caption line** under the Toybox (Requirement 7). |
| Q3 | Highlight in `idle`? | **Yes**, Slot 1 (Requirement 8.4). |
| Q4 | Edit the Enemy belt? | **Not in this spec**; reuse the Belt component later. |
| Q5 | Reordering? | **Not in this spec**; it is the next feature. |
| Q6 | Short sticker names on Toybox buttons? | **Yes** (Requirement 1.1). |

