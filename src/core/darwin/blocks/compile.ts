import { protectLine } from '../presets/protect';
import { check, hasErrors } from './check';
import type { Problem } from './check';
import { BLOCK_NAMES, CONDITION_NAMES, MAX_BRAIN_NAME } from './types';
import type { Block, Brain, RawOperand } from './types';

/**
 * The compiler (spec `darwin-playable`, design 4): a brain in, the assembly text of the engine out. The
 * templates are the ones of the replicator and hunter presets, so their behaviour is already proven.
 * It never throws. A brain it accepts always assembles (a property test checks this).
 */

export interface CompileOptions {
  readonly protectedLimit: number;
  /** The most words the arena allows (`sizeCap`). */
  readonly sizeCap: number;
}

/** Where each block went (design 4). Line numbers are 1-based lines of `text`. */
export interface BlockMap {
  /** One entry per block; a block that holds others covers their lines too. */
  readonly lines: readonly { readonly blockId: string; readonly from: number; readonly to: number }[];
  /** The block that owns each word of the program, by offset; null for the plumbing (start, loop jump, data). */
  readonly words: readonly (string | null)[];
}

export type CompileResult =
  | { readonly ok: true; readonly text: string; readonly map: BlockMap; readonly size: number; readonly problems: readonly Problem[] }
  | { readonly ok: false; readonly problems: readonly Problem[]; /** The size in words when it could be counted, else null. */ readonly size: number | null };

interface Line {
  readonly text: string;
  readonly owner: string | null;
  readonly word: boolean;
}

const operandText = (operand: RawOperand): string => {
  switch (operand.kind) {
    case 'number':
      return `#${operand.n}`;
    case 'here':
      return `${operand.n}`;
    case 'points':
      return `@${operand.n}`;
    case 'cell':
      return `=${operand.n}`;
    case 'addressOf':
      return `&${operand.n}`;
    case 'named':
      return operand.name;
    case 'pointedBy':
      return `@${operand.name}`;
  }
};

const cleanName = (name: string): string => {
  const cleaned = name.replace(/[;\r\n]/g, ' ').trim().slice(0, MAX_BRAIN_NAME).trim();
  return cleaned === '' ? 'My creature' : cleaned;
};

const blockTitle = (block: Block): string => {
  switch (block.kind) {
    case 'look':
      return `${BLOCK_NAMES.look}, jumping ${block.step}`;
    case 'if':
      return `${BLOCK_NAMES.if} ${CONDITION_NAMES[block.when]}`;
    case 'poke':
      return `${BLOCK_NAMES.poke}, ${block.distance} cells${block.adapt ? ', adapting' : ''}`;
    case 'wait':
      return `${BLOCK_NAMES.wait} ${block.count}`;
    default:
      return BLOCK_NAMES[block.kind];
  }
};

