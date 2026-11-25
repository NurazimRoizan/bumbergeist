# Requirements: Darwin Playable (a game front end for Darwin 1961)

> Status: **requirements approved by the owner's answers to Q1 to Q6 and Q8; design drafted.** Nothing is built.
> Builds on: `darwin-1961` (engine, rules, presets, store), `ui-polish-spacing` (spacing scale), `theme-foundation` (two themes).
> Sources: `docs/darwin-1961.md`, `src/ui/darwin/EditorPane.tsx`, `src/core/darwin/assemble.ts`, `src/core/darwin/isa.ts`.

## Introduction

### The problem, in the owner's words and what the code shows

The Darwin 1961 mode is correct but nobody wants to open it. A first-time player sees a text box with line numbers, error lines such as "Line 7, column 9", a Manual tab and a Setup sheet. That is an IDE. Even the owner got stuck on what to do.

Two separate barriers make this worse:

| Barrier | What the code shows today |
|---|---|
| **Syntax.** To write anything the player must know 15 instructions, five operand prefixes (`#`, none, `@`, `=`, `&`), labels, `.name/.entry/.protect`, and that a plain number is relative to the instruction itself. | `assemble.ts`, `isa.ts`. |
| **Not knowing what to build.** Even with perfect syntax, a working creature needs a scan loop, a pointer clamp (4 lines), a PROBE that writes three consecutive cells, a "probe before kill or claim" rule, a copy loop, and data cells at the end. A newcomer cannot guess these. | The three presets in `src/core/darwin/presets/`; the 5-step tutorial in `manual.ts`. |

Fixing only the syntax (nicer editor, more tooltips) would leave the second barrier. The redesign has to attack both.

### The idea

Keep the engine and the rules exactly as they are. Put a game on top of it:

1. **The player builds a creature's behavior from named blocks** (Scan, Look, Attack, Copy yourself, Hide, and so on), not from instructions. Blocks have friendly knobs (how far to jump, what to do when it finds an enemy). Order and combination are free, so the player stays creative.
2. **Blocks compile to the existing assembly text.** Engine, Library, export, Manual, saved programs and balance tests keep working. The text is always one click away for people who want it.
3. **The screen is a game screen:** the arena and the creatures are the main thing, building is a workshop that sits beside it, and there is a ladder of missions that teaches blocks one at a time.
4. **Code mode stays**, as the advanced path, not the front door.

### What exists already and stays as it is

- Engine in `src/core/darwin/` (assembler, machine, umpire, snapshots, replay). **No engine change is planned.**
- The playback tools (Play, Step, speed, timeline, pause-on, event log, result sheet) and the arena canvas.
- Saved programs as source text under `chompchomp.darwin.programs`.
- The two themes, the spacing scale, 44 px touch targets, WCAG AA.

### Out of scope

- Changing Darwin's rules, the instruction set, or balance of the three presets.
- The kids' game (`src/scene/`, belt UI). This spec touches `src/ui/darwin/`, `src/store/darwin*.ts`, and adds one pure module under `src/core/darwin/`.
- Multiplayer, accounts, online leaderboards.
- Converting arbitrary assembly text back into blocks (see Q3).
- New art or audio beyond reusing the existing themed critters and cues (see Q7).

### Project rules that apply

`src/core/` stays framework-agnostic (the block compiler is pure TypeScript with Vitest tests). No `any`. Every new screen works at 360, 768 and 1,400 px in both themes. Spacing comes from the `--space-*` scale.

## Glossary

