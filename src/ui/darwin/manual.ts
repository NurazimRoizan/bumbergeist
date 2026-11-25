import { DEFAULT_PROTECTED_LIMIT, ISA, presetById } from '../../core/darwin';
import type { OpName } from '../../core/darwin';

/**
 * The Manual of Darwin 1961 (requirement 8.3, task 6.2), as data. Every `code` block is a whole program and is
 * assembled by `manual.test.ts`, so the examples cannot go stale. The last tutorial step is the Replicator preset
 * itself. Plain words, no scary tone; the terms of art are explained in "Words" and have tooltips (`TERMS`).
 */

export type ManualBlock =
  | { readonly kind: 'p'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly string[] }
  | { readonly kind: 'code'; readonly text: string; readonly caption?: string; readonly tryIt?: boolean }
  | { readonly kind: 'table'; readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] };

export interface ManualSection {
  readonly id: string;
  readonly title: string;
  readonly blocks: readonly ManualBlock[];
}

export const TERMS = {
  arena: 'The shared memory: a row of numbered cells. It does not wrap around.',
  species: "A player's program, and every copy of it in the arena.",
  individual: 'One copy of a species, sitting in its own block of cells.',
  umpire: 'The referee. Programs ask it three things: PROBE, KILL and CLAIM.',
  control: 'Only one individual runs at a time; it "has control".',
  protected: 'A cell a species chose to guard. Probing it hands control to its owner.',
  entry: 'The word an individual starts at, every time it gets control.',
  corpse: 'A free cell that still holds the code of a dead individual.',
} as const;

export type TermId = keyof typeof TERMS;

const op = (name: OpName): string => ISA.find((entry) => entry.name === name)?.summary ?? '';

const EXAMPLES: readonly { readonly name: OpName; readonly operands: string; readonly code: string }[] = [
  { name: 'DAT', operands: 'a, b', code: 'NOP\ncount: DAT #0, 42' },
  { name: 'NOP', operands: '', code: 'NOP\nNOP' },
  { name: 'MOV', operands: 'from, to', code: 'MOV #7, box     ; box now holds 7\nMOV box, copy   ; copy the whole word\nbox:  DAT\ncopy: DAT' },
  { name: 'ADD', operands: 'number, cell', code: 'ADD #1, count   ; 41 becomes 42\ncount: DAT #0, 41' },
  { name: 'SUB', operands: 'number, cell', code: 'SUB #2, count   ; 44 becomes 42\ncount: DAT #0, 44' },
  { name: 'JMP', operands: 'where', code: 'start: NOP\n       JMP start   ; on its own, this is a wild loop' },
  { name: 'JZ', operands: 'where, number', code: 'JZ done, count   ; count is 0, so jump\nNOP\ndone: NOP\ncount: DAT' },
  { name: 'JNZ', operands: 'where, number', code: 'JNZ done, count  ; count is 3, so jump\nNOP\ndone: NOP\ncount: DAT #0, 3' },
  { name: 'DJN', operands: 'where, cell', code: 'loop: DJN loop, count   ; runs 3 times\ncount: DAT #0, 3' },
  { name: 'SEQ', operands: 'number, number', code: 'SEQ res, #0     ; skip the next line if res is 0\nNOP\nNOP\nres: DAT' },
  { name: 'SNE', operands: 'number, number', code: 'SNE res, #0     ; skip the next line if res is not 0\nNOP\nNOP\nres: DAT' },
  { name: 'SLT', operands: 'number, number', code: 'SLT len, #SIZE  ; skip the next line if len is less than my size\nNOP\nNOP\nlen: DAT #0, 50' },
  { name: 'PROBE', operands: 'cell, results', code: 'PROBE =500, res  ; what is at cell 500?\nNOP\nres:  DAT        ; species number there (0 if free)\nres1: DAT        ; where the free space starts\nres2: DAT        ; where it ends' },
  { name: 'KILL', operands: 'cell', code: 'PROBE =500, res\nKILL =500        ; allowed: the probe looked there\nNOP\nres: DAT\nDAT\nDAT' },
  { name: 'CLAIM', operands: 'cell', code: 'PROBE =500, res\nCLAIM @res1      ; a new copy at the start of the free space\nNOP\nres:  DAT\nres1: DAT\nres2: DAT' },
];

