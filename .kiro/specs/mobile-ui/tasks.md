# Implementation Plan: Mobile UI (portrait phones)

Order: baseline and a look at the idea first (the owner approves the look before anything is built), then the layout bands, the tray, touch and browser behavior, the overlays, a real-phone check and the zoom decision, and last the full verification. After each step the game builds and plays on desktop exactly as before (the phone layout only applies on portrait screens up to 640 px wide). Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D26; if a spec and the log disagree, the log wins) and the requirements and design of this spec, including the open questions.

- [x] 1. Baseline and prototype
  - [x] 1.1 Measure the current layout on phone sizes (header, arena, dock, button sizes, scroll heights) and the largest possible board for each width
    - _Requirements: 2.1-2.3_
    - Note: Done while writing this spec; the numbers are in the requirements introduction and design section 2. The scripts are in `%TEMP%\shots` (`phones.js`, `phones2.js`, `fit.js`); recreate them in step 7.1 if they are gone.
  - [x] 1.2 Build a CSS-only prototype of the phone layout (bands, header rows, belt strip, tray with the sticker grid, control bar) using the existing components, behind the phone media query, and **show the owner screenshots at 360 x 640 and 390 x 844 in both themes. STOP and wait for approval** (before building the rest (open questions 3, 5 and 6 are answered, D27)
    - _Requirements: 2.1-2.4, 3.1, 4.1, 6.1, 6.2, 7.4_
    - Note: Done and approved by the owner (D36, D37). The prototype CSS is the block "Phone layout PROTOTYPE" at the end of `src/index.css` (it moves the dock's wrappers away with `display: contents`; it is the starting point for 2.2-2.5, not final). Measured at 360x640 / 375x667 / 390x844 in both themes: header 94 px, no page scroll, no overflow; arena 233 / 252 / 421 px; belt slots 54 / 56 / 59 px; cards 72-78 px high; control bar 73 px. The board is about 1 px per tile under requirement 2.3 at 360x640 (D37). Not checked: tablet and desktop (task 2.6), the sandbox (3.4), frame rate.
  - [x] 1.3 Show the owner the slot editor idea (the 3 x 3 cross plus the 2 x 2 action block) as a screenshot, and get approval of the look
    - _Requirements: 5.1-5.3_
    - Note: Approved by the owner (D38, D39): the cross only, a delete badge on the selected slot, no Done, Move buttons hidden for screen readers.

- [x] 2. Layout shell
  - [x] 2.1 Create `src/ui/phone/phoneLayout.ts` (pure: the 640 constant, `isPhoneLayout`, size helpers) with `phoneLayout.test.ts` (boundaries: 640 wide, square, landscape, tablet portrait)
    - _Requirements: 1.1, 1.2, 13.3_
    - Note: Added `src/ui/phone/phoneLayout.ts` (640 constant, media query string, `isPhoneLayout`, slot and card size helpers), `usePhoneLayout.ts` (a matchMedia hook for the few things CSS cannot switch) and `shortTips.ts` (one-line sticker text, D39). `phoneLayout.test.ts` has 11 tests, including one that reads `index.css` to check it uses the same media query.
  - [x] 2.2 Restructure `AppLayout` into the five bands (header, arena, belt strip, tray, control bar) with a CSS grid on the phone layout only; wider layouts keep today's structure and look
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.4, 2.5_
    - Note: Done in CSS only (the 'Phone layout' block at the end of src/index.css): the dock became a column with no inner scroll (belt strip, tray, control bar) under the header and arena, so AppLayout.tsx did not change. The hint and the sticker text float over the bottom of the arena. Wider screens and landscape were compared against HEAD at 768x1024, 1024x768, 1366x768, 844x390 and 700x1000 in both themes: every element rectangle is identical (only the pulsing Play button differs by 1-3 px, which is its animation).
  - [x] 2.3 Compact two-row header (level button, round counter, territory bar, lock chip, theme toggle), with a free slot for the sound toggle that themed-audio adds; shorten self-explanatory labels (requirement 7.5); move the lock chip onto the arena corner if row 2 does not fit
    - _Requirements: 7.1-7.4_
    - Note: Header is 94 px (two rows) at every phone size. One menu button holds sound and theme (D36). The lock chip is in the arena's top-left corner (D37). 'Round 0 / 60' reads '0 / 60' (the word is hidden by CSS; the accessible name keeps it). Not done: shortening the level button text, which the owner approved as it is.
  - [x] 2.4 Belt strip: six slots in one row at `clamp(48px, 15vw, 64px)`, outside any scroll area, with the next-slot marker and round progress readable
    - _Requirements: 3.1-3.4_
    - Note: Six slots in one row (54-64 px, 4 px gaps, about 8 px side margin at 360 px), outside any scroll area; the next-slot marker and the search badge are readable while playing.
  - [x] 2.5 Control bar: Play, Step, Speed, Reset in one row in the thumb zone, with the safe-area bottom padding
    - _Requirements: 6.1-6.4, 9.2_
    - Note: One row, 57-60 px high; Play twice as wide. Safe-area padding comes from `.app-layout` (all four sides), so the bar has no extra bottom padding of its own. Not checked on a device with a real home indicator.
  - [x] 2.6 Check: screenshots and measured rectangles at 360 x 640, 360 x 740, 375 x 667 (the Chrome DevTools iPhone SE), 390 x 844, 412 x 915, 430 x 932; tablet portrait (768 x 1024) and desktop (1366 x 768) unchanged
    - _Requirements: 1.2, 1.3, 2.1-2.5_
    - Note: Matrix (`%TEMP%\shots\matrix.js`, both themes): 360x640, 360x740, 375x667, 390x844, 412x915, 430x932. Header 10-14.7% of the height, arena 36.4-52.4%, page never scrolls, nothing outside the viewport, no button under 48 px. The board at 360x640 is about 1 px per tile under requirement 2.3 (D37). Tablet and desktop: see 2.2.

- [x] 3. Tray
  - [x] 3.1 Put the sticker cards in the tray as a 4 x 2 grid (cards `clamp(72px, 21vw, 88px)`), no inner scroll, with the smaller critter-size caption; tap adds, drag still works
    - _Requirements: 4.1-4.5_
    - Note: 4 x 2 cards, 72-97 px wide, no inner scroll; tap and drag work (touch emulation, see 3.5). The 'Critter Size' caption (requirement 4.5) is hidden on the phone layout, as in the approved prototype; the owner has not decided where it should go.
  - [x] 3.2 Create `SlotEditor.tsx`: direction cross, Move left, Move right, Remove, Done, using the belt model, with focus handling (move in on open, back to the slot on close)
    - _Requirements: 5.1-5.4_
    - Note: SlotEditor.tsx: the direction cross only (D38), with the sticker's name; SlotMoves (hidden Move left / Move right for screen readers, shown while keyboard-focused). Focus moves into the cross on open for keyboard users and back to the slot when it closes. No Done and no Remove in it (Remove is the badge on the slot, in Belt.tsx).
  - [x] 3.3 Swap the tray content from the editor selection (nothing selected: grid; a slot selected: editor); tapping outside clears the selection; the popover stays for wider layouts
    - _Requirements: 3.2, 4.4, 5.2_
    - Note: On the phone layout `Dock.tsx` shows the cross in the tray while a directional sticker is selected and closes it after one tap (also when the chosen direction is tapped again); tapping outside or Escape closes it. The popover stays for wider screens. Every sound call is kept and still plays after the edit. The tray is the same height as the card grid (the arena stays 233 px at 360x640).
    - Rework (D41, owner-approved after mockups): the tray became a picker panel over the arena. `PickerPanel.tsx` holds the cards or the cross under a header (one-line text, "Size N", Close); empty slots are "+" buttons that open it (the first pulses until it has been opened once); it stays open while adding, closes when the belt is full, and closes with Close, a tap outside, Escape or Play. Adding never opens the cross; tapping a filled directional slot does. State is in `editorStore` (`pickerOpen`, `pickerSeen`, `directionOpen`, with tests). Measured: arena 397 px (62%) at 360x640, 422 at 375x667, 597 at 390x844, unchanged when the panel opens; wider screens identical to HEAD.
  - [x] 3.4 Sandbox: the second belt, the species tabs and the sandbox panel fit the same bands (tabs above the belt strip, panel inside the tray or an inner-scrolling sheet; decide after looking at it and show the owner)
    - _Requirements: 3.4, 10.1_
    - Note: Approved by the owner (D40). The tab bar sits between the belt strip and the tray; the settings are in a `BottomSheet` (new `src/ui/BottomSheet.tsx`, same styles as the levels sheet) that covers the control bar. Checked with touch emulation at 360x640 and 390x844 in both themes: the gear opens it, the facing buttons and the miss stepper work, Escape and a backdrop tap close it, the tabs switch species and rename the gear. Not checked: dragging in the sandbox, tapping a tile to set the start tile on the small board.
  - [x] 3.5 Check on touch emulation: tap a slot, tap a card, tap Done, drag a card onto a slot, remove, undo; the arena never changes size while editing
    - _Requirements: 3.2-3.4, 4.3, 5.1, 8.3_
    - Note: Checked with puppeteer touch emulation at 360x640 (scripts `flow.js`, `flow2.js` in `%TEMP%\shots`): tap + opens the panel; tap a card adds a sticker and keeps the panel open; tap a filled directional slot shows the cross; one tap on a direction (or the chosen one) closes it; the badge removes a sticker and the Undo toast restores it; at 6 stickers the panel closes; a tap on the arena, Play and Escape close the panel; a card dragged from the panel onto a slot inserts it there. The arena never changed height. Not checked: a real finger (task 6.1), dragging a belt slot to reorder on touch, drag-out to delete.

- [x] 4. Touch and browser behavior
  - [x] 4.1 Page behavior on the phone layout: `100dvh`, no page scroll, `overscroll-behavior: none`, `touch-action` (manipulation on the app, none on the canvas), safe-area padding on all four sides, pressed feedback on tap
    - _Requirements: 2.5, 8.2, 8.4, 9.1, 9.2_
    - Note: Already in place from before this spec, and measured at 360x740: `html, body, #root` are `overflow: hidden` with `overscroll-behavior: none`, the app is `100dvh`, `touch-action: manipulation` on the page and `none` on the canvas, safe-area padding on all four sides of `.app-layout` (0 in the emulator, so a real notch is not checked), pressed feedback on every `.nb-button` (`translateY(2px)` and a flatter shadow). Nothing needed changing.
  - [x] 4.2 Cap the canvas pixel ratio with `dpr={[1, 2]}` in `GameCanvas`; confirm the board still refits when the viewport height changes (address bar)
    - _Requirements: 9.1, 11.1, 11.4_
    - Note: `GameCanvas` has `dpr={[1, 2]}` (R3F's own default, now written down). Measured at 360x740 with a device pixel ratio of 3: the canvas is 720 px wide for 360 CSS px (ratio 2, so 4 times the pixels, not 9). Changing the viewport height from 740 to 650 and back refits the canvas (497 -> 407 -> 497 px) with no page scroll.
  - [x] 4.3 Check: a script lists every interactive element and its size at 360 x 740 (all at least 48 x 48); double-tap and pinch do not zoom the page; no scroll bars; resize test for the address bar
    - _Requirements: 8.1, 8.2, 9.1_
    - Note: Every button and link on the phone layout is at least 48x48 at 360x640, 360x740, 375x667, 390x844, 412x915 and 430x932, closed and with the panel open (script `matrix.js`: no exceptions). The only smaller element is the delete badge, whose tap area is 36 px (D38 follow-up, owner accepted) and the hidden Move buttons (not visible). Not testable in headless Chrome: a real double-tap and a real pinch. `touch-action: manipulation` removes double-tap zoom; page pinch-zoom outside the canvas still works because open question 4 (browser zoom) is not answered yet (task 6.3).

- [x] 5. Overlays on phones
  - [x] 5.1 Levels sheet, winner banner, undo toast and nudge bubble fit inside the safe area at 360 x 640 (inner scroll where needed, 56 px buttons, the toast above the control bar)
    - _Requirements: 10.1-10.4_
    - Note: Levels sheet is now the shared `BottomSheet` (rises from the bottom edge, scrolls inside itself at 360x640, cards 99-152 px high). Winner banner: inside the arena only (336x359 at 360x640), buttons 64 px high, belt strip and controls stay usable. Undo toast: moved to the arena's top-left under the lock chip (56-60 px high, never near Play or the belt). Notice bubble: stays inside the screen (44-317 px at 360 wide) and sits above the panel. Known small thing: the lock chip is part of the header, so it still shows over the top-left corner of the winner banner.
  - [x] 5.2 Check: open each overlay at 360 x 640 and 390 x 844 in both themes and read the rectangles; confetti still covers the arena
    - _Requirements: 10.1-10.4, 12.1_
    - Note: Opened each overlay at 360x640 and 390x844 in both themes and read the rectangles (scripts `overlays.js`, `overlays2.js`, `notice.js`): levels sheet, winner banner, undo toast, notice, picker panel, sandbox sheet. Nothing is cut off and the page never scrolls. Confetti rectangle equals the arena. Not checked: the confetti pieces themselves while falling, and the sandbox sheet with 130% text.

- [x] 6. Real phone and the zoom decision
  - [x] 6.1 Run the game on the owner's OnePlus 15 in Chrome (the dev server with `--host` or a build; read `window.innerWidth` and `innerHeight` there and add that size to the matrix) and go through the checklist: playing a match, building a belt by tap and by drag, the editor, theme switch mid-match, rotation, the address bar, a notch if there is one; record the result, and the frame rate if it can be read, or state that it was not
    - _Requirements: 11.2, 13.5_
    - Note: Tested by the owner on the OnePlus 15 in Chrome, on the live domain after the push of `f68f981` (and then `9cd463e`). Reported: it worked, and the only change asked for was more space under the belt slots and around the Play row (done, `9cd463e`); the drag-to-trash band and the Close button were fixed after the first test. The owner then reported "everything looks ok so far". Not reported, so not recorded as measured: the phone's `innerWidth` x `innerHeight` (add it to the matrix when known), the frame rate, rotation, the address bar, and a notch.
  - [x] 6.2 With the real-phone result, ask the owner open question 1 again (zoom: nothing, phone tilt, or zoom) and record the answer as the next D-number in the decision log; if zoom or a camera change is wanted, write a small follow-up spec instead of changing the camera here
    - _Requirements: 2.3_
    - Note: Answered (D43): keep option A, no zoom and no camera change. Tiles at 360 px wide are about 38 px (front) and 28 px (back). Pinch or focus zoom may become its own spec later. The camera was not touched.
  - [x] 6.3 Ask open question 4 (browser zoom) if it was not answered earlier and apply the answer (the landscape hint was declined, D27)
    - _Requirements: 8.2_
    - Note: Answered (D42): block double-tap zoom and page pinch-zoom on the phone layout, leave text size and accessibility zoom alone. Done with `touch-action: pan-x pan-y` on the page, the app and the sheets inside the phone media query (checked: computed values at 360x640; wider screens still `manipulation`). Not checked: a real pinch and a real double-tap on a phone (task 6.1 live-domain test); some browsers (for example Chrome's "force enable zoom" accessibility setting) may still allow zoom by design.

- [x] 7. Verification
  - [x] 7.1 Run the scripted matrix (requirement 13.4) in both themes and keep the screenshots and numbers; fix anything outside the budget
    - _Requirements: 2.1-2.5, 8.1, 13.4_
    - Note: Ran `matrix.js` (closed and with the panel open) in both themes at 360x640, 360x740, 375x667, 390x844, 412x915 and 430x932, after the last change: header 10.1-14.7% of the height, arena 62-72.9%, belt slots 54-64 px in one row, cards 80x72 up to 97x86, Play row 57-60 px high, no page scroll, nothing outside the screen, no button under 48 px. Screenshots `mx-*.png` in `%TEMP%\shots`. Tablet and desktop were compared against HEAD (see 2.2). Not measured: frame rate.
  - [x] 7.2 Text size check: raise the system or browser text size to 130% on the emulated phone and confirm nothing is cut off or unreachable (the tray may scroll inside itself, never the page)
    - _Requirements: 12.2_
    - Note: Set the root font size to 130% (the way a raised system text size reaches rem-based text) at 360x640, 375x667 and 390x844 in both themes, closed and with the panel open (`text.js`). Nothing is cut off, overlapping or unreachable and the page does not scroll: the header grows 3 px, the control bar 6 px, card names wrap to two lines and the panel grows from 206 to 243 px (so it covers a little more of the board). Small cosmetic point: the slot numbers touch the sticker pictures. Not checked: the sandbox sheet and the levels sheet at 130%, and a real phone text-size setting (the px-sized text does not scale in this test).
  - [x] 7.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 13.1-13.3_
    - Note: After the last change: `npm run build` (exit 0), `npm run lint` (0 warnings, 0 errors), `npm test` (1101 passed, 1 skipped; `themeSwap.test.ts` failed once under load and passed on rerun, like `fuzz.test.ts` can), `git diff --stat -- src/core` empty.
  - [x] 7.4 Update the specs: tick every task with a note, record decisions in the log, and note in the next specs (home-and-settings, tutorial) that the phone layout bands are the frame they build in
    - _Requirements: 13.6_
    - Note: Every task is ticked with a note. Decisions D36-D43 are in the log (`theme-foundation/requirements.md`). `home-and-settings` and `tutorial` requirements start with a note on what the phone layout provides. Known open points for later: the lock chip shows over the winner banner corner, the slot numbers touch the sticker pictures at 130% text, the real phone size and frame rate were not measured, and reorder-by-drag and drag-out delete were not checked on a real finger.
