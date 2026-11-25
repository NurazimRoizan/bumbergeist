# Design: Darwin Playable

Requirements: `requirements.md` (owner answers to Q1 to Q6 and Q8 are recorded there). Engine facts come from `docs/darwin-1961.md`, `src/core/darwin/{assemble,isa,types,game}.ts`, `src/core/darwin/presets/*`, `src/store/darwin{Store,Storage,Config}.ts`, and `src/ui/darwin/EditorPane.tsx`.

## 1. Facts the design depends on

| Fact | Where | Consequence |
|---|---|---|
| A saved program is `{id, name, text, updatedAt}`; `parseProgram` ignores unknown fields. | `darwinStorage.ts` | A new optional `brain` field needs no version bump. Old programs have no `brain`, so they are Code creatures. Older builds still read the `text`. |
| Every game goes through `choiceSource(choice, programs, protectedLimit)` then `assemble(text, {arenaSize, protectedLimit, sizeCap})`. | `darwinConfig.ts` | The one seam: `choiceSource` compiles a brain to text. Runner, replay, Batch need no change. |
| Preset sources depend on `protectedLimit` (`protectLine`). | `presets/protect.ts` | Compilation takes `{arenaSize, protectedLimit, sizeCap}`; a brain is compiled when a game is built, not stored as the only truth. |
| PROBE writes three consecutive cells. `PROBE 0, me` fills `me, res, res1`; `PROBE @ptr, res` fills `res, res1, res2`. | replicator and hunter presets | The data block is always `me, res, res1, res2` in this order. |
| A program restarts at its entry when control returns, so the scan pointer must move before it probes. | `docs/darwin-1961.md` | The Look block moves the pointer first, then probes. |
| The editor is the only authoring surface, and the Manual `TERMS`, `EXAMPLES` and `ISA` summaries already explain every instruction. | `EditorPane.tsx`, `manual.ts`, `isa.ts` | Code view reuses those texts. |
| The engine API is `createGame(config)` and `step(game, count)`. A game ends with a `GameResult`. | `game.ts` | Test runs and mission checks use them directly, in the core, with no UI. |
| `Violation.pc` is where a species was removed. | `types.ts` | Mapping a violation to a block needs the individual's origin. To confirm in task 1.4 by reading `game.ts`. |

## 2. Principles

1. **The engine does not change.** Everything new compiles down to the assembly the engine already runs.
2. **A brain that the workshop accepts always assembles.** Syntax errors are impossible; the player only sees game-level advice.
3. **Game words in front, real words one tap away.** Every block can show the lines it became.
4. **No gating.** Nothing is locked (Q5). Missions only point.
5. **Pure core, thin UI.** The model, checks, compiler and missions are pure TypeScript with tests. The components only draw them.

## 3. The brain model (`src/core/darwin/blocks/types.ts`)

```ts
export type Condition = 'empty' | 'friend' | 'enemy';

export type Block =
  | { id: string; kind: 'look'; step: number }                 // 1..20, default 7
  | { id: string; kind: 'if'; when: Condition; then: Block[] }  // nesting depth at most 2
  | { id: string; kind: 'attack' }
  | { id: string; kind: 'copy' }
  | { id: string; kind: 'poke'; distance: number; adapt: boolean } // distance 1..23, default 3
  | { id: string; kind: 'wait'; count: number }                // 1..10
  | { id: string; kind: 'restart' }
  | { id: string; kind: 'raw'; op: OpName; a: RawOperand | null; b: RawOperand | null };

export interface Brain {
  name: string;
  /** Hide: protect the first N cells (0 up to the setup's limit; capped at compile time). */
  hide: number;
  /** Runs in order, then starts over (implicit, see 4.1). */
  steps: Block[];
}
```

Two changes from the requirement text, both because they simplify the player's life:

- **Hide is a brain setting, pinned at the top of the workshop**, not a block. Every creature wants one number there, and a block you can delete or duplicate would make no sense.
- **Repeat is implicit.** A brain always starts over at its end, so "it needs a way to repeat" cannot happen. The explicit **Start over** block is for ending a turn early inside an If. (The sentence in R4.4 is only an example of "say why in plain words".)

Limits: at most 40 blocks in total, depth 2, JSON under 8,000 characters (the program text cap is 20,000, `MAX_PROGRAM_TEXT`).

