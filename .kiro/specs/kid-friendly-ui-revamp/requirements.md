# Requirements: Kid-Friendly UI/UX Revamp (touch first)

## Introduction

After the `core-v2-directions` rewrite, the dock UI grew by patches (direction row, facing cycle, patience stepper, searching cue) and is now crowded, hard to read for a child, and slow to use. This spec redesigns the 2D UI layer (`src/ui/`, `src/index.css`, small additions in `src/store/`) so that a young player (roughly 6 to 12, but not babyish) on an iPad can build a Critter program by tapping and dragging, without reading much text.

Main problems found in the current UI (from reading the code):
- **Direction takes too many taps.** To turn a Peek: tap the slot (the Toybox is replaced by the action bar), then tap a direction. If a restart warning is open, one more tap. The sandbox "Start" facing is a single button that cycles UP, RIGHT, DOWN, LEFT, so reaching the wanted facing takes up to 3 taps, each one restarting the match.
- **Hidden mode switch.** Selecting a slot swaps the whole Toybox for an action bar; the player loses the palette and nothing explains why.
- **Interrupting confirmation.** While a match is running, every edit shows "This restarts the match!" and needs a second tap.
- **Crowded dock.** The dock is fixed at 35% of the screen and holds a status area, a belt, a species switch, a patience stepper, a facing switch and an 8-button palette. Text is 0.62 to 0.8 rem, below what a child can read comfortably.
- **Reading-heavy.** Sticker meaning lives in a small caption line; the header uses a `<select>` and tiny text.
- **Hover/desktop assumptions.** Previews use `onPointerEnter`; the 3D tiles use `onClick` only; there is no `touch-action` on the canvas, no safe-area handling, no drag support.

Included:
- A redesigned dock with a permanent Toybox and a Belt that can be edited by **tap or drag**.
- **One-tap direction** for directional stickers and for the sandbox start facing.
- Edits that do not need a confirmation step (with an Undo instead).
- A simpler, bigger Header and Controls.
- A refreshed visual style (softer, brighter, friendly but not childish) that is consistent and playful in motion.
- Full touch support (iPad portrait and landscape, Apple Pencil, mouse, keyboard).
- A findings log for game logic problems noticed along the way (documented, not fixed here).

Out of scope: any change to `src/core/` (bugs go to `docs/ui-revamp-findings.md`), final art and audio (emoji stay as placeholders, see `docs/assets-required.md`), new gameplay rules, campaign/persistence, new runtime dependencies.

Constraints from the project rules apply throughout: strict TypeScript with no `any`; `src/core` stays untouched and framework-free; the UI reads and writes only through the Zustand store; never bind reactive state to a mesh transform that `animejs` also animates; no `setState` inside `useFrame`.

## Glossary

- **Belt**: the ordered list of stickers (2 to 6) a species runs, looping.
- **Slot**: one of the 6 positions on the Belt.
- **Toybox**: the palette of all sticker types.
- **Direction Pad (D-pad)**: a 4-button UP/LEFT/RIGHT/DOWN picker, laid out like a cross.
- **Directional sticker**: a sticker whose catalog entry has `directional: true`.
- **Start facing**: which way a Critter's head points when the match starts (sandbox only).
- **Coarse pointer**: a touch screen (`@media (pointer: coarse)`).

## Requirements

### Requirement 1: One-tap direction

**User Story:** As a child, I want to point a sticker the way I want with one tap, so that I do not have to click many times to turn my Peek.

#### Acceptance Criteria

1. WHEN a filled Slot holding a directional sticker is selected, THE UI SHALL show a D-pad next to that Slot with the current direction highlighted; tapping any of the four buttons SHALL set that direction in a single tap.
2. THE direction currently set on a directional sticker SHALL always be visible on its Slot as a large arrow (not just a tiny glyph), without selecting it.
3. WHEN a new directional sticker is added from the Toybox, THE UI SHALL select the new Slot and open its D-pad, so the direction can be chosen immediately (the default direction stays valid if the child ignores it).
4. IN Custom Sandbox, THE start facing control SHALL be a D-pad (all four facings visible, one tap to choose), not a cycling button.
5. THE D-pad SHALL not require the Toybox to be hidden (see Requirement 3).
6. EVERY direction change SHALL go through the existing belt/facing store actions; no engine change.

