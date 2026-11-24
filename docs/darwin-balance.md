# Darwin 1961: preset balance

How the three preset species do against each other, measured with the real engine. This is the evidence for requirement 9.2 and the thresholds in `src/core/darwin/presets/presets.test.ts`.

**How to run it again:** `DARWIN_REPORT=1 npx vitest --run src/core/darwin/presets/presets.report` (about 1,200 games, under a minute). Copy the printed tables here.

**Setup of every game:** 1,000 cells, 2 species, time limit 500,000 instructions, loop limit 2,000, seeds 1 to 50, start-up placement from the seed. "Species 1 grew" means species 1 made at least one copy. "Sibling hand-overs" counts protected probes that passed control between two individuals of the same species (the literal reading, D125).

The presets are **our reconstructions**: the paper describes what they did but gives no code. Source: `src/core/darwin/presets/`.

## Results

|---|---|---|---|
| Hard-shell Virus | 15 | 15 | 16 |
| Replicator | 39 | 6 | 6 |
| Adaptive Hunter | 59 | 12 | 4 |
| Limit | Species 1 vs species 2 | Wins 1-2-draw | Ended by | Rule breaks | Species 1 grew | Sibling hand-overs per game | Mean instructions |
|---|---|---|---|---|---|---|---|
| 20 | hunter vs replicator | 50-0-0 | last-species 50 | 0 | 50 of 50 | 31 | 7048 |
| 20 | replicator vs virus | 0-50-0 | last-species 50 | 0 | 34 of 50 | 39 | 1906 |
| 20 | hunter vs virus | 0-50-0 | last-species 50 | 0 | 21 of 50 | 61 | 2446 |
| 20 | replicator vs replicator | 24-26-0 | last-species 50 | 0 | 50 of 50 | 331 | 60569 |
| 20 | hunter vs hunter | 25-25-0 | last-species 50 | 0 | 50 of 50 | 42 | 8427 |
| 20 | virus vs virus | 0-0-50 | time-out 50 | 0 | 0 of 50 | 16024 | 500000 |
| 10 | hunter vs replicator | 50-0-0 | last-species 50 | 0 | 50 of 50 | 31 | 7488 |
| 10 | replicator vs virus | 5-45-0 | last-species 50 | 0 | 39 of 50 | 64 | 5813 |
| 10 | hunter vs virus | 14-36-0 | last-species 50 | 0 | 27 of 50 | 45 | 3723 |
| 10 | replicator vs replicator | 24-26-0 | last-species 50 | 0 | 50 of 50 | 331 | 60569 |
| 10 | hunter vs hunter | 24-26-0 | last-species 50 | 0 | 50 of 50 | 29 | 7252 |
| 10 | virus vs virus | 31-16-3 | last-species 45, time-out 5 | 0 | 0 of 50 | 128 | 56650 |
| 5 | hunter vs replicator | 46-4-0 | last-species 50 | 0 | 49 of 50 | 14 | 7160 |
| 5 | replicator vs virus | 27-23-0 | last-species 50 | 0 | 41 of 50 | 59 | 11127 |
| 5 | hunter vs virus | 33-17-0 | last-species 50 | 0 | 38 of 50 | 15 | 4064 |
| 5 | replicator vs replicator | 32-18-0 | last-species 50 | 0 | 50 of 50 | 470 | 98389 |
| 5 | hunter vs hunter | 27-23-0 | last-species 50 | 0 | 50 of 50 | 6 | 5320 |
| 5 | virus vs virus | 29-21-0 | last-species 50 | 0 | 0 of 50 | 26 | 4541 |
| 0 | hunter vs replicator | 0-50-0 | last-species 50 | 0 | 0 of 50 | 0 | 3615 |
| 0 | replicator vs virus | 0-50-0 | last-species 50 | 0 | 0 of 50 | 0 | 920 |
| 0 | hunter vs virus | 0-50-0 | last-species 50 | 0 | 0 of 50 | 0 | 855 |
| 0 | replicator vs replicator | 29-21-0 | last-species 50 | 0 | 29 of 50 | 0 | 3693 |
| 0 | hunter vs hunter | 28-22-0 | last-species 50 | 0 | 28 of 50 | 0 | 2491 |
| 0 | virus vs virus | 29-21-0 | last-species 50 | 0 | 0 of 50 | 0 | 1004 |

## What the numbers say

- **The Virus cannot be killed while it protects all 15 cells** (limit 20): it lost no individual in 100 games against the other two, and won all of them. With the limit cut to 10 or 5 it becomes killable (the Replicator wins 5 and 27 of 50), which is why the paper's authors cut the limit.
- **The Replicator reproduces**: it made copies in every game against itself and in 34 of 50 against the Virus (the Virus often kills it first).
- **The Adaptive Hunter beats the Replicator** in 50 of 50 games at limits 20 and 10, and 46 of 50 at 5. It also learns: it starts poking 3 cells deep, the Replicator protects its first 6 cells, and at the end of 50 games the most common poke distance among living Hunters was 7 (534 of 698 individuals), with other lines of descent kept on 3, 5, 9, 11 and 13. These are the paper's "subspecies".
- **Two Viruses can never kill each other** at limit 20 (every probe of a Virus hands control to it), so the game always ends on time as a draw; control passed between Viruses about 16,000 times a game.
- **Limit 0 (no protected cells)**: control never passes by a probe, so only the species that starts (the smallest) ever runs, and it wins. This is a direct result of the 1961 rule that control only moves on a protected probe; the Manual should say so.
- **Games are short**: most end within 2,000 to 60,000 instructions, far below the default limit of 2,000,000. The default speed in the player should be slow enough to watch (task 3.2 and 5.1).

## Original-size arena (10,000 cells, 2,000,000 instructions, 10 seeds, limit 20)

| Species 1 vs species 2 | Wins 1-2-draw | Rule breaks | Mean instructions |
|---|---|---|---|
| hunter vs replicator | 10-0-0 | 0 | 83,300 |
| replicator vs virus | 0-10-0 | 0 | 45,642 |
| hunter vs virus | 0-10-0 | 0 | 194,342 |

## Sizes compared with the paper

| Preset | Paper | Ours | Why |
|---|---|---|---|
| Hard-shell Virus | 15 cells | 15 | Same. |
| Replicator | about 30 instructions | 39 words (30 instructions and 9 data cells) | The paper counts instructions; our data cells (pointer, probe results, counters) are words too. |
| Adaptive Hunter | 44 cells | 59 words (47 instructions and 12 data cells) | It also checks both arena edges, which the 7090 programs did not need to write out the same way. It does not fit in a 400-cell arena (size cap 40). |

Measured on 2026-11-24.
