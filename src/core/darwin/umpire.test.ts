import { describe, expect, it } from 'vitest';
import { step } from './game';
import { isCorpse, wordAt, type Game } from './state';
import { eventsOf, filler, makeGame, run } from './test-utils';
import { checkEnd, freeLimits, violationText } from './umpire';
import { OP } from './types';

const A = { species: 1, origin: 0 } as const;
const E = { species: 2, origin: 300 } as const;

/** Species 1 at 0, species 2 (30 NOPs, optional extra directives) at 300; arena 400. */
const duel = (program: string, enemy = filler(30), more: { loopLimit?: number } = {}): Game =>
  makeGame({ programs: [program, enemy], placements: [A, E], loopLimit: more.loopLimit });

describe('PROBE', () => {
  it('reports a free cell with the limits of the free space around it', () => {
    const game = duel('PROBE =200, 1\nDAT #0, 77\nDAT\nDAT');
    run(game, 1);
    // Species 1 holds [0,4); species 2 holds [300,330). Free space around 200 is [4,300).
    expect(wordAt(game, 1).b).toBe(0);
    expect(wordAt(game, 2).b).toBe(4 - 2);
    expect(wordAt(game, 3).b).toBe(300 - 3);
    expect(game.current?.lastProbe).toEqual({ loc: 200, bot: 4, top: 300 });
    expect(game.pc).toBe(1);
  });

  it('stores the limits relative to the cell they sit in, so a result cell works as a pointer', () => {
    const game = duel('PROBE =200, 2\nCLAIM @2\nDAT\nDAT\nDAT');
    run(game, 2);
    const claim = eventsOf(game, 'claim')[0];
    expect(claim.origin).toBe(5); // bot = 5, the first free cell after the 5-cell block
    expect(game.individuals.get(claim.child)?.origin).toBe(5);
  });

  it('reports an occupied cell with the occupant species and the free space including the occupant', () => {
    const game = duel('PROBE =310, 1\nDAT\nDAT\nDAT');
    run(game, 1);
    expect(wordAt(game, 1).b).toBe(2);
    expect(wordAt(game, 2).b).toBe(4 - 2);
    expect(wordAt(game, 3).b).toBe(400 - 3); // free space runs on to the end of the arena
    expect(game.current?.lastProbe).toEqual({ loc: 310, bot: 4, top: 400 });
  });

  it('reports the caller own cell and stops at the arena edges', () => {
    const game = duel('PROBE =0, 1\nDAT\nDAT\nDAT');
    run(game, 1);
    expect(wordAt(game, 1).b).toBe(1);
    expect(game.current?.lastProbe).toEqual({ loc: 0, bot: 0, top: 300 });
    expect(freeLimits(game, 399)).toEqual({ hisno: 0, bot: 330, top: 400 });
  });

  it('does not pass control when the probed cell is not protected', () => {
    const game = duel('PROBE =301, 1\nDAT\nDAT\nDAT', `.protect 0\n${filler(30)}`);
    run(game, 1);
    expect(game.current?.species).toBe(1);
    expect(eventsOf(game, 'control')).toHaveLength(1);
  });

  it('passes control to the owner of a protected cell, at its entry point, with no result', () => {
    const game = duel('PROBE =300, 1\nDAT #0, 77\nDAT #0, 77\nDAT #0, 77', `.entry 2\n.protect 0\n${filler(30)}`);
    run(game, 1);
    expect(game.current?.species).toBe(2);
    expect(game.pc).toBe(302);
    expect(game.current?.lastProbe).toBeNull();
    expect(game.sinceCall).toBe(0);
    // The prober vanished without a result, and is still alive in memory.
    expect(wordAt(game, 1).b).toBe(77);
    expect(game.species[0].stats.alive).toBe(1);
    expect(eventsOf(game, 'control')[1]).toMatchObject({ from: 0, to: 1, loc: 300, reason: 'protected-probe' });
  });

  it('passes control back and forth, each time starting at the entry point', () => {
    const game = makeGame({
      programs: ['.protect 0\nPROBE =300, 1\nDAT\nDAT\nDAT', '.protect 0\n.entry 1\nNOP\nPROBE =0, 1\nDAT\nDAT\nDAT'],
      placements: [A, E],
    });
    run(game, 1);
    expect(game.current?.species).toBe(2);
    expect(game.pc).toBe(301);
    run(game, 1);
    expect(game.current?.species).toBe(1);
    expect(game.pc).toBe(0);
    expect(eventsOf(game, 'control').map((event) => event.reason)).toEqual(['start', 'protected-probe', 'protected-probe']);
    expect(game.species[0].stats.alive + game.species[1].stats.alive).toBe(2);
  });
  it('passes control between two individuals of the same species (D-H), but not for an own block', () => {
    const sibling = makeGame({
      programs: ['.protect 0\nPROBE =100, 1\nDAT\nDAT\nDAT', filler(30)],
      placements: [A, { species: 1, origin: 100 }, E],
    });
    run(sibling, 1);
    expect(sibling.current?.id).toBe(1);
    expect(sibling.current?.species).toBe(1);
    expect(sibling.pc).toBe(100);
    expect(eventsOf(sibling, 'control')[1]).toMatchObject({ from: 0, to: 1, reason: 'protected-probe' });

    const own = makeGame({
      programs: ['.protect 0\nPROBE =0, 1\nDAT\nDAT\nDAT', filler(30)],
      placements: [A, E],
    });
    run(own, 1);
    expect(own.current?.id).toBe(0);
    expect(eventsOf(own, 'control')).toHaveLength(1);
  });
  it('records PROBE events only when asked, but always tells onEvent', () => {
    const quiet = duel('PROBE =200, 1\nDAT\nDAT\nDAT');
    const seen: string[] = [];
    quiet.onEvent = (event) => seen.push(event.kind);
    run(quiet, 1);
    expect(eventsOf(quiet, 'probe')).toHaveLength(0);
    expect(seen).toEqual(['probe']);
    const loud = duel('PROBE =200, 1\nDAT\nDAT\nDAT');
    loud.recordProbes = true;
    run(loud, 1);
    expect(eventsOf(loud, 'probe')[0]).toMatchObject({ loc: 200, hisno: 0, species: 1 });
  });
});

