# Campaign balance (level lab)

Numbers from `npm run level-lab` (campaign task 1.4). Matches are deterministic, so every number here is an exact count over a stated set of belts, not an estimate from random games. The lab uses the engine as it is now (core v2.1). **Since D115 the lab searches the campaign levels only**: the four core presets (L1 to L4) are no longer targets, and `--stickers` now tries every level with that toolbox instead of its own. The preset sections below are kept as history; the commands still run, but print the campaign levels.

How to regenerate (PowerShell; the lab prints core sticker names):

```
npm run level-lab -- --max-length 4
npm run level-lab -- --max-length 3 --stickers all
npm run level-lab -- --max-length 4 --stickers PEEK_HOP,PEEK_FAR,BONK_HAMMER,CLONE_EGG,BOOT_CHASE --budget 60000
```

"Win rate" is the share of the belts searched that the Player wins, **at the round limit on tiles or by knockout**. A belt here is any belt of the allowed stickers, each directional sticker in each of its four directions. It measures how forgiving a level is to a random belt. It does not measure what a child would build.

The lab was checked against the old balance report: the starter belt and `FAR, BONK` and `FAR, CHASE, BONK` against L1 to L4 give the same winners, rounds and tiles as `balance-report-v2.md` (core v2.1).

## Peek from the head, sweeping along its line (spec `peek-from-head`)

Frog Peek and Far Peek now look at one tile in a straight line from the head, and a missed peek that repeats looks one step further each time (Frog Peek 2, 4, 6 tiles; Far Peek 5, 10, 15), instead of walking a hidden scan cursor. Every level's enemy start cell and facing was searched (`src/campaign/lab/migrate.report.test.ts`, applied by `scripts/apply-migration.mjs`), and every solution, par and start belt was re-proved with the engine. The player's start cell and facing, the enemy belts, the stickers and the flags (gift, re-order, over the edge, practice, star goals) are as designed before. The re-order level (C2-3) keeps its enemy belt but the player now faces UP, which is what lets the default order always lose and another order win. Every level stores a player patience of 8 (the player now chooses their own).

Search: `npm run level-lab -- --budget 4000` (belts of 2 to 4 stickers, the first 4000 belts in lab order, the same on both sides of the table; "old rule" is the hidden scan cursor):

| Level | Win rate, old rule | Win rate now | Knockouts, old rule | Knockouts now |
|---|---|---|---|---|
| C1-1 Sleepy start | 45.88% | 60.35% | 74 | 624 |
| C1-2 Little bonker | 10.55% | 28.33% | 42 | 236 |
| C1-3 Copy crowd | 34.17% | 35.3% | 167 | 102 |
| C1-4 Corner snoop | 9.85% | 40.2% | 151 | 147 |
| C1-5 Look around | 96.25% | 97.4% | 474 | 942 |
| C1-6 Look up | 61.53% | 60.28% | 250 | 619 |
| C2-1 Hide away | 24.58% | 3.15% | 161 | 65 |
| C2-2 Corner crowd | 26.7% | 35% | 228 | 197 |
| C2-3 Mix it up | 13.6% | 13.6% | 38 | 25 |
| C2-4 Rocket ride | 8.43% | 19.45% | 22 | 94 |
| C2-5 Shell bonker | 22.65% | 34.73% | 109 | 449 |
| C2-6 Over the edge | 5.5% | 18.52% | 121 | 187 |
| C3-1 Far away | 47.25% | 51.9% | 115 | 191 |
| C3-2 Bottom corner | 24.3% | 14.6% | 134 | 244 |
| C3-3 Snoop again | 31.13% | 24.1% | 162 | 59 |
| C3-4 Dizzy day | 12.28% | 20.45% | 125 | 131 |
| C3-5 The big one | 33.53% | 25.37% | 201 | 210 |
| C4-1 Chase it | 32.6% | 16.1% | 203 | 91 |
| C4-2 Hunter | 52.45% | 54.2% | 130 | 138 |
| C4-3 Top corner | 25.28% | 32.32% | 155 | 35 |
| C4-4 Snoop sprint | 7.7% | 17.25% | 145 | 301 |
| C5-1 No eggs | 9.73% | 12.73% | 389 | 509 |
| C5-2 Far eggs | 2.17% | 6.43% | 17 | 137 |
| C5-3 Dizzy eggs | 2.03% | 7.48% | 6 | 157 |
| C5-4 Peek party | 22.77% | 12.75% | 636 | 356 |
| C5-5 Big hop | 28.35% | 13.18% | 192 | 82 |
| C5-6 Last egg | 2.03% | 5.33% | 10 | 177 |