### Requirement 2: Tap to select (wobble), then drag

**User Story:** As a child on a tablet, I want to touch a sticker, see it react, and then move it around, so that building a program feels like playing with stickers.

#### Acceptance Criteria

1. WHEN a filled Slot is tapped, THE UI SHALL select it, play a short wobble (about 500 ms), and show its modifier UI (D-pad for directional stickers, Move left, Move right, Remove) anchored next to it.
2. AFTER the wobble, THE selected Slot SHALL stay in a steady "lifted" state (slight tilt, larger shadow, check mark, small grip mark) that tells the child it can be dragged; it SHALL not wobble forever.
3. THE selected Slot SHALL be draggable using Pointer Events (touch, pen, mouse) to reorder it, with a drag ghost and a LIVE PREVIEW: while the pointer is over a drop target, the other stickers slide (and their run-order numbers update) to show the belt exactly as it will be on release, with a dashed gap marking where the dragged sticker lands; dragging it onto a trash zone that appears during the drag SHALL show the gap closing and remove it on release. A drop outside any target changes nothing and the dragged sticker's home stays marked. The preview and the real edit use the same reorder/insert rules, and the target is sticky near the edge between two slots so it does not flicker.
4. A press-and-move on ANY filled Slot (selected or not) SHALL also start a drag after a small movement threshold (about 8 px), selecting that Slot on drop; selecting first SHALL never be required.
5. A Toybox sticker SHALL be addable by tap (appended, then the new Slot is selected and wobbles) or by dragging it onto a Belt position to insert it there.
6. Draggable items SHALL use `touch-action: none` so a drag never scrolls or zooms the page; a normal tap SHALL never be read as a drag.
7. WHEN the selected Slot is tapped again, or the empty area is tapped, or Escape is pressed, THE selection SHALL clear.
8. IF a drop happens outside a valid target, THEN THE item SHALL return to where it came from with a short animation.
9. WHEN the Belt is full (6) or at the minimum (2), THE UI SHALL disable adding or removing as the engine requires, and SHALL show why (a wiggle plus a short message) instead of only graying out.
10. Move left / Move right buttons SHALL remain as the non-drag alternative (keyboard and assistive tech).
11. WITH `prefers-reduced-motion`, THE wobble SHALL be replaced by the static lifted look and drags SHALL move without easing animations.
12. THE selection wobble SHALL take priority over the "next slot" and "searching" animations on the same Slot while it plays, and those SHALL resume afterwards.
### Requirement 3: Stable, uncluttered dock

**User Story:** As a child, I want the toys to stay where I left them, so that I am not confused by the screen changing.

#### Acceptance Criteria

1. THE Toybox SHALL stay visible while a Slot is selected; the slot actions (Move, Remove, D-pad) SHALL appear as a popover or an anchored panel next to the selected Slot, not in place of the Toybox.
2. THE dock SHALL not change its overall height when selection changes (no layout jump).
3. THE Toybox SHALL show each sticker as a large card with its emoji and a short name, grouped by purpose with a color accent (look, hit, move, protect) so that stickers can be told apart without reading.
4. Sandbox-only controls (species switch, patience, start facing) SHALL live in one clearly labelled "Sandbox" panel, and SHALL not appear in the Level modes.
5. THE patience control SHALL show what it means in plain words ("Gives up after N misses") and keep its +/- buttons at the Touch Target size.
6. THE old text hint "Add a 🔨 to bonk bad guys!" SHALL become a friendly nudge shown near the Belt, and SHALL disappear once a hammer is on the Belt.

### Requirement 4: No blocking restart confirmation

**User Story:** As a child, I want my change to just happen, so that I do not have to answer a question each time I tweak my program.