export const compile = (brain: Brain, options: CompileOptions): CompileResult => {
  const advice = check(brain, { protectedLimit: options.protectedLimit });
  if (hasErrors(advice)) return { ok: false, problems: advice, size: null };

  // The body is emitted first, because the prologue (which sits before `loop:`) is only known afterwards.
  const body: Line[] = [];
  const ranges: { blockId: string; from: number; to: number }[] = [];
  const cells: Line[] = [];
  const prologue: Line[] = [];
  let counter = 0;
  const nextNumber = (): number => {
    counter += 1;
    return counter;
  };

  const ins = (owner: string | null, text: string, indent = 7): void => {
    body.push({ text: `${' '.repeat(indent)}${text}`, owner, word: true });
  };
  const label = (owner: string | null, name: string): void => {
    body.push({ text: `${name}:`, owner, word: false });
  };
  const note = (owner: string | null, text: string, indent = 0): void => {
    body.push({ text: `${' '.repeat(indent)}; ${text}`, owner, word: false });
  };
  const cell = (owner: string | null, name: string, text: string): void => {
    cells.push({ text: `${`${name}:`.padEnd(7)}${text}`, owner, word: true });
  };

  const emitBlock = (block: Block): void => {
    const from = body.length;
    note(block.id, blockTitle(block));
    const n = nextNumber();
    switch (block.kind) {
      case 'look':
        ins(block.id, `ADD #${block.step}, ptr`);
        ins(block.id, 'MOV &ptr, res            ; res = the address the scan points at');
        ins(block.id, 'ADD ptr, res');
        ins(block.id, 'SLT res, #ARENA          ; past the end?');
        ins(block.id, 'SUB res, ptr             ;   then go back to cell 0');
        ins(block.id, 'SLT #-1, res             ; below cell 0?');
        ins(block.id, 'SUB res, ptr             ;   then go to cell 0');
        ins(block.id, 'PROBE @ptr, res          ; look');
        break;
      case 'if': {
        const end = `end${n}`;
        if (block.when === 'empty') {
          ins(block.id, `JNZ ${end}, res`);
        } else if (block.when === 'friend') {
          ins(block.id, 'SEQ res, me');
          ins(block.id, `JMP ${end}`);
        } else {
          ins(block.id, `JZ ${end}, res`);
          ins(block.id, 'SNE res, me');
          ins(block.id, `JMP ${end}`);
        }
        for (const child of block.then) emitBlock(child);
        label(block.id, end);
        break;
      }
      case 'attack':
        ins(block.id, 'KILL @ptr');
        break;
      case 'copy': {
        const [len, src, dst, cnt, skip, copy] = [`len${n}`, `src${n}`, `dst${n}`, `cnt${n}`, `skip${n}`, `copy${n}`];
        ins(block.id, `MOV res2, ${len}         ; is the free space big enough?`);
        ins(block.id, `SUB res1, ${len}`);
        ins(block.id, `ADD #1, ${len}`);
        ins(block.id, `SLT #SIZE-1, ${len}`);
        ins(block.id, `JMP ${skip}`);
        ins(block.id, 'CLAIM @res1');
        ins(block.id, `MOV res1, ${dst}`);
        ins(block.id, `ADD &res1, ${dst}`);
        ins(block.id, `SUB &${dst}, ${dst}`);
        ins(block.id, `MOV &start, ${src}`);
        ins(block.id, `SUB &${src}, ${src}`);
        ins(block.id, `MOV #SIZE, ${cnt}`);
        label(block.id, copy);
        ins(block.id, `MOV @${src}, @${dst}`);
        ins(block.id, `ADD #1, ${src}`);
        ins(block.id, `ADD #1, ${dst}`);
        ins(block.id, `DJN ${copy}, ${cnt}`);
        label(block.id, skip);
        for (const name of [len, src, dst, cnt]) cell(block.id, name, 'DAT');
        break;
      }
      case 'poke': {
        const [q, pk, inc, flag, after] = [`q${n}`, `pk${n}`, `inc${n}`, `flag${n}`, `after${n}`];
        ins(block.id, `MOV res2, ${q}           ; aim just past the free space`);
        ins(block.id, `ADD &res2, ${q}`);
        ins(block.id, `ADD ${inc}, ${q}`);
        ins(block.id, `SLT ${q}, #ARENA`);
        ins(block.id, 'JMP loop');
        ins(block.id, `MOV ${q}, ${pk}`);
        ins(block.id, `SUB &${pk}, ${pk}`);
        if (block.adapt) ins(block.id, `MOV #1, ${flag}          ; still set next time if this poke loses control`);
        ins(block.id, `PROBE @${pk}, res`);
        if (block.adapt) ins(block.id, `MOV #0, ${flag}`);
        ins(block.id, 'SEQ res, me');
        ins(block.id, `KILL @${pk}`);
        ins(block.id, 'JMP loop');
        cell(block.id, q, 'DAT');
        cell(block.id, pk, 'DAT');
        cell(block.id, inc, `DAT #0, ${block.distance}`);
        if (block.adapt) {
          cell(block.id, flag, 'DAT');
          prologue.push(
            { text: `       JZ ${after}, ${flag}`, owner: block.id, word: true },
            { text: `       MOV #0, ${flag}`, owner: block.id, word: true },
            { text: `       ADD #2, ${inc}`, owner: block.id, word: true },
            { text: `       SLT ${inc}, #24`, owner: block.id, word: true },
            { text: `       MOV #1, ${inc}`, owner: block.id, word: true },
            { text: `${after}:`, owner: block.id, word: false },
          );
        }
        break;
      }
      case 'wait':
        for (let i = 0; i < block.count; i += 1) ins(block.id, 'NOP');
        break;
      case 'restart':
        ins(block.id, 'JMP loop');
        break;
      case 'raw': {
        const operands = [block.a, block.b].filter((operand): operand is RawOperand => operand !== null).map(operandText);
        ins(block.id, operands.length === 0 ? block.op : `${block.op} ${operands.join(', ')}`);
        break;
      }
    }
    ranges.push({ blockId: block.id, from, to: body.length });
  };

  for (const block of brain.steps) emitBlock(block);

  const header: Line[] = [
    { text: '', owner: null, word: false },
    { text: '', owner: null, word: false },
  ];
  const plumbing: Line[] = [
    { text: 'start:', owner: null, word: false },
    { text: '       PROBE 0, me             ; learn my species number', owner: null, word: true },
    ...prologue,
    { text: 'loop:', owner: null, word: false },
  ];
  const tail: Line[] = [{ text: '       JMP loop                ; start over', owner: null, word: true }];
  const core: Line[] = [
    { text: 'ptr:   DAT #0, 3', owner: null, word: true },
    { text: 'me:    DAT             ; my species number', owner: null, word: true },
    { text: 'res:   DAT             ; what a look found: the species number,', owner: null, word: true },
    { text: 'res1:  DAT             ;   where the free space starts,', owner: null, word: true },
    { text: 'res2:  DAT             ;   where it ends', owner: null, word: true },
  ];

  const all: Line[] = [...header, ...plumbing, ...body, ...tail, ...core, ...cells];
  const size = all.filter((line) => line.word).length;
  if (size > options.sizeCap) {
    return {
      ok: false,
      size,
      problems: [{ blockId: null, severity: 'error', message: `Too big for this arena: ${size} of ${options.sizeCap} cells. Remove a block, or pick a bigger arena.` }, ...advice],
    };
  }
  all[0] = { text: `.name ${cleanName(brain.name)}`, owner: null, word: false };
  all[1] = { text: protectLine(Math.min(brain.hide, size), options.protectedLimit), owner: null, word: false };

  // Line numbers are 1-based: the body starts after the header and the plumbing.
  const base = header.length + plumbing.length;
  return {
    ok: true,
    text: `${all.map((line) => line.text).join('\n')}\n`,
    map: {
      lines: ranges.map((range) => ({ blockId: range.blockId, from: base + range.from + 1, to: base + range.to })),
      words: all.filter((line) => line.word).map((line) => line.owner),
    },
    size,
    problems: advice,
  };
};
