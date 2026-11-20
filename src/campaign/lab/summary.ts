import type { SearchResult, WinRecord } from './search';

/** What a search says about a level (campaign requirement 4.3). */
export interface SearchSummary {
  readonly winningBelts: number;
  /** How many of those win by knockout (the rest win on tiles at the round limit). */
  readonly knockoutWins: number;
  /** Matches played. */
  readonly searched: number;
  /** The fewest stickers that win; among those, the fewest rounds, then the first found. Null when nothing won. */
  readonly shortest: WinRecord | null;
  /** The fewest rounds; among those, the shortest belt, then the first found. Null when nothing won. */
  readonly fastest: WinRecord | null;
  /**
   * The difficulty estimate: the share of played belts that win, in percent (0 to 100, two decimals). A level where 40
   * in 100 belts win is easy; 0.5 is hard. 0 means no win inside this search, which is NOT proof the level cannot be
   * won (check `complete` and `coverage`). Null when no match was played.
   */
  readonly winRatePercent: number | null;
  /** True when the whole range was searched. */
  readonly complete: boolean;
  /** The share of the range that was played or refused, in percent (100 when complete). */
  readonly coverage: number;
  readonly stoppedBy: SearchResult['stoppedBy'];
  readonly minLength: number;
  readonly maxLength: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The first record that is better than `best` by `isBetter`, keeping the earlier one on a tie (so it is stable). */
function pick(wins: readonly WinRecord[], isBetter: (a: WinRecord, b: WinRecord) => boolean): WinRecord | null {
  let best: WinRecord | null = null;
  for (const win of wins) if (best === null || isBetter(win, best)) best = win;
  return best;
}

export function summarize(result: SearchResult): SearchSummary {
  const { wins, searched, rejected, spaceSize } = result;
  const shortest = pick(wins, (a, b) => a.belt.length < b.belt.length || (a.belt.length === b.belt.length && a.rounds < b.rounds));
  const fastest = pick(wins, (a, b) => a.rounds < b.rounds || (a.rounds === b.rounds && a.belt.length < b.belt.length));
  return {
    winningBelts: wins.length,
    knockoutWins: wins.filter((w) => w.reason === 'KNOCKOUT').length,
    searched,
    shortest,
    fastest,
    winRatePercent: searched === 0 ? null : round2((wins.length / searched) * 100),
    complete: result.complete,
    coverage: result.complete ? 100 : spaceSize === 0 ? 0 : round2(((searched + rejected) / spaceSize) * 100),
    stoppedBy: result.stoppedBy,
    minLength: result.minLength,
    maxLength: result.maxLength,
  };
}
