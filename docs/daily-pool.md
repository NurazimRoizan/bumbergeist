# Daily puzzle pool

The daily puzzle is looked up by date from a committed pool of puzzles, `src/daily/pool.json`. Every puzzle in it was found by the offline generator and proved with the real engine; the app never generates at run time.

## STATUS: the pool is partial (162 of 406)

**TODO (owner reminder): generate the rest.** The pool holds 162 puzzles (slots 1 to 162, 2026-01-01 to 2026-06-11 by day number): 81 in the first part, then a second quarter of the remainder on the owner's request (81 more, two runs with `--count 162`). The target is 406 (58 weeks, decision D105). Until then the pool wraps after 162 days (23 weeks), which is playable but repeats early. The rest is 244 puzzles.

```
npm run daily-gen -- --count 406 --seed 1 --time-limit 26 --resume
```

- `--resume` continues from the puzzles already in `src/daily/pool.json`. A slot never depends on a later one, so the result is the same in one run or many, and the file is byte for byte what a single run would write.
- `--time-limit 26` stops after 26 minutes and still writes what it has. Run the command again until it prints `pool: 406 of 406`.
- Keep `--seed 1`. A different seed makes a different pool and the resumed file would no longer match.
- Speed: it varies a lot on this machine. The first 81 slots took 26 minutes; for slots 82 to 162 one run made 63 slots in 58.5 minutes (it went past its 26-minute limit, not explained; the machine may have been busy or asleep) and the next made 18 slots in 112 s. Plan on about 1 hour for the rest, and check that the limit holds.
- When it is done: in `src/daily/pool.test.ts` set `SHIPPED_SIZE` (now 162) to 406 and replace the `it.todo` with a real "at least 400" check, run `npm test`, and tick task 2.5 in `.kiro/specs/daily-puzzle/tasks.md`.
- Show the owner the final numbers (label counts, how many win by knockout, solution lengths) before committing the full file, as for the first quarter.

## How a puzzle is made (short)

A puzzle is a match plus optional rules (decision D101): which stickers may be used, how long the belt may be, its own 3-star goal, and where both Critters start. The generator (`src/daily/generator/`) builds a candidate from a seed, runs the campaign level lab on it, and keeps it when the share of winning belts is inside the window for the day's difficulty (decision D104: easy Monday and Tuesday, medium Wednesday to Friday, hard Saturday and Sunday).

| Label | Share of searched belts that win |
| --- | --- |
| easy | 20% to 60%, at least 10 winning belts |
| medium | 3% to 20%, at least 6 |
| hard | 0.1% to 1.5%, at least 3 |

The windows were tuned on 270 random candidates and are a first version; they need real players (owner, task 2.3). Change them in `DEFAULT_WINDOWS` (`generate.ts`) and regenerate the whole pool, because a changed window changes which candidate each slot keeps.

The stored solution is chosen by these preferences, which the player is never told: a knockout over a win on tiles, and a belt of 3 stickers over a shorter or longer one (owner, task 2.3). The first 81 puzzles: 3-sticker answers in nearly all of them, most won by knockout.

## Extending past 406 or changing the pool

- More puzzles: raise `--count` (a multiple of 7 keeps the weekday labels lined up) and resume. The new slots get later dates.
- A change to the generator or its windows changes the pool. Regenerate it from scratch (delete `pool.json`, run the command) so the file always matches the code, then run `npm test`.
- `npm run daily-gen -- --count 14 --dry-run --describe` prints a short sample in words without writing anything.

## Coverage

A pool of 406 covers 58 weeks (a little over a year, from 2026-01-01) and then repeats from the start, which the game allows (daily-puzzle open question 6).
