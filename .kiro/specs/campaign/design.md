# Design: Campaign (Adventure mode)

## 1. Current state

- `src/core/presets.ts` has four `OpponentPreset`s (Sleepy Blob, Bunny Swarm, Lil' Bonker, Sneaky Fox; the UI shows theme-neutral names from `ui/levelCopy.ts`, D14). `OpponentId = 'L1' | 'L2' | 'L3' | 'L4' | 'CUSTOM'` in `store/useGameStore.ts`.
- The store builds a match with `createInitialState(playerBelt, enemyBelt, maxRounds, facing, heads, patience)` through an internal `rebuild`, using `enemyEntriesFor(opponentId, customEnemyBelt)`. The sandbox already passes custom enemy belts, facings, heads and patience. `maxRounds` is the engine default (60) in the store today.
- Belt length 2 to 6 equals critter size. `DEFAULT_PLAYER_BELT` (Peek, Bonk, Egg) beats Level 1 in 21 rounds (`docs/balance-report-v2.md`).
- The UI has no progress, no stars and no locked stickers. `Toybox` lists all 8 stickers. `WinnerBanner` shows the winner, the reason (Knockout or Time's up) and Play again / Next level buttons.
- Matches are deterministic and a full match takes about 6 ms in Node, so a level can be proven by running its solution, and a search of a few thousand belts takes seconds.

## 2. Where things live

```
src/campaign/levels.ts          the level data (and chapters)
src/campaign/types.ts           CampaignLevel, Chapter, LevelResult
src/campaign/validate.ts        pure validator (+ test)
src/campaign/stars.ts           pure star rubric (+ test)
src/campaign/progress.ts        pure parse/merge/derive unlocked stickers (+ test)
src/campaign/progressStorage.ts safe read/write of chompchomp.progress (+ test)
src/campaign/campaignStore.ts   current level, results, actions (startLevel, retry, next)
src/campaign/lab/search.ts      belt enumeration and the search (+ test)
src/campaign/lab/summary.ts     summary and difficulty estimate (+ test)
scripts/level-lab.ts            the command (Node), not in the app bundle
src/ui/adventure/AdventureScreen.tsx, LevelNode.tsx, LevelCard.tsx, mapLayout.ts (+ test)
src/campaign/levels.test.ts     solves every level, checks par and the start belt
```

The campaign only reads `src/core`. The store gets one new entry point (`startCampaignLevel(level, belt)`) built on the same internal rebuild the sandbox uses.

## 3. Level definition

> D79: the enemy and player objects below are replaced by one match: LessonMatch (src/store/lessonMatch.ts, the type the lessons use). The real type is in src/campaign/types.ts.

```ts
interface CampaignLevel {
  id: string;                       // 'C1-1' ... stable, saved in progress
  chapter: number;                  // 1-based
  number: number;                   // global order, 1-based
  name: string;                     // <= 3 words, theme-neutral
  blurb: string;                    // <= 12 words
  teaches: StickerType | 'direction' | 'size' | 'speed' | null;
  enemy: { belt: readonly (StickerType | BeltEntry)[]; patience?: number; facing?: StartFacing; head?: number };
  player: { facing?: StartFacing; head?: number; patience?: number };
  maxRounds?: number;               // default 60
  allowed: readonly StickerType[];
  unlocks: readonly StickerType[];  // stickers unlocked when this level is first won
  startBelt: readonly (StickerType | BeltEntry)[];
  solution: readonly (StickerType | BeltEntry)[];
  par: { rounds: number; beltLength: number };  // verified by a test, not typed by hand
  hint?: string;
  gift?: boolean;                   // the start belt may already win (the first level of a chapter)
}
```

Levels 1 to 4 build their `enemy.belt` from `OPPONENT_PRESETS[n].belt` so they cannot drift from the core presets.

`par` is **derived**: `levels.test.ts` computes it from the solution, and the data file keeps the numbers next to the solution; the test fails when they differ (so a rule change cannot silently change the stars).

## 4. Chapters and curve (first set, to be tuned with the lab)

| Chapter | Idea | Levels | Stickers met |
| --- | --- | --- | --- |
| 1: First steps | spot, bonk, grow | the four existing opponents (Sleepyhead, Copy Crowd, Lil' Bonker, Sneaky Snoop) re-ordered if the lab shows a better curve | Frog Peek, Mega Bonk, Clone Egg |
| 2: Slippery | hide and move | 4 new levels with bonkers that come at you and fast starts | + Hidey Shell, Rocket Hop |
| 3: Clever | see far and chase | 4 new levels with bigger enemies and patience changes | + Far Scope, Dizzy Peek, Chase Hop |

Each new level changes one thing from the previous (the enemy belt, the start head or facing, the patience, or the allowed set). The first level of each chapter is a **gift** (its start belt may win at once) to celebrate the new sticker, the others are not.

## 5. The level lab

`searchWins(level, { maxLength, budgetMatches, budgetMs, stickers })`:

- Candidates per sticker: each directional sticker (`PEEK_HOP`, `PEEK_FAR`, `CLONE_EGG`, `BOOT_SLIDE`) in 4 directions, the others once, so at most 20 options when all 8 are allowed; fewer when the level restricts them.
- Enumerates belts in order of length (2, 3, ...) so short winners are found first; stops at the budget and says so.
- Runs each belt with `createInitialState` and the stepping loop (the same call the tests use), records `{ belt, winner, rounds, reason }`.
- Pruning: skips belts equal to a rotation of a smaller belt that already won (the belt repeats, so a rotation only changes the start), and skips belts that fail validation.
- `summarize(results)` returns counts, the shortest and fastest winners, and the win rate among searched belts as the difficulty estimate (a level where 40% of belts win is easy; 0.5% is hard; 0 means unwinnable inside the search).
- Budget: about 6 ms per match means 160,000 belts (length up to 4 from 20 options) take about 16 minutes on one thread; the default budget is 20,000 matches (about 2 minutes). The command accepts `--budget` and `--max-length`.
- It runs under Node through the project's TypeScript runner already used for tests (`vitest`-free script via `tsx` if available, else a vitest "report" test like `balance.report.test.ts`, which is the existing pattern: `BALANCE_REPORT=1`). The task decides which after checking what is installed.

## 6. Progress

```ts
interface Progress {
  version: 1;
  levels: Record<string, { stars: 0 | 1 | 2 | 3; bestRounds: number | null; bestLength: number | null; lastBelt: string[] | null }>;
}
```

- `unlockedLevels(progress)`: level 1, plus level N + 1 for every level with at least 1 star.
- `unlockedStickers(progress)`: the three chapter-1 stickers always, plus `unlocks` of every won level. Derived on read; not stored.
- `parseProgress(raw)` validates everything, drops unknown level ids and bad values and never throws.
- The store writes progress after each finished campaign match (a win updates stars and bests; any finish saves `lastBelt`).
- Stars: `starsFor({ winner, reason, rounds }, par)`; 0 for no win; see requirement 5.3.

## 7. UI

### Adventure screen

A vertical path (a gentle S-curve) from the bottom (level 1) up, grouped by chapter banners. `mapLayout.ts` is pure: it turns the level list and a width into node positions and the path, tested with plain numbers. Nodes are drawn with CSS and inline SVG (placeholders). Opening the screen scrolls the current node to the middle. Tapping a node opens a card in the same pattern as the settings sheet (native dialog, bottom sheet on phones): name, blurb, the enemy figure from the existing creature art, the allowed stickers as pictures, and **Play**.

### Game screen changes

- The header shows `Level N` and the name (`LevelButton` already does this for presets); tapping it opens the map in campaign mode.
- The toybox gets an `allowedTypes` filter (a prop from the campaign store) and hides the others; the sandbox passes all.
- The belt rules are unchanged; a stored `lastBelt` is applied through the existing `setPlayerBelt` when the level starts.
- The winner banner reads the result from `campaignStore`: stars row, the new-sticker note, **Next level** and **Map**; on a loss, **Try again** and **Map**.

### Store addition

`startCampaignLevel(level, belt)` calls the same internal rebuild as the sandbox with the level's enemy belt, facings, heads, patience and round limit and sets `opponentId` to a new value `'CAMPAIGN'` (the type gains one member; presets `L1` to `L4` and `CUSTOM` keep working). While `opponentId === 'CAMPAIGN'` the enemy belt is read-only, as for presets, and the sandbox tabs are hidden. This is a change in `src/store`, never in `src/core`.

## 8. Flow

```
Home -> Adventure -> tap node -> card -> Play
  -> startCampaignLevel -> game screen
  -> match ends -> banner: win (stars, unlock, Next/Map) or lose (Try again/Map)
  -> progress saved, belt saved
```

The tutorial runs inside level 1 on first Play (tutorial spec); winning it follows the same finish path, so level 1 gets its stars.

## 9. Testing

- `levels.test.ts`: validator on every level; the solution wins within the round limit using allowed stickers only; the start belt does not win unless `gift`; par matches.
- `stars.test.ts`, `progress.test.ts`, `progressStorage.test.ts`: edge cases (corrupt data, unknown ids, backwards stars).
- `lab/*.test.ts`: tiny searches, determinism, budget cut-off reporting.
- Map layout math and the unlock derivation tests.
- Scripted browser run (requirement 10.4) and the OnePlus 15; a young-child session for chapter 1.

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| A level is accidentally unwinnable or trivial | the solution and start-belt tests; the lab report per level |
| The curve is too hard for a 5-year-old | chapter 1 uses the four existing opponents with known results; ask the owner to test with a child; levels are data and easy to retune |
| A core rule change shifts every level | `levels.test.ts` fails and shows which; par is checked against the engine |
| The store change leaks into presets or the sandbox | `'CAMPAIGN'` is a new branch; existing store tests must pass unchanged |
| The lab is slow | budgets, pruning and an offline command; not part of the app |
