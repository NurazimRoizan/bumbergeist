# Requirements: Patience per sticker

## Introduction

`peek-from-head` made the player's patience adjustable, but as one number for the whole Critter, in a stepper beside the belt. Owner feedback: the control belongs in the popup that opens when a sticker is tapped, and it should belong to the sticker (each Peek has its own number of tries), not to the Critter.

This spec replaces requirement 3 of `peek-from-head` (a saved, Critter-wide player patience) with a per-sticker value that travels with the belt.

- **A. The tries live on the peek sticker.** A belt entry of Frog Peek, Far Peek or Dizzy Peek can carry its own number of tries (1 to 16). Without one it uses the Critter's default (8 for the player, as before).
- **B. The popup edits it.** The popup of a peek sticker has a "tries" stepper. Other stickers do not show it.
- **C. No rebuild of content.** A sticker without its own tries behaves exactly as before, so every stored level solution, tutorial lesson and daily puzzle stays valid and is not touched.

Out of scope: the enemy's belts in levels and puzzles (they keep the level's enemy patience), the sweep rule itself, any new sticker.

Constraints from the project rules apply: strict TypeScript with no `any`; `src/core` has no React or Three.js imports.

## Glossary

- **Tries**: how many misses in a row a peek puts up with before the belt moves on (`maxPeekMisses` before). Same number, now per slot.
- **Default tries**: the Critter's `maxPeekMisses` (8 unless a level or the sandbox says otherwise). A slot with no tries of its own uses it.

## Requirements

### 1. Data

1.1 `BeltEntry` and the belt `Sticker` gain an optional `patience` (integer 1 to 16). It is only kept for Frog Peek, Far Peek and Dizzy Peek; `makeBelt` drops it for other stickers.
1.2 `validateBelt` rejects a `patience` that is present and not an integer from 1 to 16 (`BELT_BAD_PATIENCE`, with the slot index).
1.3 `entriesOf(belt)` returns `patience` only when the slot has one, so every existing belt (levels, lessons, puzzles, saved belts) compares equal to what it was.
1.4 The belt key string used by selectors carries it (`PEEK_HOP:RIGHT~5`, `PEEK_SPIN~3`) only when set, so existing keys are unchanged, and `parseBeltKey` reads it back. An invalid value is ignored.
1.5 Saved belts (campaign last belt, the daily attempt) accept an optional valid `patience` per entry; an invalid or unexpected value is dropped, never an error.

### 2. Engine

2.1 When a Frog, Far or Dizzy Peek misses, the slot's own `patience` is the limit when it has one; otherwise the species' `maxPeekMisses`. Everything else about the miss rules (repeat, sweep, reset, lock) is unchanged.
2.2 Two peek slots on one belt can have different tries, and a slot that has given up resets the miss count as before.
2.3 A belt where no slot has `patience` plays identically to before (a test replays existing level solutions and checks the same rounds and result).

### 3. The control

3.1 The popup of a peek sticker (desktop popover and the phone slot editor) shows a stepper: minus, the number of tries, plus, from 1 to 16, with an accessible name that says "tries". Stickers that are not peeks do not show it.
3.2 The stepper edits the slot's own value. Moving it to the default (8) removes the slot's own value (so the belt stays as it was). The popup shows the effective number (own or default).
3.3 The change restarts the match and can be undone like any belt edit (the belt capture already covers it).
3.4 The slot's `misses/tries` badge on the belt uses the slot's tries.
3.5 The move left and right buttons of the popup stay.
3.6 The stepper edits the target belt of the sandbox (player or enemy), campaign levels and daily puzzles. In the sandbox it replaces the patience stepper of the sandbox panel. Tutorial lessons keep the fixed belts they have; the stepper is not shown for a lesson.
3.7 The Critter-wide control beside the belt (`PatienceControl`) and the saved patience preference (`chompchomp.patience`) are removed. `setPatience` and the species default stay only as the default the level, lesson or sandbox gives.

### 4. Content stays valid

4.1 No change to `levels.ts`, `pool.json`, `tutorialBelts.ts`. The whole existing suite, including `levels.test.ts`, `pool.test.ts` and the tutorial tests, passes unchanged apart from tests of the removed control and preference.
