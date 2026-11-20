# Design: Daily Puzzle

## 1. Why offline generation

A daily puzzle is a level. The campaign's `CampaignLevel` format and lab already say what a level is and how to prove it is winnable. The remaining question is where the level for today comes from.

| Option | Verdict |
| --- | --- |
| Generate at run time from the date | Cannot prove the puzzle is winnable or fair on a phone (a search takes minutes); a bad day ships silently |
| A server hands out puzzles | Needs a backend, hosting and an internet connection; out of scope |
| **Offline generation into a committed pool, a lookup at run time** | **Every puzzle is proven by the real engine before it ships; no network; trivial at run time. Chosen.** |

The cost: a finite pool (400 puzzles is a little over a year), which then repeats; the generator can extend it at any time.

## 2. Pieces

```
src/daily/types.ts           DailyPuzzle (extends CampaignLevel), DailyState
src/daily/dates.ts           pure: LocalDate, dayNumber, addDays, weekday, formatKey (+ test)
src/daily/pool.ts            pure: puzzleForDay(pool, day), weekday-label rule (+ test)
src/daily/pool.json          the committed pool (data, generated)
src/daily/streak.ts          pure: recordWin, currentStreak, trimHistory, applyLastSeen (+ test)
src/daily/dailyStorage.ts    safe read/write of chompchomp.daily (+ test)
src/daily/dailyStore.ts      today's puzzle, status, actions (open, start, finish), midnight refresh
src/daily/clock.ts           the one function that reads the device date (injectable)
src/daily/generator/seeded.ts        pure seeded random (mulberry32, shared with the backdrop's helper)
src/daily/generator/candidates.ts    builds a candidate puzzle from a seed (+ test)
src/daily/generator/generate.ts      the loop: candidate -> lab -> keep or drop -> pool
scripts/daily-gen.mjs        the command (Node, starts a vitest report test like level-lab; not in the app bundle)
src/daily/pool.test.ts       proves every puzzle in the pool
src/ui/daily/DailyScreen.tsx, DailyCard.tsx, WeekMarks.tsx   the screen
docs/daily-pool.md           how to regenerate or extend the pool
```

## 3. Dates

Dates are `{ year, month, day }` taken from the device's local calendar (`new Date()` read once into numbers at the edge, never passed around as timestamps). `dayNumber` converts the three numbers to a day count with a pure civil-calendar formula (days from civil), so daylight-saving shifts, time zones and leap days cannot change the answer. Everything else (weekday, adding days, formatting a key such as `2026-10-14`) is pure and tested with plain numbers.

`lastSeenDate` (saved) is the latest date the app has seen; the "today" the app uses is `max(deviceDate, lastSeenDate)`. A device clock moved backwards therefore changes nothing, and moving it forward moves `lastSeenDate` forward (the limit named in open question 1).

At run time the edge reads the device date on start, on `visibilitychange` when the tab becomes visible, and from a timer set for the next local midnight (rescheduled on every resume); each read is passed through the pure functions.

## 4. The puzzle

```ts
interface DailyPuzzle extends CampaignLevel {
  seed: number;
  maxLength: number;             // 2..6, the most stickers the belt may hold today
  label: 'easy' | 'medium' | 'hard';
}
```

`CampaignLevel.allowed` holds 3 to 5 stickers and `unlocks` is empty. `startBelt` is a short, losing belt from the allowed set (a gentle starting point, never already winning). The enemy comes from a small family: a belt from the stickers the generator knows how to combine (a Peek or two, a Bonk, an Egg, a Shell, a hop), with a random facing, patience (4 to 12) and sometimes a head cell.

## 5. Generation and proof

`candidates.ts`, given a seed:

1. picks `label` from the weekday slot the puzzle will occupy;
2. picks 3 to 5 allowed stickers (always one Peek kind; always a Mega Bonk or a Clone Egg or Chase Hop);
3. builds an enemy belt of 3 to 5 stickers from the full sticker list;
4. picks facings, patience and an optional head cell;
5. picks `maxLength` from 3 to 6.

`generate.ts` runs the **campaign lab** on each candidate (`searchWins` with `maxLength`, a budget of about 20,000 matches), then keeps it only if:

- at least one winning belt exists within `maxLength` (the lab found a **solution**; the shortest is stored);
- the number of winning belts is inside the label's window (for example easy: the win rate among searched belts at least 5%; medium: 0.5% to 5%; hard: 0.05% to 0.5%, tuned with real numbers in task 2.2);
- the starting belt does not win and the solution wins within the round limit;
- it is not a duplicate of an earlier puzzle (same enemy, facings, allowed set).

Candidates are tried with consecutive seeds until the pool reaches `--count`. The pool file stores, per puzzle, everything needed to rebuild it (seed, enemy belt, facings, patience, head, allowed, maxLength, label, startBelt, solution, par). The file is written in a stable order so the same seed gives the same file byte for byte.

The pool order follows the weekday rule: entry `i` has label `labelForWeekday(weekday(startDate + i))`. The generator fills the pool in that order, so `puzzleForDay` can use `day mod length` and the labels still line up with weekdays as long as the pool length is a multiple of 7 (the generator writes 406 entries, 58 weeks, never 400; the requirement says "at least 400").

### 5b. What was built for tasks 2.1 and 2.2 (supersedes the fixed recipe above where they differ)

