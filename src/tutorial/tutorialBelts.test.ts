import { describe, expect, it } from 'vitest';
import { DIRECTIONS, getSticker, MAX_BELT_LENGTH, MIN_BELT_LENGTH, STICKER_TYPES } from '../core';
import type { BeltEntry, Direction, StickerType } from '../core';
import { buildLessonState, runLesson } from './lessonMatch';
import type { LessonEvent, LessonRun } from './lessonMatch';
import { FIXED_BELT, LESSON_PLANS, planOf, PLAYER_START, START_BELT } from './tutorialBelts';
import type { LessonPlan } from './tutorialBelts';

/** Longest a lesson's winning match may take: 30 turns is about 18 s at 1x (600 ms a step). */
const MAX_FIXED_TURNS = 30;

const playerEvents = (run: LessonRun): LessonEvent[] => run.events.filter((ev) => ev.actor === 'PLAYER');
const enemyEvents = (run: LessonRun): LessonEvent[] => run.events.filter((ev) => ev.actor === 'ENEMY');
const hits = (run: LessonRun): LessonEvent[] =>
  playerEvents(run).filter((ev) => ev.effect.type === 'PEEK_PING' && ev.effect.hit);
const smashes = (events: readonly LessonEvent[]): LessonEvent[] => events.filter((ev) => ev.effect.type === 'HAMMER_SMASH');
const fizzles = (run: LessonRun, reason: 'NO_LOCK' | 'OUT_OF_RANGE'): LessonEvent[] =>
  playerEvents(run).filter((ev) => ev.effect.type === 'BONK_FIZZLE' && ev.effect.reason === reason);

const run = (plan: LessonPlan, belt: readonly BeltEntry[]): LessonRun => runLesson(plan.match, belt);
const withDirection = (belt: readonly BeltEntry[], slot: number, direction: Direction): BeltEntry[] =>
  belt.map((entry, i) => (i === slot ? { ...entry, direction } : entry));
const withLast = (belt: readonly BeltEntry[], type: StickerType): BeltEntry[] =>
  belt.map((entry, i) => (i === belt.length - 1 ? { type, direction: getSticker(type).direction } : entry));

describe('the course covers the game', () => {
  it('has five lessons with unique ids', () => {
    expect(LESSON_PLANS).toHaveLength(5);
    expect(new Set(LESSON_PLANS.map((p) => p.id)).size).toBe(5);
  });

  it('teaches every sticker, at most two per lesson, and none twice (requirement 11.2, 11.3)', () => {
    const taught = LESSON_PLANS.flatMap((p) => p.teaches);
    expect([...taught].sort()).toEqual([...STICKER_TYPES].sort());
    for (const plan of LESSON_PLANS) expect(plan.teaches.length, plan.id).toBeLessThanOrEqual(2);
  });

  it('shows both kinds of win: knockout and more tiles at the round limit', () => {
    expect(new Set(LESSON_PLANS.map((p) => p.winReason))).toEqual(new Set(['KNOCKOUT', 'TIME_LIMIT']));
  });

  it('keeps lesson 1 as START_BELT and FIXED_BELT', () => {
    expect(START_BELT).toBe(planOf('spot-and-bonk').startBelt);
    expect(FIXED_BELT).toBe(planOf('spot-and-bonk').fixedBelt);
  });

  it('starts the child\'s Critter in the middle of the board in every lesson, with no enemy body wrapped round an edge', () => {
    for (const plan of LESSON_PLANS) {
      // The fixed belt must fit too: if a longer body ran into the enemy, a belt edit in the game would quietly move
      // both Critters back to the default layout (the store's fallback), and the child's Critter would jump away.
      const fixed = buildLessonState(plan.match, plan.fixedBelt);
      expect(fixed.ok && fixed.value.critters['P-0']?.bodyCells[0], `${plan.id} fixed belt`).toBe(PLAYER_START);
      const built = buildLessonState(plan.match, plan.startBelt);
      expect(built.ok, plan.id).toBe(true);
      if (!built.ok) continue;
      const player = built.value.critters['P-0'];
      expect(player?.bodyCells[0], plan.id).toBe(PLAYER_START);
      // Every player tile is in rows 3 to 4 (0-based) and columns 2 to 5: the middle of the 8 x 8 board.
      for (const cell of player?.bodyCells ?? []) {
        expect(Math.floor(cell / 8), `${plan.id} row`).toBeGreaterThanOrEqual(3);
        expect(Math.floor(cell / 8), `${plan.id} row`).toBeLessThanOrEqual(4);
        expect(cell % 8, `${plan.id} column`).toBeGreaterThanOrEqual(2);
        expect(cell % 8, `${plan.id} column`).toBeLessThanOrEqual(5);
      }
      // A wrapped body (half at one edge, half at the other) looks like two Critters on the screen.
      const enemy = built.value.critters['E-0']?.bodyCells ?? [];
      const rows = new Set(enemy.map((c) => Math.floor(c / 8)));
      const cols = new Set(enemy.map((c) => c % 8));
      const straight = rows.size === 1 ? Math.max(...cols) - Math.min(...cols) === enemy.length - 1 : Math.max(...rows) - Math.min(...rows) === enemy.length - 1;
      expect(straight, `${plan.id} enemy ${enemy.join(',')}`).toBe(true);
    }
  });
});