#### Acceptance Criteria

1. WHEN a belt, facing or patience edit is made during a match, THE UI SHALL apply it right away (the store already restarts the match), pausing playback first, without showing a confirmation step.
2. AFTER such an edit, THE UI SHALL show a short "Undo" toast for about 5 seconds that restores the previous belt/facing/patience in one tap.
3. THE toast SHALL not cover the Belt, Toybox or Play button, and SHALL be announced to screen readers (`role="status"`).
4. WHEN the match was playing before the edit, THE UI SHALL leave it paused on the fresh match (so the child sees the change before it runs), with Play highlighted.
5. THE restart-warning component SHALL be removed once nothing uses it.

### Requirement 5: Understandable stickers (no hover required)

**User Story:** As a child who cannot read fast, I want to see what a sticker does, so that I can choose well.

#### Acceptance Criteria

1. Selecting a Toybox/Belt sticker, or pressing and HOLDING one (about 550 ms), SHALL show its description in a readable bubble (at least 16 px text), using the engine `tooltip`; hover SHALL not be the only way to see it.
2. THE description SHALL be re-shown for the last touched sticker until another is touched, and SHALL not shift the layout.
3. A press-and-hold on a Toybox sticker SHALL show its description and SHALL not add it (a normal tap adds it once) and SHALL not open the OS context menu or text-selection magnifier (`user-select: none`, `-webkit-touch-callout: none`, `contextmenu` prevented on interactive items).
4. THE Belt SHALL make run order obvious: numbered Slots, a clear arrow showing the Slot that runs next, and a distinct "searching" state for a Peek that missed (kept from today, restyled).

### Requirement 6: Touch-first interaction and layout

**User Story:** As a child on an iPad, I want everything to work with my fingers, in any orientation.

#### Acceptance Criteria

1. EVERY interactive element SHALL have a hit area of at least 56×56 px on coarse pointers (at least 48×48 px on fine pointers), with at least 8 px between neighbouring targets.
2. THE UI SHALL use `touch-action: manipulation` on buttons and `touch-action: none` on draggable items, and SHALL not rely on `:hover` for any function or feedback; pressed feedback uses `:active`/pointer state.
3. THE page SHALL not scroll, rubber-band, or zoom by double-tap or pinch (`viewport` meta with `viewport-fit=cover`, `overscroll-behavior: none`), while keeping text-size accessibility working for system font scaling where possible.
4. THE layout SHALL support iPad portrait and landscape and phones, honouring safe-area insets (`env(safe-area-inset-*)`), and SHALL not hide any control when the on-screen keyboard is absent or the toolbar collapses (`100dvh`).
5. THE layout SHALL choose a landscape arrangement (arena left/center, dock as a side or bottom panel) and a portrait arrangement by available space, rather than fixed 10/55/35 percent rows; the arena SHALL keep the whole 8×8 board visible in both.
6. TAPPING a 3D tile in the sandbox SHALL work with touch: it SHALL be treated as a tap only when the pointer moved less than about 10 px, and SHALL give immediate visual feedback (tile pulse or marker).
7. THE `<canvas>` SHALL have `touch-action: none` so board taps never scroll the page.
8. THE keyboard SHALL keep working: Tab order follows the visual order; Enter/Space activate; arrow keys move within the D-pad; Escape closes a popover.

### Requirement 7: Simpler Header and Controls

**User Story:** As a child, I want to see who is winning and pick a level without reading small text.

#### Acceptance Criteria

