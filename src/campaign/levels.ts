import type { BeltEntry, Direction, StickerType } from '../core';
import type { Chapter, CampaignLevel } from './types';

/**
 * The campaign's levels, as data (campaign requirement 1). Every level is proved against the real engine by
 * `levels.test.ts`: the solution wins within the round limit, the start belt does not win (except the first level, a
 * gift), `par` is what the solution makes, the re-order level loses with the default order, and the edge level's enemy
 * bonks across a board edge. Win rates per level are in `docs/campaign-balance.md` (`npm run level-lab -- C2-1`).
 *
 * Design rules (decisions D81 to D88): new stickers come slowly and are a reward, never a requirement (every level can
 * be won without the newest sticker, and the level right after an unlock is about as easy or easier with it); the start
 * belt never already wins; one level needs the default order changed; one level shows a bonk across the board edge;
 * start cells vary (middle, edges, corners); after all eight stickers are unlocked, chapter 5 limits the stickers per
 * level. The levels do not reuse the four presets (D88).
 *
 * Names and blurbs are PLACEHOLDERS for the owner to rewrite (D83); they are theme-neutral (D14). Sticker names in code
 * are the core names (`PEEK_HOP` is shown as "Peek", `PEEK_FAR` as "Far Peek", D72).
 */

const e = (type: StickerType, direction: Direction = 'UP'): BeltEntry => ({ type, direction });