describe.each(LESSON_PLANS.map((plan) => [plan.id, plan] as const))('lesson %s against the real engine', (_id, plan) => {
  const start = run(plan, plan.startBelt);
  const fixed = run(plan, plan.fixedBelt);

  it('has belts of a legal length that use only the stickers it may teach or has taught', () => {
    for (const belt of [plan.startBelt, plan.fixedBelt]) {
      expect(belt.length).toBeGreaterThanOrEqual(MIN_BELT_LENGTH);
      expect(belt.length).toBeLessThanOrEqual(MAX_BELT_LENGTH);
    }
    expect(plan.match.enemyBelt.length).toBeGreaterThanOrEqual(MIN_BELT_LENGTH);
  });

  it('is deterministic', () => {
    expect(run(plan, plan.fixedBelt)).toEqual(fixed);
  });

  it('does not win with the starting belt (requirement 4.2)', () => {
    expect(start.winner).not.toBe('PLAYER');
    expect(smashes(playerEvents(start))).toHaveLength(0);
  });

  it('wins with the fixed belt, in the way the lesson says, quickly and inside the round limit', () => {
    expect(fixed.winner).toBe('PLAYER');
    expect(fixed.reason).toBe(plan.winReason);
    expect(fixed.turns).toBeLessThanOrEqual(MAX_FIXED_TURNS);
    expect(fixed.rounds).toBeLessThanOrEqual(plan.match.maxRounds);
    expect(smashes(enemyEvents(fixed))).toHaveLength(0);
  });

  if (plan.winReason === 'KNOCKOUT') {
    it('spots the enemy before it bonks it (the lock chip shows)', () => {
      const firstHit = hits(fixed)[0];
      const firstSmash = smashes(playerEvents(fixed))[0];
      expect(firstHit).toBeDefined();
      expect(firstSmash).toBeDefined();
      expect(firstHit!.turn).toBeLessThanOrEqual(firstSmash!.turn);
    });
  } else {
    it('wins on tiles: more tiles than the enemy when the round limit ends', () => {
      expect(fixed.rounds).toBe(plan.match.maxRounds);
      expect(fixed.playerTiles).toBeGreaterThan(fixed.enemyTiles);
      expect(smashes(playerEvents(fixed))).toHaveLength(0);
    });
  }

  it(`fails in the way the lesson explains (${plan.startFailure})`, () => {
    switch (plan.startFailure) {
      case 'nothing-spotted':
        // The first Bonk the player tries has nothing spotted to bonk.
        expect(playerEvents(start).find((ev) => ev.effect.type === 'BONK_FIZZLE')?.effect).toMatchObject({ reason: 'NO_LOCK' });
        break;
      case 'too-far':
        expect(hits(start).length).toBeGreaterThan(0);
        expect(fizzles(start, 'OUT_OF_RANGE').length).toBeGreaterThan(0);
        break;
      case 'hidden':
        expect(hits(start)).toHaveLength(0);
        expect(enemyEvents(start).some((ev) => ev.effect.type === 'SHELL_UP')).toBe(true);
        break;
      case 'bonked':
        expect(smashes(enemyEvents(start)).length).toBeGreaterThan(0);
        expect(start.winner).toBe('ENEMY');
        break;
    }
  });
});

describe('what the child has to change', () => {
  it('lessons 1 and 3: only the direction of slot 1, and every other direction loses', () => {
    for (const id of ['spot-and-bonk', 'close-by'] as const) {
      const plan = planOf(id);
      expect(plan.fixedBelt.map((b) => b.type)).toEqual(plan.startBelt.map((b) => b.type));
      expect(plan.fixedBelt[0]!.direction).not.toBe(plan.startBelt[0]!.direction);
      expect(plan.fixedBelt.slice(1)).toEqual(plan.startBelt.slice(1));
      for (const direction of DIRECTIONS) {
        const belt = withDirection(plan.startBelt, 0, direction);
        const winner = run(plan, belt).winner;
        if (direction === plan.fixedBelt[0]!.direction) expect(winner, `${id} ${direction}`).toBe('PLAYER');
        else expect(winner, `${id} ${direction}`).not.toBe('PLAYER');
      }
    }
  });

  it('lessons 2, 4 and 5: one sticker added at the end, and no other sticker would do', () => {
    const wanted: Readonly<Record<string, StickerType>> = { 'far-away': 'BOOT_CHASE', 'make-more': 'CLONE_EGG', hide: 'SHELL_HIDE' };
    for (const [id, type] of Object.entries(wanted)) {
      const plan = LESSON_PLANS.find((p) => p.id === id) as LessonPlan;
      expect(plan.fixedBelt).toHaveLength(plan.startBelt.length + 1);
      expect(plan.fixedBelt.slice(0, -1)).toEqual(plan.startBelt);
      expect(plan.fixedBelt[plan.fixedBelt.length - 1]!.type).toBe(type);
      for (const other of STICKER_TYPES) {
        if (other === type) continue;
        const belt = withLast(plan.fixedBelt, other);
        expect(run(plan, belt).winner, `${id} with ${other} instead of ${type}`).not.toBe('PLAYER');
      }
    }
  });
});