Reading it: knockouts exist in every level, so 3 stars stay possible. C2-1 (Hide away) is the one level that became much harder for a random belt (24.6% to 3.2%); it is worth a play-test. The win rate is how forgiving a level is to a random belt, not how hard it is for a child. A Far Peek of 5 on an 8-wide board wraps: from columns 0 to 2 its first try looks 5 tiles to the right, from columns 3 to 7 it goes round the edge and lands 3 tiles to the left of the head; the beam is drawn round the edge. A Far Peek sweeps all 8 tiles of its line in 8 tries, a Frog Peek only the even tiles.

The sections below describe the old rule (a peek that continued from where the last one landed) and are kept as history.

## What the lab found

### With the chapter 1 stickers (Peek, Bonk, Clone Egg), belts of 2 to 4 stickers (7371 belts per level, every belt searched)

| Level | Winning belts | Win rate | By knockout | Shortest win (fewest stickers) | Fastest win |
|---|---|---|---|---|---|
| L1 Sleepy Blob (Sleepyhead) | 5331 | 72.32% | 350 | `CLONE_EGG(RIGHT) BONK PEEK_HOP(UP)`, 4 rounds | the same, 4 rounds |
| L2 Bunny Swarm (Copy Crowd) | 1147 | 15.56% | 823 | the same, 4 rounds | the same, 4 rounds |
| L3 Lil' Bonker | 6280 | 85.20% | 1899 | `BONK PEEK_HOP(DOWN)`, 19 rounds (2 stickers) | `CLONE_EGG(RIGHT) BONK PEEK_HOP(UP)`, 4 rounds |
| L4 Sneaky Fox (Sneaky Snoop) | 1068 | 14.49% | 660 | the same as L1, 4 rounds | the same, 4 rounds |

### With all 8 stickers, belts of 2 to 3 stickers (8400 belts per level; belts of 4 or more not searched)

| Level | Winning belts | Win rate | Fastest win |
|---|---|---|---|
| L1 | 831 | 9.89% | `CLONE_EGG(UP) PEEK_FAR(DOWN) BONK`, 2 rounds, knockout |
| L2 | 487 | 5.80% | the same |
| L3 | 4367 | 51.99% | the same |
| L4 | 366 | 4.36% | the same; shortest is `BOOT_CHASE CLONE_EGG(RIGHT)`, a time win at round 60 |

### With Peek, Far Peek, Bonk, Clone Egg and Chase Hop, belts of 2 to 4 stickers (41,356 belts per level, every belt searched)

| Level | Winning belts | Win rate |
|---|---|---|
| L1 | 24,578 | 59.43% |
| L2 | 5621 | 13.59% |
| L3 | 29,458 | 71.23% |
| L4 | 4472 | 10.81% |

### The default belt a new player has (Peek right, Bonk, Clone Egg right), one match each

| Level | Result |
|---|---|
| L1 | win, round 57, knockout (18/0 tiles) |
| L2 | win, round 60, on tiles (18/16) |
| L3 | win, round 22, knockout (12/0) |
| L4 | **loss**, round 60, on tiles (12/24) |

## Reading it

- **Chapter 1 stickers are enough for all four levels.** Every level has winning belts made of Peek, Bonk and Clone Egg only, so Level 4 does not need Far Peek or Chase Hop to be winnable (this settles the worry about the sticker order raised at the start of the campaign spec). Whether a child finds those belts is a different question.
- **L3 and L1 are the forgiving levels; L2 and L4 are not.** L3 is won by 85% of the belts searched and L1 by 72%, against 15.6% for L2 and 14.5% for L4. The old order (L1, L2, L3, L4) puts the second hardest level second. A curve by this measure would be L3, L1, L2, L4 or L1, L3, L2, L4. The default belt agrees: it wins L1, L2 and L3 and loses L4. To be decided with the owner at task 1.5.
- **L1 is mostly a win on tiles, not a knockout.** Only 350 of the 5331 winning belts knock Sleepyhead out. Sleepyhead never bonks, so a belt that survives and has more tiles at round 60 wins. With the recommended star rubric (2 stars for a knockout) a child would usually get 1 star on Level 1. This is input for open question 2 (stars).
- **A Clone Egg shortcut wins fast.** `CLONE_EGG(RIGHT), BONK, PEEK_HOP(UP)` knocks out L1, L2, L3 and L4 in 4 rounds, and with Far Peek `CLONE_EGG(UP), PEEK_FAR(DOWN), BONK` does it in 2. I did not look at why the engine allows it (the egg baby probably lands within Bonk range of the enemy). It means "par rounds" from a lab search can be much lower than anything a child would reach, so par for stars should come from a hand-picked, readable solution and not from the fastest belt the lab finds.
- **Large win rates do not mean easy for a child.** A win rate counts belts, and a belt is not a child's choice; the child test (task 6.2) is the real measure.

## Not covered

