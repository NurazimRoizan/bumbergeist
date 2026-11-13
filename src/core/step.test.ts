import { describe, expect, it } from 'vitest';
import type { RuleFn, RuleTable } from './rules/types';
import { assertInvariants, createInitialState, vacate } from './state';
import { makeBelt } from './stickers';
import { stepSimulation, stepWithRules } from './step';
import type { SimulationState, StickerType } from './types';

const make = (p: StickerType[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], e: StickerType[] = ['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG']): SimulationState => {
  const r = createInitialState(makeBelt(p), makeBelt(e));
  if (!r.ok) throw new Error('bad belts');
  return r.value;
};

const deepFreeze = <T>(obj: T): T => {
  if (obj !== null && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj)) deepFreeze(v);
  }
  return obj;
};

const noop: RuleFn = () => ({ turnEnds: true, effect: { type: 'NONE' } });
const tableOf = (overrides: Partial<Record<StickerType, RuleFn>> = {}): RuleTable => ({
  PEEK_HOP: noop,
  PEEK_FAR: noop,
  PEEK_SPIN: noop,
  BONK_HAMMER: noop,
  CLONE_EGG: noop,
  SHELL_HIDE: noop,
  BOOT_SLIDE: noop,
  BOOT_CHASE: noop,
  ...overrides,
});

