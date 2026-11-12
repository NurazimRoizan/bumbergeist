# Balance report: core v1 vs core v2

How to regenerate (PowerShell):

```
$env:BALANCE_REPORT=1; npx vitest --run src/core/balance.report.test.ts; Remove-Item Env:BALANCE_REPORT
```

Matches are deterministic (no randomness in the engine), so each row is a single game, not a win rate. "Tiles" is Player/Enemy living tiles at the end. The Player belts are written without directions; in v2 each directional sticker uses its default direction (Peeks and Clone: right, Rocket Hop: left).

## Before (v1 engine, 1D ring)

Captured before any v2 change.

| Opponent | Player belt | Winner | Rounds | How | Tiles (P/E) |
|---|---|---|---|---|---|
| L1 Sleepy Blob | HOP, BONK, EGG (default) | PLAYER | 21 | knockout | 6/0 |
| L1 Sleepy Blob | FAR, BONK | PLAYER | 20 | knockout | 2/0 |
| L1 Sleepy Blob | HOP, FAR, SPIN, BONK, EGG, SHELL | PLAYER | 60 | time | 24/18 |
| L1 Sleepy Blob | SHELL, SLIDE | ENEMY | 60 | time | 2/3 |
| L2 Bunny Swarm | HOP, BONK, EGG (default) | PLAYER | 20 | knockout | 3/0 |
| L2 Bunny Swarm | FAR, BONK | PLAYER | 20 | knockout | 2/0 |
| L2 Bunny Swarm | HOP, FAR, SPIN, BONK, EGG, SHELL | ENEMY | 12 | knockout | 0/8 |
| L2 Bunny Swarm | SHELL, SLIDE | ENEMY | 60 | time | 2/4 |
| L3 Lil' Bonker | HOP, BONK, EGG (default) | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | FAR, BONK | PLAYER | 20 | knockout | 2/0 |
| L3 Lil' Bonker | HOP, FAR, SPIN, BONK, EGG, SHELL | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | SHELL, SLIDE | ENEMY | 15 | knockout | 0/2 |
| L4 Sneaky Fox | HOP, BONK, EGG (default) | PLAYER | 20 | knockout | 3/0 |
| L4 Sneaky Fox | FAR, BONK | PLAYER | 20 | knockout | 2/0 |
| L4 Sneaky Fox | HOP, FAR, SPIN, BONK, EGG, SHELL | ENEMY | 4 | knockout | 0/4 |
| L4 Sneaky Fox | SHELL, SLIDE | ENEMY | 60 | time | 2/4 |