`RawOperand` is one of: `{kind:'number', n}` (plain value, `#n`), `{kind:'here', n}` (the cell n steps from this instruction, `n`), `{kind:'points', n}` (the cell that cell points to, `@n`), `{kind:'cell', n}` (cell number n of the arena, `=n`), `{kind:'addressOf', n}` (`&n`), `{kind:'named', name}` (one of `ptr, me, res, res1, res2`) and `{kind:'pointedBy', name}` (`@name`). Using a name makes the compiler emit that data cell. The picker shows only the kinds the instruction accepts (from `ISA` roles), with plain labels.

## 4. The compiler (`src/core/darwin/blocks/compile.ts`)

```ts
compile(brain: Brain, options: { arenaSize: number; protectedLimit: number; sizeCap: number }):
  | { ok: true; text: string; map: BlockMap; size: number }
  | { ok: false; problems: Problem[] };
```

`BlockMap = { lines: {blockId: string; from: number; to: number}[]; words: (string | null)[] }`. `lines` are line numbers in `text` (Code view highlight). `words[offset]` is the block id of each word (violation links and the "which block" text). Both are built by the emitter, which records the owner of every line it writes.

### 4.1 Layout of the text

```
.name <brain name>
.protect 0-(hide-1)          ; via protectLine, so the limit is respected
start: PROBE 0, me           ; always
[adapt prologue]             ; only if some Poke has adapt on
loop:  <steps, in order>
       JMP loop              ; the implicit repeat
<data cells>                 ; only those used
```

Data cells, in this order and only when used: `ptr: DAT #0, 3`, `me`, `res`, `res1`, `res2`, then per-block cells (`len, src, dst, cnt` for Copy; `q, pk, inc, flag` for Poke). `me, res, res1, res2` are always emitted when any Look exists, because PROBE needs them (R6.2).

### 4.2 Block templates

Copied from the presets, so behaviour is proven. `end_n`, `skip_n` and `copy_n` are labels the compiler makes unique per block.

| Block | Emits |
|---|---|
| Look (step) | The scan lines of the replicator with `#step` (6 instructions to move and clamp the pointer), then `PROBE @ptr, res`. |
| If empty | `JNZ end_n, res`, then the children, then `end_n:`. |
| If friend | `SEQ res, me`, `JMP end_n`, children, `end_n:`. |
| If enemy | `JZ end_n, res`, `SNE res, me`, `JMP end_n`, children, `end_n:`. |
| Attack | `KILL @ptr`. |
| Copy | The free-space size check (`len = top - bot + 1`, skip if smaller than `SIZE`), `CLAIM @res1`, the pointer set-up, then the 3-instruction copy loop with `DJN`. Everything from the replicator's `free:` block. |
| Poke (distance, adapt) | The hunter's `poke:` block (probe `top + inc`, set `flag`, kill when not a friend), ending with `JMP loop`. With `adapt`, the prologue changes `inc` after control was lost; without it, `inc` is a constant `distance`. |
| Wait (count) | `NOP` times count. |
| Start over | `JMP loop`. |
| Raw | One instruction from the picker. |

Poke ends the turn with `JMP loop` because its own PROBE overwrites `res`, so later blocks would read the wrong result. Its card says "then start over".

### 4.3 Size and caps

`compile` fails with a size problem when `size > sizeCap` (message: "Too big for this arena: 112 of 100 cells"). The size meter in the workshop calls `compile` on every change, so it shows the real count. The compile of a normal brain is a few hundred microseconds; no debounce is needed except for the Code view highlight.

### 4.4 Problems and advice (`blocks/check.ts`)

`check(brain, context) -> Problem[]` where `Problem = { blockId: string | null; severity: 'error' | 'warning'; message: string; fix?: Fix }`. Errors stop compiling (too many cells, depth over 2, bad knob, Hide over the limit). Warnings never stop it (R2.5).

| Rule | Severity | Message (plain words) | Fix |
|---|---|---|---|
| Attack not inside an If enemy | warning | "Attack can hit your own creatures here. Put it inside 'If it is an enemy'." | Wrap in If enemy. |
| Copy or Poke not inside an If empty | warning | "Copy needs to know there is free space. Put it inside 'If it is empty'." | Wrap in If empty. |
| Any block that reads the last look, before any Look | **error** (D141: the umpire removes such a creature) | "Look around first, so there is something to react to." | Insert Look at the top. |
| A brain without a Look | warning | "Your creature never looks, so it can only wait or hide." | Add Look. |
| Raw block that breaks a rule | warning | The umpire sentence for that rule (reuse `violationText` wording). | None. |
| Hide is 0 while limit is above 0 | none | Shown as a hint only: "Hidden cells cannot be hurt." | None. |

## 5. Presets as brains

