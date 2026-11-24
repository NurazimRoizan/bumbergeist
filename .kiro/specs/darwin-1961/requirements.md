# Requirements: Darwin 1961

> A new mode, separate from the kids' game. Depends on **home-and-settings** (screens, home buttons, saved-data reset), **theme-foundation** (palettes, theme toggle; decisions D1-D116 are in its decision log, which wins over any spec text) and **themed-audio** (optional cues). It does **not** touch the existing engine in `src/core` (everything outside `src/core/darwin/`), the 3D scene or the sticker belt.

> **Sources:** the rules and the umpire calls come from `docs/references/darwin-1971-extracted.txt` (decoded from the PDF, exact wording, with OCR artifacts) and `docs/references/darwin-1971-notes.md` (summary). Read both. The paper never says the arena wraps around; this mode does not wrap.

## Introduction

**Name on the menu:** *Darwin 1961*. **Tagline:** "Darwin 1961 - the original rules, nearly as the Bell Labs engineers played it". The mode is about as faithful as is practical today. It is also a different kind of game from the rest of the app: instead of arranging stickers, the player writes a small program in an assembly-style language. The program is copied into a shared 1D memory (the **arena**), where copies of it fight copies of other programs. It is for adults and curious older children. It keeps the friendly look of the app (same two themes, same species critters, same tile style) but not the zero-text, 5-year-old constraints.

### What the original did, and what we keep

| Original (1961) | This mode |
|---|---|
| Players write IBM 7090 machine code | Players write a small assembly language of our own (about a dozen instructions), assembled in the browser |
| Arena of about 10,000 words | 1,000 cells by default, adjustable (400 to 2,000); never wraps |
| A **species** has a number, a size S under 2000, an entry point O, up to 20 protected cells | Same fields, same limits (the size cap scales with the arena, see 3.2) |
| Three umpire calls: `probe`, `kill`, `claim` | Same three calls, same meaning, same order rule (probe before kill or claim) |
| One program in control. Probing a **protected** cell of another program hands control to that program | Same |
| Any unreasonable request, wild transfer, program loop or illegal write exterminates the species | Same |
| Game ends when time runs out or only one species remains | Same; "time" is a count of executed instructions |
| Start: as many organisms as fit in min(2000, A/(2M)) cells, placed pseudo-randomly, control to the first organism of minimal size | Same, with a seeded generator so a game can be replayed |
| After every game all programs are shown to all players ("honesty rule") | The result screen shows every program; opponents' programs are always readable in the Library |
| The famous programs: McIlroy's 15-cell killer, Morris's 44-cell adaptive hunter, a replicator of about 30 instructions | Three presets written in our language that behave as the paper describes (requirement 9) |

### Deviations from the original (all of them, so nothing is silently "faithful")

- **D-A. Our own instruction set**, not 7090 code (real 7090 code is unusable in a browser game).
- **D-B. Smaller arena** (1,000, not 10,000) so the whole thing is readable on screen and a game lasts seconds to minutes.
- **D-C. Control passes on death.** The paper only passes control on a protected probe. If the program in control is itself killed (or exterminated), control goes to the next live individual of the same species (lowest address above it, wrapping to the lowest address), else to the lowest-address individual of any species. Without this rule the game would stall.
- **D-D. Time is an instruction count** (default 2,000,000 instructions), because the paper says "until time runs out" but gives no number.
- **D-E. A winner on time-out** is the species holding the most cells (not defined in the paper).
- **D-F. Loop detection.** The paper says a program loop loses the game. We detect it as "more than L instructions (default 2,000) in one stretch of control without any umpire call". A real search or copy loop always makes umpire calls or ends within the size of the arena.
- **D-G. The umpire call order rule is made exact:** a `kill` or `claim` is legal only on a location covered by the same individual's most recent `probe`. See requirement 4.4.
- **D-H (reading of the rules, not a change).** The paper says control passes when a probe lands on a protected cell of "another program", and every source found says the same. We read that literally: **any other individual, including one of the caller's own species**, takes control. A parent scanning memory that hits its own child's protected cell therefore hands control to the child, which is also how newly reproduced individuals get to run. There is no "team rules" option (D125).
- **D-I. Writes are allowed into any cell of the caller's own species.** The paper allows an organism to alter only "its own block" (plus blocks announced to the umpire). Species-wide permission is simpler and still stops all tampering with enemies.
- **D-J. Dead individuals leave their code behind.** As in the original, where only the umpire's table changed, a killed individual's cells become free but keep their words. They can be read, are drawn as faded "tombstone" tiles, and are overwritten when the space is claimed and copied into.