describe('KILL', () => {
  it('needs a PROBE first', () => {
    const game = duel('KILL =310');
    run(game, 1);
    expect(game.species[0].stats.exterminated?.kind).toBe('kill-without-probe');
    expect(game.species[1].stats.alive).toBe(1);
  });

  it('removes the individual at the probed cell, frees its cells, and leaves its code behind', () => {
    const game = makeGame({
      programs: ['PROBE =310, 2\nKILL =310\nNOP\nDAT\nDAT\nDAT', filler(30)],
      placements: [A, E, { species: 2, origin: 350 }],
    });
    run(game, 2);
    expect(eventsOf(game, 'kill')[0]).toMatchObject({ species: 1, victimSpecies: 2, loc: 310 });
    expect(game.arena.owner[300]).toBe(0);
    expect(game.arena.ownerSpecies[329]).toBe(0);
    expect(isCorpse(game, 300)).toBe(true);
    expect(wordAt(game, 300).op).toBe(OP.NOP);
    expect(game.species[0].stats.killsMade).toBe(1);
    expect(game.species[1]).toMatchObject({ stats: { alive: 1, killsSuffered: 1, cells: 30 } });
    expect(game.result).toBeNull();
  });

  it('ends the game when the last enemy individual is killed', () => {
    const game = duel('PROBE =310, 1\nKILL =310\nDAT\nDAT\nDAT');
    run(game, 2);
    expect(game.result).toMatchObject({ reason: 'last-species', winner: 1 });
  });

  it('is refused outside the space the last probe found', () => {
    const game = duel('PROBE =0, 1\nKILL =350\nDAT\nDAT\nDAT');
    run(game, 2);
    expect(game.species[0].stats.exterminated?.kind).toBe('kill-without-probe');
    expect(game.species[0].stats.exterminated?.address).toBe(350);
  });

  it('on a free cell does nothing and breaks no rule', () => {
    const game = duel('PROBE =100, 1\nKILL =100\nDAT\nDAT\nDAT');
    run(game, 2);
    expect(eventsOf(game, 'kill')).toHaveLength(0);
    expect(game.result).toBeNull();
    expect(game.pc).toBe(2);
  });

  it('may kill the caller own species, and the caller itself; control then passes to the next individual of its species', () => {
    const suicide = 'PROBE =0, 2\nKILL =0\nDAT\nDAT\nDAT';
    const game = makeGame({ programs: [suicide, filler(30)], placements: [A, { species: 1, origin: 100 }, E] });
    run(game, 2);
    expect(game.individuals.has(0)).toBe(false);
    expect(game.current?.id).toBe(1);
    expect(game.pc).toBe(100);
    expect(eventsOf(game, 'control').at(-1)).toMatchObject({ reason: 'death', to: 1 });
    expect(game.species[0].stats).toMatchObject({ killsMade: 1, killsSuffered: 1, alive: 1 });
  });

  it('passes control upwards, wraps to the lowest, and falls back to another species', () => {
    // Individuals of species 1 at 0, 100, 200. The one at 100 holds control and kills itself: the next above is 200.
    const own = 'PROBE =100, 2\nKILL =100\nDAT\nDAT\nDAT';
    const game = makeGame({ programs: [own, filler(30)], placements: [A, { species: 1, origin: 100 }, { species: 1, origin: 200 }, E] });
    game.current = game.individuals.get(1) ?? null;
    game.pc = 100;
    run(game, 2);
    expect(game.current?.id).toBe(2);

    // The highest one kills itself: wrap to the lowest of its species.
    const top = makeGame({ programs: ['PROBE =200, 2\nKILL =200\nDAT\nDAT\nDAT', filler(30)], placements: [A, { species: 1, origin: 100 }, { species: 1, origin: 200 }, E] });
    top.current = top.individuals.get(2) ?? null;
    top.pc = 200;
    run(top, 2);
    expect(top.current?.id).toBe(0);

    // The only individual of its species kills itself: the other species wins at once.
    const last = duel('PROBE =0, 1\nKILL =0\nDAT\nDAT\nDAT');
    run(last, 2);
    expect(last.result).toMatchObject({ reason: 'last-species', winner: 2 });
  });
});

