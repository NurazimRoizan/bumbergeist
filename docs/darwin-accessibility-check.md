# Darwin 1961: accessibility and phone check (task 9.3)

The automatic checks cover what a script can see: no sideways scrolling at 360, 768 and 1,400 px, no control under 44 px, the page order, contrast of every arena color pair in both themes, the keyboard model, the live-region text (`npm run darwin-layout`, `npm run darwin-smoke`, `npm test`). These checks need a person. Tick each line, and note anything odd next to it.

## 1. Keyboard only (desktop, no mouse)

1. [ ] From the home screen, Tab to "Darwin 1961" and press Enter. The intro card shows; Tab reaches "Open the Manual" and "Got it".
2. [ ] Tab through the whole screen: Home, Library, Setup, sound, theme, then the game panel (Change setup, the playback buttons, speed, the timeline, Pause at, the arena, Go to cell, the graph table, the log), then Program and Manual. Every stop has a visible focus ring.
3. [ ] Press New game, then Space (with the focus not on a button): the game plays; Space again pauses.
4. [ ] Focus the arena and use the arrow keys, Home, End, Page Up, Page Down; the inspector under the arena follows the yellow-white cursor. Escape clears it.
5. [ ] The timeline: arrow keys move it, and the arena jumps.
6. [ ] Choose a line in the event log with Enter: the game goes back to that moment and the cell is selected.
7. [ ] In the editor, type a mistake (for example `MVO 1, 2`): the line number gets a "!", the error list says "Did you mean MOV?", and Enter on the error selects the line. Tab leaves the text box; with "Tab key types a tab" on, Tab types a tab and Escape then Tab leaves.
8. [ ] Open Library and Setup: the focus goes into the sheet, Escape closes it, the focus comes back.
9. [ ] Browser Back during a game: "Go back home?" appears; Keep playing keeps the game.

## 2. Screen reader (NVDA or Narrator on Windows, VoiceOver on a Mac or iPhone)

1. [ ] The home button reads "Darwin 1961, The original rules, nearly as the Bell Labs engineers played it".
2. [ ] While a game runs, the summary is read now and then (at most every 4 seconds), not all the time; when the game ends, the result is read.
3. [ ] Moving the arena cursor reads the cell, for example "Cell 31: free. Holds DAT #0, #0."
4. [ ] "Details as text" and "The numbers as a table" read as tables.
5. [ ] The editor's status line ("Size 39 of 100 ...") is read after a change.
6. [ ] The Program and Manual tabs read as tabs, and the arrow keys switch them.

## 3. Phone (a real one)

1. [ ] The home screen shows every button without scrolling sideways; "Darwin 1961" is under Today's puzzle.
2. [ ] The game panel comes first; the arena fits the width; tapping a cell shows it in the inspector.
3. [ ] Play, pause, the timeline and the speed work with a thumb.
4. [ ] The Library and Setup sheets open, scroll, and close.
5. [ ] Writing a few lines in the editor works (it is supported, not made for phones).

## 4. Both themes, and reduced motion

1. [ ] Spooky night and Bath time: the arena, the graph and the text are easy to read in each; the theme button on the Darwin screen switches them.
2. [ ] With "reduce motion" on in the system settings, the probe rings, bursts, sparkles and arcs become still marks.

## 5. Look by eye after the UI polish (ui-polish-spacing, task 8.5)

These need a person looking at the real screen. The agent has not ticked any of them. Compare with the screenshots in `docs/` and the before set in `docs/ui-polish-before/`.

1. [ ] 360 px wide, both themes: the Darwin header is two rows (Home and title; then Library, Setup, sound, theme); Play and Step are on one row; the arena is easier to reach than before.
2. [ ] Tab through the Darwin screen: every stop has the same visible ring, including the tabs, the selects, the log rows and the editor box; the tab order matches what you see.
3. [ ] The editor: type a very long line. It wraps, the line numbers stay level with the first row of each line, an error mark stays on its own line, and Tab, undo and selecting text work as before.
4. [ ] The Program and Name fields show the whole name; the three Save buttons are one row when there is room and one per row when there is not.
5. [ ] Open Setup and Library at 360 px: they fit the screen, nothing scrolls sideways, the fields line up.
6. [ ] The home screen: Darwin 1961 and How to play look like the other buttons; Play still has its amber glow in the dark theme.
7. [ ] Settings (the gear on the home screen), both themes: sections are easy to tell apart, "Normal" in the Light row is not touching its border, Close stays visible when you scroll; Escape closes it and the focus goes back to the gear.
8. [ ] Error text in the editor is readable in Bath time (it was too faint before).

Found something? Tell the agent the step number and what happened.