Observations on v1:
- Against the default belt the Player wins L1, L2 and L4 by knockout around round 20, and **loses L3 in 4 rounds**. L3 ("Tiny and tricky!") is therefore hard for the default belt, not unbeatable: `FAR, BONK` beats it.
- Defensive belts (`SHELL, SLIDE`) cannot win; they only survive to the time limit or lose.
- **Frog Peek coverage imbalance:** `PEEK_HOP` moves its scan cursor by +2 on a ring of 64 cells, so from a head on an even address it only ever probes the 32 even addresses (a head on an odd address, e.g. the Enemy's at 49, only the odd ones). Far Scope (+5) is coprime with 64 and reaches all 64. This is fixed in v2 by `advanceCursor`.

## After (v2 engine, default directions)

Same harness, run after tasks 1-7 of the v2 spec. "Player faces" is the Player's start facing (the Enemy always starts facing left in presets). The `LEFT` rows with plain belts are directly comparable with the "before" table; the `DOWN` rows and the last two belts (`HOP down, BONK, EGG down` and `FAR up, BONK`) are new in v2.

| Opponent | Player belt | Player faces | Winner | Rounds | How | Tiles (P/E) |
|---|---|---|---|---|---|---|
| L1 Sleepy Blob | HOP, BONK, EGG (default) | LEFT | PLAYER | 32 | knockout | 15/0 |
| L1 Sleepy Blob | HOP, BONK, EGG (default) | DOWN | PLAYER | 46 | knockout | 18/0 |
| L1 Sleepy Blob | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L1 Sleepy Blob | FAR, BONK | DOWN | PLAYER | 46 | knockout | 2/0 |
| L1 Sleepy Blob | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | DRAW | 60 | time | 18/18 |
| L1 Sleepy Blob | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 60 | time | 6/18 |
| L1 Sleepy Blob | SHELL, SLIDE | LEFT | ENEMY | 60 | time | 2/3 |
| L1 Sleepy Blob | SHELL, SLIDE | DOWN | ENEMY | 60 | time | 2/3 |
| L1 Sleepy Blob | HOP down, BONK, EGG down | LEFT | PLAYER | 60 | time | 18/6 |
| L1 Sleepy Blob | HOP down, BONK, EGG down | DOWN | PLAYER | 5 | knockout | 3/0 |
| L1 Sleepy Blob | FAR up, BONK | LEFT | PLAYER | 6 | knockout | 2/0 |
| L1 Sleepy Blob | FAR up, BONK | DOWN | PLAYER | 6 | knockout | 2/0 |
| L2 Bunny Swarm | HOP, BONK, EGG (default) | LEFT | ENEMY | 12 | knockout | 0/8 |
| L2 Bunny Swarm | HOP, BONK, EGG (default) | DOWN | ENEMY | 11 | knockout | 0/8 |
| L2 Bunny Swarm | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L2 Bunny Swarm | FAR, BONK | DOWN | ENEMY | 11 | knockout | 0/8 |
| L2 Bunny Swarm | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | ENEMY | 12 | knockout | 0/8 |
| L2 Bunny Swarm | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 11 | knockout | 0/8 |
| L2 Bunny Swarm | SHELL, SLIDE | LEFT | ENEMY | 60 | time | 2/4 |
| L2 Bunny Swarm | SHELL, SLIDE | DOWN | ENEMY | 60 | time | 2/4 |
| L2 Bunny Swarm | HOP down, BONK, EGG down | LEFT | ENEMY | 12 | knockout | 0/8 |
| L2 Bunny Swarm | HOP down, BONK, EGG down | DOWN | PLAYER | 5 | knockout | 3/0 |
| L2 Bunny Swarm | FAR up, BONK | LEFT | PLAYER | 6 | knockout | 2/0 |
| L2 Bunny Swarm | FAR up, BONK | DOWN | PLAYER | 6 | knockout | 2/0 |
| L3 Lil' Bonker | HOP, BONK, EGG (default) | LEFT | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | HOP, BONK, EGG (default) | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L3 Lil' Bonker | FAR, BONK | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | SHELL, SLIDE | LEFT | DRAW | 60 | time | 2/2 |
| L3 Lil' Bonker | SHELL, SLIDE | DOWN | DRAW | 60 | time | 2/2 |
| L3 Lil' Bonker | HOP down, BONK, EGG down | LEFT | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | HOP down, BONK, EGG down | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | FAR up, BONK | LEFT | PLAYER | 22 | knockout | 2/0 |
| L3 Lil' Bonker | FAR up, BONK | DOWN | ENEMY | 2 | knockout | 0/2 |
| L4 Sneaky Fox | HOP, BONK, EGG (default) | LEFT | PLAYER | 20 | knockout | 3/0 |
| L4 Sneaky Fox | HOP, BONK, EGG (default) | DOWN | ENEMY | 5 | knockout | 0/4 |
| L4 Sneaky Fox | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L4 Sneaky Fox | FAR, BONK | DOWN | ENEMY | 5 | knockout | 0/4 |
| L4 Sneaky Fox | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | ENEMY | 4 | knockout | 0/4 |
| L4 Sneaky Fox | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 5 | knockout | 0/4 |
| L4 Sneaky Fox | SHELL, SLIDE | LEFT | ENEMY | 60 | time | 2/4 |
| L4 Sneaky Fox | SHELL, SLIDE | DOWN | ENEMY | 60 | time | 2/4 |
| L4 Sneaky Fox | HOP down, BONK, EGG down | LEFT | ENEMY | 34 | knockout | 0/4 |
| L4 Sneaky Fox | HOP down, BONK, EGG down | DOWN | PLAYER | 5 | knockout | 3/0 |
| L4 Sneaky Fox | FAR up, BONK | LEFT | PLAYER | 6 | knockout | 2/0 |
| L4 Sneaky Fox | FAR up, BONK | DOWN | ENEMY | 5 | knockout | 0/4 |

### What changed, and why

Controlled experiment: with the Frog Peek parity switch temporarily turned off, the v2 engine reproduced the v1 table **exactly** for the plain belts facing left (default belt: L1 win r21, L2 win r20, L3 loss r4, L4 win r20). So the migration itself (torus, belt model, snake bodies, clone windows with the default RIGHT direction) is behavior-preserving for the default setup, and everything that differs from v1 in the table comes from the **Frog Peek coverage fix**.

With the fix, `PEEK_HOP` reaches both parities, which helps whoever uses it, including the Enemy:

| Default belt (HOP, BONK, EGG), facing left | v1 | v2 |
|---|---|---|
| L1 Sleepy Blob | win, round 21 | win, round 32 (slower: Sleepy's lone Frog Peek now also finds the Player) |
| L2 Bunny Swarm | **win, round 20** | **loss, round 12** |
| L3 Lil' Bonker | loss, round 4 | loss, round 4 (unchanged) |
| L4 Sneaky Fox | win, round 20 | win, round 20 |

Other observations:
- `SHELL, SLIDE` still cannot win (defensive only): it loses or draws at the time limit.
- Facing down changes the opening a lot (the Player starts in column 0 and the Enemy in row 6), so some matchups flip, for example the default belt loses to L4 when facing down. This is a layout effect, not a bug; facing is an opt-in setup choice.
- **Problem found:** the starter belt now loses to Level 2, which it beat in v1. Level 2 is meant to be the gentle step after the tutorial level. Nothing is unwinnable (`FAR, BONK` beats L2 facing left in 20 rounds), and no preset became trivial, so this is a tuning question, not a defect.

### Level 2 tuning (applied)

The owner chose to try a different Level 2 belt rather than leave it or make both Frog Peeks look left. A search over 192 variants of the Level 2 shape (two Frog Peeks, Clone Egg, Mega Bonk, in the three orders that keep the hammer last, each Peek and the egg in any of the four directions) kept those where the starter belt (HOP, BONK, EGG) **and** `FAR, BONK` both win in both facings, with every match lasting at least 10 rounds. 118 of the 192 qualified. From those, the chosen belt changes only one thing about today's Level 2:

> **Level 2 now: Frog Peek (right), Frog Peek (up), Clone Egg (right), Mega Bonk.**

Reasons: it is the smallest change (the second Frog Peek looks up instead of right); the starter belt wins at round 20 (left) and 16 (down), the same as v1; `FAR, BONK` wins at round 20 in both facings; and it still beats the careless 6-sticker belt (round 55 by knockout facing left, a territory win at the time limit facing down), which keeps Level 2 a real opponent. Sticker list, name and description are unchanged.

Other candidates are possible; the search is quick to repeat if Level 2 should feel different.

### Final table with the tuned Level 2

| Opponent | Player belt | Player faces | Winner | Rounds | How | Tiles (P/E) |
|---|---|---|---|---|---|---|
| L1 Sleepy Blob | HOP, BONK, EGG (default) | LEFT | PLAYER | 32 | knockout | 15/0 |
| L1 Sleepy Blob | HOP, BONK, EGG (default) | DOWN | PLAYER | 46 | knockout | 18/0 |
| L1 Sleepy Blob | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L1 Sleepy Blob | FAR, BONK | DOWN | PLAYER | 46 | knockout | 2/0 |
| L1 Sleepy Blob | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | DRAW | 60 | time | 18/18 |
| L1 Sleepy Blob | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 60 | time | 6/18 |
| L1 Sleepy Blob | SHELL, SLIDE | LEFT | ENEMY | 60 | time | 2/3 |
| L1 Sleepy Blob | SHELL, SLIDE | DOWN | ENEMY | 60 | time | 2/3 |
| L1 Sleepy Blob | HOP down, BONK, EGG down | LEFT | PLAYER | 60 | time | 18/6 |
| L1 Sleepy Blob | HOP down, BONK, EGG down | DOWN | PLAYER | 5 | knockout | 3/0 |
| L1 Sleepy Blob | FAR up, BONK | LEFT | PLAYER | 6 | knockout | 2/0 |
| L1 Sleepy Blob | FAR up, BONK | DOWN | PLAYER | 6 | knockout | 2/0 |
| L2 Bunny Swarm | HOP, BONK, EGG (default) | LEFT | PLAYER | 20 | knockout | 3/0 |
| L2 Bunny Swarm | HOP, BONK, EGG (default) | DOWN | PLAYER | 16 | knockout | 3/0 |
| L2 Bunny Swarm | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L2 Bunny Swarm | FAR, BONK | DOWN | PLAYER | 20 | knockout | 2/0 |
| L2 Bunny Swarm | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | ENEMY | 55 | knockout | 0/8 |
| L2 Bunny Swarm | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 60 | time | 6/8 |
| L2 Bunny Swarm | SHELL, SLIDE | LEFT | ENEMY | 60 | time | 2/4 |
| L2 Bunny Swarm | SHELL, SLIDE | DOWN | ENEMY | 60 | time | 2/4 |
| L2 Bunny Swarm | HOP down, BONK, EGG down | LEFT | PLAYER | 38 | knockout | 3/0 |
| L2 Bunny Swarm | HOP down, BONK, EGG down | DOWN | PLAYER | 5 | knockout | 3/0 |
| L2 Bunny Swarm | FAR up, BONK | LEFT | PLAYER | 6 | knockout | 2/0 |
| L2 Bunny Swarm | FAR up, BONK | DOWN | PLAYER | 6 | knockout | 2/0 |
| L3 Lil' Bonker | HOP, BONK, EGG (default) | LEFT | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | HOP, BONK, EGG (default) | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L3 Lil' Bonker | FAR, BONK | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | SHELL, SLIDE | LEFT | DRAW | 60 | time | 2/2 |
| L3 Lil' Bonker | SHELL, SLIDE | DOWN | DRAW | 60 | time | 2/2 |
| L3 Lil' Bonker | HOP down, BONK, EGG down | LEFT | ENEMY | 4 | knockout | 0/2 |
| L3 Lil' Bonker | HOP down, BONK, EGG down | DOWN | ENEMY | 2 | knockout | 0/2 |
| L3 Lil' Bonker | FAR up, BONK | LEFT | PLAYER | 22 | knockout | 2/0 |
| L3 Lil' Bonker | FAR up, BONK | DOWN | ENEMY | 2 | knockout | 0/2 |
| L4 Sneaky Fox | HOP, BONK, EGG (default) | LEFT | PLAYER | 20 | knockout | 3/0 |
| L4 Sneaky Fox | HOP, BONK, EGG (default) | DOWN | ENEMY | 5 | knockout | 0/4 |
| L4 Sneaky Fox | FAR, BONK | LEFT | PLAYER | 20 | knockout | 2/0 |
| L4 Sneaky Fox | FAR, BONK | DOWN | ENEMY | 5 | knockout | 0/4 |
| L4 Sneaky Fox | HOP, FAR, SPIN, BONK, EGG, SHELL | LEFT | ENEMY | 4 | knockout | 0/4 |
| L4 Sneaky Fox | HOP, FAR, SPIN, BONK, EGG, SHELL | DOWN | ENEMY | 5 | knockout | 0/4 |
| L4 Sneaky Fox | SHELL, SLIDE | LEFT | ENEMY | 60 | time | 2/4 |
| L4 Sneaky Fox | SHELL, SLIDE | DOWN | ENEMY | 60 | time | 2/4 |
| L4 Sneaky Fox | HOP down, BONK, EGG down | LEFT | ENEMY | 34 | knockout | 0/4 |
| L4 Sneaky Fox | HOP down, BONK, EGG down | DOWN | PLAYER | 5 | knockout | 3/0 |
| L4 Sneaky Fox | FAR up, BONK | LEFT | PLAYER | 6 | knockout | 2/0 |
| L4 Sneaky Fox | FAR up, BONK | DOWN | ENEMY | 5 | knockout | 0/4 |