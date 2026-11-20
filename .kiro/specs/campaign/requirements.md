# Requirements: Campaign (Adventure mode)

> Spec 4 of 5 in the "game shell" series: mobile-ui -> home-and-settings -> tutorial -> **campaign** -> daily-puzzle. (The earlier plan said four specs; campaign and daily mode are two, so the series has five.) Depends on **home-and-settings** (screens, the reserved Adventure button, saved-data reset), **tutorial** (Level 1 is the tutorial's level) and **mobile-ui** (phone layout). Decisions D1-D27 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read it first. The **daily-puzzle** spec reuses the level format and the level lab defined here.

> **What home-and-settings built (decisions D44-D59):** the home screen (`src/ui/home/HomeScreen.tsx`) already shows this spec's button, marked "not ready yet" (D52): it is the entry with id `campaign` in `HOME_SLOTS` (`src/ui/home/homeSlots.ts`); set `ready: true` and give it a real `onSelect`, no layout change needed. The app has two screens, `home` and `game` (`src/store/screenStore.ts`); a new screen means extending that store and `AppShell` (`src/ui/shell/AppShell.tsx`), which keeps the game screen mounted, pauses it when covered, and asks before the browser Back button leaves it (D45). Every saved key must start with `chompchomp.` so Reset saved data clears it (`resetApp` in `src/ui/settings/resetApp.ts` also needs to reset your in-memory store first). The settings sheet is a list of sections (`src/ui/settings/sections.tsx`). Play remembers only Levels 1 to 4 (D53). Overlays use `src/ui/BottomSheet.tsx`; the first board has its own loading screen (`src/ui/loading/`, D55).

> **What the tutorial spec built (D60-D72, read first):** the tutorial is a course of five lessons with their own opponents (not Levels 1 to 4, D67), stored as data in `src/tutorial/tutorialBelts.ts` and played through a new opponent kind `'LESSON'` in the game store (`selectLesson`, D63; the Levels sheet and the remembered level ignore it). The campaign may use exactly these, from `src/tutorial/entry.ts`: `startTutorial(lessonId?)` (starts a lesson, lesson 1 by default; false when it has no script), `tutorialProgress()` (`{ [lessonId]: 'done' | 'skipped' }`, saved in `chompchomp.tutorial`) and `hasSeenTutorial(progress)`. Whether the lessons become chapter 0 of the campaign is this spec's decision (D65). The first Play from the home screen goes through `playFromHome()` and `shouldStartTutorialOnPlay` in `src/tutorial/firstPlay.ts`, which the daily-puzzle spec may change to start the daily challenge instead (D68). Two stickers are shown as "Peek" and "Far Peek" (D72, `stickerName` in `src/ui/stickerCopy.ts`); campaign text should use those names.

> **Decisions made during this spec (D78 to D89, in the log; they win over the text below):** lessons stay separate, with one Learn node on the map (D78, replaces 8.1); a level carries a `LessonMatch` (D79); more than 12 levels, introduced slowly (D81); no hand-feeding, one re-order level (D82); placeholder names (D83); chapter 1 for a 5-year-old (D84); new stickers are a reward, not a requirement (D85, replaces the required part of 2.2); a fifth chapter limits stickers per level (D86); varied start cells and an over-the-edge level (D87); the campaign does not reuse the four presets (D88, replaces 1.2 and 2.1's 'chapter 1 being the four existing opponents'); 27 levels approved (D89); stars (D90); locked stickers (D91, D92); map look (D93); Back on the map (D94); hints (D95); the Levels button replaced by Campaign and Play continuing the campaign (D96, replaces 8.3).

## Introduction

Today the game has four opponents (Sleepyhead, Copy Crowd, Lil' Bonker, Sneaky Snoop) in `src/core/presets.ts`, picked from a sheet, plus the Custom Sandbox. There is no order, no progress, no stars, no reason to come back, and every sticker is available from the first minute.

What the engine gives us (checked while writing this spec):

- **The engine is deterministic.** There is no randomness in `src/core`. A match is a pure function of: the two belts, the starting facings, the starting head cells, the peek patience and the round limit (`createInitialState(playerBelt, enemyBelt, maxRounds, facing, heads, patience)`). So a level is **data**, and a level can be **proven winnable by running a stored solution**.
- **A match costs about 6 ms** to simulate to the end (60 rounds, measured on this machine), so a search over thousands of belts is practical in an offline script, and checking one solution at run time is free.
- **Belt length is critter size.** A belt has 2 to 6 stickers and the critter has that many tiles. So "fewer stickers" means a smaller critter, a useful lever for stars and for level design.
- The store already builds a match from a custom enemy belt, facings, start heads and patience (the Custom Sandbox does this). A campaign level needs the same inputs plus rules the sandbox does not have: the enemy is fixed (not editable), only some stickers are allowed, and the result is recorded.

This spec adds a **campaign of levels in chapters**, each level teaching or testing one idea, with **stars**, **progress**, **sticker unlocks**, a **level map** screen, and a **level lab** (an offline search tool and its tests) so levels are balanced by evidence and not by hope.

### Included

- A level definition format (pure data) and a first set of levels in chapters; levels 1 to 4 are the existing four opponents.
- A level lab: a pure search over belts, used by tests and by an offline report, to prove levels winnable and measure their difficulty.
- Progress, stars and sticker unlocks, saved locally.
- The Adventure screen (a map of levels) and the level flow (start, win with stars, next level, try again).
- Changes in the toybox so only allowed or unlocked stickers can be used in a level.
- The tutorial link: a "Learn" node on the map (D78).

### Out of scope

- The daily puzzle (its own spec).
- New stickers, new rules or a new engine. `src/core` is untouched; levels are built from the existing stickers and settings.
- Accounts, cloud saves, leaderboards, shop or rewards beyond stars and unlocks.
- New art beyond what the map needs (placeholders drawn in code, listed in `docs/assets-required.md`).
- Story text or voice (a short blurb per level, theme-neutral per D14).

Constraints from the project rules apply: strict TypeScript, no `any`; `src/core` untouched; React state is never bound to animated transforms; no `setState` in `useFrame`; no camera change without asking the owner.

## Glossary

- **Level**: one match set-up (enemy belt, facings, start heads, patience, round limit, allowed stickers, a starting player belt) plus its text and its stored solution.
- **Chapter**: a group of levels with one theme of ideas.
- **Allowed stickers**: the stickers a level lets the player put on the belt.
- **Solution**: a belt, stored with the level, that wins it; it proves the level can be won and sets the par.
- **Par**: the reference result from the solution (rounds, belt length) that stars are measured against.
- **Level lab**: the search tool that finds winning belts for a level.
- **Unlock**: a sticker becoming available in the toybox in every level and in the sandbox after a certain level is won.

## Requirements

### Requirement 1: Level definitions

**User Story:** As a designer, I want a level to be a small piece of data.

#### Acceptance Criteria

1. A `CampaignLevel` type SHALL hold: `id`, `chapter`, `number` (1-based, global), `name` and `blurb` (theme-neutral, D14, and never claiming an opponent is unbeatable), the enemy belt, the start facings, optional start head cells, peek patience for each species, the round limit, `allowed` stickers (a list), the player's `startBelt`, and a `solution` belt.
2. THE levels SHALL live in `src/campaign/levels.ts` as data; no level logic SHALL be added to `src/core`, and the existing four presets stay where they are. Campaign levels 1 to 4 SHALL use the same enemy belts as the presets (they reference them, not copy them), so the tutorial and the balance report stay valid.
3. A level SHALL be buildable into a match with the existing engine call (`createInitialState` or `buildMatch`) using only its own fields and the player's belt.
4. EVERY level SHALL pass a pure validator (belt lengths 2 to 6, patience within the allowed range, start heads on the board, `allowed` not empty, the starting belt and the solution made only of allowed stickers).

### Requirement 2: Chapters and the first set of levels

**User Story:** As a player, I want each level to teach one new thing and get a little harder.

#### Acceptance Criteria

1. THE first release SHALL have at least 12 levels in 3 chapters of 4 (open question 1), with chapter 1 being the four existing opponents.
2. EACH level SHALL introduce at most one new idea (a new sticker, a direction trick, a bigger enemy, a faster enemy), named in the level's data (`teaches`).
3. THE sticker order SHALL start with Frog Peek, Mega Bonk and Clone Egg (chapter 1, matching the tutorial), then Hidey Shell and Rocket Hop, then Far Scope, Dizzy Peek and Chase Hop, so a player meets the stickers gradually (open question 3).
4. A level's blurb SHALL be at most 12 words, and its name at most 3 words; both SHALL be in one data module so they can be edited and translated.
5. THE enemy characters SHALL use the existing themed creatures (Pumpkins in dark, Crabs in light); no new creature models are added by this spec.

### Requirement 3: Levels are proven by tests

**User Story:** As the maintainer, I want to know every level can be won, and which are trivial.

#### Acceptance Criteria

1. A TEST SHALL run every level's `solution` through the engine against the level's enemy, and assert the Player wins within the round limit, using only allowed stickers.
2. A TEST SHALL assert the level's `startBelt` does NOT already win (except where the level is marked `gift: true` for the first level of a chapter), so a level always asks the player to do something.
3. A TEST SHALL assert each level's par (rounds and belt length) equals what its solution produces, so a changed rule updates or breaks the data loudly.
4. THE tests SHALL run in the Vitest node environment and finish in a few seconds for the whole set.

### Requirement 4: Level lab

**User Story:** As a designer, I want to search for winning belts and see how hard a level is.

#### Acceptance Criteria

1. A PURE function `searchWins(level, options)` in `src/campaign/lab/` SHALL enumerate belts made of the level's allowed stickers (every direction for directional ones), up to a given length, run each through the engine, and return the winning belts with their rounds and how they won, within a budget of matches or milliseconds.
2. IT SHALL prune what it can (for example it SHALL skip belts that the engine rejects, and it MAY skip belts that repeat a smaller belt) and SHALL report when the budget ran out before the search finished.
3. A SUMMARY function SHALL give: the number of winning belts found, the shortest winning belt, the fastest win, and a difficulty estimate (the share of searched belts that win, in percent).
4. A COMMAND (`npm run level-lab -- <levelId>`) SHALL print the summary for one level or for all levels; it runs under Node and is not part of the app bundle.
5. THE search SHALL have tests on small cases (a tiny allowed set and short belts) and on determinism (the same input gives the same output).
6. THE lab SHALL be used by the daily-puzzle spec to prove its puzzles.

### Requirement 5: Progress, stars and unlocks

**User Story:** As a player, I want to see what I have done and what is next.

#### Acceptance Criteria

1. PROGRESS SHALL be saved in `chompchomp.progress`: a version and, per level, the best stars, the best rounds and the shortest winning belt, through the safe storage wrapper (never throws; corrupt data falls back to empty progress).
2. WINNING level N SHALL unlock level N + 1; any unlocked level SHALL be replayable; level 1 is unlocked from the start.
3. STARS SHALL follow a rubric kept in one pure function with tests (open question 2; recommended: 1 star for a win, 2 for a win by knockout, 3 for a knockout at or under the level's par rounds).
4. A STICKER SHALL unlock in the toybox when the level that introduces it is won (the `unlocks` field of the level); the set of unlocked stickers SHALL be derived from progress, not saved separately.
5. A LEVEL SHALL only allow the stickers in its `allowed` list intersected with the unlocked set; the toybox SHALL show only those (open question 4: hidden or shown locked).
6. THE Custom Sandbox SHALL have every sticker available from the start (recommended; open question 5).
7. RESET saved data (home-and-settings) SHALL clear the progress.

### Requirement 6: Adventure screen (the map)

**User Story:** As a child, I want a path of levels I can tap.

#### Acceptance Criteria

1. THE home screen's reserved **Adventure** button SHALL open the Adventure screen; the screen SHALL have a Home button.
2. THE map SHALL show the levels as nodes along a path in chapters: each node shows its number, its stars (0 to 3) and its state (locked, open, current), with the next level drawn largest and gently highlighted.
3. TAPPING an open node SHALL show a small card with the level's name, blurb, the enemy figure, the allowed stickers (as pictures) and a large **Play** button; tapping a locked node SHALL show why it is locked in at most 6 words.
4. THE map SHALL fit a 360 x 640 phone with vertical scrolling inside the map only, and a desktop with a sensible maximum width; targets are at least 56 px.
5. THE map SHALL use the themed palette, fonts and backdrop; the node art is drawn in code (placeholders).
6. THE current chapter SHALL be scrolled into view when the screen opens; the scroll position SHALL not reset when returning from a level.

### Requirement 7: Playing a level

**User Story:** As a player, I want to know what I am doing and what happens when I win or lose.

#### Acceptance Criteria

1. STARTING a level SHALL select it, apply its enemy, facings, heads, patience and round limit, set the player's belt to the last belt used on that level (or the level's `startBelt` the first time), and go to the game screen.
2. THE game screen's header SHALL show the level's number and name; the belt rules (2 to 6 stickers) and the sticker-add flow stay as they are, limited to the allowed stickers.
3. THE enemy belt SHALL NOT be editable in a campaign level (as with a preset today), and the Custom Sandbox tabs SHALL not appear.
4. WINNING SHALL show the winner banner with the stars earned (animated one by one, none under reduced motion), the best-so-far comparison, any sticker unlocked ("New sticker!") and two buttons: **Next level** (primary) and **Map**.
5. LOSING or a draw SHALL show the banner with **Try again** (primary, keeps the belt) and **Map**; the first time a level is lost twice in a row, the tray SHALL highlight a hint (the level's `hint`, one sentence, optional, open question 6).
6. THE belt SHALL be remembered per level (saved with progress) so Try again and coming back later start from the last attempt.
7. THE existing Undo, Step, speed and Reset behavior SHALL work unchanged.

### Requirement 8: Integration

**User Story:** As a player, I want the campaign to feel like one game.

#### Acceptance Criteria

1. THE five tutorial lessons SHALL stay separate from the campaign (D78): the map has one "Learn" node that opens the lessons sheet, winning a lesson records no campaign progress, and the first Play from the home screen SHALL still start lesson 1 when it is neither done nor skipped (D68). Adventure never auto-starts a lesson.
2. THE header's level button SHALL show the current campaign level and open the Adventure map (instead of the old opponent sheet) when a campaign level is active; in the sandbox it keeps its current behavior.
3. THE old levels sheet (`LevelsSheet`) SHALL be replaced by the map for campaign play; the preset opponents remain addressable by the sandbox as they are today.
4. THE audio and scene themes SHALL need no change; the level data is theme-neutral.
5. THE daily-puzzle spec SHALL be able to reuse `CampaignLevel`, the validator, the lab and the progress storage helpers.

### Requirement 9: Phones, themes and accessibility

**User Story:** As any player, I want the map and the banners to work on every screen.

#### Acceptance Criteria

1. ALL new screens and cards SHALL follow the mobile-ui rules (48 px targets, safe areas, no page scroll, overlays inside the viewport) and work in both themes.
2. STARS SHALL never be the only way to tell a state: node state SHALL also be a text or shape label for screen readers ("Level 3, open, 2 stars").
3. FOCUS, contrast, reduced motion and screen-reader labels SHALL meet the project's existing rules.
4. NOTHING SHALL flash faster than 3 times per second (the star animation is slow).

### Requirement 10: Quality gates

**User Story:** As the maintainer, I want the campaign covered by checks.

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. ALL new pure modules (level data validator, progress storage and parsing, star rubric, unlock derivation, the lab, the map layout math) SHALL have Vitest tests in the node environment.
4. A SCRIPTED run in the browser SHALL play level 1 through the map, win, see the stars and unlock, go to level 2, lose and try again, at 360 x 640 and 1366 x 768 in both themes, with screenshots.
5. A REAL-DEVICE check on the owner's OnePlus 15 SHALL be reported, or stated as not done; the owner SHALL be asked to play the first chapter with a young child (D9) and report where it was too hard or too easy.
6. `docs/assets-required.md` SHALL list the map art the owner may supply (node, path, chapter banners, enemy figures per level) with the placeholders described.

## Open questions (ask the owner; do not assume)

1. **How many levels at launch?** Answered: more than 12, introduced slowly (D81); the count is shown at task 1.6.
2. **Stars.** Answered (D90): 1 for a tiles win, 2 for a knockout (or a tiles win where the level is meant to be won on tiles), 3 for a knockout within par, or the level's star goal (win with a given sticker by a given round).
3. **Sticker order.** Answered: as recommended (Peek, Bonk, Egg; then Hidey Shell and Rocket Hop; then Far Peek, Dizzy Peek and Chase Hop), slowly, and never telling the player which sticker or order to use (D81, D82).
4. **Locked stickers.** Answered (D91): two states, not found yet = locked silhouette with ???, found but not in this level = locked and dimmed.
5. **Sandbox.** Answered (D92): all eight from the start.
6. **Hints.** Answered (D95): a one-sentence hint on the loss banner from the second loss in a row; placeholder text per level.
7. **Does winning the tutorial count as winning Level 1?** Answered: no (D78).
8. **Enemy personalities.** Answered: numbers and placeholder names, the owner rewrites them later (D83).
9. **Difficulty target.** Answered: yes, chapter 1 is finishable by a 5-year-old without help; later chapters stretch older players (D84).