const STEP_1 = `.name Looker
; Step 1: walk through the arena and look at every fifth cell.
start: ADD #5, ptr        ; move first, then look
       PROBE @ptr, res    ; @ptr: the cell ptr points at
       JMP start
ptr:   DAT #0, 3
res:   DAT
       DAT
       DAT`;

const STEP_2 = `.name Looker 2
; Step 2: the arena does not wrap, so turn back at the end.
start: ADD #5, ptr
       MOV &ptr, res      ; res = the address ptr points at
       ADD ptr, res
       SLT res, #ARENA    ; still inside? then skip the next line
       SUB res, ptr       ; past the end: point at cell 0 again
       PROBE @ptr, res
       JMP start
ptr:   DAT #0, 3
res:   DAT
       DAT
       DAT`;

const STEP_3 = `.name Hunter-in-training
; Step 3: learn my own species number, and remove anyone else I find.
start: PROBE 0, me        ; probing my own cell is safe and says who I am
scan:  ADD #5, ptr
       MOV &ptr, res
       ADD ptr, res
       SLT res, #ARENA
       SUB res, ptr
       PROBE @ptr, res
       SEQ res, me        ; one of mine: leave it
       KILL @ptr          ; anyone else: remove (on a free cell it does nothing)
       JMP scan
ptr:   DAT #0, 3
me:    DAT                ; PROBE 0, me writes this cell and the next two
res:   DAT
       DAT
       DAT`;

const STEP_4 = `.name Room finder
; Step 4: when the cell is free, is the free space around it big enough for a copy of me?
start: PROBE 0, me
scan:  ADD #5, ptr
       MOV &ptr, res
       ADD ptr, res
       SLT res, #ARENA
       SUB res, ptr
       PROBE @ptr, res
       JZ free, res       ; a free cell
       SEQ res, me
       KILL @ptr
       JMP scan
free:  MOV res2, len      ; len = top - bot
       SUB res1, len
       ADD #1, len
       SLT #SIZE-1, len   ; big enough? then skip the next line
       JMP scan
       NOP                ; step 5 puts the copying here
       JMP scan
ptr:   DAT #0, 3
me:    DAT
res:   DAT
res1:  DAT
res2:  DAT
len:   DAT`;

export const TUTORIAL_FINAL = presetById('replicator').source(DEFAULT_PROTECTED_LIMIT);