1. THE Header SHALL show the current level as one large button (level number, name); tapping it SHALL open a Levels sheet (a bottom sheet or modal) with a large card per level and Custom Sandbox last with a distinct look; the active level is marked by shape and a check, not by color alone. The sheet SHALL replace the `<select>`, be closable by tapping outside, a Close button and Escape, and trap focus while open.
2. THE Header SHALL show round progress as a bar or dots plus "Round N / M", and the territory bar with numbers on both sides in at least 16 px text.
3. THE "Spotted" (lock) indicator SHALL be a labelled chip with an icon and the species color, and SHALL tell in words who has spotted a target; it SHALL not rely on color alone.
4. THE playback controls SHALL be: one large Play/Pause button, Step, Speed and Reset; Play SHALL be the largest and most prominent control, within thumb reach on a tablet.
5. Speed SHALL show a clear icon (walk, run, rabbit; the icon set has no turtle) with its 1× / 2× / 4× label, and Reset SHALL be visually distinct enough not to be hit by accident (smaller, apart from Play).
6. THE WinnerBanner SHALL include a large "Play again" and "Next level" action (win only), since it currently has no actions and `pointer-events: none`.

### Requirement 8: Playful, consistent visual style

**User Story:** As a child, I want the game to look fun and clear, so that I want to keep playing.

#### Acceptance Criteria

1. THE UI SHALL define one set of design tokens (color, radius, border, shadow, spacing, type scale, motion durations) in `src/index.css` mirrored by `src/ui/tokens.ts`; component CSS SHALL use tokens only (no new hard-coded colors).
2. THE type scale SHALL have a minimum of 14 px for any visible text and 16 px for text a child must read; labels use a rounded system font stack (`ui-rounded`, `'SF Pro Rounded'`, then `system-ui`) with no external font download.
3. THE Player (cyan) and Enemy (red/orange) colors SHALL stay consistent with the 3D scene and meet a 3:1 contrast against their backgrounds for non-text parts and 4.5:1 for text.
4. Buttons, cards and slots SHALL have a clear resting, pressed, selected, disabled and focus state; pressed SHALL feel physical (translate + shadow), selected SHALL be shown by shape/outline plus a check, not by color alone.
5. MOTION SHALL be short (about 120 to 250 ms) and purposeful: pop on add, slide on reorder, wiggle on "not allowed", pulse on the next Slot. All motion SHALL be disabled or reduced under `prefers-reduced-motion`.
6. THE UI SHALL use CSS transitions/animations (or `animejs` on refs) for motion and SHALL not drive animation from reactive React state in a way that conflicts with the rule in `.kiro/steering/tech.md`.

### Requirement 9: Accessibility and quality

**User Story:** As any player, I want the game to remain accessible and not regress.

#### Acceptance Criteria

1. EVERY control SHALL keep an accessible name and state (`aria-pressed`, `aria-label`, live regions for toasts and the Winner banner).
2. DRAG interactions SHALL always have a non-drag equivalent (Requirement 2.3, 2.7).
3. THE new pure logic (drop position from pointer x, reorder/insert result, undo stack, popover placement) SHALL live in plain TypeScript modules under `src/store/` or `src/ui/` without React imports and SHALL have Vitest tests.
4. `npm run build`, `npm run lint` and `npm test` SHALL pass; existing store and belt tests SHALL keep passing, or change with a comment saying why.
5. THE UI SHALL be manually verified on: desktop mouse, iPad Safari (touch, portrait and landscape; or the closest emulation available), and keyboard only. Anything not verifiable in the environment SHALL be listed explicitly in the task notes.

### Requirement 10: Findings log (game logic)

**User Story:** As the developer, I want logic problems found during the revamp written down, so that I can fix them in a later session.

#### Acceptance Criteria

1. WHEN a possible game logic or engine bug is noticed, IT SHALL be recorded in `docs/ui-revamp-findings.md` with: short title, where (file and function), what happens, what was expected, how to reproduce, and a confidence level (`confirmed` / `suspected`).
2. THE revamp SHALL NOT fix findings in `src/core/`; only UI-side bugs it directly causes or needs are fixed.
3. THE final summary of the work SHALL list the findings.

## Decisions (from review)

1. Edits apply immediately with an Undo toast; the restart confirmation is removed (Req 4).
2. Tap selects with a wobble and the modifier UI; drag works from there and directly (Req 2).
3. Visual style: softer and brighter, friendly but not childish; the audience is not only young kids (Req 8).
4. Levels open in a sheet from one Header button (Req 7.1).


