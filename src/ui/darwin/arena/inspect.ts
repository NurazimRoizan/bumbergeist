import { disassemble, isCorpse, wordAt } from '../../../core/darwin';
import type { Game } from '../../../core/darwin';

/** What the inspector and the keyboard cursor say about one cell (requirement 7.7). Pure. */
export interface CellInfo {
  readonly address: number;
  readonly word: string;
  readonly occupant: {
    readonly species: string;
    readonly individual: number;
    readonly origin: number;
    readonly offset: number;
    readonly size: number;
    readonly protected: boolean;
    readonly entry: boolean;
    readonly hasControl: boolean;
  } | null;
  readonly corpse: boolean;
  readonly runningNow: boolean;
}

export const cellInfo = (game: Game, address: number): CellInfo => {
  const ownerId = game.arena.owner[address] - 1;
  const individual = ownerId >= 0 ? game.individuals.get(ownerId) : undefined;
  let occupant: CellInfo['occupant'] = null;
  if (individual !== undefined) {
    const runtime = game.species[individual.species - 1];
    const offset = address - individual.origin;
    occupant = {
      species: runtime.def.name,
      individual: individual.id,
      origin: individual.origin,
      offset,
      size: runtime.def.size,
      protected: runtime.protectedMask[offset] === 1,
      entry: offset === runtime.def.entry,
      hasControl: game.current !== null && game.current.id === individual.id,
    };
  }
  return {
    address,
    word: disassemble(wordAt(game, address)),
    occupant,
    corpse: individual === undefined && isCorpse(game, address),
    runningNow: game.current !== null && game.pc === address,
  };
};

/** One sentence for the live region and the inspector heading. */
export const cellText = (info: CellInfo): string => {
  const parts = [`Cell ${info.address}:`];
  if (info.occupant === null) parts.push(info.corpse ? 'free, with code left by a dead individual.' : 'free.');
  else {
    const o = info.occupant;
    const notes = [o.protected ? 'protected' : 'not protected', o.entry ? 'its entry point' : null, o.hasControl ? 'this individual has control' : null].filter(
      (note): note is string => note !== null,
    );
    parts.push(`${o.species}, word ${o.offset + 1} of ${o.size} of the individual at ${o.origin}, ${notes.join(', ')}.`);
  }
  if (info.runningNow) parts.push('It runs next.');
  parts.push(`Holds ${info.word}.`);
  return parts.join(' ');
};

/** Where the cursor goes for a key, or null for a key it does not use (requirement 7.7). */
export const moveCursor = (key: string, cell: number | null, cols: number, cells: number): number | null => {
  const at = cell ?? 0;
  const clamp = (value: number): number => Math.max(0, Math.min(cells - 1, value));
  switch (key) {
    case 'ArrowRight':
      return cell === null ? 0 : clamp(at + 1);
    case 'ArrowLeft':
      return cell === null ? 0 : clamp(at - 1);
    case 'ArrowDown':
      return cell === null ? 0 : clamp(at + cols);
    case 'ArrowUp':
      return cell === null ? 0 : clamp(at - cols);
    case 'Home':
      return at - (at % cols);
    case 'End':
      return clamp(at - (at % cols) + cols - 1);
    case 'PageDown':
      return clamp(at + cols * 10);
    case 'PageUp':
      return clamp(at - cols * 10);
    default:
      return null;
  }
};

/**
 * When the live region may speak again (requirement 7.8): at once when the game is not running, otherwise at most
 * every `interval` ms. Returns the text to say now, or null and when to try again.
 */
export const announcePlan = (
  text: string,
  lastText: string,
  lastAt: number,
  now: number,
  running: boolean,
  interval = 4000,
): { readonly say: string | null; readonly retryIn: number | null } => {
  if (text === lastText) return { say: null, retryIn: null };
  if (!running || now - lastAt >= interval) return { say: text, retryIn: null };
  return { say: null, retryIn: interval - (now - lastAt) };
};
