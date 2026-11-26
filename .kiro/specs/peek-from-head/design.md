# Design: Peek from the head, and adjustable patience

## D1. The peek rule (requirements 1 and 2)

`src/core/rules/peek.ts` gets one new pure function:

```ts
export const peekCell = (critter: Critter, direction: Direction, distance: number): number =>
  stepCell(critter.bodyCells[0] ?? 0, direction, distance);
```

`executePeekHop` calls it with `HOP_OFFSET` (2) and `executePeekFar` with `FAR_OFFSET` (5). `probe` is unchanged: it records `probeCursor`, decides hit or miss, and rewinds the belt pointer while the Critter is still searching. `advanceCursor` is removed from `address.ts` and `index.ts`.

A single tile is looked at on purpose. A line scan (every tile up to the distance) would make the 2 and 5 offsets mean "reach", which changes what Frog and Far Peek are for and is harder to draw.

**Why a repeat sweeps (amended).** First version: every try looked at the same tile, so a repeat only helped when the enemy moved. The owner pointed out that a repeat should look further each time. `peekDistance(critter, step) = step * (missStreak + 1)`: `missStreak` is the number of misses in a row, which `probe` already resets to 0 on a hit, on a held lock and on the patience running out, so "reset properly" needs no new state. A repeat is now a sweep along the line from the head, and patience is how far the sweep goes (a Far Peek covers its whole line in 8 tries, a Frog Peek the even tiles). The distance can exceed 8 (patience up to 16); it wraps on the torus, and a distance that is a multiple of 8 lands on the Critter's own head, a wasted try.

**Why the kid game does not copy the 1961 scan.** The persistent probe is Darwin's arena memory. Darwin 1961 mode has its own engine (`src/core/darwin/`) and keeps it. The kid game is judged on predictability.

## D2. What this does to the geometry of the game

From the default start (player head 8 = row 1, column 0; enemy head 41 = row 5, column 1, both facing LEFT), no straight peek reaches the enemy: the player must move first. Level design therefore decides where the heads and facings are, so that at least one first move or one peek direction connects. This is the main design work of the content migration (D5).

Enemy belts are affected the same way. An enemy that "peeks right then chases" only threatens the player when its head lines up with the player's tiles. Levels keep the enemy belts (they are the characters) and move the start cells.

## D3. Adjustable patience (requirement 3)

> Amended by per-sticker-patience: the tries are per peek sticker and edited in its popup. The saved preference, `withSavedPatience`, `PatienceControl`, the sandbox patience stepper, `setPatience` and the PATIENCE undo kind were removed; only the species default (`maxPeekMisses`) remains.

State:

- `useGameStore.patience: Record<SpeciesId, number>` already exists and `setPatience(species, misses)` already works, but only when `opponentId === 'CUSTOM'` (the sandbox).
- New: a saved player preference, `playerPatience` (1 to 16, default 8), kept in its own small module `src/store/patiencePreference.ts` (pure parse and serialize, plus a storage wrapper like `progressStorage.ts`), key `chompchomp.patience`.
- Every place that builds a match for the player (sandbox, campaign level, daily puzzle) replaces the data's `playerPatience` with the saved preference. Lessons do not.
- `setPatience('PLAYER', n)` is allowed in every mode except lessons and saves the preference. `setPatience('ENEMY', n)` stays sandbox only.

UI: a `PatienceControl` in `src/ui/` with minus and plus buttons and the `misses/patience` number (reusing the sandbox stepper styling), shown next to the belt in the sandbox, campaign and daily screens. It uses the existing undo entry (`capturePatience`). The Dock's sandbox panel keeps its own stepper for both species.

Why not make patience a puzzle rule (like `maxLength`)? The owner wants it to be the player's choice, not the puzzle's. A puzzle's stored solution is proved at 8; at other values the player may win or lose differently, and that is their choice.

## D4. Effects on the stored data

`LessonMatch.playerPatience` stays in the data (lessons use it; levels and puzzles store 8). A test asserts every level and puzzle stores 8. Campaign levels that used `playerPatience: 1` as the idea ("gives up a Peek fast") lose that idea and get a different one.

## D5. Content migration method

All proofs are made with the real engine; nothing is hand-simulated.

- **Campaign levels.** A report test `src/campaign/lab/migrate.report.test.ts` (only runs with `MIGRATE=1`) takes each level's old win rate and knockout count from `docs/campaign-balance.md` (the baseline captured before this change), tries variants of the enemy's start cell and facing (and, where a flag needs it, the player's), scores each by sampled win rate, knockout rate and how often the enemy beats a random belt, and prints the best few. A level's solution is the best belt that meets its flags (knockout within par, or the star goal sticker). Chosen variants are written into `levels.ts`.
- **Tutorial lessons.** The five lessons keep their scripts and pictures. `tutorialBelts.ts` is re-proved: the match placement (heads and facings) is chosen so that the fixed belt wins in the way the script says.
- **Daily pool.** `npm run daily-gen -- --count 162 --seed 1` regenerates the pool with the generator as it is.

## D6. Risks

- Levels become trivial or unfair when the enemy cannot reach the player. Mitigation: requirement 4.2 and the report numbers in `docs/campaign-balance.md`.
- Existing saved progress refers to level ids, not solutions, so it stays valid. A saved last belt may no longer win; that is fine, it is the player's own try.
- The daily puzzle of an old day changes (pool regenerated). A saved "won today" entry is by date and id; ids are `D-001` and so on, so a win recorded today still counts. No migration.