- **A puzzle is a match plus optional rules (D101).** `DailyPuzzle` (`src/daily/puzzle.ts`) holds a `LessonMatch` (enemy, start cells, facings, patience, round limit), `rules` ({ `allowed?`, `maxLength?` }; a missing rule is no limit: all eight stickers, a belt of 6), `startBelt`, `solution`, `par` and an optional `starGoal`. `puzzleToLevel` adapts it to `CampaignLevel` so `validateLevel`, `starsFor` and the lab are reused; `validatePuzzle` adds the daily checks. A new kind of rule is one optional field, one check and one entry in `TWISTS`.
- **Candidates** (`generator/candidates.ts`) roll four independent twists per seed (`limitedStickers`, `beltLimit`, `starGoal`, `startCells`) with a chance per label (`LABEL_SHAPES`); at least one of the two limits is always on. All draws happen in a fixed order, so a seed always gives the same candidate.
- **The loop** (`generator/generate.ts`): slot `i` has the label of the weekday of day number `i` (D104) and tries the seeds `seed + i * 1000 + attempt`; a candidate gets a cheap sampling pre-screen (300 belts, drops the far-too-easy), then the lab searches every belt of 2 up to the longest length that fits the budget (4000 matches; in practice belts of 2 or 3), and it is kept when the share of winning belts is inside the label's window. The stored solution is the shortest win (with a star goal, the shortest win that uses the goal sticker; with no goal, the shortest knockout; a puzzle that can only be won on tiles gets a goal on its first sticker so 3 stars stay possible). The start belt is a random belt from the allowed set that the engine says loses. Every kept puzzle is replayed with a fresh engine run, must earn 3 stars with `starsFor`, and must pass `validatePuzzle`.
- **Windows** (share of searched belts that win), tuned on 270 random candidates (90 per label; the mean win rate was about 30% in every label, only about 1 in 5 under 1%): easy 20% or more (at least 10 winning belts), medium 3% to 20% (at least 6), hard 0.1% to 1.5% (at least 3). The first guess (hard 0.05% to 0.4%) threw away over 100 candidates a slot. The owner's approval of the sample week (task 2.3) decides them in the end.
- **Speed:** a match costs about 3 ms. One week (7 slots) took 23 s with the pre-screen, 282 s before it; the whole pool is estimated at 20 to 25 minutes, and the command stops at a time limit and continues with `--resume` (a slot never depends on a later one, so the result is the same in one run or several).
- **The command** is `npm run daily-gen -- --count 406 --seed 1 --time-limit 30 --resume [--dry-run] [--out file]` (`scripts/daily-gen.mjs` starts the report test `generator/dailyGen.report.test.ts`, the level lab's pattern, because the project has no TypeScript runner).
## 6. Streak

```ts
interface DailyState {
  version: 1;
  lastSeenDate: string;           // 'YYYY-MM-DD'
  streak: number;
  bestStreak: number;
  graceUsedOn: string | null;      // the missed day a silent grace day was used for (D102)
  history: { date: string; stars: 1 | 2 | 3; rounds: number; length: number }[];  // last 30 wins
  today: { date: string; belt: string[] | null; attempts: number; won: boolean } | null;
}
```

- `recordWin(state, date, result)`: if `date` is already in `history` it changes nothing; otherwise the streak is the previous streak plus one when the previous win was on `date - 1` (or `date - 2` with the grace rule, if accepted), else 1; `bestStreak` follows; history is trimmed to 30.
- `currentStreak(state, today)`: the saved streak if the last win was today or yesterday (or the day before with grace), else 0, so the display drops to zero after a missed day without needing a win to notice.
- `today` is reset when `date` changes.
- All pure and tested with date arguments.

## 7. UI

- **Home button:** a card-like button "Today's puzzle" with a one-line status ("Not played" / "Won today" with stars / "3 day streak"), reading `dailyStore`.
- **Daily screen:** the date, the enemy figure and name, the toolbox as picture chips, the belt limit, the streak number, the week marks (7 small circles labelled by weekday letters: won, missed, today, future), and **Play** (or the result and **Play again**). It is a screen like `adventure`: the screen state gains `daily`.
- **Playing:** `dailyStore.start()` calls the campaign's `startCampaignLevel(puzzle, belt)`; the toybox filter and the belt limit come from the campaign store's `allowedTypes` and a new optional `maxBeltLength` input (default 6), the same place the campaign sets them. The header shows "Today's puzzle" and the limit.
- **Finish:** a hook on the same finish path as the campaign calls `dailyStore.finish(result)`: it updates the streak (first win of the day only), history and the remembered belt; the banner shows stars, the streak and **Done**.
- **Hint:** after three lost attempts today, a button in the tray places the first sticker of the solution on the belt, once.

## 8. Testing

- `dates.test.ts`: `dayNumber` against known days, month and year boundaries, a leap day, the weekday of known dates, and a daylight-saving week (the same day numbers whatever the time zone).
- `pool.test.ts`: length and uniqueness; every puzzle's solution wins within the limit using only allowed stickers within `maxLength`; the start belt loses; the weekday labels line up; validator passes.
- `streak.test.ts`: the cases in requirement 5.4.
- `generator/*.test.ts`: the same seed gives the same candidate; a tiny generation twice gives the same file; a candidate with no solution is dropped.
- Browser run with a faked date (the edge reads the date through one function the test can replace), then the OnePlus 15.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| The pool runs out and repeats | 400+ entries (over a year); `docs/daily-pool.md` explains extending it; the repeat is harmless |
| A puzzle becomes unwinnable after a rule change | the pool test runs every solution in `npm test` |
| Clock tricks give extra streak days | accepted and documented (open question 1); moving back does nothing |
| The generator is slow | a budget per candidate and a command that can be left running; it is offline |
| Daily needs the campaign's store inputs before they exist | tasks are ordered after the campaign's store entry point (campaign task 3) |
