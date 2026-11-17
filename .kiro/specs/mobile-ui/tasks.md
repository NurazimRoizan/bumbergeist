# Implementation Plan: Mobile UI (portrait phones)

Order: baseline and a look at the idea first (the owner approves the look before anything is built), then the layout bands, the tray, touch and browser behavior, the overlays, a real-phone check and the zoom decision, and last the full verification. After each step the game builds and plays on desktop exactly as before (the phone layout only applies on portrait screens up to 640 px wide). Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D26; if a spec and the log disagree, the log wins) and the requirements and design of this spec, including the open questions.

- [ ] 1. Baseline and prototype
  - [x] 1.1 Measure the current layout on phone sizes (header, arena, dock, button sizes, scroll heights) and the largest possible board for each width
    - _Requirements: 2.1-2.3_
    - Note: Done while writing this spec; the numbers are in the requirements introduction and design section 2. The scripts are in `%TEMP%\shots` (`phones.js`, `phones2.js`, `fit.js`); recreate them in step 7.1 if they are gone.
  - [ ] 1.2 Build a CSS-only prototype of the phone layout (bands, header rows, belt strip, tray with the sticker grid, control bar) using the existing components, behind the phone media query, and **show the owner screenshots at 360 x 640 and 390 x 844 in both themes. STOP and wait for approval** (before building the rest (open questions 3, 5 and 6 are answered, D27)
    - _Requirements: 2.1-2.4, 3.1, 4.1, 6.1, 6.2, 7.4_
  - [ ] 1.3 Show the owner the slot editor idea (the 3 x 3 cross plus the 2 x 2 action block) as a screenshot, and get approval of the look
    - _Requirements: 5.1-5.3_

- [ ] 2. Layout shell
  - [ ] 2.1 Create `src/ui/phone/phoneLayout.ts` (pure: the 640 constant, `isPhoneLayout`, size helpers) with `phoneLayout.test.ts` (boundaries: 640 wide, square, landscape, tablet portrait)
    - _Requirements: 1.1, 1.2, 13.3_
  - [ ] 2.2 Restructure `AppLayout` into the five bands (header, arena, belt strip, tray, control bar) with a CSS grid on the phone layout only; wider layouts keep today's structure and look
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.4, 2.5_
  - [ ] 2.3 Compact two-row header (level button, round counter, territory bar, lock chip, theme toggle), with a free slot for the sound toggle that themed-audio adds; shorten self-explanatory labels (requirement 7.5); move the lock chip onto the arena corner if row 2 does not fit
    - _Requirements: 7.1-7.4_
  - [ ] 2.4 Belt strip: six slots in one row at `clamp(48px, 15vw, 64px)`, outside any scroll area, with the next-slot marker and round progress readable
    - _Requirements: 3.1-3.4_
  - [ ] 2.5 Control bar: Play, Step, Speed, Reset in one row in the thumb zone, with the safe-area bottom padding
    - _Requirements: 6.1-6.4, 9.2_
  - [ ] 2.6 Check: screenshots and measured rectangles at 360 x 640, 360 x 740, 375 x 667 (the Chrome DevTools iPhone SE), 390 x 844, 412 x 915, 430 x 932; tablet portrait (768 x 1024) and desktop (1366 x 768) unchanged
    - _Requirements: 1.2, 1.3, 2.1-2.5_

- [ ] 3. Tray
  - [ ] 3.1 Put the sticker cards in the tray as a 4 x 2 grid (cards `clamp(72px, 21vw, 88px)`), no inner scroll, with the smaller critter-size caption; tap adds, drag still works
    - _Requirements: 4.1-4.5_
  - [ ] 3.2 Create `SlotEditor.tsx`: direction cross, Move left, Move right, Remove, Done, using the belt model, with focus handling (move in on open, back to the slot on close)
    - _Requirements: 5.1-5.4_
  - [ ] 3.3 Swap the tray content from the editor selection (nothing selected: grid; a slot selected: editor); tapping outside clears the selection; the popover stays for wider layouts
    - _Requirements: 3.2, 4.4, 5.2_
  - [ ] 3.4 Sandbox: the second belt, the species tabs and the sandbox panel fit the same bands (tabs above the belt strip, panel inside the tray or an inner-scrolling sheet; decide after looking at it and show the owner)
    - _Requirements: 3.4, 10.1_
  - [ ] 3.5 Check on touch emulation: tap a slot, tap a card, tap Done, drag a card onto a slot, remove, undo; the arena never changes size while editing
    - _Requirements: 3.2-3.4, 4.3, 5.1, 8.3_

- [ ] 4. Touch and browser behavior
  - [ ] 4.1 Page behavior on the phone layout: `100dvh`, no page scroll, `overscroll-behavior: none`, `touch-action` (manipulation on the app, none on the canvas), safe-area padding on all four sides, pressed feedback on tap
    - _Requirements: 2.5, 8.2, 8.4, 9.1, 9.2_
  - [ ] 4.2 Cap the canvas pixel ratio with `dpr={[1, 2]}` in `GameCanvas`; confirm the board still refits when the viewport height changes (address bar)
    - _Requirements: 9.1, 11.1, 11.4_
  - [ ] 4.3 Check: a script lists every interactive element and its size at 360 x 740 (all at least 48 x 48); double-tap and pinch do not zoom the page; no scroll bars; resize test for the address bar
    - _Requirements: 8.1, 8.2, 9.1_

- [ ] 5. Overlays on phones
  - [ ] 5.1 Levels sheet, winner banner, undo toast and nudge bubble fit inside the safe area at 360 x 640 (inner scroll where needed, 56 px buttons, the toast above the control bar)
    - _Requirements: 10.1-10.4_
  - [ ] 5.2 Check: open each overlay at 360 x 640 and 390 x 844 in both themes and read the rectangles; confetti still covers the arena
    - _Requirements: 10.1-10.4, 12.1_

- [ ] 6. Real phone and the zoom decision
  - [ ] 6.1 Run the game on the owner's OnePlus 15 in Chrome (the dev server with `--host` or a build; read `window.innerWidth` and `innerHeight` there and add that size to the matrix) and go through the checklist: playing a match, building a belt by tap and by drag, the editor, theme switch mid-match, rotation, the address bar, a notch if there is one; record the result, and the frame rate if it can be read, or state that it was not
    - _Requirements: 11.2, 13.5_
  - [ ] 6.2 With the real-phone result, ask the owner open question 1 again (zoom: nothing, phone tilt, or zoom) and record the answer as the next D-number in the decision log; if zoom or a camera change is wanted, write a small follow-up spec instead of changing the camera here
    - _Requirements: 2.3_
  - [ ] 6.3 Ask open question 4 (browser zoom) if it was not answered earlier and apply the answer (the landscape hint was declined, D27)
    - _Requirements: 8.2_

- [ ] 7. Verification
  - [ ] 7.1 Run the scripted matrix (requirement 13.4) in both themes and keep the screenshots and numbers; fix anything outside the budget
    - _Requirements: 2.1-2.5, 8.1, 13.4_
  - [ ] 7.2 Text size check: raise the system or browser text size to 130% on the emulated phone and confirm nothing is cut off or unreachable (the tray may scroll inside itself, never the page)
    - _Requirements: 12.2_
  - [ ] 7.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 13.1-13.3_
  - [ ] 7.4 Update the specs: tick every task with a note, record decisions in the log, and note in the next specs (home-and-settings, tutorial) that the phone layout bands are the frame they build in
    - _Requirements: 13.6_
