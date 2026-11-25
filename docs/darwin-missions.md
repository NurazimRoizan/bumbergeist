# Darwin 1961: missions

The eight missions of the Darwin mode (spec `darwin-playable`, requirement 4) and how sample creatures score in them. Missions are defined in `src/core/darwin/missions/index.ts`; `missions.test.ts` checks that each reference creature earns three stars, an empty creature none, and the starter creature three in mission 1.

**How to run it again:** `DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/missions.report`. It prints one row per mission with stars (`3*`), winner (`w1` is the player), the instruction count, cells held, copies made, own creatures lost and body size.

Every mission has a fixed seed (1961), so the same creature always gets the same stars. Nothing is locked (D138).

## The missions

| # | Mission | Opponent | Rules | One star | Two stars | Three stars |
|---|---|---|---|---|---|---|
| 1 | Wake up | Sleepy Sam (looks, never attacks) | 1,000 cells, limit 20 | Win | before instruction 30,000 | before 10,000 |
| 2 | Grow | Sleepy Sam | 2,000 cells (room to grow), 100,000 instructions | 1 copy | 10 copies | 25 copies |
| 3 | Look after the family | Sleepy Sam | 1,000 cells | Win | and 5 copies | and 5 copies, none of your own lost |
| 4 | Hard shell | Hard-shell Virus | limit 20, 100,000 instructions | Alive at the end | with 30 cells | with 60 cells |
| 5 | Crack the shell | Hard-shell Virus | limit 5 | Win | before 100,000 | before 30,000 |
| 6 | Small and quick | Adaptive Hunter | limit 0 (nobody hides) | Win | body of 25 cells or less | 20 or less |
| 7 | Beat the Replicator | Replicator | 1,000 cells | Win | holding 300 cells | holding 600 |
| 8 | Beat the Hunter | Adaptive Hunter | 1,000 cells | Win | holding 300 cells | holding 600 |

## Stars of sample creatures

"Starter" is the creature a new player gets (Look around 7, If enemy: Attack, hide 6). The other columns are the three presets built from blocks (`presetBrains.ts`). The reference creature of each mission earns three stars.

| Mission | Empty brain | Starter | Virus brain | Replicator brain | Hunter brain | Reference |
|---|---|---|---|---|---|---|
| Wake up | 0 | 3 | 3 | 3 | 3 | 3 (starter) |
| Grow | 0 | 0 | 0 | 3 | 2 | 3 (Replicator) |
| Look after the family | 0 | 1 | 1 | 3 | 3 | 3 (Replicator) |
| Hard shell | 0 | 0 | 3 | 0 | 0 | 3 (hide 20, Look around) |
| Crack the shell | 0 | 0 | 0 | 3 | 3 | 3 (Replicator) |
| Small and quick | 0 | 3 | 3 | 1 | 0 | 3 (starter, hide 0) |
| Beat the Replicator | 0 | 1 | 1 | 0 | 3 | 3 (Hunter) |
| Beat the Hunter | 0 | 0 | 1 | 0 | 3 | 3 (Hunter) |

## What the numbers say

- **The ladder works without gating.** The starter creature gets 3 stars in mission 1 and fails missions 2 and 4, which need a new idea (copying, hiding). The famous creatures each fail at least one mission, so no single brain wins everything.
- **Missions 7 and 8 score cells held, not speed.** The Hunter brain removes the Replicator fast, so a speed target was too easy; holding the arena needs copying as well as fighting.
- **An empty brain gets nothing anywhere:** it never asks the umpire anything, so it is removed after 2,000 instructions (the loop limit).
- **Speed:** every reference game ends in under 90 ms with no drawing (task 8.1), so the Test button gives an answer at once.

Measured with the engine at the end of darwin-playable task 6.1.