export const MANUAL: readonly ManualSection[] = [
  {
    id: 'what',
    title: 'What Darwin is',
    blocks: [
      {
        kind: 'p',
        text: 'Darwin was a game played at Bell Labs in August 1961 by Victor Vyssotsky, Doug McIlroy and Robert Morris. Each player wrote a small program. All the programs were put into one shared memory, the arena, where they made copies of themselves and removed each other. The species with the last copies standing won.',
      },
      {
        kind: 'p',
        text: 'This mode follows their rules as closely as a browser game can. The programs are written in a small language of our own instead of IBM 7090 machine code, and the section "How this differs from 1961" lists every other change.',
      },
    ],
  },
  {
    id: 'blocks',
    title: 'Blocks and code',
    blocks: [
      {
        kind: 'p',
        text: 'You do not have to write code to play. In Build, a creature is a brain of blocks: Look around, If it is empty, a friend or an enemy, Attack, Copy yourself, Poke deeper, Wait and Start over, plus how many of its cells it hides. The brain runs from top to bottom and starts over, and every copy runs the same brain.',
      },
      {
        kind: 'list',
        items: [
          'The blocks turn into the language described below. "Show the code" in Build shows the lines each block became, and a tap on a line explains it.',
          'The Raw instruction block holds any single instruction, picked from a list, for things the other blocks cannot do.',
          '"Edit as code" makes a text copy you can change freely in the Code editor. The creature itself keeps its blocks; code never turns back into blocks.',
          'Missions teach one idea each and give up to three stars. Nothing is locked: every block and every mission is open from the start.',
        ],
      },
      {
        kind: 'p',
        text: 'The rest of this guide is the machine underneath: how a game runs, the umpire, the rules that remove a species, and the language itself, for when you want to go past the blocks.',
      },
    ],
  },
  {
    id: 'game',
    title: 'How a game runs',
    blocks: [
      {
        kind: 'list',
        items: [
          'The arena is a row of cells, numbered from 0. It does not wrap: cell 0 has no left neighbour and the last cell has no right one. Rows on the screen are only a way to fit it in.',
          'A species is a program. At the start, the umpire places as many copies of each species as fit in its share of the arena, at random places chosen by the seed.',
          'Only one individual runs at a time: it has control. It keeps control until it probes a protected cell of another individual. Then control passes to that individual, which starts again at its entry point.',
          'That is also true inside a species: probing a protected cell of your own copy hands control to that copy. This is how new copies get to run.',
          'An individual always starts at its entry point when it gets control. Anything it needs to remember must be kept in its own cells.',
          'If the individual with control dies, control passes to the next copy of its species (or, if there is none, to anyone left).',
          'The game ends when only one species is left, or when the time runs out. Time is counted in instructions. On time-out, the species holding the most cells wins.',
          'With no protected cells at all (limit 0), control can only pass when someone dies, so the species that starts usually wins.',
        ],
      },
    ],
  },
  {
    id: 'umpire',
    title: "The umpire's three calls",
    blocks: [
      {
        kind: 'p',
        text: 'PROBE asks what is at a cell. It writes three cells starting at the one you name: the species number there (0 if free), then where the largest free space around that cell starts (bot) and where it ends (top, one past the last cell). The free space includes whoever sits at the cell you probed. bot and top are stored as distances from the cell they are in, so you can use them straight away with @, as in CLAIM @res1.',
      },
      { kind: 'code', text: 'PROBE =500, res\nNOP\nres:  DAT\nres1: DAT\nres2: DAT', caption: 'After the probe: res = species at 500, @res1 = bot, @res2 = top.' },
      { kind: 'p', text: 'KILL removes whoever occupies a cell, of any species, even your own. The cell must lie in the space your last PROBE found.' },
      {
        kind: 'p',
        text: 'CLAIM registers a new copy of your species with its first cell where you say. The whole block must be free and inside the space your last PROBE found. The copy is empty: you then write your program into it, which is allowed because those cells are now yours. It does not run until it gets control.',
      },
      { kind: 'p', text: 'If a PROBE lands on a protected cell of another individual, the probe never finishes: control simply passes to that individual.' },
    ],
  },
  {
    id: 'rules',
    title: 'Rules that remove a species',
    blocks: [
      { kind: 'p', text: 'As in 1961, the umpire removes your whole species when one of its individuals:' },
      {
        kind: 'list',
        items: [
          'uses a cell outside the arena;',
          "writes into a cell that is not its own species' (reading any cell is fine);",
          'runs a data word (DAT), for example an empty cell: a "wild transfer";',
          'runs off the end of its own block;',
          'calls KILL or CLAIM on a place its last PROBE did not cover, or claims space that is not free;',
          'runs more than the loop limit (2,000 instructions by default) without asking the umpire anything.',
        ],
      },
      { kind: 'p', text: 'The event log and the result say exactly which rule was broken and where.' },
    ],
  },
  {
    id: 'language',
    title: 'The language',
    blocks: [
      {
        kind: 'p',
        text: 'One instruction or data word per line, with up to two operands. A label is a name followed by a colon. A semicolon starts a comment. Capitals do not matter. The size of your species is the number of instructions and data words.',
      },
      {
        kind: 'table',
        head: ['Write', 'Means'],
        rows: [
          ['#5', 'The number 5 itself.'],
          ['5 or label', 'The cell 5 cells away from this instruction. This is what makes copies work anywhere.'],
          ['@ptr', 'The cell that ptr points at. A pointer counts from its own cell.'],
          ['=500', 'Cell 500 of the arena.'],
          ['&ptr', "The address of the cell ptr, as a number (only where a number is read)."],
          ['SIZE, ARENA', 'Your size, and the size of the arena. SIZE-1 and ARENA-1 work too.'],
        ],
      },
      {
        kind: 'list',
        items: [
          '.name My Replicator gives the species its name.',
          '.entry start says where it starts when it gets control (default: the first word).',
          '.protect 0-3, start protects cells, by offset or label; at most the limit of the game (20 by default).',
        ],
      },
    ],
  },
  {
    id: 'instructions',
    title: 'Instructions',
    blocks: EXAMPLES.flatMap((example): ManualBlock[] => [
      { kind: 'p', text: `${example.name}${example.operands === '' ? '' : ` ${example.operands}`}: ${op(example.name)}` },
      { kind: 'code', text: example.code },
    ]),
  },
  {
    id: 'tutorial',
    title: 'Build a replicator in five steps',
    blocks: [
      { kind: 'p', text: 'Each step is a whole program you can put in the editor and play. Step 1 will be removed as soon as it walks off the end of the arena; that is the first thing to fix.' },
      { kind: 'code', text: STEP_1, caption: 'Step 1: look.', tryIt: true },
      { kind: 'code', text: STEP_2, caption: 'Step 2: stay inside the arena.', tryIt: true },
      { kind: 'code', text: STEP_3, caption: 'Step 3: know yourself, remove others.', tryIt: true },
      { kind: 'code', text: STEP_4, caption: 'Step 4: find room for a copy.', tryIt: true },
      {
        kind: 'p',
        text: 'Step 5 claims the start of the free space and copies itself into it word by word: a pointer to the copy (dst), a pointer to itself (src) and a counter set to SIZE. Copying a word copies its operands as they are, and they all count from the word itself, so the copy works where it lands. It also protects a few cells, so its own scan hands control to its copies. This is the Replicator in the Library.',
      },
      { kind: 'code', text: TUTORIAL_FINAL, caption: 'Step 5: the Replicator.', tryIt: true },
    ],
  },
  {
    id: 'tips',
    title: 'Tips',
    blocks: [
      {
        kind: 'list',
        items: [
          'Move your scan pointer before you probe. If a probe hands control away, you start again at your entry point, and you will probe somewhere new instead of the same protected cell forever.',
          'Keep what you learn in your own cells: they survive losing control, and copies inherit them. Morris\'s hunter kept its poking distance that way.',
          'Protected cells are both armour and bait: an enemy probing them hands you control.',
          'Use "To next umpire call" and the event log to see what your program really does. The same seed always plays the same game.',
        ],
      },
    ],
  },
  {
    id: 'differences',
    title: 'How this differs from 1961',
    blocks: [
      {
        kind: 'table',
        head: ['1961', 'Here'],
        rows: [
          ['IBM 7090 machine code.', 'A small language of our own (D-A).'],
          ['An arena of about 10,000 words.', '1,000 cells by default; 10,000 is in the setup (D-B).'],
          ['Control passed only on a protected probe.', 'It also passes when the individual in control dies (D-C).'],
          ['"Until time runs out", with no number.', 'Time is an instruction count, 2,000,000 by default (D-D).'],
          ['No rule for a winner on time-out.', 'The species holding the most cells wins; equal is a draw (D-E).'],
          ['A program loop lost the game.', 'More than the loop limit without an umpire call (D-F).'],
          ['Probe before kill or claim.', 'Kill and claim must lie in the space your last probe found (D-G).'],
          ['Protected probe of "another program".', 'Read literally: any other individual, your own copies too (D-H).'],
          ['Write only into your own block.', 'Write into any cell of your own species (D-I).'],
          ['The dead left their code in memory.', 'The same: dead code stays in free cells until it is written over (D-J).'],
          ['Programs passed their species number to the umpire.', 'The umpire knows it; you cannot pretend to be someone else.'],
          ['The size limit was 2,000 words.', 'A tenth of the arena: 100 in the default arena.'],
        ],
      },
      {
        kind: 'p',
        text: "The three presets are our reconstructions: the paper says what McIlroy's and Morris's programs did, not their code. Source: the 1971 letter by M. D. McIlroy, R. Morris and V. A. Vyssotsky, with the original 1961 rules.",
      },
    ],
  },
  {
    id: 'words',
    title: 'Words',
    blocks: [{ kind: 'table', head: ['Word', 'Meaning'], rows: Object.entries(TERMS).map(([word, meaning]) => [word, meaning]) }],
  },
];

export const manualCode = (): string[] =>
  MANUAL.flatMap((section) => section.blocks.filter((block): block is Extract<ManualBlock, { kind: 'code' }> => block.kind === 'code').map((block) => block.text));
