# Requirements: Peek from the head, and adjustable patience

## Introduction

Today a Frog Peek or Far Peek does not look from the Critter. Each Critter has a hidden `probeCursor` that starts on its head and then continues from wherever the last peek landed, walking the board in reading order (row by row for LEFT/RIGHT, column by column for UP/DOWN). Where a sticker looks depends on every peek before it, and the tooltip ("Peeks 5 tiles in the way you pick") does not describe it. Players cannot predict what a sticker will do (owner feedback, session of the daily puzzle D-005).

This spec makes the rule predictable and puts the patience in the player's hands.

- **A. Peek from the head.** Frog Peek and Far Peek look at one tile in a straight line from the head, 2 or 5 tiles away in the sticker's direction, on the same torus as every other move. The tile depends only on where the head is now.
- **B. A missed peek repeats and sweeps.** A peek that finds nothing keeps its belt slot while the Critter is still searching, up to its patience, then the belt moves on. Each repeat looks one step further along the same line from the head (Frog Peek 2, 4, 6 tiles; Far Peek 5, 10, 15), so a search covers its row or column. The count starts again whenever the belt moves on.
- **C. Adjustable patience.** The player chooses the patience (misses in a row, 1 to 16) of their own Critter. It is no longer fixed by the level, the lesson or the puzzle. The enemy's patience stays part of the level.
- **D. Content that fits the new rule.** The 27 campaign levels, the 5 tutorial lessons and the daily pool are rebuilt and proved against the new engine.

Out of scope: the Darwin 1961 mode (its own engine in `src/core/darwin/`, which keeps the 1961 rules), the new speed lock, and the new effect animations (separate specs).

Constraints from the project rules apply: strict TypeScript with no `any`; `src/core` stays free of React and Three.js imports.

## Glossary

- **Head**: the first cell of a Critter's body (`bodyCells[0]`).
- **Peek cell**: the one tile a Frog Peek or Far Peek looks at.
- **Patience**: how many misses in a row a Critter puts up with before its belt moves on (`maxPeekMisses`, 1 to 16, default 8).
- **Proof patience**: the patience a level's or puzzle's stored solution was proved with. It is always the default, 8.

## Requirements

### 1. Where a peek looks

1.1 Frog Peek looks at the tile 2 steps from the head in its direction; Far Peek 5 steps. Steps are torus steps (`stepCell`): leaving an edge re-enters on the opposite edge of the same row or column.
1.2 The first try of a peek slot depends only on the head cell and the sticker's direction. A later try of the same slot in a row of misses looks further (requirement 2.3); nothing else from earlier peeks matters.
1.3 Dizzy Peek is unchanged (the four tiles touching the head, in the order UP, RIGHT, DOWN, LEFT, else the tile above).
1.4 A peek hits when the peek cell holds an enemy tile that is not shielded and not dead. A hit locks the target, steals the opponent's lock, and does not end the turn (combo, up to 6 steps). All of this is unchanged.
1.5 `probeCursor` stays on the Critter and records the last tile the Critter looked at (the head before its first peek). Nothing else reads it.
1.6 `advanceCursor` is removed. `scanStep` stays, because Clone Egg uses it.

### 2. A missed peek repeats

2.1 A missed Frog or Far Peek keeps its belt slot (the belt pointer is rewound) while the Critter holds no lock and has fewer than `maxPeekMisses` misses in a row. After that the belt moves on and the miss counter restarts. This is the current behavior and does not change.
2.2 A hit, or holding a lock, resets the counter.
2.3 The distance of a Frog or Far Peek is its step (2 or 5) times (misses in a row on this slot + 1), from the head, in the sticker's direction, on the torus. The first try is 2 or 5 tiles, the second 4 or 10, and so on. A Far Peek covers all 8 tiles of its line in 8 tries; a Frog Peek the even offsets only.
2.4 The count goes back to 0 whenever the belt moves on from the slot (a hit, a held lock, or the patience running out), so the next Peek slot, and the next trip round the belt, start at the first step again. Every Critter has its own count.
2.5 `PEEK_PING` reports the `distance` it looked (absent for Dizzy Peek).

### 3. Patience is the player's choice

> Amended by per-sticker-patience: the number of tries now belongs to each peek sticker (set in its popup), not to the Critter. The Critter-wide control and the saved `chompchomp.patience` preference are gone; `maxPeekMisses` stays as the default a level, lesson or the sandbox gives.

3.1 The player can set their own Critter's patience from 1 to 16 in the sandbox, in every campaign level and in the daily puzzle. The default is 8.
3.2 The choice is remembered between visits (saved on the device) and applies to every match the player starts, until they change it.
3.3 The enemy's patience is not adjustable by the player in a level or a puzzle. It stays part of the level or puzzle data. In the sandbox both patiences stay adjustable, as today.
3.4 The tutorial lessons keep their own fixed patience and do not show the control: their scripts depend on exact events.
3.5 Changing patience restarts the match, like any belt edit, and can be undone with the existing undo toast.
3.6 Stars and par do not depend on the player's patience. Levels and puzzles are proved at the default patience (every level and puzzle stores `playerPatience: 8`).
3.7 The control is understandable without reading: it shows the same `misses/patience` counter the slots already show, with minus and plus buttons, and works with touch, mouse and keyboard.

### 4. Content

4.1 Every campaign level still passes `levels.test.ts` (solution wins within the round limit, par equals what the solution makes, the start belt does not win unless the level is a gift, three stars are reachable, and the flagged re-order, wrap and practice levels keep their meaning).
4.2 The default start of a level does not let the enemy be harmless or the level be trivial. Each level's win rate under the new rule stays within a factor of about two of what it was under the old rule, or else is noted in `docs/campaign-balance.md` with the reason. Knockout wins exist in every level, so 3 stars stay possible.
4.3 Every tutorial lesson still plays through from its first step to done with its fixed belt, in the way its script explains, and the child's required edit is still the single change the script asks for.
4.4 The daily pool is regenerated with the existing generator and passes `pool.test.ts` (the weekday difficulty windows of D104 are kept).
4.5 Sticker tooltips and the rules text say what the peek now does ("looks 2 tiles / 5 tiles from your head in the way you pick").

### 5. Tests and docs

5.1 Unit tests cover the peek cell (all four directions, torus wrap, independence from earlier peeks, hit and miss, repeat and give-up, shield).
5.2 `docs/campaign-balance.md` and `docs/daily-pool.md` are updated with the new numbers.
5.3 The decision log of `core-v2-directions` (and `theme-foundation` if it mentions the cursor) is amended with a pointer to this spec, because it changes decision "Peeks scan forward from the cursor".