/** The stickers every player has from the start (chapter 1). */
export const STARTER_STICKERS: readonly StickerType[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'];

/** The enemies, as belts. The names are for this file only. */
export const ENEMY = {
  /** Peeks, hides and makes babies; never bonks. */
  sleepy: [e('PEEK_HOP', 'RIGHT'), e('SHELL_HIDE'), e('CLONE_EGG', 'RIGHT')],
  /** Two Peeks, an egg and a bonk. */
  crowd: [e('PEEK_HOP', 'RIGHT'), e('PEEK_HOP', 'UP'), e('CLONE_EGG', 'RIGHT'), e('BONK_HAMMER')],
  /** Far Peek, Chase Hop, Bonk: walks up to what it sees. */
  bonker: [e('PEEK_FAR', 'RIGHT'), e('BOOT_CHASE'), e('BONK_HAMMER')],
  /** The bonker plus an egg. */
  snoop: [e('PEEK_FAR', 'RIGHT'), e('BOOT_CHASE'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')],
  /** Only Dizzy Peeks: never moves, never bonks. */
  spinner: [e('PEEK_SPIN'), e('PEEK_SPIN'), e('PEEK_SPIN')],
  /** Peek down, Chase Hop, Bonk. */
  hunter: [e('PEEK_HOP', 'DOWN'), e('BOOT_CHASE'), e('BONK_HAMMER')],
  /** Two eggs first, then Peek and Bonk. */
  eggs: [e('CLONE_EGG', 'RIGHT'), e('CLONE_EGG', 'DOWN'), e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')],
  /** Six stickers: sees far, chases, bonks, grows, hides, peeks. */
  big: [e('PEEK_FAR', 'RIGHT'), e('BOOT_CHASE'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT'), e('SHELL_HIDE'), e('PEEK_HOP', 'DOWN')],
  /** Rockets about, then looks far and bonks. */
  sprinter: [e('BOOT_SLIDE', 'RIGHT'), e('BOOT_SLIDE', 'DOWN'), e('PEEK_FAR', 'LEFT'), e('BONK_HAMMER')],
  /** Hides, checks next to it, bonks, grows. */
  shellbonk: [e('SHELL_HIDE'), e('PEEK_SPIN'), e('BONK_HAMMER'), e('CLONE_EGG', 'DOWN')],
  /** Peek left and two Chase Hops before the bonk. */
  chaser: [e('PEEK_HOP', 'LEFT'), e('BOOT_CHASE'), e('BOOT_CHASE'), e('BONK_HAMMER')],
} as const satisfies Record<string, readonly BeltEntry[]>;

const SH = 'SHELL_HIDE';
const SL = 'BOOT_SLIDE';
const FA = 'PEEK_FAR';
const SP = 'PEEK_SPIN';
const CH = 'BOOT_CHASE';
/** What is unlocked by the start of each chapter (one new sticker every few levels, D81). */
const CH1: readonly StickerType[] = STARTER_STICKERS;
const CH2: readonly StickerType[] = [...CH1, SH];
const CH2B: readonly StickerType[] = [...CH2, SL];
const CH3: readonly StickerType[] = [...CH2B, FA];
const CH3B: readonly StickerType[] = [...CH3, SP];
const ALL: readonly StickerType[] = [...CH3B, CH];

export const CHAPTERS: readonly Chapter[] = [
  { number: 1, name: 'First steps' },
  { number: 2, name: 'Hide and hop' },
  { number: 3, name: 'Look far' },
  { number: 4, name: 'All together' },
  { number: 5, name: 'Tricky toolbox' },
];

/** The default belt (Peek right, Bonk, Clone Egg right), the start belt of many levels. */
const DEFAULT: readonly BeltEntry[] = [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')];
const PEEK_BONK: readonly BeltEntry[] = [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')];

export const LEVELS: readonly CampaignLevel[] = [
  // Chapter 1: Peek, Bonk and Clone Egg only. The player starts in the middle, an edge or a corner.
  {
    id: 'C1-1', chapter: 1, number: 1, name: 'Sleepy start', blurb: 'A sleepy one. Find it and bonk it!', hint: 'Which way should your Peek look to find it?', teaches: 'direction',
    match: { enemyBelt: ENEMY.sleepy, enemyHead: 24, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 34, playerPatience: 8, maxRounds: 20 },
    allowed: CH1, unlocks: [], gift: true,
    startBelt: [e('PEEK_HOP', 'UP'), e('PEEK_HOP', 'RIGHT'), e('CLONE_EGG', 'RIGHT')],
    solution: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('PEEK_HOP', 'DOWN')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C1-2', chapter: 1, number: 2, name: 'Little bonker', blurb: 'This one bonks back. Be quick!', hint: 'It bonks back. Can you bonk it first?', teaches: 'BONK_HAMMER',
    match: { enemyBelt: ENEMY.bonker, enemyHead: 24, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 26, playerPatience: 8, maxRounds: 30 },
    allowed: CH1, unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('PEEK_HOP', 'UP')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C1-3', chapter: 1, number: 3, name: 'Copy crowd', blurb: 'They make more of themselves. Can you?', hint: 'They make more. What could you make?', teaches: 'CLONE_EGG',
    match: { enemyBelt: ENEMY.crowd, enemyHead: 6, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'DOWN', playerHead: 43, playerPatience: 8, maxRounds: 24 },
    allowed: CH1, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('CLONE_EGG', 'DOWN'), e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER')],
    par: { rounds: 5, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C1-4', chapter: 1, number: 4, name: 'Corner snoop', blurb: 'You start in a corner. Where is it?', hint: 'From the corner, where is it hiding?', teaches: 'speed',
    match: { enemyBelt: ENEMY.snoop, enemyHead: 27, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 0, playerPatience: 8, maxRounds: 24 },
    allowed: CH1, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('PEEK_HOP', 'UP'), e('CLONE_EGG', 'DOWN'), e('BONK_HAMMER')],
    par: { rounds: 15, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C1-5', chapter: 1, number: 5, name: 'Look around', blurb: 'Which way should your Peek look?', hint: 'Try your Peek in a new direction.', teaches: 'direction',
    match: { enemyBelt: ENEMY.spinner, enemyHead: 5, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 37, playerPatience: 8, maxRounds: 20 },
    allowed: CH1, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('CLONE_EGG', 'LEFT'), e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C1-6', chapter: 1, number: 6, name: 'Look up', blurb: 'Something is hiding up there.', hint: 'Have you looked up yet?', teaches: 'direction',
    match: { enemyBelt: ENEMY.sleepy, enemyHead: 16, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 26, playerPatience: 8, maxRounds: 20 },
    allowed: CH1, unlocks: [SH], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_HOP', 'RIGHT'), e('PEEK_HOP', 'UP'), e('BONK_HAMMER')],
    par: { rounds: 3, beltLength: 3, reason: 'KNOCKOUT' },
  },
  // Chapter 2: Hidey Shell, then Rocket Hop; the re-order level and the edge level.
  {
    id: 'C2-1', chapter: 2, number: 7, name: 'Hide away', blurb: 'It hunts you. A shell might help.', hint: 'Something on your belt could keep you safe.', teaches: SH, practices: SH,
    match: { enemyBelt: ENEMY.snoop, enemyHead: 24, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 26, playerPatience: 8, maxRounds: 20 },
    allowed: CH2, unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('SHELL_HIDE'), e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER')],
    par: { rounds: 1, beltLength: 3, reason: 'KNOCKOUT' },
    starGoal: { sticker: SH, withinRounds: 3 },
  },
  {
    id: 'C2-2', chapter: 2, number: 8, name: 'Corner crowd', blurb: 'Back in the corner, and they are many.', hint: 'Try changing where your Peek looks.', teaches: SH,
    match: { enemyBelt: ENEMY.crowd, enemyHead: 15, enemyFacing: 'RIGHT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 0, playerPatience: 8, maxRounds: 30 },
    allowed: CH2, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('CLONE_EGG', 'DOWN')],
    par: { rounds: 10, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C2-3', chapter: 2, number: 9, name: 'Mix it up', blurb: 'Your usual plan is too slow here.', hint: 'What if your Peek went last?', teaches: 'order', reorder: true,
    match: { enemyBelt: ENEMY.bonker, enemyHead: 39, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'UP', playerHead: 27, playerPatience: 8, maxRounds: 20 },
    allowed: CH2, unlocks: [SL], startBelt: DEFAULT,
    solution: [e('CLONE_EGG', 'UP'), e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')],
    par: { rounds: 6, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C2-4', chapter: 2, number: 10, name: 'Rocket ride', blurb: 'Zoom somewhere new before you look.', hint: 'Moving first can change what you see.', teaches: SL, practices: SL,
    match: { enemyBelt: ENEMY.crowd, enemyHead: 30, enemyFacing: 'DOWN', enemyPatience: 8, playerFacing: 'UP', playerHead: 20, playerPatience: 8, maxRounds: 20 },
    allowed: CH2B, unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_HOP', 'RIGHT'), e('BOOT_SLIDE', 'UP'), e('BONK_HAMMER')],
    par: { rounds: 1, beltLength: 3, reason: 'KNOCKOUT' },
    starGoal: { sticker: SL, withinRounds: 3 },
  },
  {
    id: 'C2-5', chapter: 2, number: 11, name: 'Shell bonker', blurb: 'It hides, then bonks what is next to it.', hint: 'It hides a lot. Be patient, or grow.', teaches: SL,
    match: { enemyBelt: ENEMY.shellbonk, enemyHead: 9, enemyFacing: 'RIGHT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 56, playerPatience: 8, maxRounds: 40 },
    allowed: CH2B, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('PEEK_HOP', 'DOWN'), e('PEEK_HOP', 'UP'), e('BONK_HAMMER')],
    par: { rounds: 3, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C2-6', chapter: 2, number: 12, name: 'Over the edge', blurb: 'Watch the edges. The board goes round!', hint: 'Remember: the board goes round at the edges.', teaches: 'edge', wrap: true,
    match: { enemyBelt: ENEMY.snoop, enemyHead: 57, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 23, playerPatience: 8, maxRounds: 30 },
    allowed: CH2B, unlocks: [FA], startBelt: [e('PEEK_HOP', 'UP'), e('BONK_HAMMER')],
    solution: [e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER'), e('PEEK_HOP', 'DOWN')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  // Chapter 3: Far Peek, then Dizzy Peek.
  {
    id: 'C3-1', chapter: 3, number: 13, name: 'Far away', blurb: 'It rockets about. Can you see that far?', hint: 'Is it far away? Look farther.', teaches: FA, practices: FA,
    match: { enemyBelt: ENEMY.sprinter, enemyHead: 23, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 29, playerPatience: 8, maxRounds: 16 },
    allowed: CH3, unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_FAR', 'RIGHT'), e('BOOT_SLIDE', 'DOWN'), e('BONK_HAMMER')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
    starGoal: { sticker: FA, withinRounds: 4 },
  },
  {
    id: 'C3-2', chapter: 3, number: 14, name: 'Bottom corner', blurb: 'A crowd above you, a corner below.', hint: 'The corner is close to more than you think.', teaches: FA,
    match: { enemyBelt: ENEMY.crowd, enemyHead: 49, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 63, playerPatience: 8, maxRounds: 24 },
    allowed: CH3, unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('BOOT_SLIDE', 'UP'), e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER')],
    par: { rounds: 3, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C3-3', chapter: 3, number: 15, name: 'Snoop again', blurb: 'The snoop is back, right next door.', hint: 'It is right next door. Look close.', teaches: FA,
    match: { enemyBelt: ENEMY.snoop, enemyHead: 10, enemyFacing: 'RIGHT', enemyPatience: 8, playerFacing: 'DOWN', playerHead: 43, playerPatience: 8, maxRounds: 24 },
    allowed: CH3, unlocks: [SP], startBelt: PEEK_BONK,
    solution: [e('PEEK_FAR', 'UP'), e('BONK_HAMMER'), e('BOOT_SLIDE', 'DOWN')],
    par: { rounds: 10, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C3-4', chapter: 3, number: 16, name: 'Dizzy day', blurb: 'Dizzy Peeks look all around you.', hint: 'Dizzy Peeks see the tiles next to you.', teaches: SP, practices: SP,
    match: { enemyBelt: ENEMY.snoop, enemyHead: 23, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 29, playerPatience: 8, maxRounds: 30 },
    allowed: CH3B, unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_SPIN'), e('PEEK_SPIN'), e('BONK_HAMMER')],
    par: { rounds: 11, beltLength: 3, reason: 'KNOCKOUT' },
    starGoal: { sticker: SP, withinRounds: 14 },
  },
  {
    id: 'C3-5', chapter: 3, number: 17, name: 'The big one', blurb: 'Six stickers long, and it knows them all.', hint: 'Big ones are slow to turn. Be quick.', teaches: 'size',
    match: { enemyBelt: ENEMY.big, enemyHead: 53, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 29, playerPatience: 8, maxRounds: 40 },
    allowed: CH3B, unlocks: [CH], startBelt: DEFAULT,
    solution: [e('PEEK_FAR', 'DOWN'), e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER')],
    par: { rounds: 7, beltLength: 3, reason: 'KNOCKOUT' },
  },
  // Chapter 4: Chase Hop, then everything together.
  {
    id: 'C4-1', chapter: 4, number: 18, name: 'Chase it', blurb: 'The big one again. Go and get it!', hint: 'Spotted it? Go and get it!', teaches: CH, practices: CH,
    match: { enemyBelt: ENEMY.big, enemyHead: 52, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 34, playerPatience: 8, maxRounds: 30 },
    allowed: ALL, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('BOOT_CHASE'), e('PEEK_SPIN'), e('BONK_HAMMER')],
    par: { rounds: 12, beltLength: 3, reason: 'KNOCKOUT' },
    starGoal: { sticker: CH, withinRounds: 15 },
  },
  {
    id: 'C4-2', chapter: 4, number: 19, name: 'Hunter', blurb: 'It looks down and chases. Look first!', hint: 'It looks down. Where is safe?', teaches: null,
    match: { enemyBelt: ENEMY.hunter, enemyHead: 61, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 29, playerPatience: 8, maxRounds: 40 },
    allowed: ALL, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('CLONE_EGG', 'UP'), e('PEEK_HOP', 'LEFT'), e('BONK_HAMMER')],
    par: { rounds: 4, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C4-3', chapter: 4, number: 20, name: 'Top corner', blurb: 'It hides up in the corner.', hint: 'It hides in the corner. Get close first.', teaches: null,
    match: { enemyBelt: ENEMY.shellbonk, enemyHead: 59, enemyFacing: 'RIGHT', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 37, playerPatience: 8, maxRounds: 30 },
    allowed: ALL, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('CLONE_EGG', 'UP'), e('PEEK_FAR', 'UP'), e('BONK_HAMMER')],
    par: { rounds: 5, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C4-4', chapter: 4, number: 21, name: 'Snoop sprint', blurb: 'Far from home and far from the snoop.', hint: 'It is far. Grow or go closer.', teaches: 'speed',
    match: { enemyBelt: ENEMY.snoop, enemyHead: 15, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 63, playerPatience: 8, maxRounds: 40 },
    allowed: ALL, unlocks: [], startBelt: PEEK_BONK,
    solution: [e('PEEK_HOP', 'UP'), e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    par: { rounds: 1, beltLength: 3, reason: 'KNOCKOUT' },
  },
  // Chapter 5: every sticker is unlocked, but each level allows only some (D86).
  {
    id: 'C5-1', chapter: 5, number: 22, name: 'No eggs', blurb: 'No eggs today. Peek, bonk, hide and hop.', hint: 'No eggs, so bonk twice as smart.', teaches: 'limits',
    match: { enemyBelt: ENEMY.chaser, enemyHead: 32, enemyFacing: 'DOWN', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 26, playerPatience: 8, maxRounds: 40 },
    allowed: ['PEEK_HOP', 'BONK_HAMMER', SH, SL], unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('PEEK_HOP', 'UP')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C5-2', chapter: 5, number: 23, name: 'Far eggs', blurb: 'Only far looks, chases, bonks and eggs.', hint: 'Far looks and chases. Which comes first?', teaches: 'limits',
    match: { enemyBelt: ENEMY.eggs, enemyHead: 60, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 37, playerPatience: 8, maxRounds: 40 },
    allowed: [FA, 'BONK_HAMMER', CH, 'CLONE_EGG'], unlocks: [], startBelt: [e('PEEK_FAR', 'RIGHT'), e('BONK_HAMMER')],
    solution: [e('CLONE_EGG', 'LEFT'), e('PEEK_FAR', 'DOWN'), e('BONK_HAMMER')],
    par: { rounds: 19, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C5-3', chapter: 5, number: 24, name: 'Dizzy eggs', blurb: 'Dizzy looks only. Get close first!', hint: 'Dizzy Peeks only see next door.', teaches: 'limits',
    match: { enemyBelt: ENEMY.eggs, enemyHead: 47, enemyFacing: 'RIGHT', enemyPatience: 8, playerFacing: 'DOWN', playerHead: 43, playerPatience: 8, maxRounds: 40 },
    allowed: [SP, 'BONK_HAMMER', SL, SH, 'CLONE_EGG'], unlocks: [], startBelt: [e('PEEK_SPIN'), e('PEEK_SPIN')],
    solution: [e('CLONE_EGG', 'DOWN'), e('PEEK_SPIN'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')],
    par: { rounds: 5, beltLength: 4, reason: 'KNOCKOUT' },
  },
  {
    id: 'C5-4', chapter: 5, number: 25, name: 'Peek party', blurb: 'No eggs, no hops. Just looks and bonks.', hint: 'Hide while you look.', teaches: 'limits',
    match: { enemyBelt: ENEMY.sprinter, enemyHead: 56, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'RIGHT', playerHead: 7, playerPatience: 8, maxRounds: 24 },
    allowed: [FA, SP, 'BONK_HAMMER', SH], unlocks: [], startBelt: [e('PEEK_FAR', 'RIGHT'), e('PEEK_SPIN')],
    solution: [e('PEEK_SPIN'), e('BONK_HAMMER'), e('PEEK_SPIN')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C5-5', chapter: 5, number: 26, name: 'Big hop', blurb: 'The big one, and no Far Peek.', hint: 'No Far Peek. Find another way to see.', teaches: 'limits',
    match: { enemyBelt: ENEMY.big, enemyHead: 62, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 56, playerPatience: 8, maxRounds: 24 },
    allowed: ['PEEK_HOP', 'BONK_HAMMER', CH, SL, 'CLONE_EGG'], unlocks: [], startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    solution: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('BOOT_SLIDE', 'UP')],
    par: { rounds: 2, beltLength: 3, reason: 'KNOCKOUT' },
  },
  {
    id: 'C5-6', chapter: 5, number: 27, name: 'Last egg', blurb: 'The egg family, one last time.', hint: 'Many eggs. Try a different order.', teaches: 'limits',
    match: { enemyBelt: ENEMY.eggs, enemyHead: 16, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: 56, playerPatience: 8, maxRounds: 40 },
    allowed: [FA, 'BONK_HAMMER', 'CLONE_EGG', SH, CH], unlocks: [], startBelt: [e('PEEK_FAR', 'RIGHT'), e('BONK_HAMMER')],
    solution: [e('CLONE_EGG', 'DOWN'), e('PEEK_FAR', 'DOWN'), e('BONK_HAMMER'), e('CLONE_EGG', 'UP')],
    par: { rounds: 7, beltLength: 4, reason: 'KNOCKOUT' },
  },
];

export const levelById = (id: string): CampaignLevel | undefined => LEVELS.find((level) => level.id === id);

export const levelsOfChapter = (chapter: number): CampaignLevel[] => LEVELS.filter((level) => level.chapter === chapter);
