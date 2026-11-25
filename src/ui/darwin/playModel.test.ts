import { describe, expect, it } from 'vitest';
import { brainTextFor, createGame, createIdMaker, missionConfig, MISSIONS, starterBrain, step } from '../../core/darwin';
import type { Brain, Mission } from '../../core/darwin';
import { blameInGame, eventParts, friendlyEventText, groupNumbers, missionVerdict, sameGame, sideNumbers, startersOf, starsLabel } from './playModel';
import { runTest } from './testRun';

const gameOf = (mission: Mission, brain: Brain, run = true) => {
  const text = brainTextFor(mission, brain);
  if (!text.ok) throw new Error(text.problem);
  const built = missionConfig(mission, text.text, brain.name);
  if (!built.ok) throw new Error(built.problem);
  const game = createGame(built.config);
  if (run) step(game, built.config.timeLimit);
  return game;
};

describe('play helpers', () => {
  it('tells when the arena still holds the game Play would start', () => {
    const a = gameOf(MISSIONS[0], starterBrain(createIdMaker()), false).config;
    expect(sameGame(a, { ...a })).toBe(true);
    expect(sameGame(a, { ...a, seed: a.seed + 1 })).toBe(false);
    const changed = gameOf(MISSIONS[0], { ...starterBrain(createIdMaker()), hide: 2 }, false).config;
    expect(sameGame(a, changed)).toBe(false);
  });

  it('counts copies on top of the creatures placed at the start', () => {
    const game = gameOf(MISSIONS[1], MISSIONS[1].reference);
    const [player] = sideNumbers(game, startersOf(game.config));
    expect(player.copies).toBeGreaterThanOrEqual(25);
    expect(player.name).toBe('Replicator');
  });

  it('says how a mission went, with the next star or a hint', () => {
    const win = missionVerdict(MISSIONS[0], gameOf(MISSIONS[0], starterBrain(createIdMaker())));
    expect(win.stars).toBe(3);
    expect(win.met).toEqual([true, true, true]);
    expect(win.lines).toHaveLength(2);
    expect(win.lines[0]).toMatch(/^You won at instruction [\d,]+\.$/);
    expect(win.lines[1]).toMatch(/^[\d,]+ cells, (no copies|1 copy|[\d,]+ copies)\.$/);

    const empty = missionVerdict(MISSIONS[0], gameOf(MISSIONS[0], { name: 'Empty', hide: 0, steps: [] }));
    expect(empty.stars).toBe(0);
    expect(empty.lines[0]).toMatch(/^The umpire removed your creature at instruction [\d,]+\.$/);
    expect(empty.lines[1]).toMatch(/^It ran too long without asking the umpire anything/);
    expect(empty.sentence).toContain(`Hint: ${MISSIONS[0].hint}`);

    const partial = missionVerdict(MISSIONS[7], gameOf(MISSIONS[7], starterBrain(createIdMaker())));
    expect(partial.stars).toBe(0);
    expect(partial.sentence).toMatch(/^Adaptive Hunter removed all your creatures/);
    expect(starsLabel(2)).toBe('2 of 3 stars');
  });

  it('names the block that got the creature removed, and nothing for a creature that broke no rule', () => {
    const raw: Brain = { name: 'Wild', hide: 0, steps: [{ id: 'x1', kind: 'raw', op: 'MOV', a: { kind: 'number', n: 1 }, b: { kind: 'cell', n: 999 } }] };
    const blame = blameInGame(gameOf(MISSIONS[0], raw), raw);
    expect(blame?.blockId).toBe('x1');
    expect(blame?.sentence).toMatch(/^Your "Raw instruction" block got the creature removed: it wrote into a cell that is not its own species'/);
    const fine = starterBrain(createIdMaker());
    expect(blameInGame(gameOf(MISSIONS[0], fine), fine)).toBeNull();
    // A game that is not this brain's gives nothing.
    expect(blameInGame(gameOf(MISSIONS[0], raw), fine)).toBeNull();
  });

  it('writes events in game words, with the instruction number first', () => {
    const game = gameOf(MISSIONS[0], starterBrain(createIdMaker()));
    const lines = game.events.map((event) => friendlyEventText(game, event));
    expect(lines.some((line) => /^\d+: My creature removed a Sleepy Sam at cell \d/.test(line))).toBe(true);
    expect(lines.some((line) => /moves first\.$/.test(line))).toBe(true);
    expect(lines.at(-1)).toMatch(/^\d+: My creature won\.$/);
    for (const line of lines) expect(Number(line.split(':')[0])).not.toBeNaN();
  });

  it('gives the same event as pieces, with each side marked, and the same words as the one-line text', () => {
    const game = gameOf(MISSIONS[0], starterBrain(createIdMaker()));
    for (const event of game.events) {
      const parts = eventParts(game, event);
      const words = parts.map((part) => (typeof part === 'string' ? part : (game.species[part.side - 1]?.def.name ?? ''))).join('');
      expect(friendlyEventText(game, event)).toBe(`${event.t}: ${words}`);
    }
    const kill = game.events.find((event) => event.kind === 'kill' && event.victimSpecies !== event.species);
    expect(kill).toBeDefined();
    if (kill !== undefined) {
      const sides = eventParts(game, kill).filter((part) => typeof part !== 'string');
      expect(sides).toEqual([{ side: 1 }, { side: 2 }]);
    }
  });

  it('groups numbers of four digits or more in engine text, and leaves the rest alone', () => {
    expect(groupNumbers('won after 1038 instructions')).toBe('won after 1,038 instructions');
    expect(groupNumbers('holds 5460 cells in 140 individuals, 2000000 limit')).toBe('holds 5,460 cells in 140 individuals, 2,000,000 limit');
    expect(groupNumbers('cell 999')).toBe('cell 999');
  });

  it('runs a test game in slices and ends where a full run ends', () => {
    const config = gameOf(MISSIONS[3], MISSIONS[3].reference, false).config;
    const queue: (() => void)[] = [];
    const progress: number[] = [];
    let done: number | null = null;
    runTest(config, (t) => progress.push(t), (game) => (done = game.t), { schedule: (next) => queue.push(next), sliceSize: 30_000 });
    while (queue.length > 0) queue.shift()?.();
    expect(progress).toEqual([30_000, 60_000, 90_000]);
    expect(done).toBe(100_000);
    const handle = runTest(config, () => undefined, () => (done = -1), { schedule: (next) => queue.push(next) });
    handle.cancel();
    while (queue.length > 0) queue.shift()?.();
    expect(done).toBe(100_000);
  });
});