- **Creature:** a program the player builds, run by many copies in the arena. (UI word for "species". The Manual's term stays "species".)
- **Brain:** the ordered list of blocks that makes up a creature.
- **Block:** one step of the brain with a plain name, an icon, a one-line sentence, and zero to three knobs. A block compiles to one or more assembly words.
- **Knob:** a parameter of a block, shown as a stepper, a toggle, or a pick list. Always has a safe default and a valid range.
- **Raw block:** an advanced block that holds one assembly instruction, edited with guided pickers (instruction list, operand type in words) instead of free text.
- **Workshop:** the building area (brain, block shelf, creature preview).
- **Mission:** a scripted match with a goal, a fixed opponent and setup, and a reward (one to three stars).
- **Code view:** the assembly text generated from the brain.
- **Code creature:** a program saved as text only (today's programs, imports, anything the player edited as code). It has no brain.

## Requirements

### Requirement 1: A game first screen, not an editor

**User story:** As a developer opening the mode for the first time, I want to see something that looks and acts like a game, so that I know what to do within five seconds.

#### Acceptance criteria

1. WHEN the mode opens, THE screen SHALL show the arena (with creatures already placed) as the largest element and one primary button whose label says what happens ("Play", "Start mission 1"), without opening any sheet first.
2. THE first screen SHALL NOT show a text editor, line numbers, a Manual tab or the Setup sheet's rule dropdowns. Those stay reachable from a clearly labelled menu.
3. THE screen SHALL have three clearly named areas: **Play** (arena and playback), **Build** (workshop) and **Missions**. On widths under 768 px they are three tabs or one screen at a time; on wider screens Play and Build are side by side.
4. THE existing intro card SHALL be replaced by a short, skippable first-run coach (at most 4 steps, each pointing at a real control) that ends with the player's first creature running.
5. WHEN a player returns, THE mode SHALL open where they left off (last mission or last creature) and never show the coach again after it is finished or skipped.
6. THE words on the main screens SHALL avoid jargon (no "umpire", "PROBE", "protected-cell limit" on the front); each one that appears SHALL have a plain-language tooltip or a "what is this?" line (reuse `manual.ts` `TERMS`).

### Requirement 2: Build a creature from blocks

**User story:** As a developer, I want to assemble my creature from understandable blocks, so that I can design a strategy without learning syntax.

#### Acceptance criteria

1. THE workshop SHALL show the brain as a vertical list of block cards and a shelf of available blocks. A block is added by tap or click (and by drag where a pointer allows it). A block is moved with drag handles AND with "move up / move down" buttons (keyboard and touch safe), and removed with a visible button.
2. THE block set SHALL at least cover the behaviors of the three presets without any raw instruction. Proposed set (final names in design):
   - **Look around** (scan the arena): knob *step* (1 to 20, default 7), knob *where to start*.
   - **See what is there** (probe the current spot): result is available to later blocks.
   - **If it is a friend / an enemy / empty** (condition with a nested list of blocks).
   - **Attack** (kill what was found).
   - **Poke deeper** (aim a little way into an enemy): knob *distance* (with "adapt after losing control" toggle for the Hunter style).
   - **Copy yourself into empty space** (claim and copy the whole body).
   - **Hide** (protect the first N cells): knob *how many* (limited by the setup's limit). Shown as a pinned setting at the top of the brain (design 3).
   - **Start over** (end the turn early). The brain always starts over at its end (design 3).
   - **Wait** (do nothing for a step).
3. EACH block SHALL read as one sentence with its knobs inline ("Look around, jumping **7** cells each time"). Changing a knob SHALL update the sentence, the preview and the generated code immediately.
4. THE compiler SHALL add what the player should not have to know: the data cells (pointer, own species number, probe result), the pointer clamp to the arena, the "probe before kill or claim" ordering, `SIZE`/`ARENA` constants, and labels. The player SHALL NOT be able to build a brain that the assembler rejects for syntax reasons.
5. THE workshop SHALL give rule-level feedback in plain words, as the player builds, and SHALL NOT block free ordering. Examples: "Attack needs 'See what is there' before it", "Your creature never looks, so it can only wait or hide", "Too big for this arena: 112 of 100 cells". Each message SHALL name the block and offer a one-tap fix where a fix exists (insert the missing block).
6. THE brain SHALL show a live size meter ("cells used 39 of 100") and the creature preview (the existing strip of squares with the entry ringed and protected cells domed), so size and protection are visible and not a number in an error line.
7. THE number of blocks, the nesting depth and the knob ranges SHALL be limited so that every brain compiles within the size cap of the current arena, or says clearly why not (2.5).
8. THE player SHALL be able to undo and redo block edits (at least 50 steps), and a brain SHALL autosave to the store as the player works.

### Requirement 3: See the code, and leave blocks when ready

**User story:** As a developer who likes code, I want to see what my blocks become and to take over by hand, so that the game does not hide the real machine from me.

#### Acceptance criteria

1. THE workshop SHALL have a **Code view** toggle that shows the generated assembly, read-only, with each block's lines grouped and labelled by the block's name (as comments). Hovering or focusing a block highlights its lines, and the reverse.
2. EACH line of the Code view SHALL be explainable: tapping an instruction shows its plain-language meaning (reuse `ISA` summaries and `EXAMPLES`), so reading code teaches the language.
3. THE Code view SHALL offer **"Edit as code"**. It copies the generated text into a new Code creature (the brain stays untouched). The existing editor opens for it (the current `EditorPane`, moved behind this action).
4. THE player SHALL be able to insert a **Raw block** into a brain. It holds one instruction chosen from a list (with its summary), and its operands chosen with plain labels ("this cell", "the cell it points to", "a number", "a label") instead of `# @ = &`. It is the way to do things the standard blocks cannot, while staying syntax-free.
5. A Raw block SHALL warn (not block) when it breaks a rule the umpire enforces (writing outside own cells, executing data), using `violationText`-style wording.
6. THE Library, import and export SHALL keep working with text. A brain SHALL export as its generated text plus a header comment, and an optional JSON with the blocks (see Q3).

### Requirement 4: Missions that teach, and a sandbox that doesn't

**User story:** As a new player, I want goals that make me try things, so that the mode feels like a game and teaches itself.

#### Acceptance criteria

1. THE Missions area SHALL offer a ladder of at least 8 missions. Each has a title, a one-sentence goal, a fixed setup (opponent, arena size, time limit), a star rating (1 to 3), and a hint.
2. THE ladder SHALL teach one idea per mission, in this proposed order: (1) Survive: Hide plus Wait, (2) Look and Attack the sleeping Virus, (3) Beat the Virus faster, (4) Don't attack friends, (5) Copy yourself, (6) Fill half the arena, (7) Beat the Replicator, (8) Beat the Adaptive Hunter. Final list in design, tuned with the balance tools. (Decided, owner: **no block is locked**, see 4.5.)
3. EACH mission SHALL be winnable with the standard blocks (checked by a test that runs a reference brain against the mission, deterministic, in Vitest).
4. THE mission screen SHALL explain the goal in one sentence, name the blocks worth trying ("Try: Look around, Attack") by marking them in the shelf, and show stars at the end with a "try again / next" choice. Failing SHALL NOT lock anything and SHALL say why in plain words ("Your creature never looks, so it has nothing to react to").
5. EVERY block SHALL be available from the first moment, in missions and in the **Sandbox** (decided, owner). Missions never gate blocks or missions; any mission can be started at any time. THE Sandbox SHALL give free choice of opponent, arena and rules (the current Setup, restyled).
6. THE three presets SHALL be available as ready-made brains, "Study this creature", opened in the workshop with an explanation per block. (This replaces the "Read the program" text dump.)
7. THE player's stars SHALL be saved under a new key (`chompchomp.darwin.progress`, versioned) and cleared by Reset saved data.

### Requirement 5: Make the match readable as a game

**User story:** As a player, I want to understand why my creature won or lost, so that I can improve it.

#### Acceptance criteria

1. THE arena SHALL use the themed creatures and effects (Spooky Toybox, Bath Time) for the two sides, so that species 1 and 2 read as characters, and keep the current colour-blind-safe shape marks.
2. THE event log SHALL be phrased in the game's words, per block where possible ("Your Attack at cell 340 removed a jack-o'-lantern"). The raw log stays available behind "Details".
3. WHEN a creature is exterminated by a rule (wild loop, writing outside its cells, running data), THE result SHALL say which block caused it and show a one-tap "Fix in workshop" that selects that block. This needs a map from generated instruction addresses to blocks (R6.3).
4. THE result sheet SHALL show the three or four numbers that matter (cells held, copies made, enemies removed, how it ended) and a "Try a change" button that returns to Build with the match ready to rerun with the same seed.
5. THE player SHALL be able to **test quickly**: a "Test" button runs the current brain against the chosen opponent in a small arena at maximum speed and reports the result in under 2 seconds in typical cases (the engine's speed tests set the budget; to be confirmed in design).
6. THE existing playback tools (step, timeline scrub, pause-on) SHALL be kept, collapsed under "More controls", and the announcements for assistive technology SHALL stay as they are.

### Requirement 6: Engine contract and data

**User story:** As a maintainer, I want the new layer to sit on the engine without changing it, so that rules, balance and tests stay valid.

#### Acceptance criteria

1. THE block compiler SHALL live in `src/core/darwin/blocks/`, be pure TypeScript with no React or DOM, and expose `compile(brain, options) -> { ok, text, map } | { ok: false, problems }`. `options` carries arena size, protected limit and size cap, as `assemble` does.
2. THE compiler's output text SHALL always pass `assemble()` for any brain the workshop allows (property test with random valid brains; no assembler errors; no `kill-without-probe` or `claim-without-probe` in a fuzz run of the engine).
3. THE compiler SHALL return a source map (block id to generated line range) used by the Code view highlight and by 5.3.
4. THE three presets SHALL each have a block form that compiles to a creature with the same claims as the preset's text (checked by the existing preset report tooling and a new test against `docs/darwin-balance.md` thresholds). They need not be identical text.
5. A **Brain** SHALL be saved as an optional `brain` field on the saved program, next to its text. No version bump is needed: programs without it are Code creatures and open unchanged (design 6). Parsing never throws; bad entries are dropped one by one, as today.
6. `SpeciesChoice` and `buildConfig` SHALL accept a brain by compiling it, so the runner, replay and batch tools need no change.
7. THE brain model, store and UI SHALL keep the "no engine in the store" rule: the store holds the brain and a throttled view only.

### Requirement 7: Accessibility, devices and size

**User story:** As any player, I want to build and play with keyboard, touch or mouse, so that the game is open to everyone it is meant for.

#### Acceptance criteria

1. EVERY workshop action (add, move, remove, change a knob, undo) SHALL work with keyboard alone and have a name for screen readers. Drag is an extra, never the only way.
2. EVERY control SHALL be at least 44 px, no horizontal scroll at 360 px, and colours pass WCAG AA in both themes. Verified by the existing layout scripts, extended to the new screens (`npm run darwin-layout`, `scripts/darwin-sheets.mjs`).
3. THE brain list SHALL be readable as text ("Step 1: Look around, jumping 7 cells. Step 2: ..."), and the live announcements SHALL stay throttled as today.
4. THE mode's download size SHALL stay within a budget set in design (baseline: 37 KB script and 2 KB styles gzipped for the current mode). The kids' game SHALL still load none of it (`scripts/bundle-sizes.mjs`).
5. `prefers-reduced-motion` SHALL turn off block animations and the arena's non-essential effects.

### Requirement 8: Gates and no regressions

**User story:** As the owner, I want the existing mode to keep working while it changes shape.

#### Acceptance criteria

1. `npm run build`, `npm run lint` (0 problems) and `npm test` SHALL pass after every task; counts are reported.
2. Existing engine tests, determinism and replay tests, and preset claims SHALL stay green without edits.
3. `npm run darwin-smoke` SHALL be updated for the new flow and still play a whole game, the controls, the editor (now behind Code view), Library, Setup and Back.
4. THE spacing contract test (`src/ui/spacingContract.test.ts`) SHALL cover the new CSS.
5. Existing saved programs from before this change SHALL open unchanged as Code creatures, and a saved Setup SHALL still load.
6. OWNER decisions made during the work SHALL be added to the decision log at the top of `theme-foundation/requirements.md` (next free D-number), as the project rules say.

## Decisions and open questions for the design

Q1 to Q6 and Q8 were answered by the owner. Q4 and Q7 are settled in the design (sections 4 and 8).

- **Q1 (decided, owner: go with the proposal).** Block cards.
- **Q2 (decided, owner: go with the proposal).** Standard blocks plus the Raw block.
- **Q3 (decided, owner: yes).** Blocks to code only. No code to blocks.
- **Q5 (decided, owner: no gating).** Nothing is locked; missions give stars only. R4 reflects this.
- **Q6 (decided, owner: yes).** "Creature" and "Brain" on the front.
- **Q8 (decided, on the owner's question).** Recommended order: slice A first, then B, then C. See design section 9 for why.

Original text of the questions:

- **Q1 (open). Blocks, cards, or something else?** Proposed: a vertical list of block cards, with nested lists for "If" conditions (a Scratch-like model with the readable sentence of a card game, not free-floating canvas pieces). Alternative: a free node graph (more creative, much harder to make accessible on a phone). Alternative: guided text with an autocomplete/palette (closest to code, least game-like).
- **Q2 (open). How much freedom do the standard blocks give?** Proposed: blocks cover the three historical strategies (hider, killer, replicator, adaptive hunter) plus mixing, and the Raw block is the escape hatch. Risk: if blocks are too coarse, strong players feel boxed in. The Raw block (R3.4) is the answer to that.
- **Q3 (open). Round trip from code back to blocks?** Proposed: **no**. Blocks compile to code, one way. Editing as code makes a Code creature. Reason: parsing arbitrary assembly into blocks is open-ended and would break the "freedom" we want. Cost: a player who edits as code cannot go back. Export includes the block JSON so a brain can be restored.
- **Q4 (open). Where do the old editor and Manual go?** Proposed: behind Code view ("Edit as code") and a "Guide" menu item; nothing deleted.
- **Q5 (open). Missions: how many, and are blocks gated?** Proposed: 8 missions, blocks unlock as you go, Sandbox has everything. Alternative: nothing gated, missions only give stars (less teaching, no frustration).
- **Q6 (open). Terminology.** "Creature" and "Brain" for the front; "species" and "program" in the Manual and Library. Confirm, or pick other words.
- **Q7 (open). Art and sound.** Proposed: reuse the existing themed creatures, effects and cues; add only block icons (simple inline SVG) and, if wanted, 2 or 3 new cues (block drop, mission win). New cues would be listed in `docs/assets-required.md`.
- **Q8 (open). Scope and order.** Proposed delivery in three slices that each ship and pass the gates: (A) block compiler plus workshop plus Code view, with the old editor still reachable; (B) the new game first screen, missions and sandbox; (C) readable results, fix-it links, polish and accessibility pass. Do you want slice A to be the first merge?

## Known unknowns (not yet read)

I did not read `Playback.tsx`, `BatchSheet.tsx`, `manual.ts`, `editorModel.ts` or the later sections of `darwin-1961/design.md` while writing this. The design phase must check them before fixing the layout and the migration (R6.5), and must confirm the Test budget in R5.5.