- Belts of 5 and 6 stickers were not searched (the space is too large for a quick run), and the all-sticker table stops at 3 stickers.
- Only the default layout was used (the presets always use it); other start cells and facings come with the new levels.
- No real player was measured.

## The campaign levels (task 1.6, approved as D89)

27 levels in 5 chapters, in `src/campaign/levels.ts`. "Win rate" counts every belt of 2 or 3 stickers made of the level's allowed stickers (each directional sticker in all four directions), exactly, not sampled. For the levels that practise a sticker, "with" is the share of those belts that contain the sticker and win, "without" the share of the others that win (D85). Regenerate one with `npm run level-lab -- C2-1 --max-length 3`.

| # | Id | Chapter | Win rate | Belts searched | Knockout wins | Note |
|---|---|---|---|---|---|---|
| 1 | C1-1 | 1 | 39.9% | 810 | 30 | gift: the start belt wins |
| 2 | C1-2 | 1 | 52.1% | 810 | 42 | |
| 3 | C1-3 | 1 | 35.9% | 810 | 61 | |
| 4 | C1-4 | 1 | 19.8% | 810 | 66 | player in the top-left corner |
| 5 | C1-5 | 1 | 81.5% | 810 | 68 | |
| 6 | C1-6 | 1 | 32.3% | 810 | 40 | unlocks Hidey Shell |
| 7 | C2-1 | 2 | 21.3% | 1100 | 41 | Shell: with 27.9%, without 18.9% |
| 8 | C2-2 | 2 | 28.2% | 1100 | 46 | |
| 9 | C2-3 | 2 | 49.5% | 1100 | 38 | re-order: Peek-Bonk-Egg 0 of 16 directions, Bonk-Egg-Peek, Egg-Peek-Bonk and Egg-Bonk-Peek 16 of 16; unlocks Rocket Hop |
| 10 | C2-4 | 2 | 11.3% | 2940 | 22 | Rocket Hop: with 11.1%, without 11.5% |
| 11 | C2-5 | 2 | 27.0% | 2940 | 72 | |
| 12 | C2-6 | 2 | 6.0% | 2940 | 104 | edge level: the enemy bonks the start belt across the edge; unlocks Far Peek; hard on purpose |
| 13 | C3-1 | 3 | 41.4% | 6156 | 153 | Far Peek: with 34.1%, without 49.4% (fastest knockout 2 rounds with it, 3 without); kept (D89) |
| 14 | C3-2 | 3 | 23.8% | 6156 | 180 | |
| 15 | C3-3 | 3 | 27.5% | 6156 | 214 | unlocks Dizzy Peek |
| 16 | C3-4 | 3 | 9.7% | 7220 | 164 | Dizzy Peek: with 9.8%, without 9.7% |
| 17 | C3-5 | 3 | 27.3% | 7220 | 262 | six-sticker enemy; unlocks Chase Hop |
| 18 | C4-1 | 4 | 24.5% | 8400 | 293 | Chase Hop: with 30.6%, without 23.6% |
| 19 | C4-2 | 4 | 33.1% | 8400 | 141 | |
| 20 | C4-3 | 4 | 19.5% | 8400 | 212 | |
| 21 | C4-4 | 4 | 5.6% | 8400 | 200 | |
| 22 | C5-1 | 5 | 9.5% | 1100 | 104 | Peek, Bonk, Shell, Rocket Hop |
| 23 | C5-2 | 5 | 2.2% | 1100 | 6 | Far Peek, Bonk, Chase Hop, Egg |
| 24 | C5-3 | 5 | 0.4% | 1452 | 1 | Dizzy Peek, Bonk, Rocket Hop, Shell, Egg; hard on purpose (D89) |
| 25 | C5-4 | 5 | 18.1% | 392 | 71 | Far Peek, Dizzy Peek, Bonk, Shell |
| 26 | C5-5 | 5 | 27.6% | 2940 | 93 | Peek, Bonk, Chase Hop, Rocket Hop, Egg |
| 27 | C5-6 | 5 | 1.5% | 1452 | 4 | Far Peek, Bonk, Egg, Shell, Chase Hop |

How they were found: a throwaway search (deleted) tried random enemy belts, enemy cells and facings, player start cells (middle, edges, corners) and round limits, kept layouts where every belt size can start with both heads at least 4 tiles apart, the start belt loses, and the win rate sits in a band per chapter; then it checked the survivors exactly with `searchWins`. Not measured: belts of 4 to 6 stickers, and any real player. The re-order, edge, solution, start-belt and par claims are asserted in `levels.test.ts`; the win rates and the with/without shares are not (they take minutes), so a rule change shows up there only when this table is regenerated.

The old preset analysis above is kept as history: the campaign no longer uses the four presets (D88).