| Preset | Hide | Steps |
|---|---|---|
| Hard-shell Virus | 15 (as the limit allows) | Look 7, If enemy { Attack } |
| Replicator | 6 | Look 5, If empty { Copy }, If enemy { Attack } |
| Adaptive Hunter | 12 | Look 7, If empty { Copy, Poke 3 (adapt) }, If enemy { Attack } |

They are in `presets/brains.ts`, not replacing the text presets (balance, tests and the Library keep using those). A test runs each brain against the preset's claims in `presets.report.test.ts` and compares against `docs/darwin-balance.md` thresholds (R6.4). They do not have to produce identical text; the Replicator brain does one extra condition check per turn.

## 6. Data and store

- `SavedProgram` gets `readonly brain?: Brain`. `text` holds the last compile for the arena and limit that were current when it was saved, only for export and for Code creature fallbacks. `parseProgram` validates `brain` with a strict parser (`parseBrain`, never throws, drops a bad brain and keeps the text).
- `choiceSource`: if `program.brain` exists, call `compile` with the setup's numbers and return the text; a compile failure becomes the slot's problem message, in plain words (R6.6).
- New `src/store/darwinWorkshop.ts` (same factory pattern as `darwinStore`): the brain being edited, the selected block, an undo stack and redo stack (50 steps, memory only), and `dirty`. Edits write the brain to its program through `darwinStore.updateProgram` after a short pause (autosave, R2.8). It holds no engine.
- New key `chompchomp.darwin.progress`, `{version:1, stars:{[missionId]: 0|1|2|3}, coachDone: boolean}`. `seenIntro` stays for old players, and `coachDone` replaces its use in the UI. Added to `DARWIN_KEYS` and to `darwinResetHook`.
- "New creature" creates a program with a starter brain (Look 7, If enemy { Attack }) so the workshop is never empty.

## 7. The screen

### 7.1 Areas

Top bar: Home, title, a primary **Menu** button (Library, Rules and setup, Guide, Code editor), sound and theme. Below it, three areas:

| Width | Layout |
|---|---|
| Under 768 px | Three tabs, Play, Build, Missions. One at a time. Play opens first. |
| 768 px and up | Play on the left (arena larger), Build on the right. Missions open as a sheet from a "Missions" button, because it is a choosing step, not a working one. |

### 7.2 Play

The arena is the largest element and shows both creatures as the themed characters. Under it: one big primary button (**Play**, then **Pause**, then **Play again**), the speed control, the live result strip (cells held, copies, enemies removed). "More controls" opens the existing step, timeline and pause-on tools (R5.6). The first sentence of the status says which creature is playing against which in plain words.

### 7.3 Build (the workshop)

From top to bottom:

1. Creature picker and name.
2. **Hide card**: a stepper "Hide the first **6** cells" with the limit in a hint.
3. **Brain**: the block cards. Each card: icon, one sentence with inline knobs, "up", "down", "delete", and a drag handle. If cards contain a nested list with an "Add block here" button.
4. **Shelf**: "Add a block" buttons for every kind, as large tiles with icon and a four-word description. Tiles named in the current mission glow.
5. **Size meter** ("39 of 100 cells") and the creature strip preview (the existing `StripPreview`).
6. **Advice** list from `check` (R2.5), each with its fix button.
7. **Code view** toggle: a read-only list of assembly lines grouped by block with a comment banner, plus the explainer on a tapped line, and **Edit as code** (R3.3).
8. A **Test** button that runs the brain headlessly against the current opponent (7.5).

Pointer drag uses the pointer events API with a fallback to the up and down buttons, which are always on screen (R2.1, R7.1). Reordering is announced with an `aria-live` message ("Moved Attack to step 3").

### 7.4 Missions

A sheet (or tab) with a list of 8 missions (title, goal sentence, stars earned). Starting one sets the Setup (opponent, arena, rules, seed) and switches to Play with the player's current creature. Mission and creature never lock each other. Missions are pure data in `src/core/darwin/missions/` (see 8).

### 7.5 Test and results

