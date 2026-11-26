# Requirements: Clear feedback and earned speed

## Introduction

Owner feedback after playing the daily puzzle: it is hard to predict what a sticker does, hard to tell whose peek a ping is, and x2 / x4 let a new player skip the animations that teach what each sticker does. This spec fixes the three, using only what the engine already knows plus one additive flag.

- **A. Every outcome says what happened.** Each sticker outcome, success or failure, has its own cue (icon first, no reading needed, WCAG AA in both themes).
- **B. Whose peek is it.** A peek ping, its label and its sound show which side made it.
- **C. Far Peek wrap.** When a peek goes round a board edge, the animation goes round the edge.
- **D. Earned speed.** x2 and x4 unlock after the player has won enough of the campaign.

Out of scope: any engine rule change (peek rule is in `peek-from-head`), new art assets beyond icons drawn with the existing label textures, the Darwin 1961 mode.

Constraints from the project rules: strict TypeScript with no `any`; `src/core` has no React or Three.js; no React state updates inside `useFrame`; anything animated with `animejs` is moved through refs; `src/scene/effects.ts` stays pure data.

## Requirements

### A. Outcome cues

A1. A peek that finds an enemy shows a "spotted" cue on the probed tile (a new `SPOTTED` label), not only a ring. A miss keeps `MISS`.
A2. A peek that misses only because the target is shielded shows a `SHIELDED` cue on the target instead of `MISS`. The core adds an optional boolean `blockedByShield` to the `PEEK_PING` effect (true only for this case; absent or false otherwise). No rule changes.
A3. A Bonk with nothing spotted shows a `NO_TARGET` cue over the attacker (it only wobbled before). `TOO_FAR` stays for out of range.
A4. A Rocket Hop or Chase Hop that is blocked shows a `BLOCKED` cue over the head (it only bumped before).
A5. A Clone Egg with no room shows a `NO_ROOM` cue (it only shook before).
A6. Every new label has a texture in both themes, readable at the size of the existing labels, and a sound cue mapping (reuse an existing cue where one fits).
A7. At the fastest speed (tick 120 ms) cues are capped as today; the `ZZZ` sleep label is not shown when the tick is under 300 ms, so the labels that matter stay readable.

### B. Whose peek

B1. The `RING` cue carries the species of the peeker. The player's ring and the enemy's ring differ in colour and in shape (solid for the player, dashed for the enemy), so they differ without colour.
B2. A peek draws a short beam from the peeker's head to the probed tile, in the peeker's colour, so the origin is visible.
B3. Labels caused by a peek (`SPOTTED`, `MISS`, `SHIELDED`, `LOCK_LOST`) use the peeker's side colour on their badge.
B4. The enemy's peek sound differs from the player's (a different pitch or timbre from the existing recipes).
B5. Colours come from the existing theme palette and pass WCAG AA against both board themes.

### C. Wrap

C1. When a peek's straight line crosses a board edge (the probed tile is on the far side), the beam is drawn as two segments, one to the edge it leaves and one from the opposite edge to the tile.

### D. Earned speed

D1. 1x is always available. 2x unlocks when the campaign level C1-6 (the last of chapter 1) has been won. 4x unlocks when C2-6 (the last of chapter 2) has been won. The two levels are constants that are easy to change.
D2. The rule is derived from saved campaign progress (no new saved flag), so existing players are migrated by their progress and "Reset saved data" locks the speeds again.
D3. The speed button skips locked speeds when it cycles. A locked speed is never selectable by any path; if the current speed becomes locked (progress reset), the game goes to 1x.
D4. While 2x or 4x is locked the button shows a padlock and says which level unlocks the next speed (icon plus short text, accessible name). The button still works for speeds that are unlocked.
D5. The same rule applies on every screen that plays a match: sandbox, campaign, daily, tutorial lessons.
D6. When a win unlocks a speed, the result screen mentions it once (like a newly unlocked sticker).
