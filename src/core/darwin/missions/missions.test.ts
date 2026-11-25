import { describe, expect, it } from 'vitest';
import { compile } from '../blocks/compile';
import { createIdMaker, starterBrain } from '../blocks/types';
import type { Brain } from '../blocks/types';
import { createGame, step } from '../game';
import { sizeCap } from '../types';
import { brainTextFor, missionById, missionConfig, MISSIONS, missionStars, outcomeOf } from './index';
import type { Mission } from './index';

/** The missions (requirement 4.3): each can be won with three stars, an empty brain gets none, and scoring repeats. */

const play = (mission: Mission, brain: Brain) => {
  const text = brainTextFor(mission, brain);
  if (!text.ok) throw new Error(text.problem);
  const built = missionConfig(mission, text.text, brain.name);
  if (!built.ok) throw new Error(built.problem);
  const game = createGame(built.config);
  step(game, built.config.timeLimit);
  const outcome = outcomeOf(game);
  return { outcome, stars: missionStars(mission, outcome, built.bodySize) };
};

describe('missions', { timeout: 120_000 }, () => {
  it('has 8 missions with unique ids, a goal, three star lines and a hint each', () => {
    expect(MISSIONS).toHaveLength(8);
    expect(new Set(MISSIONS.map((mission) => mission.id)).size).toBe(8);
    for (const mission of MISSIONS) {
      expect(mission.goal.length).toBeGreaterThan(10);
      expect(mission.starText).toHaveLength(3);
      expect(mission.hint.length).toBeGreaterThan(10);
      expect(mission.tryBlocks.length).toBeGreaterThan(0);
    }
    expect(missionById('wake-up')?.title).toBe('Wake up');
    expect(missionById('nope')).toBeUndefined();
  });

  it('gives three stars to every reference brain', () => {
    for (const mission of MISSIONS) expect(play(mission, mission.reference).stars, mission.id).toBe(3);
  });

  it('gives no stars to an empty brain (it never asks the umpire, so it is removed)', () => {
    const empty: Brain = { name: 'Empty', hide: 0, steps: [] };
    for (const mission of MISSIONS) expect(play(mission, empty).stars, mission.id).toBe(0);
  });

  it('lets the starter creature win the first mission, so the first Play is a win', () => {
    expect(play(MISSIONS[0], starterBrain(createIdMaker())).stars).toBe(3);
  });

  it('scores the same game the same way every time', () => {
    const mission = MISSIONS[6];
    expect(play(mission, mission.reference)).toEqual(play(mission, mission.reference));
  });

  it('counts copies, not the creatures placed at the start', () => {
    const { outcome } = play(MISSIONS[0], starterBrain(createIdMaker()));
    expect(outcome.player.copies).toBe(0);
    expect(play(MISSIONS[1], MISSIONS[1].reference).outcome.player.copies).toBeGreaterThanOrEqual(25);
  });

  it('says in plain words when a creature does not fit a mission', () => {
    const big = MISSIONS[0].reference;
    const tooBig = brainTextFor({ ...MISSIONS[0], rules: { ...MISSIONS[0].rules, arenaSize: 400 } }, { ...big, steps: [...big.steps, { id: 'w', kind: 'wait', count: 10 }, { id: 'w2', kind: 'wait', count: 10 }, { id: 'w3', kind: 'wait', count: 10 }] });
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.problem).toMatch(/Too big for this arena/);
    expect(compile(big, { protectedLimit: 20, sizeCap: sizeCap(1000) }).ok).toBe(true);
  });
});