describe('CLAIM', () => {
  it('needs a PROBE first', () => {
    const game = duel('CLAIM =100');
    run(game, 1);
    expect(game.species[0].stats.exterminated?.kind).toBe('claim-without-probe');
  });

  it('registers a new individual of the caller species in free space, which does not run yet', () => {
    const game = duel('PROBE =100, 2\nCLAIM =100\nDAT\nDAT\nDAT');
    run(game, 2);
    const claim = eventsOf(game, 'claim')[0];
    expect(claim).toMatchObject({ species: 1, origin: 100, individual: 0 });
    expect(game.arena.owner[100]).toBe(claim.child + 1);
    expect(game.arena.ownerSpecies[104]).toBe(1);
    expect(game.arena.owner[105]).toBe(0);
    expect(game.current?.id).toBe(0);
    expect(game.species[0].stats).toMatchObject({ alive: 2, cells: 10, created: 2 });
  });

  it('refuses a block that is not inside the probed space', () => {
    const below = duel('PROBE =100, 1\nCLAIM =2\nDAT\nDAT\nDAT');
    run(below, 2);
    expect(below.species[0].stats.exterminated?.kind).toBe('claim-out-of-probed-space');
    const above = duel('PROBE =100, 1\nCLAIM =297\nDAT\nDAT\nDAT');
    run(above, 2);
    expect(above.species[0].stats.exterminated?.kind).toBe('claim-out-of-probed-space');
  });

  it('refuses space that is not free', () => {
    // Probing the enemy cell gives a space that includes the enemy; claiming over it is refused.
    const game = duel('PROBE =310, 1\nCLAIM =298\nDAT\nDAT\nDAT');
    run(game, 2);
    expect(game.species[0].stats.exterminated).toMatchObject({ kind: 'claim-not-free', address: 300 });
  });

  it('refuses a second claim over the same space', () => {
    const game = duel('PROBE =100, 1\nCLAIM =100\nCLAIM =102\nDAT\nDAT');
    run(game, 3);
    expect(game.species[0].stats.exterminated?.kind).toBe('claim-not-free');
  });

  it('can claim the space of an individual it has just killed', () => {
    const game = makeGame({
      programs: ['PROBE =310, 3\nKILL =310\nCLAIM =300\nDAT\nDAT\nDAT', filler(30)],
      placements: [A, E, { species: 2, origin: 350 }],
    });
    run(game, 3);
    expect(game.species[0].stats.exterminated).toBeNull();
    expect(eventsOf(game, 'claim')[0].origin).toBe(300);
    expect(game.arena.ownerSpecies[300]).toBe(1);
    // The new block still holds the dead one's code until it is written over.
    expect(wordAt(game, 310).op).toBe(OP.NOP);
  });

  it('lets the caller write into a block it has claimed, and nowhere else', () => {
    const ok = duel('PROBE =100, 3\nCLAIM =100\nMOV #5, =101\nDAT\nDAT\nDAT');
    run(ok, 3);
    expect(ok.species[0].stats.exterminated).toBeNull();
    expect(wordAt(ok, 101).b).toBe(5);
    const bad = duel('PROBE =100, 3\nCLAIM =100\nMOV #5, =106\nDAT\nDAT\nDAT');
    run(bad, 3);
    expect(bad.species[0].stats.exterminated?.kind).toBe('write-outside-own-cells');
  });

  it('a copy loop makes a copy of the program that can itself run', () => {
    const replicator = `
      .name Rep
      start: PROBE =200, res
             MOV #0, dst
             ADD res1, dst
             ADD #3, dst
             CLAIM @res1
      loop:  MOV @src, @dst
             ADD #1, src
             ADD #1, dst
             DJN loop, cnt
      halt:  JMP halt
      src:   DAT #0, start
      dst:   DAT
      cnt:   DAT #0, 16
      res:   DAT
      res1:  DAT
      res2:  DAT
    `;
    const game = duel(replicator, filler(30), { loopLimit: 5000 });
    run(game, 5 + 16 * 4);
    expect(game.species[0].stats.exterminated).toBeNull();
    const claim = eventsOf(game, 'claim')[0];
    expect(claim.origin).toBe(16);
    expect(game.individuals.get(claim.child)?.origin).toBe(16);
    // The code words of the child (offsets 0 to 9) match the parent exactly; the data cells moved on.
    for (let offset = 0; offset < 10; offset += 1) expect(wordAt(game, 16 + offset), `offset ${offset}`).toEqual(wordAt(game, offset));
    expect(game.species[0].stats).toMatchObject({ alive: 2, cells: 32 });
    // Give the child control and it probes again, at the entry point, with no memory of the parent run.
    const child = game.individuals.get(claim.child);
    if (!child) throw new Error('no child');
    game.current = child;
    game.pc = child.origin;
    child.lastProbe = null;
    run(game, 1);
    expect(game.species[0].stats.exterminated).toBeNull();
    expect(child.lastProbe).not.toBeNull();
  });
});

