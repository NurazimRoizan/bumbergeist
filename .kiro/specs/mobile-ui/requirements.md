# Requirements: Mobile UI (portrait phones)

> Spec 1 of 5 in the "game shell" series: **mobile-ui** -> home-and-settings -> tutorial -> campaign -> daily-puzzle. Mobile comes first because every later screen is built on the layout this spec fixes. Decisions D1-D25 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read it first (D26, portrait only, is added there by this spec).

> **Update after the owner's reviews (D36-D41, read these first):** the 'tray' below became a **picker panel over the arena** (D41), the slot editor is the direction cross only with a delete badge on the slot (D38), the sticker text is one line (D39), the sandbox uses a tab bar and a bottom sheet (D40), the header keeps one menu button (D36) and the lock chip sits on the arena (D37). Where a requirement below says 'tray', read 'picker panel'; where it says the arena is at least 36% of the height, that is now the floor with the panel closed (the real value is 62 to 73%). Requirement 4.5 (Critter Size caption) is met by the 'Size N' pill in the panel header; requirement 5.1 (Move, Remove, Done) is replaced by D38; requirement 6.3 (control bar reachable while the tray is open) holds because the panel is not modal.

## Introduction

On a phone the game is hard to use. These numbers were measured in Chrome with mobile emulation (two device pixels per pixel, dark theme, default level), before this spec:

| Phone (CSS px) | Header | Arena (3D canvas) | Dock (belt, stickers, controls) | What the dock can show at once |
| --- | --- | --- | --- | --- |
| 360 x 740 | 170 px (23%) | 252 px (34%) | 318 px | 127 px of 597 px of content |
| 375 x 667 | 126 px | 227 px (34%) | 314 px | 123 px of 503 px |
| 390 x 844 | 126 px (15%) | 287 px (34%) | 431 px | 240 px of 503 px |
| 430 x 932 | 126 px | 317 px (34%) | 489 px | 377 px of 393 px |

What this means in play:

- The dock scrolls inside a small window. The belt is cut off at the bottom on a 360 x 740 phone, and when the sticker cards are scrolled into view the belt is scrolled out of view, so a child cannot see the belt and the stickers together.
- Tapping a belt slot opens the direction popover over the board and hides what it is about.
- The board itself is fully visible but small (a tile is about 30 to 38 px wide). Watching a match works; building a belt does not.
- The canvas is the same 34% of the height on every phone; the extra height of bigger phones goes to the dock.

The owner's first thought was to add zooming. The measurements point at a different cause: the layout, not the camera, loses the space. They also show a limit: the board is as wide as the screen allows (about 8 tiles across 360 px), so no layout can make the tiles bigger than about 37 px at the front and 25 px at the back; only the camera can. Zoom is therefore an open question (below) with numbers and a recommendation, not a requirement.

### Decision recorded for this spec

| # | Decision |
| --- | --- |
| D26 | **Phones are played in portrait only.** ("Like a normal human being.") Landscape phones are not a design target. Tablets and desktop keep the layouts they have today. Decided by the owner when this spec was started. |

### Included

- A phone layout for portrait screens up to 640 px wide: compact header, a board that gets a fair share of the height, a belt that is always visible, a tray for the sticker cards and for editing a slot, and a control bar in the thumb zone.
- Touch behavior: target sizes, no accidental page scroll or zoom, drags that do not fight scrolling.
- Browser behavior on phones: safe areas, the moving address bar, notches.
- Phone fit of the existing overlays (levels sheet, winner banner, sandbox panel, undo toast, nudge bubble).
- Phone performance basics (pixel ratio cap) and a real-device test.

### Out of scope

- A landscape phone layout (D26). A friendly "turn your phone" hint is an open question.
- Gameplay, belts, the store contract, `src/core`.
- A new home screen, settings, tutorial, levels or daily mode (the next specs of this series).
- The look of the themes (colors, fonts, art); this spec keeps them.
- Pinch-to-zoom of the 3D board, unless the owner approves it (open question 1).

Constraints from the project rules apply: strict TypeScript, no `any`; `src/core` untouched; React state is never bound to animated transforms; no `setState` in `useFrame`; the camera is not changed without asking the owner.

