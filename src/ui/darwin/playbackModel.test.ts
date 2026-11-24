import { describe, expect, it } from 'vitest';
import { assemblePreset, createSession } from '../../core/darwin';
import type { GameEvent, PopulationPoint } from '../../core/darwin';
import { eventCell, eventSpecies, filterEvents, graphLines, LOG_KINDS, spaceTogglesPlay, tableRows } from './playbackModel';

const session = () => {
  const species = (['hunter', 'replicator'] as const).map((id) => {
    const result = assemblePreset(id);
    if (!result.ok) throw new Error(id);
    return result.species;
  });
  const s = createSession({ species, arenaSize: 1000, protectedLimit: 20, timeLimit: 100_000, loopLimit: 2000, seed: 3 });
  s.advance(100_000);
  return s;
};

describe('filterEvents', () => {
  it('keeps the chosen kinds and species, newest first, and counts all matches', () => {
    const { game } = session();
    const speciesOf = (id: number) => game.individualSpecies[id] ?? null;
    const all = filterEvents(game.events, { species: null, kinds: new Set(LOG_KINDS) }, speciesOf, 10_000);
    expect(all.matching).toBe(game.events.length);
    expect(all.shown[0]).toBe(game.events.at(-1));
    const kills = filterEvents(game.events, { species: 1, kinds: new Set(['kill']) }, speciesOf);
    expect(kills.matching).toBeGreaterThan(0);
    expect(kills.shown.every((event) => event.kind === 'kill' && event.species === 1)).toBe(true);
    const few = filterEvents(game.events, { species: null, kinds: new Set(LOG_KINDS) }, speciesOf, 5);
    expect(few.shown).toHaveLength(5);
    expect(few.matching).toBe(game.events.length);
    // The end belongs to no species and shows under every species filter.
    const end = filterEvents(game.events, { species: 2, kinds: new Set(['end']) }, speciesOf);
    expect(end.matching).toBe(1);
  });

  it('knows the species and the cell of each kind of event', () => {
    const events: GameEvent[] = [
      { t: 1, kind: 'probe', individual: 0, species: 1, loc: 5, hisno: 0 },
      { t: 2, kind: 'kill', individual: 0, species: 1, victim: 3, victimSpecies: 2, loc: 9 },
      { t: 3, kind: 'claim', individual: 0, species: 2, child: 7, origin: 40 },
      { t: 4, kind: 'control', from: 0, to: 7, loc: 41, reason: 'protected-probe' },
      { t: 5, kind: 'exterminated', species: 2, violation: { kind: 'executed-data', individual: 7, species: 2, pc: 44, op: 'DAT', address: null, detail: '' } },
      { t: 6, kind: 'end', result: { reason: 'last-species', winner: 1, t: 6 } },
    ];
    const speciesOf = (id: number) => (id === 7 ? 2 : 1);
    expect(events.map((event) => eventSpecies(event, speciesOf))).toEqual([1, 1, 2, 2, 2, null]);
    expect(events.map(eventCell)).toEqual([5, 9, 40, 41, 44, null]);
  });
});

describe('graph', () => {
  const points: PopulationPoint[] = [
    { t: 0, cells: [100, 200] },
    { t: 50, cells: [500, 0] },
    { t: 100, cells: [1000, 0] },
  ];

  it('draws one line per species, x by time and y by share of the arena, cut at tMax', () => {
    const lines = graphLines(points, 1000, 100, 600, 200);
    expect(lines).toEqual([
      { species: 1, points: '0.0,180.0 300.0,100.0 600.0,0.0' },
      { species: 2, points: '0.0,160.0 300.0,200.0 600.0,200.0' },
    ]);
    expect(graphLines(points, 1000, 50, 600, 200)[0].points.split(' ')).toHaveLength(2);
    expect(graphLines([], 1000, 50, 600, 200)).toEqual([]);
  });

  it('samples about 12 rows for the table, always with the first and the last point', () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ t: i * 10, cells: [i, 0] }));
    const rows = tableRows(many);
    expect(rows).toHaveLength(12);
    expect(rows[0]).toBe(many[0]);
    expect(rows.at(-1)).toBe(many.at(-1));
    expect(tableRows(points)).toEqual(points);
  });
});

describe('spaceTogglesPlay', () => {
  it('plays or pauses unless the focus is somewhere that types or uses Space itself', () => {
    expect(spaceTogglesPlay(null)).toBe(true);
  });
});