describe('control, extermination and the end of the game', () => {
  it('clears the probe record when an individual gains control', () => {
    const game = makeGame({
      programs: ['PROBE =100, 1\nDAT\nDAT\nDAT\nDAT', `.protect 0\n.entry 1\n${filler(30)}`],
      placements: [A, { species: 2, origin: 100 }],
    });
    const enemy = game.individuals.get(1);
    if (!enemy) throw new Error('missing');
    enemy.lastProbe = { loc: 1, bot: 0, top: 5 };
    run(game, 1);
    expect(game.current?.id).toBe(1);
    expect(enemy.lastProbe).toBeNull();
  });

  it('ends with no individuals when none are left', () => {
    const game = duel('NOP');
    for (const individual of [...game.individuals.values()]) {
      game.individuals.delete(individual.id);
    }
    game.species.forEach((runtime) => (runtime.stats.alive = 0));
    checkEnd(game);
    expect(game.result).toMatchObject({ reason: 'no-individuals', winner: 'draw' });
  });

  it('stops after the end and does not run the dead species again', () => {
    const game = duel('PROBE =310, 1\nKILL =310\nDAT\nDAT\nDAT');
    run(game, 2);
    expect(step(game, 5).executed).toBe(0);
    expect(game.current).toBeNull();
  });

  it('has a plain sentence for every kind of violation', () => {
    const kinds = [
      'address-out-of-arena',
      'write-outside-own-cells',
      'executed-data',
      'pc-outside-block',
      'kill-without-probe',
      'claim-without-probe',
      'claim-not-free',
      'claim-out-of-probed-space',
      'wild-loop',
      'bad-operand',
      'bad-result-cells',
    ] as const;
    for (const kind of kinds) {
      const text = violationText({ kind, individual: 0, species: 1, pc: 0, op: null, address: 12, detail: '' });
      expect(text.length).toBeGreaterThan(10);
    }
    expect(violationText({ kind: 'executed-data', individual: 0, species: 1, pc: 0, op: 'DAT', address: 12, detail: '' })).toContain('cell 12');
  });
});