## Glossary

- **Phone layout**: the layout used on portrait screens that are at most 640 CSS px wide. Wider or landscape screens keep the existing layout (a bottom dock on tablets in portrait, a side panel in landscape).
- **Belt strip**: the row of six belt slots, always visible on the phone layout.
- **Tray**: the area under the belt strip that holds the sticker cards (the toybox) or, while a slot is selected, the slot editor (direction pad, move, remove, done).
- **Control bar**: the row of Play, Step, Speed and Reset.
- **Thumb zone**: the bottom third of a phone screen, easiest to reach with one hand.
- **Safe area**: the part of the screen not covered by a notch, rounded corners or the home indicator.

## Requirements

### Requirement 1: Phone layout scope

**User Story:** As a parent handing over a phone, I want the game to fit the screen without me doing anything.

#### Acceptance Criteria

1. THE phone layout SHALL apply when the viewport is in portrait (height at least as large as width) and at most 640 CSS px wide. It SHALL apply from CSS, with no user setting.
2. ABOVE 640 px wide, or in landscape, THE existing layouts SHALL be unchanged. A visual check at 768 x 1024, 1024 x 768 and 1366 x 768 SHALL show no difference from before this spec.
3. THE phone layout SHALL work from 360 x 640 up to 430 x 932 CSS px, in both themes.
4. THE phone layout SHALL NOT depend on user agent sniffing.
5. ROTATING a phone SHALL NOT break or reset the game; the match, belt and selection SHALL survive the rotation. No special landscape layout or hint is built (D26, D27).

### Requirement 2: Vertical space

**User Story:** As a player, I want to see the board and my belt at the same time.

#### Acceptance Criteria

1. THE header SHALL take at most 15% of the viewport height (today 15% to 23%).
2. THE arena (3D canvas) SHALL take at least 36% of the viewport height at every size in 1.3, and the whole board with its frame SHALL be visible in it.
3. AT 360 px wide, a tile in the back row of the board SHALL be at least 24 CSS px wide, and a tile in the front row at least 34 px (today about 25 and 36). The layout SHALL NOT make the board smaller than today; making it larger is the zoom and camera question (open question 1), because the board is limited by the screen WIDTH, not the height (see the design, section 2).
4. THE belt strip, the control bar and the arena SHALL all be visible at once without scrolling the page or any inner area, at every size in 1.3.
5. THE page SHALL NOT scroll: `body` and the app SHALL fit the dynamic viewport height exactly (no extra scroll area below, no jump when the address bar hides or shows).

### Requirement 3: Belt strip

**User Story:** As a child, I want to see my whole belt all the time.

#### Acceptance Criteria

1. ON the phone layout, all six slots (filled and empty) SHALL be visible in one row at once at 360 px wide, each at least 48 x 48 CSS px, with the next-slot marker and the round progress still readable.
2. TAPPING a filled slot SHALL select it and open the slot editor in the tray; tapping an empty slot SHALL open the sticker tray. Neither SHALL cover the belt strip or the arena.
3. THE direction badge on a slot SHALL stay readable at the smaller slot size (its tap target is the slot; the badge is only a picture).
4. THE belt SHALL keep every existing behavior: wobble on select, Undo toast, the minimum of two stickers, the maximum of six, the sandbox's two belts.

### Requirement 4: Sticker tray

**User Story:** As a player, I want to pick a sticker with one tap and see where it went.

#### Acceptance Criteria

1. THE sticker cards SHALL be shown in a tray under the belt strip, in a grid that fits the width (4 per row at 360 px, 2 rows), without an inner scroll bar.
2. EACH card SHALL be at least 72 x 72 CSS px and show its picture and name.
3. TAPPING a card SHALL add it to the belt, exactly as today (one tap, no confirmation, Undo toast). Dragging a card to a slot SHALL still work.
4. THE tray SHALL never hide the belt strip, and SHALL be dismissible (tap outside, or the done button) so the control bar and the arena are not squeezed.
5. THE critter-size caption ("Critter Size: 3 Tiles") SHALL stay, in a smaller form.

