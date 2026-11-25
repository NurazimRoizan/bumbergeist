import { assemble, DEFAULT_PROTECTED_LIMIT, parseBrainJson, sizeCap } from '../../core/darwin';
import type { Brain } from '../../core/darwin';
import { MAX_PROGRAM_NAME, MAX_PROGRAM_TEXT } from '../../store/darwinStorage';

/** Pure helpers for the Library (darwin-1961 requirement 8.4, 8.5, task 7.1). */

/** The largest arena (10,000 cells): a program is accepted if it could play there; the setup checks the rest. */
const IMPORT_ARENA = 10_000;

export type ImportCheck =
  | { readonly ok: true; readonly name: string; readonly text: string; readonly brain?: Brain }
  | { readonly ok: false; readonly problems: readonly string[] };

/** The comment line that carries a creature's blocks in an exported file. The file stays a valid program. */
export const BLOCKS_PREFIX = '; blocks: ';

/** The text of an export: the code, plus the blocks as one comment line when the creature has them (requirement 3.6). */
export const exportText = (text: string, brain: Brain | undefined): string =>
  brain === undefined ? text : `${text.replace(/\n*$/, '\n')}\n; Made with blocks in Darwin 1961. The next line lets the game open them again.\n${BLOCKS_PREFIX}${JSON.stringify(brain)}\n`;

/** The blocks carried by an exported file, or undefined. */
export const blocksIn = (text: string): Brain | undefined => {
  const line = text.split(/\r?\n/).find((entry) => entry.startsWith(BLOCKS_PREFIX));
  return line === undefined ? undefined : (parseBrainJson(line.slice(BLOCKS_PREFIX.length)) ?? undefined);
};

const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ').slice(0, MAX_PROGRAM_NAME);

/** The name a file suggests: "my hunter.txt" gives "my hunter". */
export const nameFromFile = (fileName: string): string => cleanName(fileName.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ')) || 'Imported program';

/**
 * Checks a program from a file or the paste box before it is added (requirement 8.5): it must be text of a sensible
 * size and assemble. The name is its `.name`, else the one given.
 */
export const checkImport = (text: string, fallbackName: string): ImportCheck => {
  if (text.trim() === '') return { ok: false, problems: ['There is no program text.'] };
  if (text.length > MAX_PROGRAM_TEXT) return { ok: false, problems: [`The text is longer than ${MAX_PROGRAM_TEXT.toLocaleString('en-US')} characters.`] };
  // A binary file read as text is full of control characters; tab, line feed and carriage return are fine.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) return { ok: false, problems: ['This does not look like a text file.'] };
  const result = assemble(text, { arenaSize: IMPORT_ARENA, protectedLimit: DEFAULT_PROTECTED_LIMIT, sizeCap: sizeCap(IMPORT_ARENA) });
  if (!result.ok) {
    const shown = result.errors.slice(0, 5).map((error) => `Line ${error.line}: ${error.message}${error.hint === undefined ? '' : ` ${error.hint}`}`);
    if (result.errors.length > 5) shown.push(`... and ${result.errors.length - 5} more.`);
    return { ok: false, problems: shown };
  }
  const name = result.species.name === 'Untitled' ? cleanName(fallbackName) || 'Imported program' : result.species.name;
  const brain = blocksIn(text);
  return brain === undefined ? { ok: true, name, text } : { ok: true, name, text, brain };
};

/** A safe file name for an export: letters, digits, spaces, dashes and dots. */
export const fileNameFor = (name: string): string => `${name.replace(/[^A-Za-z0-9 ._-]+/g, '').trim().replace(/\s+/g, '-') || 'program'}.txt`;

/** One line about a saved program for the Library list, checked against the current setup. */
export const programInfo = (text: string, arenaSize: number, protectedLimit: number): string => {
  const result = assemble(text, { arenaSize, protectedLimit, sizeCap: sizeCap(arenaSize) });
  if (!result.ok) return `Does not play with the current setup: line ${result.errors[0].line}, ${result.errors[0].message}`;
  const s = result.species;
  return `${s.size} words${s.entry === 0 ? '' : `, entry ${s.entry}`}, ${s.protectedOffsets.length} protected.`;
};
