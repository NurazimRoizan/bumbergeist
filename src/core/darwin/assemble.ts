import { opInfoByCode, opInfoByName, ISA, type OperandRole } from './isa';
import {
  DEFAULT_ARENA_SIZE,
  DEFAULT_PROTECTED_LIMIT,
  EMPTY_WORD,
  MODE,
  MODE_PREFIX,
  sizeCap,
  type Mode,
  type Species,
  type Word,
} from './types';

/**
 * The assembler (requirement 2, design 2.4). `assemble(text)` is pure and never throws: it returns a
 * species or a list of errors, each with a line, a column and a plain-language message.
 */
export interface AssembleError {
  /** 1-based. */
  readonly line: number;
  /** 1-based. */
  readonly column: number;
  readonly length: number;
  readonly message: string;
  readonly hint?: string;
}

export type AssembleResult =
  | { readonly ok: true; readonly species: Species }
  | { readonly ok: false; readonly errors: readonly AssembleError[] };

export interface AssembleOptions {
  /** Largest allowed size S. Default: the cap for the default arena (100). */
  readonly sizeCap?: number;
  /** Most protected offsets allowed. Default 20. */
  readonly protectedLimit?: number;
  /** The arena size that the constant `ARENA` stands for. Default 1,000. */
  readonly arenaSize?: number;
}

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
const MAX_ERRORS = 50;
const MAX_LINES = 5000;
const MAX_NAME_LENGTH = 40;
const DIRECTIVES = ['name', 'entry', 'protect'] as const;

const IDENT = '[A-Za-z_][A-Za-z0-9_]*';
const NUMBER = '(?:0[xX][0-9a-fA-F]+|[0-9]+)';
const NUMBER_RE = new RegExp(`^[+-]?${NUMBER}$`);
const LABEL_EXPR_RE = new RegExp(`^(${IDENT})\\s*(?:([+-])\\s*(${NUMBER}))?$`);
const LABEL_DEF_RE = new RegExp(`^(${IDENT})\\s*:`);
const WORD_RE = new RegExp(`^${IDENT}`);

/** Edit distance between two short words (Levenshtein). */
const distance = (a: string, b: string): number => {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
};