### Requirement 5: Slot editor

**User Story:** As a player, I want to choose a direction without the screen jumping around.

#### Acceptance Criteria

1. WHILE a slot is selected, THE tray SHALL show the direction pad, Move left, Move right, Remove and Done for that slot, using the existing belt model functions.
2. THE editor SHALL NOT cover the board or the selected slot.
3. EVERY button in it SHALL be at least 48 x 48 CSS px; Done SHALL be at least 56 px high.
4. THE editor SHALL keep keyboard and screen-reader behavior (focus moves into it on open and back to the slot on close).

### Requirement 6: Control bar

**User Story:** As a player, I want Play under my thumb.

#### Acceptance Criteria

1. Play, Step, Speed and Reset SHALL be in one row in the thumb zone, at least 56 CSS px high; Play SHALL be the largest and most prominent.
2. THEY SHALL fit on one row at 360 px wide (today Reset wraps to a second row).
3. WHILE the tray is open, THE control bar SHALL stay reachable (either always visible, or the tray replaces only the sticker area, not the bar).
4. ALL existing states SHALL still work: disabled Step while playing, speed cycling, Reset, pause.

### Requirement 7: Header

**User Story:** As a player, I want the important numbers without a big banner.

#### Acceptance Criteria

1. THE header SHALL show: the level button, the round counter with progress, the territory bar, the lock chip and the theme toggle, in at most two rows.
2. THE level button, the territory bar and the lock chip SHALL keep their current meanings, names and screen-reader labels.
3. THE theme toggle SHALL stay at least 48 x 48 CSS px and visible without scrolling.
4. IF something does not fit at 360 px, THE lock chip MAY move onto the arena as a small overlay (decision D27).
5. ANY label whose meaning is already clear from its icon, color or position SHALL be shortened or dropped on the phone layout (for example the round counter reads "0 / 60", not "Round 0 / 60"), while the full text stays as the accessible name for screen readers (decision D27).

### Requirement 8: Touch behavior

**User Story:** As a child, I do not want the page to jump, zoom or reload by accident.

#### Acceptance Criteria

