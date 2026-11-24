import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../core/darwin';
import { CUE_NAMES } from './catalog';
import { createDarwinCues, cueForEvent, DARWIN_CUE_LIMIT } from './darwinCues';

const kill: GameEvent = { t: 1, kind: 'kill', individual: 0, species: 1, victim: 2, victimSpecies: 2, loc: 5 };
const claim: GameEvent = { t: 2, kind: 'claim', individual: 0, species: 1, child: 3, origin: 9 };
const end = (winner: number | 'draw'): GameEvent => ({ t: 9, kind: 'end', result: { reason: 'last-species', winner, t: 9 } });

describe('Darwin cues', () => {
  it('uses cues that exist, and stays quiet for probes and changes of control', () => {
    expect(cueForEvent(kill)).toBe('bonkHit');
    expect(cueForEvent(claim)).toBe('clone');
    expect(cueForEvent({ t: 3, kind: 'exterminated', species: 2, violation: { kind: 'wild-loop', individual: 1, species: 2, pc: 0, op: null, address: null, detail: '' } })).toBe('bonkMiss');
    expect(cueForEvent(end(1))).toBe('win');
    expect(cueForEvent(end(2))).toBe('lose');
    expect(cueForEvent(end('draw'))).toBe('pause');
    expect(cueForEvent({ t: 4, kind: 'probe', individual: 0, species: 1, loc: 3, hisno: 0 })).toBeNull();
    expect(cueForEvent({ t: 5, kind: 'control', from: 0, to: 1, loc: 3, reason: 'protected-probe' })).toBeNull();
    for (const cue of ['bonkHit', 'clone', 'bonkMiss', 'win', 'lose', 'pause']) expect(CUE_NAMES).toContain(cue);
  });

  it('plays at most four cues in any second, then more once the second has passed; the end always plays', () => {
    let time = 0;
    const played: string[] = [];
    const handle = createDarwinCues({ play: (cue) => played.push(cue), now: () => time });
    for (let i = 0; i < 100; i += 1) handle(kill);
    expect(played).toHaveLength(DARWIN_CUE_LIMIT);
    handle(end(1));
    expect(played.at(-1)).toBe('win');
    time = 999;
    handle(claim);
    expect(played).toHaveLength(DARWIN_CUE_LIMIT + 1);
    time = 1000;
    handle(claim);
    expect(played.at(-1)).toBe('clone');
    time = 5000;
    for (let i = 0; i < 10; i += 1) handle(claim);
    expect(played.filter((cue) => cue === 'clone')).toHaveLength(1 + DARWIN_CUE_LIMIT);
  });
});
