import { describe, it } from 'vitest';
import { DIRECTIONS, MAX_BELT_LENGTH, MIN_BELT_LENGTH, countTiles, getSticker, stepCell, stepSimulation, torusDistance } from '../../core';
import type { BeltEntry, Direction, StickerType } from '../../core';
import { buildLessonState } from '../../store/lessonMatch';
import type { LessonMatch } from '../../store/lessonMatch';
import { seededRandom } from '../../daily/generator/seeded';
import { ENEMY, LEVELS } from '../levels';
import type { CampaignLevel, StarGoal } from '../types';
import { beltOptions } from './search';
import { winsByOrder } from './reorder';
import { wrapBonks } from './wrap';

/**
 * Level migration report (peek-from-head spec, design D5). Not part of the normal suite: it runs only when MIGRATE=1.
 * For each level it tries every start cell and facing of the ENEMY (the player's start stays as designed, so the
 * "start cells vary" rule keeps holding), scores each by how often a random belt wins, wins by knockout and loses to
 * the enemy, then finds for the best ones a solution and a start belt that satisfy the level's flags. Everything is
 * played by the real engine. Each level prints one line `@@LEVEL <json>` that `scripts/apply-migration.mjs` reads.
 *
 *   $env:MIGRATE='1'; $env:MIGRATE_LEVELS='C1-1,C1-2'; npx vitest --run src/campaign/lab/migrate.report.test.ts
 */
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const enabled = nodeEnv?.MIGRATE === '1';
const only = (nodeEnv?.MIGRATE_LEVELS ?? '').split(',').map((s) => s.trim()).filter((s) => s !== '');
const run = enabled ? describe : describe.skip;

type Facing = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';
const FACINGS: readonly Facing[] = ['UP', 'RIGHT', 'DOWN', 'LEFT'];
const MAX_STEPS = 6000;

/** How a match ended, from the player's side. */
interface Outcome {
  readonly result: 'WIN' | 'LOSS' | 'DRAW';
  readonly knockout: boolean;
  readonly rounds: number;
}

function play(match: LessonMatch, belt: readonly BeltEntry[]): Outcome | 'rejected' {
  const built = buildLessonState(match, belt);
  if (!built.ok) return 'rejected';
  let state = built.value;
  for (let i = 0; i < MAX_STEPS && state.winner === null; i++) state = stepSimulation(state).nextState;
  const mine = countTiles(state, 'PLAYER');
  const theirs = countTiles(state, 'ENEMY');
  const result = state.winner === 'PLAYER' ? 'WIN' : state.winner === 'ENEMY' ? 'LOSS' : 'DRAW';
  return { result, knockout: mine === 0 || theirs === 0, rounds: state.roundNumber };
}

const e = (type: StickerType, direction: Direction = 'UP'): BeltEntry => ({ type, direction });
const key = (belt: readonly BeltEntry[]): string => belt.map((x) => `${x.type}:${x.direction}`).join(',');

/** The share of play per chapter: how forgiving a random belt should find the level. */
const TARGET_WIN: Readonly<Record<number, number>> = { 1: 0.35, 2: 0.25, 3: 0.2, 4: 0.17, 5: 0.07 };

interface Screen {
  readonly enemyHead: number;
  readonly enemyFacing: Facing;
  readonly win: number;
  readonly koWin: number;
  readonly loss: number;
  readonly score: number;
}

const fillerBelt = (type: StickerType, length: number): BeltEntry[] =>
  Array.from({ length }, () => ({ type, direction: getSticker(type).direction }));

/** True when the player can build every belt of 2 to 6 stickers without starting on top of the enemy. */
const startsCleanly = (match: LessonMatch, first: StickerType): boolean => {
  for (let length = MIN_BELT_LENGTH; length <= MAX_BELT_LENGTH; length++) {
    if (!buildLessonState(match, fillerBelt(first, length)).ok) return false;
  }
  return true;
};

