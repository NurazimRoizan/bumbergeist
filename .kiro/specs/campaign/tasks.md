# Implementation Plan: Campaign (Adventure mode)

Order: data and proof first (types, validator, the lab, the first levels, all pure and tested), then progress and stars, then the store entry point, then the screens (the owner approves the look first), then the checks. After each step the game builds and plays; nothing changes for a player until the entry points are wired in task 5. Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D27 and later; if a spec and the log disagree, the log wins), the home-and-settings, tutorial and mobile-ui specs, `docs/balance-report-v2.md`, and the open questions at the end of this spec's requirements. Stop and ask the owner when a decision is not covered; record answers as new D-numbers.

Dependencies: home-and-settings (screens, the reserved Adventure button, saved-data reset) before task 5; the tutorial before task 5.4; mobile-ui before the phone checks.

- [ ] 1. Definitions and the lab (pure)
  - [ ] 1.1 Create `src/campaign/types.ts`, `validate.ts` and `validate.test.ts` (belt lengths, patience, heads, allowed stickers, start belt and solution only from allowed stickers)
    - _Requirements: 1.1, 1.4_
  - [ ] 1.2 Create `src/campaign/lab/search.ts` and `summary.ts` with tests (a tiny allowed set, short belts, determinism, the budget cut-off reported)
    - _Requirements: 4.1-4.3, 4.5_
  - [ ] 1.3 Create `scripts/level-lab` and the `npm run level-lab` command (check what TypeScript runner the project already has; if none, follow the `balance.report.test.ts` pattern with an environment variable) and print a summary for one level or all
    - _Requirements: 4.4_
  - [ ] 1.4 Use the lab on the four existing opponents with the starter sticker set to record their difficulty and a good order; write the numbers in `docs/balance-report-v2.md` or a new `docs/campaign-balance.md`
    - _Requirements: 3.1, 4.3_
  - [ ] 1.5 Create `src/campaign/levels.ts` with chapter 1 (the four existing opponents, solutions from the lab, blurbs) and `levels.test.ts` (validator, solution wins within the limit, start belt does not win unless `gift`, par matches). **Show the owner the chapter 1 names, blurbs and order and ask open questions 1, 3, 8 and 9 if not yet answered**
    - _Requirements: 1.2, 2.2-2.4, 3.1-3.4_
  - [ ] 1.6 Design and add chapters 2 and 3 (8 new levels) with the lab: for each, search, pick a solution, check the difficulty estimate, and write the level; keep one new idea per level. Show the owner the list before the data is final
    - _Requirements: 2.1-2.5, 3.1-3.4_

- [ ] 2. Progress, stars and unlocks (pure)
  - [ ] 2.1 Create `stars.ts` (the rubric from open question 2) with tests
    - _Requirements: 5.3_
  - [ ] 2.2 Create `progress.ts` (`parseProgress`, `recordResult`, `unlockedLevels`, `unlockedStickers`) with tests for corrupt data, unknown ids, stars never going down, and unlocks derived from won levels
    - _Requirements: 5.1, 5.2, 5.4_
  - [ ] 2.3 Create `progressStorage.ts` (safe read and write of `chompchomp.progress`, never throws) with tests, and hook Reset saved data to clear it
    - _Requirements: 5.1, 5.7_

- [ ] 3. Store entry point
  - [ ] 3.1 Add `'CAMPAIGN'` to `OpponentId` and `startCampaignLevel(level, belt)` to the game store on the same internal rebuild the sandbox uses; the enemy belt is read-only and the sandbox tabs are hidden for it; every existing store test must pass unchanged
    - _Requirements: 7.1, 7.3_
  - [ ] 3.2 Create `campaignStore.ts` (current level, last result, `startLevel`, `retry`, `next`, saving after each finish) with tests against a fake game store
    - _Requirements: 5.1, 7.1, 7.4-7.6_
  - [ ] 3.3 Toybox filter: an `allowedTypes` input from the campaign store (all stickers in the sandbox); hide the stickers that are not allowed or not unlocked (open question 4)
    - _Requirements: 5.5, 5.6_
  - [ ] 3.4 Check on the real store in node: start level 1, run the solution through the store actions, see the win and the saved stars; start level 2 locked and unlocked
    - _Requirements: 5.2, 7.1_

- [ ] 4. Adventure screen
  - [ ] 4.1 Create `mapLayout.ts` with `mapLayout.test.ts` (node positions and path for any width, chapters, the current node)
    - _Requirements: 6.2, 6.4_
  - [ ] 4.2 Create `AdventureScreen.tsx`, `LevelNode.tsx` and `LevelCard.tsx`; themed backdrop, placeholders in code, scroll to the current node, accessible labels ("Level 3, open, 2 stars"). **Show the owner screenshots at 360 x 640 and 1366 x 768 in both themes and STOP for approval of the look**
    - _Requirements: 6.1-6.6, 9.1-9.4_
  - [ ] 4.3 Calm node and star animations with anime.js on refs, none under reduced motion
    - _Requirements: 7.4, 9.4_

- [ ] 5. Flow and integration
  - [ ] 5.1 Wire the home Adventure button, the header level button (opens the map in campaign mode) and the screen state (`adventure` joins `home` and `game`)
    - _Requirements: 6.1, 8.2_
  - [ ] 5.2 Winner banner for campaign: stars row, new-sticker note, Next level and Map; loss: Try again and Map; the hint after two losses if accepted
    - _Requirements: 7.4, 7.5_
  - [ ] 5.3 Remember the last belt per level and apply it on start and retry
    - _Requirements: 7.1, 7.6_
  - [ ] 5.4 Tutorial: the guided run is Level 1; its win records progress; first Play still starts the tutorial when its status is `none`
    - _Requirements: 8.1_
  - [ ] 5.5 Retire `LevelsSheet` for campaign play (keep what the sandbox needs); confirm presets and the sandbox still work
    - _Requirements: 8.3_
  - [ ] 5.6 Check: a scripted run (requirement 10.4) at both sizes in both themes with screenshots
    - _Requirements: 10.4_

- [ ] 6. Verification
  - [ ] 6.1 Run the lab over every level and record the table (winning belts, shortest win, win rate) in the docs; fix any level outside its target
    - _Requirements: 3.1, 4.3_
  - [ ] 6.2 Real phone: the OnePlus 15; ask the owner to play chapter 1 with a young child and report where it was too hard or too easy; tune the data
    - _Requirements: 10.5_
  - [ ] 6.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 10.1-10.3_
  - [ ] 6.4 Update `docs/assets-required.md` (map art, enemy figures, chapter banners), tick every task with a note, record decisions in the log, and note in the daily-puzzle spec which parts it reuses
    - _Requirements: 10.6, 8.5_