const closest = (word: string, candidates: readonly string[]): string | undefined => {
  let best: string | undefined;
  let bestDistance = 3;
  const lower = word.toLowerCase();
  for (const candidate of candidates) {
    const d = distance(lower, candidate.toLowerCase());
    if (d < bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return best;
};

/** Parses a decimal or 0x number, with an optional sign. Returns null if it is not in range. */
const parseNumber = (text: string): number | null => {
  const sign = text.startsWith('-') ? -1 : 1;
  const body = text.replace(/^[+-]/, '');
  const magnitude = /^0[xX]/.test(body) ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body, 10);
  const value = sign * magnitude;
  return Number.isFinite(value) && value >= INT_MIN && value <= INT_MAX ? value : null;
};

interface Pending {
  readonly line: number;
  readonly column: number;
  readonly length: number;
  readonly mode: Mode;
  /** Either a number, or a label with an adjustment. */
  readonly number: number | null;
  /** A predefined constant (`SIZE` or `ARENA`), used with `adjust`. */
  readonly constant: 'size' | 'arena' | null;
  readonly label: string | null;
  readonly adjust: number;
  readonly wordIndex: number;
  readonly field: 'a' | 'b';
}

interface Draft {
  op: number;
  aMode: number;
  a: number;
  bMode: number;
  b: number;
}

const CONSTANTS: readonly string[] = ['size', 'arena'];

const MODE_BY_PREFIX: Readonly<Record<string, Mode>> = {
  '&': MODE.ADDRESS,
  '#': MODE.IMMEDIATE,
  '@': MODE.INDIRECT,
  '=': MODE.ABSOLUTE,
};

export const assemble = (text: string, options: AssembleOptions = {}): AssembleResult => {
  const cap = Math.max(1, Math.min(options.sizeCap ?? sizeCap(DEFAULT_ARENA_SIZE), 2000));
  const protectedLimit = Math.max(0, options.protectedLimit ?? DEFAULT_PROTECTED_LIMIT);
  const arenaSize = options.arenaSize ?? DEFAULT_ARENA_SIZE;
  const errors: AssembleError[] = [];
  const error = (line: number, column: number, length: number, message: string, hint?: string): void => {
    if (errors.length < MAX_ERRORS) errors.push(hint === undefined ? { line, column, length, message } : { line, column, length, message, hint });
  };

  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length > MAX_LINES) {
    error(MAX_LINES + 1, 1, 1, `The program has more than ${MAX_LINES} lines.`);
    return { ok: false, errors };
  }

  const drafts: Draft[] = [];
  const wordLines: number[] = [];
  const pendings: Pending[] = [];
  const labels = new Map<string, { offset: number; line: number }>();
  // Assigned inside the line loop below, so they live in an object (TypeScript does not follow callbacks).
  const found: { entry: { token: string; line: number; column: number; length: number } | null; name: string | null; nameLine: number } = {
    entry: null,
    name: null,
    nameLine: 0,
  };

  const protectDirectives: { items: string; line: number; column: number }[] = [];

  lines.forEach((rawLine, lineIndex) => {
    const lineNo = lineIndex + 1;
    const semicolon = rawLine.indexOf(';');
    const code = semicolon === -1 ? rawLine : rawLine.slice(0, semicolon);
    let pos = 0;
    const skipSpace = (): void => {
      while (pos < code.length && /\s/.test(code[pos])) pos += 1;
    };
    skipSpace();
    if (pos >= code.length) return;

    // Directives.
    if (code[pos] === '.') {
      const match = /^\.([A-Za-z_][A-Za-z0-9_]*)/.exec(code.slice(pos));
      if (!match) {
        error(lineNo, pos + 1, 1, "A '.' must be followed by a directive name.", 'The directives are .name, .entry and .protect.');
        return;
      }
      const directive = match[1].toLowerCase();
      const argStart = pos + match[0].length;
      const argRaw = code.slice(argStart);
      const arg = argRaw.trim();
      const argColumn = argStart + (argRaw.length - argRaw.trimStart().length) + 1;
      if (directive === 'name') {
        if (found.nameLine !== 0) error(lineNo, pos + 1, match[0].length, `.name was already given on line ${found.nameLine}.`);
        else if (arg === '') error(lineNo, pos + 1, match[0].length, '.name needs a name, for example: .name My Replicator');
        else if (arg.length > MAX_NAME_LENGTH) error(lineNo, argColumn, arg.length, `The name is longer than ${MAX_NAME_LENGTH} characters.`);
        else {
          found.name = arg;
          found.nameLine = lineNo;
        }
      } else if (directive === 'entry') {
        if (found.entry !== null) error(lineNo, pos + 1, match[0].length, `.entry was already given on line ${found.entry.line}.`);
        else if (arg === '') error(lineNo, pos + 1, match[0].length, '.entry needs a label or an offset, for example: .entry start');
        else found.entry = { token: arg, line: lineNo, column: argColumn, length: arg.length };
      } else if (directive === 'protect') {
        if (arg === '') error(lineNo, pos + 1, match[0].length, '.protect needs offsets, labels or ranges, for example: .protect 0-3, start');
        else protectDirectives.push({ items: arg, line: lineNo, column: argColumn });
      } else {
        const guess = closest(directive, DIRECTIVES);
        error(lineNo, pos + 1, match[0].length, `Unknown directive '.${match[1]}'.`, guess ? `Did you mean .${guess}?` : 'The directives are .name, .entry and .protect.');
      }
      return;
    }

    // Labels, then an optional instruction.
    for (;;) {
      const match = LABEL_DEF_RE.exec(code.slice(pos));
      if (!match) break;
      const label = match[1];
      const key = label.toLowerCase();
      if (opInfoByName(label) !== undefined) {
        error(lineNo, pos + 1, label.length, `'${label}' is an instruction name, so it cannot be a label.`);
      } else if (CONSTANTS.includes(key)) {
        error(lineNo, pos + 1, label.length, `'${label}' is a built-in constant, so it cannot be a label.`);
      } else if (labels.has(key)) {
        error(lineNo, pos + 1, label.length, `The label '${label}' is already defined on line ${labels.get(key)?.line}.`);
      } else {
        labels.set(key, { offset: drafts.length, line: lineNo });
      }
      pos += match[0].length;
      skipSpace();
    }
    if (pos >= code.length) return;

    const mnemonicMatch = WORD_RE.exec(code.slice(pos));
    if (!mnemonicMatch) {
      error(lineNo, pos + 1, 1, "I can't read this line.", 'A line is a label (name:), a directive (.name), or an instruction such as MOV 1, 2.');
      return;
    }
    const mnemonic = mnemonicMatch[0];
    const info = opInfoByName(mnemonic);
    if (!info) {
      const guess = closest(mnemonic, ISA.map((entryInfo) => entryInfo.name));
      error(lineNo, pos + 1, mnemonic.length, `Unknown instruction '${mnemonic}'.`, guess ? `Did you mean ${guess}?` : undefined);
      return;
    }
    const operandStart = pos + mnemonic.length;
    const operandText = code.slice(operandStart);

    // Split the operands at commas, keeping columns.
    const pieces: { text: string; column: number }[] = [];
    if (operandText.trim() !== '') {
      let from = 0;
      for (let i = 0; i <= operandText.length; i += 1) {
        if (i === operandText.length || operandText[i] === ',') {
          const piece = operandText.slice(from, i);
          const lead = piece.length - piece.trimStart().length;
          pieces.push({ text: piece.trim(), column: operandStart + from + lead + 1 });
          from = i + 1;
        }
      }
    }
    if (pieces.length < info.minOperands || pieces.length > info.maxOperands) {
      const wanted =
        info.minOperands === info.maxOperands
          ? `${info.maxOperands}`
          : `${info.minOperands} to ${info.maxOperands}`;
      error(lineNo, pos + 1, mnemonic.length, `${info.name} takes ${wanted} operand${info.maxOperands === 1 ? '' : 's'}, but ${pieces.length} ${pieces.length === 1 ? 'was' : 'were'} given.`);
      return;
    }

    const draft: Draft = { op: info.code, aMode: MODE.IMMEDIATE, a: 0, bMode: MODE.IMMEDIATE, b: 0 };
    const wordIndex = drafts.length;
    // A single operand of DAT is its b field; for every other instruction it is the a field.
    const fieldFor = (index: number): 'a' | 'b' => (info.name === 'DAT' && pieces.length === 1 ? 'b' : index === 0 ? 'a' : 'b');
    pieces.forEach((piece, index) => {
      const field = fieldFor(index);
      const role: OperandRole | null = field === 'a' ? info.a : info.b;
      if (piece.text === '') {
        error(lineNo, piece.column, 1, 'An operand is missing between the commas.');
        return;
      }
      const first = piece.text[0];
      const mode: Mode = MODE_BY_PREFIX[first] ?? MODE.RELATIVE;
      const body = (MODE_BY_PREFIX[first] === undefined ? piece.text : piece.text.slice(1)).trim();
      if (role === 'address' || role === 'write') {
        if (mode === MODE.IMMEDIATE) {
          error(lineNo, piece.column, piece.text.length, `${info.name} needs a cell here, not a number.`, `Remove the '#'. A plain number counts from this instruction (${info.name} 3 means 3 cells further on).`);
          return;
        }
      }
      if (mode === MODE.ADDRESS && role !== 'value' && role !== 'data') {
        error(lineNo, piece.column, piece.text.length, ` needs a cell here, and '&' gives a number.`, `Use '&' only where a number is read, for example ADD &cell, ptr.`);
        return;
      }
      let numberValue: number | null = null;
      let constant: 'size' | 'arena' | null = null;
      let label: string | null = null;
      let adjust = 0;
      if (NUMBER_RE.test(body)) {
        numberValue = parseNumber(body);
        if (numberValue === null) {
          error(lineNo, piece.column, piece.text.length, `The number '${body}' is too big. Numbers go from ${INT_MIN} to ${INT_MAX}.`);
          return;
        }
      } else {
        const labelMatch = LABEL_EXPR_RE.exec(body);
        if (!labelMatch) {
          error(lineNo, piece.column, piece.text.length, `I can't read the operand '${piece.text}'.`, 'An operand is a number, a label, SIZE or ARENA, or one of those plus or minus a number, with an optional # @ = or & in front.');
          return;
        }
        const name = labelMatch[1].toLowerCase();
        if (CONSTANTS.includes(name)) {
          if (mode === MODE.ADDRESS) {
            error(lineNo, piece.column, piece.text.length, "'&' needs a cell, and SIZE and ARENA are numbers.");
            return;
          }
          constant = name as 'size' | 'arena';
        } else {
          if (mode === MODE.ABSOLUTE) {
            error(lineNo, piece.column, piece.text.length, "A label cannot be used with '=': the program moves around, so its address is not fixed.", 'Use the label without = (it becomes a distance from this instruction).');
            return;
          }
          label = name;
        }
        if (labelMatch[2] !== undefined) {
          const delta = parseNumber(labelMatch[3]);
          if (delta === null) {
            error(lineNo, piece.column, piece.text.length, `The number '${labelMatch[3]}' is too big.`);
            return;
          }
          adjust = labelMatch[2] === '-' ? -delta : delta;
        }
      }
      if (field === 'a') draft.aMode = mode;
      else draft.bMode = mode;
      pendings.push({
        line: lineNo,
        column: piece.column,
        length: piece.text.length,
        mode,
        number: numberValue,
        constant,
        label,
        adjust,
        wordIndex,
        field,
      });
    });
    drafts.push(draft);
    wordLines.push(lineNo);
  });

  // Second pass: resolve labels into relative distances.
  for (const pending of pendings) {
    const draft = drafts[pending.wordIndex];
    let value: number;
    if (pending.constant !== null) {
      value = (pending.constant === 'size' ? drafts.length : arenaSize) + pending.adjust;
      if (value < INT_MIN || value > INT_MAX) {
        error(pending.line, pending.column, pending.length, 'The number is too big.');
        continue;
      }
    } else if (pending.label === null) {
      value = pending.number ?? 0;
    } else {
      const target = labels.get(pending.label);
      if (!target) {
        const guess = closest(pending.label, [...labels.keys()]);
        error(pending.line, pending.column, pending.length, `Unknown label '${pending.label}'.`, guess ? `Did you mean ${guess}?` : undefined);
        continue;
      }
      value = target.offset - pending.wordIndex + pending.adjust;
    }
    if (pending.field === 'a') draft.a = value;
    else draft.b = value;
  }

  const size = drafts.length;
  if (size === 0) {
    error(1, 1, 1, 'The program is empty.', 'Add at least one instruction or data word.');
  } else if (size > cap) {
    error(wordLines[cap], 1, 1, `The program has ${size} words, but this arena allows at most ${cap}.`, 'Make it shorter, or choose a bigger arena in the setup.');
  }

  // Entry point.
  const resolveOffset = (token: string, line: number, column: number, length: number, what: string): number | null => {
    if (NUMBER_RE.test(token)) {
      const value = parseNumber(token);
      if (value === null || value < 0) {
        error(line, column, length, `${what} must be 0 or more.`);
        return null;
      }
      return value;
    }
    const key = token.toLowerCase();
    const target = new RegExp(`^${IDENT}$`).test(token) ? labels.get(key) : undefined;
    if (!target) {
      const guess = new RegExp(`^${IDENT}$`).test(token) ? closest(key, [...labels.keys()]) : undefined;
      error(line, column, length, `Unknown label '${token}'.`, guess ? `Did you mean ${guess}?` : undefined);
      return null;
    }
    return target.offset;
  };

  let entryOffset = 0;
  const entry = found.entry;
  if (entry !== null) {
    const value = resolveOffset(entry.token, entry.line, entry.column, entry.length, 'The entry offset');
    if (value !== null) {
      if (size > 0 && value >= size) {
        error(entry.line, entry.column, entry.length, `The entry point ${value} is outside the program, which has ${size} words (offsets 0 to ${size - 1}).`);
      } else entryOffset = value;
    }
  }

  // Protected offsets.
  const protectedSet = new Set<number>();
  for (const directive of protectDirectives) {
    let from = 0;
    const text = directive.items;
    for (let i = 0; i <= text.length; i += 1) {
      if (i < text.length && text[i] !== ',') continue;
      const rawItem = text.slice(from, i);
      const lead = rawItem.length - rawItem.trimStart().length;
      const item = rawItem.trim();
      const column = directive.column + from + lead;
      from = i + 1;
      if (item === '') {
        error(directive.line, column, 1, 'An item is missing between the commas.');
        continue;
      }
      const range = /^([^-\s]+)\s*-\s*([^-\s]+)$/.exec(item);
      const ends = range ? [range[1], range[2]] : [item];
      const values = ends.map((end) => resolveOffset(end, directive.line, column, item.length, 'A protected offset'));
      if (values.some((value) => value === null)) continue;
      const [start, finish] = [values[0] as number, (values[1] ?? values[0]) as number];
      if (finish < start) {
        error(directive.line, column, item.length, `The range ${item} goes backwards.`);
        continue;
      }
      if (size > 0 && finish >= size) {
        error(directive.line, column, item.length, `The protected offset ${finish} is outside the program, which has ${size} words (offsets 0 to ${size - 1}).`);
        continue;
      }
      for (let offset = start; offset <= finish; offset += 1) protectedSet.add(offset);
    }
  }
  if (protectedSet.size > protectedLimit) {
    const first = protectDirectives[0];
    error(first?.line ?? 1, first?.column ?? 1, 1, `${protectedSet.size} cells are protected, but the limit is ${protectedLimit}.`, 'Protect fewer cells, or raise the limit in the setup.');
  }

  if (errors.length > 0) return { ok: false, errors };

  const words: Word[] = drafts.map((draft) => ({ ...draft }));
  return {
    ok: true,
    species: {
      name: found.name ?? 'Untitled',
      size,
      entry: entryOffset,
      protectedOffsets: [...protectedSet].sort((x, y) => x - y),
      words,
      source: text,
    },
  };
};

const formatOperand = (mode: number, value: number): string => `${MODE_PREFIX[mode] ?? '?'}${value}`;

/**
 * The canonical text of a word, for example `MOV @3, 5`. Words made by `assemble` round-trip through it.
 * An unknown opcode prints as `???`.
 */
export const disassemble = (word: Word): string => {
  const info = opInfoByCode(word.op);
  if (!info) return `??? ${formatOperand(word.aMode, word.a)}, ${formatOperand(word.bMode, word.b)}`;
  if (info.name === 'DAT' || info.maxOperands === 2) {
    return `${info.name} ${formatOperand(word.aMode, word.a)}, ${formatOperand(word.bMode, word.b)}`;
  }
  if (info.maxOperands === 1) return `${info.name} ${formatOperand(word.aMode, word.a)}`;
  return info.name;
};

/** True for the empty cell (`DAT #0, #0`). */
export const isEmptyWord = (word: Word): boolean =>
  word.op === EMPTY_WORD.op && word.aMode === EMPTY_WORD.aMode && word.a === 0 && word.bMode === EMPTY_WORD.bMode && word.b === 0;