function sampleBelts(options: readonly BeltEntry[], count: number, seed: number): BeltEntry[][] {
  const random = seededRandom(seed);
  const belts: BeltEntry[][] = [];
  for (let i = 0; i < count; i++) {
    const length = 2 + (i % 3);
    belts.push(Array.from({ length }, () => options[Math.floor(random() * options.length)] as BeltEntry));
  }
  return belts;
}

function screenVariants(level: CampaignLevel, samples: number): Screen[] {
  const options = beltOptions(level.allowed);
  const belts = sampleBelts(options, samples, 7000 + level.number);
  const first = level.allowed[0] as StickerType;
  const target = TARGET_WIN[level.chapter] ?? 0.2;
  const hostile = level.match.enemyBelt.some((x) => x.type === 'BONK_HAMMER');
  const out: Screen[] = [];
  for (let enemyHead = 0; enemyHead < 64; enemyHead++) {
    for (const enemyFacing of FACINGS) {
      const match: LessonMatch = { ...level.match, enemyHead, enemyFacing, playerPatience: 8 };
      if (!startsCleanly(match, first)) continue;
      const placed = buildLessonState(match, fillerBelt(first, 3));
      if (!placed.ok) continue;
      const enemyCells = placed.value.critters['E-0']?.bodyCells ?? [];
      const playerHead = level.match.playerHead ?? 8;
      const gap = Math.min(...enemyCells.map((c) => torusDistance(playerHead, c)));
      // Directions in which a Frog Peek (2 tiles) from the player's start already finds the enemy.
      const frogHits = DIRECTIONS.filter((d) => enemyCells.includes(stepCell(playerHead, d, 2))).length;
      if (level.reorder === true) {
        // The default order must always lose and some other order must win (D82): check it here, not after scoring.
        const [asDefault, ...others] = winsByOrder(match, ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG']);
        if ((asDefault?.wins ?? 1) !== 0 || !others.some((o) => o.wins > 0)) continue;
      }
      let win = 0;
      let koWin = 0;
      let loss = 0;
      for (const belt of belts) {
        const o = play(match, belt);
        if (o === 'rejected') continue;
        if (o.result === 'WIN') {
          win++;
          if (o.knockout) koWin++;
        } else if (o.result === 'LOSS') loss++;
      }
      const winRate = win / belts.length;
      const koRate = koWin / belts.length;
      const lossRate = loss / belts.length;
      // Closeness to the chapter's target, with penalties for a level with no knockout wins (3 stars would be
      // impossible) and for a hostile enemy that never beats anyone (the level would have no tension).
      let score = Math.abs(winRate - target);
      if (koRate < 0.015) score += 0.5;
      if (hostile && lossRate < 0.03) score += 0.15;
      if (gap < 2) score += 0.2; // never start side by side
      if (level.teaches === 'direction' && level.chapter === 1 && frogHits !== 1) score += 0.3; // one clear way to look
      out.push({ enemyHead, enemyFacing, win: winRate, koWin: koRate, loss: lossRate, score });
    }
  }
  return out.sort((a, b) => a.score - b.score);
}

interface Played {
  readonly belt: BeltEntry[];
  readonly outcome: Outcome;
}

/** Every belt of the given lengths over the options, played (length 4 only when asked: 160k matches). */
function exhaustive(match: LessonMatch, options: readonly BeltEntry[], lengths: readonly number[]): Played[] {
  const wins: Played[] = [];
  const build = (prefix: BeltEntry[], length: number): void => {
    if (prefix.length === length) {
      const o = play(match, prefix);
      if (o !== 'rejected' && o.result === 'WIN') wins.push({ belt: [...prefix], outcome: o });
      return;
    }
    for (const option of options) {
      prefix.push(option);
      build(prefix, length);
      prefix.pop();
    }
  };
  for (const length of lengths) build([], length);
  return wins;
}

const median = <T,>(items: readonly T[]): T | undefined => items[Math.floor((items.length - 1) / 2)];

/** Levels whose blurb names a direction the solution's first Peek must use. */
const PEEK_DIRECTION: Readonly<Record<string, Direction>> = { 'C1-6': 'UP' };

interface Proposal {
  readonly id: string;
  readonly match: LessonMatch;
  readonly startBelt: BeltEntry[];
  readonly solution: BeltEntry[];
  readonly par: { rounds: number; beltLength: number; reason: 'KNOCKOUT' | 'TIME_LIMIT' };
  readonly starGoal: StarGoal | null;
  readonly stats: { win: number; koWin: number; loss: number; solutions: number };
  readonly notes: string[];
}

function propose(level: CampaignLevel, screen: Screen): Proposal | { reason: string } {
  const match: LessonMatch = { ...level.match, enemyHead: screen.enemyHead, enemyFacing: screen.enemyFacing, playerPatience: 8 };
  if (level.wrap === true) {
    // The enemy has to bonk across an edge against a plain belt that loses: much cheaper than the search below.
    const plain = [[...level.startBelt], [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')], [e('PEEK_HOP', 'UP'), e('BONK_HAMMER')], [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')], [e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER')]];
    const usable = plain.some((belt) => {
      if (!belt.every((x) => level.allowed.includes(x.type))) return false;
      const o = play(match, belt);
      return o !== 'rejected' && o.result !== 'WIN' && wrapBonks(match, belt).some((w) => w.by === 'ENEMY' && w.flatDistance > 3);
    });
    if (!usable) return { reason: 'the enemy does not bonk across an edge' };
  }
  const options = beltOptions(level.allowed);
  const limited = level.chapter === 5;
  const wins = exhaustive(match, options, limited ? [2, 3, 4] : [2, 3]);
  const mustUse = level.practices;
  const dir = PEEK_DIRECTION[level.id];

  const usable = (p: Played): boolean => {
    if (p.outcome.rounds < 1 || p.outcome.rounds > match.maxRounds) return false;
    if (mustUse !== undefined && !p.belt.some((x) => x.type === mustUse)) return false;
    if (dir !== undefined && !p.belt.some((x) => x.type === 'PEEK_HOP' && x.direction === dir)) return false;
    return true;
  };
  const length3 = (p: Played): boolean => p.belt.length === 3;
  const knock = wins.filter((p) => p.outcome.knockout && usable(p));
  const ideal = knock.filter(length3);
  // A natural answer looks before it bonks (a Bonk with nothing spotted only fizzles): the first Peek comes before the first Bonk.
  const isPeek = (x: BeltEntry): boolean => x.type === 'PEEK_HOP' || x.type === 'PEEK_FAR' || x.type === 'PEEK_SPIN';
  const natural = (p: Played): boolean => {
    const peek = p.belt.findIndex(isPeek);
    const bonk = p.belt.findIndex((x) => x.type === 'BONK_HAMMER');
    return peek >= 0 && bonk > peek;
  };
  const base = ideal.length > 0 ? ideal : knock;
  const preferred = base.filter(natural);
  const pool = (preferred.length > 0 ? preferred : base).sort((a, b) => a.outcome.rounds - b.outcome.rounds || key(a.belt).localeCompare(key(b.belt)));
  if (pool.length === 0) return { reason: `no knockout solution (wins ${wins.length})` };
  const solution = median(pool) as Played;
  const par = { rounds: solution.outcome.rounds, beltLength: solution.belt.length, reason: 'KNOCKOUT' as const };
  const goalSticker = level.starGoal?.sticker;
  const starGoal: StarGoal | null =
    goalSticker === undefined ? null : { sticker: goalSticker, withinRounds: Math.min(match.maxRounds, par.rounds + Math.max(2, Math.ceil(par.rounds * 0.2))) };

  const notes: string[] = [];
  // The start belt: the level's own if it still loses (or wins, for a gift); else the first of a few plain belts that does.
  const wantWin = level.gift === true;
  const candidates: BeltEntry[][] = [
    [...level.startBelt],
    [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')],
    [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')],
    [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    [e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')],
    [e('PEEK_HOP', 'UP'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')],
    [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER'), e('CLONE_EGG', 'DOWN')],
    [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('CLONE_EGG', 'DOWN')],
  ];
  const usableStart = candidates.filter((b) => b.every((x) => level.allowed.includes(x.type)) && key(b) !== key(solution.belt));
  const startBelt = wantWin
    ? wins.map((w) => w.belt).find((b) => key(b) !== key(solution.belt) && b.length === 3 && b.every((x) => level.allowed.includes(x.type)))
    : usableStart.find((b) => {
        const o = play(match, b);
        return o !== 'rejected' && o.result !== 'WIN';
      });
  let chosenStart = startBelt;
  if (chosenStart === undefined && !wantWin) {
    // None of the plain belts fits the allowed stickers: take the first short belt of the level's own stickers that loses.
    outer: for (const length of [2, 3]) {
      const walk = (prefix: BeltEntry[]): BeltEntry[] | undefined => {
        if (prefix.length === length) {
          if (key(prefix) === key(solution.belt)) return undefined;
          const o = play(match, prefix);
          return o !== 'rejected' && o.result !== 'WIN' ? [...prefix] : undefined;
        }
        for (const option of options) {
          const found = walk([...prefix, option]);
          if (found !== undefined) return found;
        }
        return undefined;
      };
      chosenStart = walk([]);
      if (chosenStart !== undefined) break outer;
    }
  }
  if (chosenStart === undefined) return { reason: wantWin ? 'no gift start belt' : 'no losing start belt' };

  if (level.reorder === true) {
    const defaultOrder: StickerType[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'];
    const [asDefault, ...others] = winsByOrder(match, defaultOrder);
    if ((asDefault?.wins ?? 1) !== 0) return { reason: `default order wins ${asDefault?.wins}` };
    if (!others.some((o) => o.wins > 0)) return { reason: 'no other order wins' };
    if (solution.belt.map((x) => x.type).join() === defaultOrder.join()) return { reason: 'solution has the default order' };
  }
  if (level.wrap === true) {
    const wraps = wrapBonks(match, chosenStart).filter((w) => w.by === 'ENEMY' && w.flatDistance > 3);
    if (wraps.length === 0) return { reason: 'the enemy does not bonk across an edge' };
  }

  const loseCount = wins.length;
  return {
    id: level.id,
    match,
    startBelt: chosenStart,
    solution: solution.belt,
    par,
    starGoal,
    stats: { win: screen.win, koWin: screen.koWin, loss: screen.loss, solutions: loseCount },
    notes,
  };
}

/**
 * MIGRATE_ENEMY=<key of ENEMY>: for the levels asked for, swap in that enemy belt and try every player facing too. Used
 * for the re-order level, whose enemy has to be able to beat the default order (a toothless enemy never does).
 */
const swapEnemy = nodeEnv?.MIGRATE_ENEMY;
const facingLoop = swapEnemy === undefined ? [null] : FACINGS;

run('level migration', () => {
  const levels = LEVELS.filter((l) => only.length === 0 || only.includes(l.id));
  for (const base of levels) {
    for (const playerFacing of facingLoop) {
    const swapped = swapEnemy === undefined ? base : { ...base, match: { ...base.match, enemyBelt: ENEMY[swapEnemy as keyof typeof ENEMY] as readonly BeltEntry[], playerFacing: playerFacing ?? base.match.playerFacing } };
    const level: CampaignLevel = swapped;
    it(
      `${level.id} ${level.name}`,
      () => {
        const screens = screenVariants(level, 150);
        const tried: string[] = [];
        let done = false;
        for (const screen of screens.slice(0, level.wrap === true ? 256 : 12)) {
          const proposal = propose(level, screen);
          if ('reason' in proposal) {
            tried.push(`${screen.enemyHead}/${screen.enemyFacing}: ${proposal.reason}`);
            continue;
          }
          console.log(`@@LEVEL ${JSON.stringify({ ...proposal, enemyKey: swapEnemy ?? null })}`);
          done = true;
          break;
        }
        if (!done) console.log(`@@FAILED ${level.id} ${JSON.stringify({ tried, best: screens.slice(0, 3) })}`);
      },
      1_800_000,
    );
    }
  }
});
