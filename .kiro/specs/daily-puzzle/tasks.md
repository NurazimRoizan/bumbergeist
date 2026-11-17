# Implementation Plan: Daily Puzzle

Order: dates and the streak first (pure and tested), then the generator and the pool (the proof), then the store and the screen (the owner approves the look first), then the checks. After each step the game builds and plays; nothing changes for a player until the entry points are wired in task 5. Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D27 and later; if a spec and the log disagree, the log wins), the campaign spec (level format, validator, lab, store entry point, progress helpers), the home-and-settings spec, and the open questions at the end of this spec's requirements. Stop and ask the owner when a decision is not covered; record answers as new D-numbers.

Dependencies: the campaign's types, validator, lab (campaign tasks 1.1 to 1.3) before task 2; the campaign's store entry point (campaign task 3.1 to 3.3) before task 4; home-and-settings screens before task 5.

- [ ] 1. Dates and streak (pure)
  - [ ] 1.1 Create `src/daily/dates.ts` (`LocalDate`, `dayNumber`, `addDays`, `weekday`, `dateKey`, parse) with `dates.test.ts`: known day numbers, month and year boundaries, a leap day, weekdays of known dates, the same day numbers whatever the time zone and across a daylight-saving week
    - _Requirements: 1.1, 5.4_
  - [ ] 1.2 Create `src/daily/streak.ts` (`recordWin`, `currentStreak`, `trimHistory`, `applyLastSeen`) with `streak.test.ts`: first win, consecutive days, a gap, the same day twice, a clock moved back, the grace rule if accepted. Ask open questions 1 to 3 if they are not answered yet
    - _Requirements: 1.5, 5.1, 5.2, 5.4_
  - [ ] 1.3 Create `dailyStorage.ts` (parse, validate, safe read and write of `chompchomp.daily`, never throws) with tests; hook Reset saved data to clear it
    - _Requirements: 5.3, 5.5_

- [ ] 2. Generator and pool
  - [ ] 2.1 Create `generator/seeded.ts` (reuse the project's seeded random) and `generator/candidates.ts` with tests: the same seed gives the same candidate; allowed sets always include a Peek kind and a way to win
    - _Requirements: 2.2, 3.1, 3.3_
  - [ ] 2.2 Create `generator/generate.ts` and `scripts/daily-gen` (`npm run daily-gen -- --count 406 --seed <n>`): candidate, the campaign lab, keep or drop by the rules in requirement 3.2, write a stable pool file; first run on a small count to tune the win-rate windows per label with real numbers, and note them in the design
    - _Requirements: 3.1, 3.2, 3.4, 3.6_
  - [ ] 2.3 Generate the pool (406 puzzles, 58 weeks) and commit `src/daily/pool.json`; write `docs/daily-pool.md` (how to regenerate and extend, how many days it covers)
    - _Requirements: 1.3, 3.7_
  - [ ] 2.4 Create `pool.ts` (`puzzleForDay`, `labelForWeekday`) and `pool.test.ts`: size, uniqueness, every solution wins within the limit with allowed stickers and within `maxLength`, the start belt loses, weekday labels line up, the validator passes; if the whole proof is slow, run a sample per test run and the whole pool in the report command
    - _Requirements: 1.2, 1.4, 2.5, 3.5, 7.2_

- [ ] 3. The date edge
  - [ ] 3.1 Create `src/daily/clock.ts` (the one function that reads the device date; injectable) and the midnight refresh (a timer for the next local midnight, re-set on `visibilitychange`), with a fake-timer test
    - _Requirements: 4.7_

- [ ] 4. Store and entry
  - [ ] 4.1 Create `dailyStore.ts` (today's puzzle, status, remembered belt, `start`, `finish`, `hint`, refresh) with tests against a fake game store and the fake clock
    - _Requirements: 4.3-4.8, 5.1-5.3_
  - [ ] 4.2 Add the optional `maxBeltLength` input to the campaign store and the dock (default 6) so the belt cannot exceed today's limit; every existing test must pass unchanged
    - _Requirements: 2.3, 4.3_
  - [ ] 4.3 Check in node on the real stores: start today's puzzle, run its solution through the store actions, see the win, the stars and the streak; a second win on the same day does not change the streak; a new day starts clean
    - _Requirements: 4.4, 4.5, 5.1_

- [ ] 5. Screen and flow
  - [ ] 5.1 Create `DailyScreen.tsx`, `DailyCard.tsx` and `WeekMarks.tsx` (date, enemy figure, toolbox chips, belt limit, streak, week marks, Play or result and Play again), placeholders in code. **Show the owner screenshots at 360 x 640 and 1366 x 768 in both themes and STOP for approval of the look; ask open questions 5 and 7 (reward, the name) if not yet answered**
    - _Requirements: 4.2, 6.1-6.4_
  - [ ] 5.2 Wire the home Today's puzzle button with its status line, the `daily` screen state and the header text; the winner banner for a daily win (stars, streak, Done), Try again on a loss, the hint after three losses
    - _Requirements: 4.1, 4.5, 4.6_
  - [ ] 5.3 Check: a scripted run from the home button to a win and back, then "won today" on reopening; a run with a faked date for the next day and a streak of two; both themes at both sizes with screenshots
    - _Requirements: 7.4_

- [ ] 6. Verification
  - [ ] 6.1 Real phone: the OnePlus 15 in Chrome, including leaving the app open across midnight if practical (or by faking the date); record the result, or state it was not done
    - _Requirements: 7.5_
  - [ ] 6.2 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 7.1-7.3_
  - [ ] 6.3 Update `docs/assets-required.md` (the Daily card art), tick every task with a note, and record decisions in the log
    - _Requirements: 7.6_
