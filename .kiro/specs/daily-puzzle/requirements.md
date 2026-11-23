# Requirements: Daily Puzzle

> Spec 5 of 5 in the "game shell" series: mobile-ui -> home-and-settings -> tutorial -> campaign -> **daily-puzzle**. Depends on **campaign** (the level format `CampaignLevel`, the validator, the level lab and the progress helpers), **home-and-settings** (screens, the reserved Today's puzzle button, saved-data reset) and **mobile-ui**. Decisions D1-D27 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read it first.

> **What home-and-settings built (decisions D44-D59):** the home screen (`src/ui/home/HomeScreen.tsx`) already shows this spec's button, marked "not ready yet" (D52): it is the entry with id `daily` in `HOME_SLOTS` (`src/ui/home/homeSlots.ts`); set `ready: true` and give it a real `onSelect`, no layout change needed. The app has two screens, `home` and `game` (`src/store/screenStore.ts`); a new screen means extending that store and `AppShell` (`src/ui/shell/AppShell.tsx`), which keeps the game screen mounted, pauses it when covered, and asks before the browser Back button leaves it (D45). Every saved key must start with `chompchomp.` so Reset saved data clears it (`resetApp` in `src/ui/settings/resetApp.ts` also needs to reset your in-memory store first). The settings sheet is a list of sections (`src/ui/settings/sections.tsx`). Play remembers only Levels 1 to 4 (D53). Overlays use `src/ui/BottomSheet.tsx`; the first board has its own loading screen (`src/ui/loading/`, D55).

> **What the campaign spec built for this one (D78 to D95):** the level format `CampaignLevel` (`src/campaign/types.ts`; its match is a `LessonMatch`, D79), the validator (`validateLevel` in `src/campaign/validate.ts`), the level lab (`searchWins`, `summarize`, `winsByOrder`, `wrapBonks` in `src/campaign/lab/`, and `npm run level-lab`), the star rubric (`starsFor`, D90), progress parsing and saving helpers (`src/campaign/progress.ts`, `progressStorage.ts`; the campaign uses `chompchomp.progress`, a daily store needs its own `chompchomp.` key), the `'CAMPAIGN'` opponent kind (`selectCampaignLevel` in the game store; a daily kind can share `applyOwnMatch`), the sticker states of the toybox (`stickerAvailability`, D91) and a third screen, `adventure` (the screen store now has three screens; the history keeps one app entry, D94). `playFromHome` and `shouldStartTutorialOnPlay` are unchanged (D68).

## Introduction

A daily puzzle gives a reason to come back: one new puzzle every day, the same for everyone, with a streak to keep. Without a server, the puzzle must come from the device.

Two facts from the engine make that safe (see the campaign spec):

- **The engine is deterministic and a match costs about 6 ms**, so a puzzle's stored solution can be checked by simply running it, and an offline search can find solutions for thousands of candidate puzzles.
- **A puzzle is just a level**: an enemy belt, facings, heads, patience, a round limit and a set of allowed stickers. The campaign's `CampaignLevel` already says that.

The problem with "generate a random puzzle at run time" is that a random puzzle may be impossible or trivial, and proving it at run time means a search that is too slow on a phone. So this spec does the generating **offline**, proves every puzzle with the real engine, and ships a **pool** of ready puzzles; at run time the app only looks up today's puzzle by date.

### The twist that makes it a puzzle

Each daily puzzle limits the toolbox: "beat this enemy with only these four stickers" (and sometimes a maximum belt length). A limited toolbox forces a different belt every day and makes solutions short and checkable.

### Included

- A seeded, offline **puzzle generator** and a committed **pool** of verified puzzles (at least 400).
- The date-to-puzzle rule, a local-calendar-day streak, and saved history.
- The Today's puzzle screen and flow (card, play with the limited toolbox, result, next-day timer).
- Tests that run every puzzle's solution through the engine and check the pool and the date logic.

### Out of scope

- A server, accounts, leaderboards or sharing a result.
- Notifications or reminders.
- Rewards beyond the streak counter and stars (no shop, no cosmetics).
- New stickers, rules or art beyond what the card needs. `src/core` is untouched.
- Any attempt to stop a player from changing their device clock.

Constraints from the project rules apply: strict TypeScript, no `any`; `src/core` untouched; React state is never bound to animated transforms; no `setState` in `useFrame`; no camera change without asking the owner.

## Glossary

- **Puzzle**: a `CampaignLevel` plus a `date` slot, a `seed`, a `maxLength` and a difficulty label.
- **Pool**: the ordered list of verified puzzles committed in the repository.
- **Day number**: a whole number counting local calendar days from a fixed start date.
- **Streak**: the number of consecutive local days on which the player won the daily puzzle.

## Requirements

### Requirement 1: One puzzle per day, from a pool

**User Story:** As a player, I want today's puzzle to be the same as my friend's today.

#### Acceptance Criteria

1. A PURE function `dayNumber(localDate)` SHALL return the whole number of calendar days since a fixed start date (`2026-01-01`), computed from the year, month and day numbers, not from timestamps, so it is not affected by daylight-saving changes.
2. A PURE function `puzzleForDay(pool, day)` SHALL return the pool entry at `day mod pool.length`; the same day always gives the same puzzle.
3. THE pool SHALL hold at least 400 puzzles and SHALL be a committed data file (`src/daily/pool.json` or `.ts`), generated by the offline generator, never at run time.
4. A TEST SHALL fail if the pool has fewer than 400 entries, if two entries are identical, or if the ids are not unique.
5. WHEN a player's device date goes backwards (a changed clock), THE app SHALL keep using the later date it has already seen (a saved `lastSeenDate`), so the streak cannot be farmed by moving the clock back and forth; moving the clock forward is not prevented (open question 1 explains the limit).

### Requirement 2: Puzzle format and the limited toolbox

**User Story:** As a player, I want every day to ask a slightly different question.

#### Acceptance Criteria

1. A `DailyPuzzle` SHALL extend `CampaignLevel` with `id` (`D-<index>`), `seed`, `maxLength` (2 to 6), `label` (a difficulty word: `easy`, `medium`, `hard`) and no unlock effects.
2. `allowed` SHALL hold 3 to 5 stickers, and SHALL always include at least one way to find a target (a Peek) and a Mega Bonk or another way to win (the generator checks that a solution exists, requirement 3).
3. THE player's toybox SHALL show only the allowed stickers, and THE belt SHALL not exceed `maxLength`, with a clear note in the card and in the game header ("4 stickers, up to 4 on the belt").
4. THE puzzle SHALL be theme-neutral (no text that names a creature species).
5. THE puzzle SHALL reuse the campaign validator (`validate.ts`) plus daily rules (allowed count, `maxLength` within the belt limits, the solution within `maxLength`).

### Requirement 3: The offline generator and its proof

**User Story:** As the maintainer, I want every puzzle proven winnable, and the pool easy to extend.

#### Acceptance Criteria

1. A COMMAND (`npm run daily-gen -- --count 400 --seed <n>`) SHALL build candidate puzzles from a seeded random generator (a pure function of the seed), run the campaign lab on each, keep those with a difficulty in the wanted range, and write the pool file.
2. A CANDIDATE SHALL be kept only if: the lab found at least one winning belt within `maxLength`; the number of winning belts is within a range per difficulty label (not trivially many, not a single needle); the shortest solution is at most `maxLength`; the match is won within the round limit; and the starting belt does not already win.
3. THE generator SHALL be deterministic: the same seed and parameters always write the same file (a test runs a small generation twice).
4. DIFFICULTY SHALL follow the day of the week (the same label for the same weekday in every week): easy on Monday and Tuesday, medium Wednesday to Friday, hard on the weekend (open question 3). The pool is ordered so that `puzzleForDay` respects this.
5. A TEST SHALL, for every puzzle in the pool, run the stored solution through the engine and assert a win within the limit using only allowed stickers and at most `maxLength` stickers; it SHALL also assert the pool's weekday pattern.
6. THE generator and the lab SHALL run only under Node and SHALL NOT be part of the app bundle.
7. A SHORT document (`docs/daily-pool.md`) SHALL explain how to regenerate or extend the pool, and how many days it covers (a 400-puzzle pool covers a little over a year before it repeats).

### Requirement 4: The daily flow

**User Story:** As a child, I want to tap "Today's puzzle" and play it.

#### Acceptance Criteria

1. THE home screen's reserved **Today's puzzle** button SHALL show a small status: not played today, won today (stars), or the current streak; it SHALL open the Daily screen.
2. THE Daily screen SHALL show: the date, the puzzle's enemy figure and name (theme-neutral), the toolbox as pictures, the belt limit, the streak and the last seven days as small marks, and a large **Play** button; if today was already won, it SHALL show the result and a **Play again** button (practice, no change to the streak).
3. PLAY SHALL start the puzzle on the game screen through the same entry point the campaign uses, with the toybox limited to the allowed stickers and the belt limited to `maxLength`; the enemy belt is read-only.
4. THE belt SHALL be remembered for today's puzzle (saved) so leaving and coming back keeps the attempt; a new day starts clean.
5. WINNING SHALL show the winner banner with stars (the same rubric as the campaign, against the puzzle's par), the streak change, and **Done**; losing SHALL show **Try again**; attempts are unlimited.
6. THERE SHALL be no hint (D107, open question 4): no hint button and no help after lost attempts.
7. WHEN the local date changes while the app is open (midnight) or when it returns from the background, THE Daily screen and the home button SHALL refresh to the new day without a reload.
8. THE daily puzzle SHALL NOT change campaign progress, unlocks or stars, and the campaign SHALL not change the daily results.

### Requirement 5: Streak, stars and history

**User Story:** As a player, I want my streak to be fair and easy to understand.

#### Acceptance Criteria

1. THE streak SHALL increase by one when the player wins the puzzle on a day after a day with a win, start at one after a gap, and SHALL NOT increase twice on the same day.
2. A MISSED day SHALL reset the streak to zero on the next win (and to zero in the display once a full day has passed without a win), unless a grace rule is accepted (open question 2).
3. THE saved data (`chompchomp.daily`) SHALL hold: a version, `lastSeenDate`, `streak`, `bestStreak`, the last 30 days of results (date, stars, rounds, belt length) and today's remembered belt; it SHALL go through the safe storage wrapper (never throws; corrupt data falls back to empty).
4. THE logic (date arithmetic, streak update, history trimming, `lastSeenDate` handling) SHALL be pure functions taking the date as an argument, with tests for: the first win, consecutive days, a gap, the same day twice, a clock moved back, month and year boundaries, leap day, and a daylight-saving week.
5. RESET saved data SHALL clear it.

### Requirement 6: Phones, themes and accessibility

**User Story:** As any player, I want the Daily screen to work everywhere.

#### Acceptance Criteria

1. THE screen and its card SHALL follow the mobile-ui rules (48 px targets, safe areas, no page scroll) and work in both themes.
2. STATES SHALL not rely on color or stars alone: the last-seven-days marks have text labels for screen readers ("Monday, won, 3 stars").
3. FOCUS, contrast, reduced motion and screen-reader labels SHALL meet the project's rules; nothing flashes faster than 3 times per second.
4. THE daily date SHALL be shown in the player's language-neutral form (for example "Tue 14 Oct"), using the browser's date formatting for the current locale.

### Requirement 7: Quality gates

**User Story:** As the maintainer, I want this covered by checks.

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass; the pool proof test SHALL finish in a few seconds (400 solutions at about 6 ms each, a few seconds in total; if slower, the test runs a sample on every run and the full set in the report command).
3. ALL new pure modules (the date arithmetic, the pool lookup, the streak, the daily storage, the generator's seeded functions, the validator) SHALL have Vitest tests in the node environment.
4. A SCRIPTED browser run SHALL play today's puzzle: from the home button to a win and back, then open the screen again to see "won today"; and a run with a faked date to see the next day and a streak of two, at 360 x 640 and 1366 x 768 in both themes, with screenshots.
5. A REAL-DEVICE check on the owner's OnePlus 15 SHALL be reported, or stated as not done.
6. `docs/assets-required.md` SHALL list any art for the Daily card with the placeholders described.

## Open questions (ask the owner; do not assume)

1. **Which date?** Recommendation: the **device's local calendar date**, so each player's "today" rolls over at their own midnight and the streak feels natural. The limit: players in different time zones see the same puzzle at different real moments, and a player can change the device clock forward to see a later puzzle. For a children's game with no leaderboard, that is acceptable. Alternative: UTC, which is the same moment for everyone but rolls over at odd hours for some.
2. **Streak grace.** Recommendation: **one grace day** per week (a missed day does not reset if the previous day and the next day are won), because a streak that breaks after one missed day is discouraging for a young child. Alternative: strict daily streak.
3. **Difficulty by weekday.** Recommendation: easy Monday and Tuesday, medium Wednesday to Friday, hard on the weekend. Alternative: all medium.
4. **Hint.** Recommendation: after three lost tries, fill in the first sticker once. Alternative: no hint, or a hint button available from the start. **Answered: no hint (D107).**
5. **Reward.** Recommendation: nothing beyond the streak counter and stars for now. A small badge at 7, 30 and 100 days is easy to add later. **Answered: nothing beyond the streak and the stars (D108).**
6. **Pool size.** Recommendation: 400 puzzles, a little over a year; regenerate before then. Should the app instead show a gentle "come back tomorrow" when the pool is used up? (It repeats instead; recommended.)
7. **Name.** "Today's puzzle" is the working name. Is there a friendlier name for children (for example "Daily Quest")? **Answered: "Today's puzzle" (D110).**