describe('stepWithRules: turn orchestration', () => {
  it('wakes the active critter, advances pc, rotates the queue and counts the turn', () => {
    const s = make();
    const seen: string[] = [];
    const rules = tableOf({
      PEEK_HOP: (_st, c) => {
        seen.push(`${c.id}:${c.status}:${c.pc}`);
        return { turnEnds: true, effect: { type: 'NONE' } };
      },
    });
    const { nextState } = stepWithRules(s, rules);
    expect(seen).toEqual(['P-0:AWAKE:1']); // rule sees an awake critter whose pc already advanced
    expect(nextState.critters['P-0']?.pc).toBe(1);
    expect(nextState.critters['P-0']?.status).toBe('SLEEPING');
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
    expect(nextState.activeCritterId).toBe('E-0');
    expect(nextState.turnNumber).toBe(1);
    expect(nextState.comboStepsThisTurn).toBe(0);
  });

  it('wraps pc around the belt', () => {
    let s = make(['PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    const rules = tableOf();
    for (let i = 0; i < 4; i++) s = stepWithRules(s, rules).nextState; // P, E, P, E
    expect(s.critters['P-0']?.pc).toBe(0);
    expect(s.critters['E-0']?.pc).toBe(0);
  });

  it('keeps the same critter active mid-combo without counting a turn', () => {
    const s = make();
    const combo: RuleFn = (st) => {
      st.comboStepsThisTurn += 1;
      return { turnEnds: false, effect: { type: 'NONE' } };
    };
    const a = stepWithRules(s, tableOf({ PEEK_HOP: combo })).nextState;
    expect(a.turnQueue).toEqual(['P-0', 'E-0']);
    expect(a.activeCritterId).toBe('P-0');
    expect(a.turnNumber).toBe(0);
    expect(a.comboStepsThisTurn).toBe(1);
    expect(a.critters['P-0']?.status).toBe('AWAKE');
    expect(a.critters['P-0']?.pc).toBe(1);
  });

  it('only wakes at the start of a turn, not mid-combo', () => {
    let s = make();
    const combo: RuleFn = (st) => {
      st.comboStepsThisTurn += 1;
      return { turnEnds: false, effect: { type: 'NONE' } };
    };
    s = stepWithRules(s, tableOf({ PEEK_HOP: combo })).nextState;
    s.critters['P-0']!.status = 'SLEEPING'; // sentinel: a mid-combo step must not wake it again
    const seen: string[] = [];
    stepWithRules(
      s,
      tableOf({
        BONK_HAMMER: (_st, c) => {
          seen.push(c.status);
          return { turnEnds: true, effect: { type: 'NONE' } };
        },
      }),
    );
    expect(seen).toEqual(['SLEEPING']);
  });

  it('keeps a freshly SHIELDED critter shielded at turn end and clears it on next wake', () => {
    let s = make(['SHELL_HIDE', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    const shell: RuleFn = (_st, c) => {
      c.status = 'SHIELDED';
      return { turnEnds: true, effect: { type: 'NONE' } };
    };
    const rules = tableOf({ SHELL_HIDE: shell });
    s = stepWithRules(s, rules).nextState;
    expect(s.critters['P-0']?.status).toBe('SHIELDED');
    s = stepWithRules(s, rules).nextState; // enemy turn: still shielded
    expect(s.critters['P-0']?.status).toBe('SHIELDED');
    const seen: string[] = [];
    s = stepWithRules(
      s,
      tableOf({
        PEEK_HOP: (_st, c) => {
          seen.push(c.status);
          return { turnEnds: true, effect: { type: 'NONE' } };
        },
      }),
    ).nextState;
    expect(seen).toEqual(['AWAKE']);
  });

  it('babies hatched this turn queue behind their parent, in hatch order', () => {
    const s = make(['CLONE_EGG', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    const hatch: RuleFn = (st) => {
      for (const id of ['P-1', 'P-2']) {
        st.critters[id] = { id, species: 'PLAYER', bodyCells: [], pc: 0, probeCursor: 0, status: 'SLEEPING', missStreak: 0 };
        st.turnQueue.push(id);
      }
      return { turnEnds: true, effect: { type: 'NONE' } };
    };
    const { nextState } = stepWithRules(s, tableOf({ CLONE_EGG: hatch }));
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0', 'P-1', 'P-2']);
  });

  it('returns the rule effect unchanged', () => {
    const s = make();
    const { eventEffect } = stepWithRules(
      s,
      tableOf({ PEEK_HOP: () => ({ turnEnds: true, effect: { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null } }) }),
    );
    expect(eventEffect).toEqual({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null });
  });

  it('keeps invariants across many steps', () => {
    let s = make();
    for (let i = 0; i < 20; i++) {
      s = stepWithRules(s, tableOf()).nextState;
      assertInvariants(s);
    }
    expect(s.turnNumber).toBe(20);
  });
});

describe('stepWithRules: purity', () => {
  it('does not mutate a deep-frozen input and returns an independent state', () => {
    const s = deepFreeze(make());
    const snapshot = JSON.stringify(s);
    const mutating: RuleFn = (st, c) => {
      st.board[c.bodyCells[0] ?? 0]!.lastProbedBy = 'PLAYER';
      c.probeCursor = 40;
      st.species.PLAYER.lockedTargetCritterId = 'E-0';
      return { turnEnds: true, effect: { type: 'NONE' } };
    };
    const { nextState } = stepWithRules(s, tableOf({ PEEK_HOP: mutating }));
    expect(JSON.stringify(s)).toBe(snapshot);
    expect(nextState).not.toBe(s);
    expect(nextState.board).not.toBe(s.board);
    expect(nextState.critters['P-0']).not.toBe(s.critters['P-0']);
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
  });

  it('is deterministic', () => {
    const s = make();
    expect(stepWithRules(s, tableOf())).toEqual(stepWithRules(s, tableOf()));
  });

  it('the public stepSimulation runs real rules (one step, invariants hold)', () => {
    const { nextState } = stepSimulation(make());
    assertInvariants(nextState);
    expect(nextState.turnNumber).toBe(1);
  });
});

describe('rounds', () => {
  it('a round completes after each living critter has taken a turn', () => {
    let s = make(['PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    s = stepWithRules(s, tableOf()).nextState;
    expect([s.roundNumber, s.turnsLeftInRound]).toEqual([0, 1]);
    s = stepWithRules(s, tableOf()).nextState;
    expect([s.roundNumber, s.turnsLeftInRound]).toEqual([1, 2]);
  });

  it('a hatched baby is counted from the next round, not the current one', () => {
    let s = make(['CLONE_EGG', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    s = stepSimulation(s).nextState; // P hatches P-1: round still 0, 1 turn left
    expect([s.roundNumber, s.turnsLeftInRound]).toEqual([0, 1]);
    s = stepSimulation(s).nextState; // E acts: round 1 begins with 3 living critters
    expect([s.roundNumber, s.turnsLeftInRound]).toEqual([1, 3]);
  });

  it('combo steps do not consume round turns', () => {
    const s = make();
    const combo: RuleFn = (st) => {
      st.comboStepsThisTurn += 1;
      return { turnEnds: false, effect: { type: 'NONE' } };
    };
    const a = stepWithRules(s, tableOf({ PEEK_HOP: combo })).nextState;
    expect([a.roundNumber, a.turnsLeftInRound]).toEqual([0, 2]);
  });
});

describe('stepWithRules: victory', () => {
  const killEnemy: RuleFn = (st) => {
    const target = st.critters['E-0']!;
    vacate(st.board, target.bodyCells);
    target.status = 'DEAD';
    st.turnQueue = st.turnQueue.filter((id) => id !== 'E-0');
    st.species.PLAYER.lockedTargetCritterId = null;
    return { turnEnds: true, effect: { type: 'NONE' } };
  };

  it('a knockout ends the match immediately without counting the turn', () => {
    const { nextState } = stepWithRules(make(), tableOf({ PEEK_HOP: killEnemy }));
    expect(nextState.winner).toBe('PLAYER');
    expect(nextState.turnNumber).toBe(0);
    expect(nextState.activeCritterId).toBe('P-0');
    assertInvariants(nextState);
  });

  it('a finished match is sticky: further steps change nothing', () => {
    const done = stepWithRules(make(), tableOf({ PEEK_HOP: killEnemy })).nextState;
    const again = stepWithRules(done, tableOf());
    expect(again.nextState).toEqual(done);
    expect(again.eventEffect).toEqual({ type: 'NONE' });
  });

  it('resolves territory at the round limit, only when a turn ends', () => {
    const s = make(['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    s.maxRounds = 1;
    const a = stepWithRules(s, tableOf()).nextState;
    expect(a.winner).toBeNull();
    const b = stepWithRules(a, tableOf()).nextState;
    expect(b.turnNumber).toBe(2);
    expect(b.winner).toBe('PLAYER');
  });

  it('does not cut off a combo at the limit', () => {
    const s = make();
    s.maxRounds = 0;
    const combo: RuleFn = (st) => {
      st.comboStepsThisTurn += 1;
      return { turnEnds: false, effect: { type: 'NONE' } };
    };
    expect(stepWithRules(s, tableOf({ PEEK_HOP: combo })).nextState.winner).toBeNull();
  });

  it('draws on equal tiles at the limit', () => {
    const s = make(['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP']);
    s.maxRounds = 1;
    const a = stepWithRules(s, tableOf()).nextState;
    expect(stepWithRules(a, tableOf()).nextState.winner).toBe('DRAW');
  });

  it('knockout takes precedence over the time limit in the same step', () => {
    const s = make();
    s.maxRounds = 0;
    const { nextState } = stepWithRules(s, tableOf({ PEEK_HOP: killEnemy }));
    expect(nextState.winner).toBe('PLAYER');
    expect(nextState.turnNumber).toBe(0); // endTurn skipped
  });
});
