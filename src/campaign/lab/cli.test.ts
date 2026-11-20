import { describe, expect, it } from 'vitest';
import { formatBelt, formatSummary, parseLabArgs } from './cli';
import { LEVELS, STARTER_STICKERS } from '../levels';
import { searchWins } from './search';
import { summarize } from './summary';
import { labTargets, pickTargets } from './targets';

describe('parseLabArgs', () => {
  it('reads ids and options', () => {
    const parsed = parseLabArgs(['L1', 'L3', '--budget', '500', '--min-length', '2', '--max-length', '3', '--stickers', 'PEEK_HOP,BONK_HAMMER']);
    expect(parsed).toEqual({
      ok: true,
      args: { ids: ['L1', 'L3'], budget: 500, minLength: 2, maxLength: 3, stickers: ['PEEK_HOP', 'BONK_HAMMER'] },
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
  it('lists the four presets (starter set by default) and then the campaign levels with their own sets', () => {
    const targets = labTargets();
    expect(targets.map((t) => t.id).slice(0, 4)).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(targets.slice(0, 4).every((t) => t.allowed === STARTER_STICKERS)).toBe(true);
    expect(targets.map((t) => t.id)).toEqual(['L1', 'L2', 'L3', 'L4', ...LEVELS.map((l) => l.id)]);
    const second = labTargets({ stickers: ['BONK_HAMMER'] });
    expect(second.slice(4).map((t) => t.allowed)).toEqual(LEVELS.map((l) => l.allowed));
  });

  it('uses the stickers from the command line, or all eight', () => {
    expect(labTargets({ stickers: ['BONK_HAMMER'] })[0]?.allowed).toEqual(['BONK_HAMMER']);
    expect(labTargets({ stickers: 'all' })[0]?.allowed).toHaveLength(8);
  });

  it('picks by id in the order asked, ignoring case, and reports unknown ids', () => {
    const all = labTargets();
    const picked = pickTargets(all, ['l3', 'L1', 'L9']);
    expect(picked.targets.map((t) => t.id)).toEqual(['L3', 'L1']);
    expect(picked.unknown).toEqual(['L9']);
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
    expect(done).toContain('L1 Sleepy Blob');
    expect(done).toContain('win rate');
    expect(done).toContain('the whole range was searched');
    const cut = formatSummary(target.label, summarize(searchWins(target, { maxLength: 3, budgetMatches: 1 })));
    expect(cut).toContain('STOPPED early');
    expect(cut).toContain('not proof');
  });
});
