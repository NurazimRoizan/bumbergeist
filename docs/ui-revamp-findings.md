# UI revamp: game logic findings

Spec: `.kiro/specs/kid-friendly-ui-revamp`. Logic and engine problems noticed while building the new UI are recorded here and were **not** fixed in `src/core/` (Requirement 10). Confidence: `confirmed` (reproduced, or proven by a test) or `suspected` (read from the code, not run).

## Open (for a later session)

### F1. Stale "7 stickers" wording in older specs
- Where: `.kiro/specs/sticker-belt-ui/requirements.md` (and possibly its design and tasks).
- What: it says the Toybox has 7 stickers; the catalog (`src/core/stickers.ts`, `STICKER_TYPES`) has 8 since `BOOT_CHASE` was added.
- Impact: documentation only. The spec now carries a "partly superseded" note pointing at the revamp.
- Confidence: confirmed.

### F5. Sandbox customisations are lost after visiting a preset level
- Where: `src/store/useGameStore.ts`, `selectOpponent`.
- What: choosing a non-CUSTOM opponent writes `facing: DEFAULT_FACING` into the store, and `applyFreshMatch` also overwrites `startHead` and `patience` from the preset match. Going back to Custom Sandbox then restores the defaults instead of the player's sandbox facing, start cells and patience. The Player's belt and the custom Enemy belt are kept.
- Expected (to decide): keep the sandbox settings across level visits, or make it clear that they reset.
- Confidence: suspected (read from the code, not run).

## Closed

- **F2 (start-facing highlight assumed the default is LEFT):** closed by the revamp. `FacingSwitch` (which hard-coded `facing !== 'LEFT'`) was removed. The sandbox panel marks the active facing from the store value (`aria-pressed`), with no assumed default.
- **F3 (sandbox tile tap gave no feedback):** closed by the revamp. An accepted tap pulses the tile; a refused tap (the Critters would overlap) shakes it and shows "Not enough room there!". Taps outside the sandbox, or after the match starts, are still ignored without a message, which is intended.
- **F4 (emoji / arrow encoding):** closed. The source files hold correct Unicode (checked code points, e.g. U+1F440); the garbage was only the PowerShell console.
- **F6 (an edit during a match leaves the match "idle", not "paused"):** informational, and moot since the restart confirmation was removed. `applyFreshMatch` still sets `playback: 'idle'` on every edit, which is what the new Undo flow relies on (the fresh match waits for Play).

## UI bugs found while building the revamp (fixed)

These are not engine bugs. They are listed so they are not reintroduced; the design spec (section 13) says what guards each one.

| # | Bug | Cause |
| --- | --- | --- |
| U1 | Direction badge and the selected check were clipped | the dock's scroll area clipped things overhanging a slot's corner |
| U2 | Popover overlapped the header | placement ignored the header height |
| U3 | The dock changed height when a two-line description appeared | the description area was not reserved |
| U4 | A slightly slow tap showed the description instead of adding the sticker | long-press threshold was 400 ms |
| U5 | Enter on a slot did not move focus into the popover | it tried to focus while hidden for measuring |
| U6 | Belt wrapped to two rows; the 8th Toybox card wrapped alone | the dock scrollbar narrowed the content |
| U7 | The sandbox panel sat below the fold | it was too tall for the dock |
| U8 | Stickers slid visibly after a drop | the slide transition was on all the time, so removing the preview offsets animated |
| U9 | The direction badge popped after a reorder | a different sticker landing in a slot counted as a direction change |
