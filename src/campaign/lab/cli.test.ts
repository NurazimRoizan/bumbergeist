import { describe, expect, it } from 'vitest';
import { formatBelt, formatSummary, parseLabArgs } from './cli';
import { LEVELS } from '../levels';
import { searchWins } from './search';
import { summarize } from './summary';
import { labTargets, pickTargets } from './targets';

describe('parseLabArgs', () => {
  it('reads ids and options', () => {
    const parsed = parseLabArgs(['C1-1', 'C1-3', '--budget', '500', '--min-length', '2', '--max-length', '3', '--stickers', 'PEEK_HOP,BONK_HAMMER']);
    expect(parsed).toEqual({
      ok: true,
      args: { ids: ['C1-1', 'C1-3'], budget: 500, minLength: 2, maxLength: 3, stickers: ['PEEK_HOP', 'BONK_HAMMER'] },
    });
  });

  it('accepts no words (every level) and "--stickers all"', () => {
    // A list typed with commas in PowerShell reaches the script with spaces; both work.
    const spaced = parseLabArgs(['--stickers', 'PEEK_HOP BONK_HAMMER']);
    expect(spaced.ok && spaced.args.stickers).toEqual(['PEEK_HOP', 'BONK_HAMMER']);
    expect(parseLabArgs([])).toEqual({ ok: true, args: { ids: [], budget: undefined, minLength: undefined, maxLength: undefined, stickers: undefined } });
    const all = parseLabArgs(['--stickers', 'all']);
    expect(all.ok && all.args.stickers).toBe('all');
  });

  it('says what is wrong instead of throwing', () => {
    expect(parseLabArgs(['--budget'])).toMatchObject({ ok: false });
    expect(parseLabArgs(['--budget', 'lots'])).toMatchObject({ ok: false });
    expect(parseLabArgs(['--max-length', '-2'])).toMatchObject({ ok: false });
    expect(parseLabArgs(['--stickers', 'PEEK_HOP,NOPE'])).toMatchObject({ ok: false, error: expect.stringContaining('NOPE') });
    expect(parseLabArgs(['--stickers'])).toMatchObject({ ok: false });
    expect(parseLabArgs(['--wat'])).toMatchObject({ ok: false, error: expect.stringContaining('--wat') });
  });
});

describe('labTargets and pickTargets', () => {
  it('lists the campaign levels with their own sets (the old presets L1 to L4 are gone, D115)', () => {
    const targets = labTargets();
    expect(targets.map((t) => t.id)).toEqual(LEVELS.map((l) => l.id));
    expect(targets.map((t) => t.allowed)).toEqual(LEVELS.map((l) => l.allowed));
  });

  it('uses the stickers from the command line, or all eight, instead of each level\'s own', () => {
    expect(labTargets({ stickers: ['BONK_HAMMER'] }).every((t) => t.allowed.length === 1 && t.allowed[0] === 'BONK_HAMMER')).toBe(true);
    expect(labTargets({ stickers: 'all' })[0]?.allowed).toHaveLength(8);
  });

  it('picks by id in the order asked, ignoring case, and reports unknown ids', () => {
    const all = labTargets();
    const picked = pickTargets(all, ['c1-3', 'C1-1', 'L1']);
    expect(picked.targets.map((t) => t.id)).toEqual(['C1-3', 'C1-1']);
    expect(picked.unknown).toEqual(['L1']);
    expect(pickTargets(all, []).targets).toHaveLength(all.length);
    expect(pickTargets(all, ['c1-2']).targets.map((x) => x.id)).toEqual(['C1-2']);
  });
});

describe('formatting', () => {
  it('writes a belt with directions only for directional stickers', () => {
    expect(formatBelt([{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }])).toBe('PEEK_HOP(DOWN) BONK_HAMMER');
  });

  it('writes a summary with the win rate, the best belts and the cut-off warning', () => {
    const target = labTargets({ stickers: ['PEEK_HOP', 'BONK_HAMMER'] })[0]!;
    const done = formatSummary(target.label, summarize(searchWins(target, { maxLength: 2 })));
    expect(done).toContain('Level 1 Sleepy start (C1-1)');
    expect(done).toContain('win rate');
    expect(done).toContain('the whole range was searched');
    const cut = formatSummary(target.label, summarize(searchWins(target, { maxLength: 3, budgetMatches: 1 })));
    expect(cut).toContain('STOPPED early');
    expect(cut).toContain('not proof');
  });
});