**Test** runs `createGame(config)` then `step` to the end in a Web Worker if it exceeds 200 ms on the main thread (task 7.1 measures; the engine's speed tests set the baseline; an arena of 1,000 cells with 2,000,000 instructions is the worst case). Result: a card with who won and why, cells held, copies made, enemies removed, a "Watch it" button (plays the same seed in the arena) and a "Try a change" button (back to Build).

When a species was exterminated for a rule, the result names the block: `words[violation.pc - origin]` gives the block id; the card shows "Your **Copy** block stopped the creature: it wrote outside its own cells" with a "Show me" button that selects the block. If the id is null (a data cell or a raw instruction without a block), it says only the plain sentence.

### 7.6 First run

A coach of at most 4 steps, each pointing at a real control: (1) "This is your creature and a rival. Press Play." (2) "Now open Build." (3) "Add a block: Hide." (4) "Press Play again." It starts only when `coachDone` is false, can be skipped with a visible button, and never blocks the controls it points at.

### 7.7 What moves where

| Today | After |
|---|---|
| `EditorPane` (text box) | Behind Code view, "Edit as code". Shown when the selected program has no brain, or after the player chose Edit as code. |
| `ManualView` | Menu, "Guide". A "What is this block?" link on each card opens the matching entry. |
| `SetupSheet` | Menu, "Rules and setup", and the Sandbox. Restyled, same fields. |
| `LibrarySheet` | Menu, "Library". Presets get "Study this creature" (opens the brain). |
| `IntroCard` | Replaced by the coach. |
| `Playback` | Primary row plus "More controls". |

## 8. Missions (`src/core/darwin/missions/`)

```ts
interface Mission {
  id: string; title: string; goal: string; hint: string;
  tryBlocks: Block['kind'][];
  setup: { opponent: PresetId; arenaSize: number; protectedLimit: number; timeLimit: number; loopLimit: number; seed: number };
  stars: (result: MissionOutcome) => 0 | 1 | 2 | 3;   // pure
  reference: Brain;                                    // a brain that earns 3 stars
}
```

`MissionOutcome` = winner, end time, cells held per species, copies made. Stars depend only on that, so they are deterministic and unit-testable. A test per mission compiles `reference`, runs it, and expects three stars; another runs an empty brain and expects zero (R4.3). Numbers (thresholds and reference brains) are tuned in a task with a script that prints a table like `docs/darwin-balance.md`; a new `docs/darwin-missions.md` records the result. The list is the one in R4.2.

Q7 (art and audio): block icons are 9 small inline SVGs (one per kind plus Hide), coloured with theme tokens. The star, mission-win and block-drop moments reuse existing cues (`darwinCues.ts`); no new audio is required. If the owner wants new sounds, they go into `docs/assets-required.md` first.

## 9. Delivery order (Q4 and Q8)

Recommended: **slice A first**, as its own merge, then B, then C. Reasons:

1. A holds the main risk. If the blocks cannot express the three presets, the whole idea fails, and A proves it with tests and no UI debt.
2. A already removes both barriers where the player meets them: the Program tab shows the workshop (not the text box) for new creatures.
3. A is a small visible change, so it can be tried by the owner and adjusted before the layout work in B.
4. B (screen, missions, coach) changes layout and behaviour of every Darwin screen, and is the heavy part for tests and screenshots. It is better with a settled model.

Slice A alone does not make the first screen "game-like". That is B. The owner should expect to wait for B to feel the difference.

| Slice | Content | Requirements |
|---|---|---|
| A | Block model, check, compiler, preset brains, storage and `choiceSource`, workshop UI in the Program tab, Code view, Raw block. | R2, R3, R6, parts of R7, R8 |
| B | New layout (Play, Build, Missions), primary controls, Missions and progress, Sandbox, coach, menu. | R1, R4, parts of R5, R7 |
| C | Block-aware results, Test button, event wording, polish, accessibility sweep, size budget. | R5, R7, R8 |

## 10. Tests and gates

- **Compiler:** every template assembles; each block alone and in sample brains compile within the cap; a property test builds random valid brains (fixed seed, a few thousand) and expects `assemble` ok, and a short engine run vs a preset with no `kill-without-probe` or `claim-without-probe`.
- **Presets:** each brain form meets its claims (R6.4).
- **Check:** one test per rule in 4.4, including the fixes.
- **Storage:** old programs load unchanged; a program with a broken `brain` keeps its text; unknown future fields are ignored; Reset saved data clears progress.
- **UI:** model-level tests for reorder, undo and redo, and the sentence of each block; layout scripts extended to the workshop and the new screens at 360, 768, 1,400 px in both themes; `darwin-smoke` updated.
- Gates after every task as in `tasks.md`.

## 11. Risks

| Risk | What reduces it |
|---|---|
| Blocks feel too coarse for strong players (Q2). | The Raw block, Code view, and Edit as code. The standard set is checked against the three historical strategies. |
| A compiled preset plays worse than the text preset. | R6.4 balance test before B starts. |
| Drag and drop is poor on touch. | Up and down buttons are always visible; drag is an extra. |
| A mission is unbeatable or too easy. | Reference brain test, a table of results, one tuning task. |
| Download size grows. | Workshop and missions load only with the Darwin screen; size is measured in task 9 against the 37 KB baseline. |