1. EVERY interactive element on the phone layout SHALL be at least 48 x 48 CSS px (the existing 56 px coarse-pointer target stays where it is already used). Measured by a script over all buttons and links at 360 x 740.
2. A DOUBLE-TAP SHALL NOT zoom the page; a pinch SHALL NOT zoom the page; pull-to-refresh and the rubber-band overscroll SHALL NOT trigger from the game screen. (`touch-action`, `overscroll-behavior`; the viewport meta tag stays accessible: the page itself must not block the browser's accessibility zoom settings unless the owner decides otherwise, see open question 4.)
3. DRAGGING a sticker SHALL NOT scroll the page, and SCROLLING SHALL NOT start a drag; a drag starts after a short press or a clear horizontal or upward move (as the existing drag layer defines it; this spec only checks it on touch).
4. TAPS SHALL react at once (no 300 ms delay) and show pressed feedback.
5. NO hover-only behavior SHALL be needed anywhere on the phone layout.

### Requirement 9: Browser chrome and safe areas

**User Story:** As a player on a phone with a notch and a moving address bar, I want nothing hidden or jumping.

#### Acceptance Criteria

1. THE layout height SHALL use the dynamic viewport (`dvh`), so the address bar showing or hiding resizes it smoothly; the 3D canvas SHALL refit the board each time (it already does) without a visible flash.
2. CONTENT SHALL stay inside the safe area on all four sides (`env(safe-area-inset-*)`), with the page background still filling behind the notch and the home indicator.
3. THE `theme-color` meta tag SHALL keep following the theme.
4. THE game SHALL work when added to the home screen ("standalone") the same as in the browser; this spec does not add a web app manifest (that is a later, separate decision).

### Requirement 10: Overlays on phones

**User Story:** As a player, I want every popup to fit on my phone.

#### Acceptance Criteria

1. THE levels sheet, the winner banner, the sandbox panel, the undo toast, the nudge bubble and the slot editor SHALL each fit inside the safe area at 360 x 640 with nothing cut off; long content SHALL scroll inside the overlay, not the page.
2. THE winner banner SHALL not hide the final board for longer than it does today, and its buttons SHALL be at least 56 px high.
3. THE undo toast SHALL not cover the control bar's Play button.
4. THE confetti SHALL still cover the arena.

### Requirement 11: Phone performance

**User Story:** As a player on a mid-range phone, I want smooth play and a phone that does not get hot.

#### Acceptance Criteria

1. THE 3D canvas pixel ratio SHALL be capped (at most 2 on phones) so a 3x screen does not render 9 pixels per CSS pixel.
2. THE game SHOULD hold 30 fps or better on the owner's phone while idle and during a theme switch (best effort; record the measurement, or state it was not measured).
3. THE shadow map size and the particle count MAY be lowered on phones if the measurement needs it; the owner is asked before any cut that changes the look (see themed-scene-fx open question 4).
4. NO new per-frame allocation or React state update in the render loop SHALL be introduced.

### Requirement 12: Themes and accessibility

**User Story:** As any player, I want the phone layout to look and read as well as the rest of the game.

#### Acceptance Criteria

1. BOTH themes SHALL use the phone layout with the same structure; only colors and art differ.
2. TEXT SHALL stay readable when the phone's system text size is raised to 130%: nothing is cut off, overlapping or unreachable (the layout may scroll inside the tray, not the page).
3. CONTRAST, focus rings, reduced motion and screen-reader labels SHALL be unchanged from themed-ui-restyle.
4. THE active theme can be switched on the phone layout while a match is playing, as today.

### Requirement 13: Quality gates

**User Story:** As the maintainer, I want the phone layout covered by checks that run without a phone.

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. ANY new pure logic (the phone breakpoint, size budgets, the tray state) SHALL have Vitest tests in the node environment; no DOM library is added.
4. A scripted visual check SHALL record screenshots and element sizes at 360 x 640, 360 x 740, 375 x 667, 390 x 844, 412 x 915 and 430 x 932, in both themes, plus 768 x 1024 and 1366 x 768 for the unchanged layouts.
5. A REAL-DEVICE check on the owner's OnePlus 15 (Chrome) SHALL be done and reported (what worked, what did not), or stated as not done; the small-phone check is Chrome DevTools device emulation of the iPhone SE (375 x 667) (decision D27).
6. `docs/assets-required.md` SHALL not need changes (no art is added).

## Open questions

Answered by the owner and recorded as D27 in the decision log:

2. **Landscape phones:** no hint, nothing special (D26 stands).
3. **Which phone:** a OnePlus 15 with Chrome for the real test; Chrome DevTools with the iPhone SE option for the small-screen test. (The OnePlus 15's CSS width is read from the phone itself during task 6.1; it is not assumed.)
5. **Tray behavior:** the sticker tray stays open until dismissed.
6. **Lock chip:** it may move onto the arena corner. More generally, any label that is self-explanatory should be shortened or dropped (requirement 7.5).

Still open (ask the owner; do not assume):

1. **Zoom and camera.** The owner suggested pinch-to-zoom for the board. Measured with the camera math the game uses (fov 40, margin 1.05), at 360 px wide: the board is limited by the screen width, so a tile is at most about 37 px at the front row whatever the tilt, and the back row is 25 px today (tilt 35 degrees). A flatter phone tilt makes the rows more equal (back row about 29 px at 25 degrees, 32 px at 15 degrees, with a canvas about as tall as it is wide) but never bigger than 37 px. Options: (a) **nothing**: fix the dock first and judge the board on a real phone; (b) a **phone tilt** of 15 to 25 degrees (a camera change, small gain at the back); (c) **zoom** (pinch or a "focus" button) is the only way past 37 px, at the cost of losing the whole-board view and fighting touch drags. Recommendation: **(a) for this spec**, then decide with the owner's phone in hand. Any camera change needs the owner's approval and a screenshot first.
4. **Browser zoom.** Should the page block the browser's own pinch zoom completely (best for a game, worse for low-vision players)? Recommendation: block only double-tap zoom and page-pinch on the game area, and leave the OS text size and accessibility zoom alone.