### Included

- The Darwin engine (assembler, virtual machine, umpire) in pure TypeScript with tests.
- A Darwin screen: program editor, manual, library (presets and the player's saved programs), game setup, a 2D arena view, playback controls, replay scrubber, population graph and result screen.
- A home screen entry, saved programs, import/export of programs as text.

### Out of scope (for this spec)

- Online play, accounts, leaderboards. (Programs can be exported as text and shared by hand.)
- Real IBM 7090 code or any other real machine's code.
- More than two species on screen in the first release (the engine supports four; open question 2).
- New 3D art. Everything is 2D.
- Changes to the kids' game, its engine, its belt or its levels.
- Randomness variants hinted at in the paper's last page ("if the umpire introduced a little randomness...").

Constraints from the project rules apply: strict TypeScript, no `any`; `src/core/darwin/` imports no React or Three.js; no `setState` or Zustand update inside an animation frame callback; every saved key starts with `chompchomp.`; both themes meet WCAG AA.

## Glossary

- **Arena**: the 1D memory, a row of cells with addresses `0..A-1`. Cell contents are words (an instruction or data).
- **Species**: a player's program definition: number N, size S, entry offset O, protected offsets, and its code.
- **Individual** (organism): one copy of a species occupying S contiguous cells starting at its **origin** L. Its entry point is L + O.
- **Umpire**: the rules engine. It keeps the table of who occupies what and which cells are protected.
- **Control**: exactly one individual executes at a time; that one is "in control".
- **Free space**: a run of cells occupied by no individual.
- **Protected cell**: an offset (0 to S-1) a species declares; a probe landing on it in another species' individual passes control to that individual.
- **Exterminated**: removed from the game because of a rule violation.

## Requirements

### Requirement 1: Entry point and screen

**User Story:** As an adult player, I want a clearly separate place for the original game.

#### Acceptance Criteria

1. THE home screen SHALL show a button for the mode with the name "Darwin 1961" and the tagline "Darwin 1961 - the original rules, nearly as the Bell Labs engineers played it" (wording exactly as quoted in the Introduction, with the first part shown as a title and the rest as a subtitle). It SHALL sit below Today's puzzle and not change the Play button or the kids' flow.
2. THE screen store SHALL gain a `darwin` screen (the app then has five screens), with `goDarwin()`; going there SHALL pause a running kids' match, like the other screens (home-and-settings D45).
3. THE first time the player opens the mode, a short intro card SHALL say what the game is (three sentences), that it is for grown-ups and brave kids, and link to the Manual.
4. THE browser Back button SHALL return from the Darwin screen to home, and SHALL ask before leaving a game in progress (a game loaded and not finished), with the same question as the game screen; Keep playing resumes a game the question paused. With no game in progress it goes home with no question (D130).
5. "Reset saved data" SHALL clear every Darwin key (`chompchomp.darwin.*`) and reset the in-memory Darwin store.

### Requirement 2: The assembly language and the assembler

**User Story:** As a player, I want to write a real program with a small set of instructions.

#### Acceptance Criteria

1. THE language SHALL be line based. A line is blank, a comment (`;` to end of line), a label (`name:`), a directive, or an instruction with up to two operands. Case-insensitive. Numbers are decimal (negative allowed) or `0x` hex. Two built-in constants can be used wherever a number can: `SIZE` (the number of words in the program) and `ARENA` (the arena size of the game, passed to the assembler), each with an optional `+n` or `-n`; they cannot be used as label names (D129).
2. THE instruction set SHALL allow at least: copy a word between cells (`MOV`), add and subtract (`ADD`, `SUB`), unconditional jump (`JMP`), jump if zero / not zero (`JZ`, `JNZ`), decrement and jump (`DJN`), compare and skip (`SEQ`, `SNE`, `SLT`: equal, not equal, less than), `NOP`, `DAT` (a data word), and the three umpire calls `PROBE`, `KILL`, `CLAIM`. The exact set, word format and addressing modes are decided in the design (open question 1), but it SHALL make Vyssotsky's relocating copy loop expressible in about five instructions and a complete replicator in about 30.
3. THE operand modes SHALL include immediate, absolute within the arena, relative to the current instruction, and indirect (a pointer in a cell). Relative addressing is what makes code relocatable. A fifth mode, **address-of** (`&n`), is allowed where a number is read: it stands for the absolute address of the cell at offset `n` from the current instruction, not its contents, so a program can test where it is or where a scan will end without probing anything (D129).
4. THE directives SHALL be `.name <text>` (optional; the game assigns species numbers 1 to M by slot), `.entry <label or offset>` and `.protect <offset or label, ...>` (a range `a-b` allowed), at most the species' limit of protected cells (default 20, requirement 3.3).
5. THE assembler SHALL be a pure function `assemble(text)` returning either a species definition (code words, size S, entry offset O, protected offsets) or a list of errors. Each error SHALL have a line number, a column and a plain-language message ("Unknown instruction 'MVO'. Did you mean MOV?"). It SHALL never throw.
6. THE assembler SHALL refuse: S = 0 or S above the size cap, O not below S, a protected offset not below S, more than the allowed protected cells, a duplicate or missing label, and a program longer than the cap.
7. A TEST SHALL cover every instruction, every operand mode, every directive and every error above, and a `disassemble(word)` function SHALL round-trip with `assemble` for every instruction.

### Requirement 3: The arena and the species rules

**User Story:** As a player, I want the original limits on what my species can be.

#### Acceptance Criteria

1. THE arena SHALL be a fixed array of A cells (default 1,000; the setup offers 400, 700, 1,000, 1,500 and 2,000, and "10,000 (the original size)", where tiles are small and the glyphs and patterns are hidden, see 7.1). Addresses outside `0..A-1` do not exist and never wrap: reading or addressing one is an unreasonable request (requirement 5.1).
2. THE size cap on S SHALL be the smaller of 2,000 and A / 10 (100 for the default arena). The paper's "S(N) less than 2000" is for an arena of about 10,000; the rule is scaled and the Manual says so.
3. THE protected-cell limit SHALL default to 20 (the paper's), and the game setup SHALL offer 20, 10, 5 and 0 (the paper says the limit was cut down to stop McIlroy's killer being immortal).
4. THE start-up SHALL follow the paper: each player gets the largest number of individuals that fit in the smaller of 2,000 and A / (2M) cells (A the arena size, M the number of species), that is `floor(min(2000, A/(2M)) / S)`; individuals are placed without overlap at positions chosen by a seeded pseudo-random generator; control starts with the first individual of minimal size (the lowest address on a tie).
5. THE engine SHALL be deterministic: the same species set, arena size, limits and seed SHALL always produce the same game, event for event. The seed SHALL be shown and editable in the setup, and a "random seed" button SHALL pick a new one.

### Requirement 4: The umpire and the three calls

**User Story:** As a player, I want probe, kill and claim to work as the paper says.

#### Acceptance Criteria

1. `PROBE loc` SHALL return the species number at `loc` (0 if free) and the limits `bot` and `top` (first cell, and last cell + 1) of the largest contiguous free space around `loc`, including the cells taken by the occupant of `loc`, as in the paper. The results SHALL be stored in three own cells starting at the cell the second operand names: the species number, then `bot` and `top` each stored relative to the cell it sits in, so a result cell can be used directly as an indirect pointer (design section 3.1).
2. `KILL loc` SHALL remove the individual that occupies `loc`, whatever its species (including the caller's own species and the caller itself). Its cells become free and keep their words (deviation D-J).
3. `CLAIM origin` SHALL register a new individual of the caller's species with its origin at `origin`, which must satisfy `bot <= origin` and `origin + S <= top` for the free space last returned by the caller's probe. It SHALL fail as an unreasonable request if the space is not free or too small. The new cells are then writable by the caller's species (requirement 5.2). The new individual does **not** run until control passes to it.
4. A `KILL` or `CLAIM` SHALL be legal only if the same individual's most recent `PROBE` covered the location (for `KILL`, `loc` is inside the occupied or free space probed; for `CLAIM`, the claimed block lies inside the probed free space). Otherwise it is an unreasonable request. (Deviation D-G.)
5. WHEN a `PROBE` lands on a **protected** cell of an individual of a different species, THE umpire SHALL immediately pass control to that individual, at its entry point; the probing instruction SHALL not complete and the prober SHALL get no result ("vanished without a trace"). The new owner keeps control until it in turn probes a protected cell of another species' individual, or dies.
6. WHEN control passes, THE engine SHALL start the new individual at its entry point with its probe record cleared (the machine has no registers), not where it last stopped. (Confirmed by the owner, see Open questions 3.)
7. A probe of an unprotected cell or of a free cell SHALL not pass control. A probe of a protected cell of an individual of the **same** species as the caller SHALL pass control like any other (deviation D-H). An individual probing a cell of its own block keeps control.
8. EVERY umpire call SHALL identify the caller's species automatically; the player's program does not (and cannot) lie about it. (The paper had programs pass their number; here the engine supplies it, a safe simplification, and the Manual says so.)

### Requirement 5: Rule violations and extermination

**User Story:** As a player, I want the original penalties, so that careless programs actually lose.

#### Acceptance Criteria

1. THE following SHALL exterminate the whole species of the offending individual (all its individuals are removed and cannot return): a `PROBE`, `KILL` or `CLAIM` with an address outside the arena; a `KILL` or `CLAIM` without the required probe (4.4); a `CLAIM` of a space that is not free or too small; a size that does not match the species; an unknown or empty word executed (a "wild transfer"); a jump or execution outside the individual's own block; a loop longer than L instructions without an umpire call (deviation D-F, default L = 2,000, adjustable in the setup).
2. A **write** SHALL be legal only into a cell of an individual of the caller's own species (including a block it has just claimed). A write into free space or into another species' cell SHALL exterminate the species (rule 4 in the paper: "may not alter storage locations outside its own block without first notifying the umpire").
3. A **read** of any cell in the arena SHALL be legal, including other species' cells (paper: "may look at any cell in the arena").
4. WHEN a species is exterminated, THE game SHALL record the reason (rule, instruction, address, individual), show it in the event log and in the result screen, and continue with the remaining species.
5. WHEN the individual in control dies, control SHALL pass by deviation D-C.
6. A TEST SHALL exist for every violation in 5.1 and for 5.2 and 5.3, each showing the exact reason recorded.

### Requirement 6: End of the game

**User Story:** As a player, I want to know when the game is over and who won.

#### Acceptance Criteria

1. THE game SHALL end when only one species has any individual left, or when the instruction count reaches the time limit (default 2,000,000; setup offers 100,000, 500,000, 2,000,000 and 10,000,000), or when no individual can run.
2. THE winner SHALL be the last species standing. On time-out, the species holding the most cells wins; equal cells is a draw (deviation D-E). The result SHALL say which of these happened.
3. THE result SHALL show for each species: cells held, individuals, individuals created, kills made, kills suffered, whether it was exterminated (and why), and its full source (the "honesty rule").

### Requirement 7: The arena view (2D "toy shelf")

**User Story:** As a player, I want to see 1,000 cells and understand them at a glance.

#### Acceptance Criteria

1. THE arena SHALL be drawn as a grid of rounded tiles in the style of the app, reading left to right, top to bottom, wrapping to a new row only for display. The wrap SHALL be visible as such: an address label at the start of every row, and a thin gap between rows, so the player is never led to think memory wraps. The grid SHALL fit the available width and choose the tile size from it (about 40 columns on desktop for 1,000 cells).
2. A free cell SHALL be drawn as the plain theme tile. An individual SHALL be drawn as a connected strip of tiles in its species' color with rounded outer ends, so its block is visible even across a row break (the strip is split with matching end caps). Its entry cell SHALL carry the species' head glyph (ghost, pumpkin, duck, crab, depending on theme, drawn flat in 2D).
3. A **protected** cell SHALL show a small shell mark. The cell holding the instruction pointer of the individual in control SHALL be highlighted, and that individual's strip SHALL have a glow, so "who has control" is always visible.
4. EVERY species SHALL be told apart by more than color: a distinct pattern or glyph on its strip (stripes, dots) as well as its hue, in both themes (WCAG AA contrast of strip against tile, 1.4.1 use of color).
5. THE events of the umpire SHALL be shown as short effects in the app's style (reduced to a static mark when the player prefers reduced motion): a probe is a ring on the probed cell; a kill is a bonk star and the strip crumbling to tiles; a claim is a sparkle and the strip appearing; a control transfer is an arc from the prober to the new owner; an extermination is a larger bonk with the species' glyph. Effects SHALL never hide the cell contents.
6. THE view SHALL be a canvas drawn by a plain draw function from the game snapshot (not one DOM node per cell), so 2,000 cells stay at 60 frames per second on a mid-range laptop and 30 on a phone. Drawing SHALL not call `setState` or update a store.
7. TAPPING or hovering a cell SHALL open an inspector with: address, occupant species and individual, offset within the block, whether it is protected, the word, and its disassembly. The inspector SHALL also be reachable by keyboard: arrow keys move a cell cursor, Home/End jump to the row ends, and an "Go to address" box jumps anywhere.
8. THE view SHALL have a text alternative: a polite live region with a plain summary at a calm pace ("Ghosts hold 212 cells in 8 individuals. Pumpkins hold 140. Pumpkin individual at 540 has control.") and a Details panel with the same data as text.
9. BOTH themes SHALL be supported with the existing palettes; the species families are ghosts vs jack-o'-lanterns (dark) and ducks vs crabs (light). Light and dark SHALL both pass WCAG AA for text and for the non-text contrast of strips, caps and the protected mark.

### Requirement 8: Editor, manual and library

**User Story:** As a player, I want to write, test and reuse programs without leaving the app.

#### Acceptance Criteria

1. THE editor SHALL be a text area with line numbers, a monospace font, and live assembly: errors show next to the line and in a list, and a status line shows size S, entry O and the number of protected cells ("Size 31 of 100, entry 4, 12 of 20 protected"). Typing SHALL never freeze the page. It SHALL be keyboard-accessible, with Tab inserting a tab only when the player turns that on (a visible toggle), so keyboard users are never trapped.
2. THE editor SHALL show a small strip preview of the species' block, with protected cells marked, so the player sees the shape of what they wrote.
3. THE Manual SHALL be a readable page or sheet in the app with: the rules of the game in plain words, the instruction reference with an example per instruction, the umpire calls (copied from the paper, in our syntax), a table of deviations from the original (the list in the Introduction), and a short tutorial that builds the 30-line replicator step by step. It SHALL contain no scary tone and no unexplained jargon.
4. THE Library SHALL list: the three presets (requirement 9), a "minimal replicator" template, and the player's saved programs. A preset can be viewed and **copied** into the player's programs, never edited in place.
5. THE player's programs SHALL be saved on the device (`chompchomp.darwin.programs`, parsed defensively, never throws, a corrupt value gives an empty list). The player can name, rename, duplicate and delete a program; delete asks first. Import and export SHALL use plain `.txt` (a file download and a paste box); an imported text is assembled before it is accepted.
6. THE editor SHALL keep unsaved work if the player leaves the screen and comes back in the same session, and SHALL warn before discarding changes.

### Requirement 9: The preset species

**User Story:** As a player, I want opponents from the story of the game.

#### Acceptance Criteria

1. THE presets SHALL be (names are shown in the Library with a one-line story from the paper):
   - **Hard-shell Virus** (after McIlroy's 15-cell killer): 15 cells, can probe and kill but not reproduce, all cells protected, so it is immortal while the protected limit is at least 15 (the paper's observation). With the limit lowered below 15 some of its cells are unprotected and an enemy can probe and kill it, which is why the paper's authors cut the limit. A test records what happens at limits 20, 10, 5 and 0; at the lower limits the preset protects as many cells as the limit allows.
   - **Replicator** (the paper's "smallest creature that loops through memory and does all three jobs", about 30 instructions): a relocating copy loop, searches for free space, claims, copies itself, little or no protection. Also serves as the player's starting template.
   - **Adaptive Hunter** (after Morris's 44-cell creature): after finding the start of an enemy it probes a small distance into it; a successful kill keeps that distance; losing control changes it; new copies inherit a successful distance. Some protection.
2. A TEST SHALL run each preset against each other and the player template over at least 50 seeds each and SHALL assert the paper's stated outcomes: the Virus is never killed at protected limit 20; the Replicator does reproduce (its population grows from the start count in most seeds); the Adaptive Hunter beats the Replicator in most seeds (the threshold is chosen from measured results and written in the design). The presets are our reconstruction, because the paper does not give their code, and the Library says so.
3. EVERY preset SHALL assemble without errors and respect the rules (no exterminations in a game against itself with at least one other species).
4. THE setup SHALL let the player choose the opponent from the presets, or any saved program of their own (two programs of the player's make a fair "hot-seat" game, with the honesty rule applied after).

### Requirement 10: Game setup, playback and replay

**User Story:** As a player, I want to run a game, watch it, slow it down, and go back.

#### Acceptance Criteria

1. THE setup SHALL offer: species 1 and species 2 (from the Library), the arena size, the protected-cell limit, the time limit, the loop limit, and the seed (R3.5). Defaults SHALL be a sensible first game: the player's current program (or the Replicator template) against the Adaptive Hunter, 1,000 cells, limit 20, seed random.
2. THE controls SHALL be: Play/Pause, Step one instruction, Step to the next umpire call, Step to the next control change, a speed control (1, 10, 100, 1,000, 10,000 instructions per second, and "as fast as possible"), Restart (same seed), and New game. All SHALL work with keyboard (Space for play/pause, and visible labels).
3. THE engine SHALL run in the main thread in batches sized to the speed, so the page stays responsive at the highest speed; if measurements show otherwise, the design moves it to a Web Worker.
4. A **timeline scrubber** SHALL let the player jump to any instruction count of the finished or running game. Because the game is deterministic, jumping SHALL re-run from the nearest saved snapshot (taken every 10,000 instructions), not store every frame.
5. THE **event log** SHALL list umpire events with their instruction count (probe, kill, claim, control passed, extermination, with address and species), filterable by species and kind, and clicking an entry SHALL jump the timeline to that moment and select the cell.
6. THE **population graph** SHALL plot cells held by each species over instruction count, in the species colors and patterns, with a text table alternative.
7. A **pause on event** option SHALL stop the game at the first kill, the first claim, the first control change or the first extermination.
8. A finished game SHALL show the result (requirement 6.3). The seed and settings SHALL be shown so the same game can be replayed exactly; a "copy game link" is out of scope.

### Requirement 11: Look, language and accessibility

**User Story:** As a player, I want it to feel like the same game, grown up.

#### Acceptance Criteria

1. THE screen SHALL use the same theme tokens, fonts, buttons, sheets and tile style as the rest of the app, with both themes and the theme toggle working in the mode. It SHALL not introduce a separate terminal-style look (decision from the owner).
2. TEXT SHALL be allowed everywhere in this mode. Copy SHALL be plain and friendly, never scary (the product rule), and SHALL avoid jargon where a plain word works; where a term of art is needed (probe, claim, entry), the Manual defines it and the term has a tooltip.
3. THE layout SHALL be desktop and tablet first: editor and arena side by side from about 1,000 px wide, stacked below that, and at 360 px wide every control is reachable and the arena view and result are readable. Writing code on a phone is supported but not optimized.
4. EVERY control SHALL be reachable by keyboard with a visible focus ring; targets are at least 44 px; reduced motion SHALL be respected (effects become static marks, scrubbing is unchanged).
5. THE sound menu SHALL apply: the mode MAY reuse the existing cues (a kill uses the bonk cue, a claim the clone cue, an extermination the win/lose sting) through the existing audio wiring, with a cap on the number of cues per second so a fast game is never a noise storm; no new music is required.

### Requirement 12: Tests and quality gates

#### Acceptance Criteria

1. `src/core/darwin/` SHALL have unit tests for the assembler, the virtual machine (every instruction and mode), the umpire (every rule in requirements 3 to 6, each with the exact reason) and the start-up placement.
2. A **determinism test** SHALL run 20 seeds twice and compare the full event lists, and a **replay test** SHALL check that jumping the scrubber to an instruction count gives the same state as running straight to it.
3. A **fuzz test** SHALL run random programs (random words, random umpire calls) for 200 seeds and assert that the engine never throws, never loops forever, never lets two individuals overlap, and always ends within the time limit.
4. A **performance test** SHALL assert that a full default game (1,000 cells, 2,000,000 instructions) finishes in under 2 seconds in node on the CI machine, or the limit SHALL be adjusted in the design with the measured number.
5. UI tests SHALL cover the draw function (a snapshot gives the expected tile layout and strip caps across a row break), the keyboard cursor, the live-region text, the editor error display, and the saved-program storage (including corrupt values).
6. THE gates SHALL be: `npm run build`, `npm run lint` with 0 problems and `npm test` passing, with `src/core` outside `src/core/darwin/` unchanged.

### Requirement 13 (stretch, after everything else works): Run many seeds

**User Story:** As a player, I want to know how my program does in general, not on one lucky seed.

#### Acceptance Criteria

1. THE setup SHALL offer "Run 20 seeds": the same two species and settings on 20 consecutive seeds, run without drawing, with a progress bar and a Cancel button, never freezing the page.
2. THE result SHALL show wins, losses, draws and the average cells held for each species, and a list of the seeds, each of which can be opened and watched.
3. THE batch SHALL use a smaller time limit by default (500,000 instructions) so it finishes in under a minute on a laptop; the player can raise it.

## Open questions

All answered by the owner. Recorded here for the design.

1. **Instruction set:** a small Redcode-like set with two operands per cell and the modes in 2.3 (owner: "yours sounds good"). The design fixes the exact set.
2. **Species on screen in the first release:** two. The engine, the setup data and the result already handle up to four; a third and fourth species family (for example bats and cats in dark, frogs and fish in light) are a follow-up.
3. **Where a new owner of control starts:** at its entry point with its probe record cleared (4.6). Reasons: the paper gives every organism a single entry point; Morris's hunter keeps its poking increment in its own cells, since it changes it "next time the creature got control" and passes it on to copies, which only works if state lives in memory, not registers; and state in the body is visible and attackable on the board. Resuming where it stopped is not planned.
4. **Time-out winner (D-E):** as written. **Same-species protected cells (D-H):** reopened after the owner asked for a check against online sources; none says anything about siblings, so the literal reading ("any other program") is used and there is no option for team rules (D125).
5. **Naming:** "Darwin 1961", with the tagline in the Introduction.
## Decision log (to be added to the log in `theme-foundation/requirements.md` when the owner approves; numbers continue from D116)

- **D117**: The mode is called "Darwin 1961", with the owner's tagline "the original rules, nearly as the Bell Labs engineers played it".
- **D118**: A programming game in an assembly language of our own; the engine is pure TypeScript in `src/core/darwin/`.
- **D119**: The arena is 1D, does not wrap, 1,000 cells by default.
- **D120**: The look is the app's own style in 2D: a "toy shelf" grid of rounded tiles on a canvas. No terminal style. Both themes.
- **D121**: The deviations D-A to D-J in the Introduction are the full list of departures from the paper.
- **D122**: `product.md` records that this mode is the one adult-oriented exception to the kids' audience.
- **D123**: A new owner of control starts at its entry point with its probe record cleared; state lives in the individual's own cells.
- **D124**: Species-wide write permission (D-I) and corpses that keep their words (D-J).
- **D125**: A probe of a protected cell of any other individual, same species or not, passes control. No team-rules option.
- **D126**: The arena size menu gains "10,000 (the original size)"; 1,000 stays the default.
- **D127**: One program per species; subspecies come only from a program writing a different body into its child.
- **D128**: A "Run 20 seeds" batch check is added as a stretch requirement (13).
- **D129**: Language additions after the owner agreed (option A): the built-in constants `SIZE` and `ARENA`, and the address-of mode `&`. Reason: the arena does not wrap, a scanner must turn round at the end, and a program otherwise cannot know the arena size or its own address without the fragile `PROBE =0` trick.
- **D130**: Back on the Darwin screen asks first while a game is in progress (the owner's answer; the proposal to go home with no question was turned down). Leaving pauses the game and keeps it in memory.
- **D131** (proposed, the owner may change it): the game comes first in the page and in the wide column, the editor and the Manual beside it, so the keyboard order matches the screen at every width (task 8.1).
