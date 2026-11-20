import { STICKER_TYPES, getSticker } from '../../core';
import type { BeltEntry, StickerType } from '../../core';
import type { SearchSummary } from './summary';

/**
 * The command line of the level lab (campaign requirement 4.4), as pure functions so it can be tested:
 * `npm run level-lab -- L1 L3 --budget 5000 --max-length 4 --stickers PEEK_HOP,BONK_HAMMER`.
 * `scripts/level-lab.mjs` hands the words to the report test, which parses them here.
 */
export interface LabArgs {
  /** Target ids (`L1` to `L4` for the presets, level ids for campaign levels). Empty means every target. */
  readonly ids: readonly string[];
  readonly budget?: number;
  readonly minLength?: number;
  readonly maxLength?: number;
  /** For preset targets, which stickers the player may use; `'all'` is every sticker. Absent: the starter set. */
  readonly stickers?: readonly StickerType[] | 'all';
}

export type ParsedLabArgs = { readonly ok: true; readonly args: LabArgs } | { readonly ok: false; readonly error: string };

const isStickerType = (value: string): value is StickerType => STICKER_TYPES.some((t) => t === value);

const whole = (flag: string, text: string | undefined): number | string => {
  const n = Number(text);
  return text !== undefined && text.trim() !== '' && Number.isInteger(n) && n >= 0 ? n : `${flag} needs a whole number, got "${text ?? ''}"`;
};

export function parseLabArgs(argv: readonly string[]): ParsedLabArgs {
  const ids: string[] = [];
  let budget: number | undefined;
  let minLength: number | undefined;
  let maxLength: number | undefined;
  let stickers: LabArgs['stickers'];
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i] as string;
    if (word === '--budget' || word === '--min-length' || word === '--max-length') {
      const n = whole(word, argv[++i]);
      if (typeof n === 'string') return { ok: false, error: n };
      if (word === '--budget') budget = n;
      else if (word === '--min-length') minLength = n;
      else maxLength = n;
    } else if (word === '--stickers') {
      const list = argv[++i];
      if (list === undefined) return { ok: false, error: '--stickers needs a list such as PEEK_HOP,BONK_HAMMER or all' };
      if (list === 'all') stickers = 'all';
      else {
        // PowerShell's npm shim turns a,b into "a b", so split on commas and spaces.
        const names = list.split(/[,\s]+/).map((s) => s.trim()).filter((s) => s !== '');
        const bad = names.find((s) => !isStickerType(s));
        if (bad !== undefined) return { ok: false, error: `unknown sticker "${bad}" (known: ${STICKER_TYPES.join(', ')})` };
        stickers = names.filter(isStickerType);
      }
    } else if (word.startsWith('--')) {
      return { ok: false, error: `unknown option "${word}"` };
    } else {
      ids.push(word);
    }
  }
  return { ok: true, args: { ids, budget, minLength, maxLength, stickers } };
}

/** A belt as one line, with the core sticker names: `PEEK_HOP(DOWN) BONK_HAMMER`. */
export const formatBelt = (belt: readonly BeltEntry[]): string =>
  belt.map((e) => (getSticker(e.type).directional ? `${e.type}(${e.direction})` : e.type)).join(' ');

/** The lab's report for one target: a few plain lines. */
export function formatSummary(name: string, summary: SearchSummary): string {
  const rate = summary.winRatePercent === null ? 'n/a' : `${summary.winRatePercent}%`;
  const range = `belts of ${summary.minLength} to ${summary.maxLength} stickers`;
  const done = summary.complete ? `the whole range was searched` : `STOPPED early (${summary.stoppedBy ?? 'budget'}), ${summary.coverage}% of the range`;
  const line = (label: string, win: SearchSummary['shortest']): string =>
    `  ${label}: ${win === null ? 'none found' : `${formatBelt(win.belt)} (${win.rounds} rounds, ${win.reason === 'KNOCKOUT' ? 'knockout' : 'time'})`}`;
  return [
    `${name}`,
    `  ${summary.searched} matches played, ${range}; ${done}`,
    `  winning belts: ${summary.winningBelts} (win rate ${rate}), ${summary.knockoutWins} by knockout`,
    line('shortest win', summary.shortest),
    line('fastest win', summary.fastest),
    ...(summary.winningBelts === 0 && !summary.complete ? ['  no win found, but the search was cut short: this is not proof the level is unwinnable'] : []),
  ].join('\n');
}
