import type { Game, GameEvent } from '../../../core/darwin';
import type { ArenaColors } from './arenaColors';
import { cellRect, type ArenaLayout } from './layout';

/**
 * Short 2D effects for the umpire's events (requirement 7.5, design 8): a ring on a probed cell, a burst on a kill,
 * sparkles on a claim, an arc when control passes, a big burst when a species is removed. Progress is worked out from
 * the time in `draw`, so nothing here needs an animation library or touches a store. With reduced motion each effect
 * is a still mark held for 400 ms. At most 40 are alive; the newest win.
 */

export type EffectKind = 'probe' | 'kill' | 'claim' | 'control' | 'removed';

export interface Effect {
  readonly kind: EffectKind;
  readonly cell: number;
  /** For `control`: where the probe landed (the arc starts there). */
  readonly from: number | null;
  /** For `claim`: the size of the new block. */
  readonly size: number;
  readonly start: number;
  readonly duration: number;
}

export const EFFECT_CAP = 40;
export const REDUCED_MOTION_MS = 400;
const DURATIONS: Readonly<Record<EffectKind, number>> = { probe: 350, kill: 650, claim: 600, control: 550, removed: 1000 };

/** The effect for an event, read right when it happens (the game is in the state just after the event). */
export const effectForEvent = (event: GameEvent, game: Game, now: number, reducedMotion = false): Effect | null => {
  const make = (kind: EffectKind, cell: number, from: number | null = null, size = 1): Effect => ({
    kind,
    cell,
    from,
    size,
    start: now,
    duration: reducedMotion ? REDUCED_MOTION_MS : DURATIONS[kind],
  });
  switch (event.kind) {
    case 'probe':
      return make('probe', event.loc);
    case 'kill':
      return make('kill', event.loc);
    case 'claim':
      return make('claim', event.origin, null, game.species[event.species - 1]?.def.size ?? 1);
    case 'control':
      // The new owner has just been given its entry point: that is where the arc lands.
      return event.reason === 'start' ? null : make('control', game.pc, event.loc);
    case 'exterminated':
      return make('removed', event.violation.pc);
    case 'end':
      return null;
  }
};

export interface EffectQueue {
  push(effect: Effect): void;
  /** The effects still playing at `now`, oldest first. Finished ones are dropped. */
  alive(now: number): readonly Effect[];
  clear(): void;
}

export const createEffectQueue = (cap = EFFECT_CAP): EffectQueue => {
  let effects: Effect[] = [];
  return {
    push(effect) {
      effects.push(effect);
      // Trim in batches so a burst of thousands of probes costs little.
      if (effects.length > cap * 2) effects = effects.slice(-cap);
    },
    alive(now) {
      effects = effects.filter((effect) => now - effect.start < effect.duration);
      if (effects.length > cap) effects = effects.slice(-cap);
      return effects;
    },
    clear() {
      effects = [];
    },
  };
};

/** 0 at the start, 1 at the end. */
export const progressOf = (effect: Effect, now: number): number => Math.min(1, Math.max(0, (now - effect.start) / effect.duration));

const centre = (layout: ArenaLayout, cell: number): { x: number; y: number } => {
  const rect = cellRect(layout, Math.max(0, Math.min(layout.cells - 1, cell)));
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
};

const star = (ctx: CanvasRenderingContext2D, x: number, y: number, inner: number, outer: number, points: number, turn: number): void => {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = turn + (i * Math.PI) / points;
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  ctx.closePath();
};

export const drawEffects = (
  ctx: CanvasRenderingContext2D,
  layout: ArenaLayout,
  effects: readonly Effect[],
  colors: ArenaColors,
  now: number,
  reducedMotion: boolean,
): void => {
  const t = layout.tile;
  for (const effect of effects) {
    const p = reducedMotion ? 0.5 : progressOf(effect, now);
    const fade = reducedMotion ? 1 : 1 - p;
    const { x, y } = centre(layout, effect.cell);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    switch (effect.kind) {
      case 'probe': {
        ctx.strokeStyle = colors.pcInner;
        ctx.lineWidth = Math.max(1.5, t * 0.1);
        ctx.beginPath();
        ctx.arc(x, y, t * (0.35 + 0.5 * p), 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'kill': {
        const grow = reducedMotion ? 1 : 0.6 + 0.6 * Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5);
        star(ctx, x, y, t * 0.32 * grow, t * 0.85 * grow, 7, -Math.PI / 2 + p * 0.6);
        ctx.fillStyle = colors.effectHit;
        ctx.fill();
        ctx.strokeStyle = colors.pcOuter;
        ctx.lineWidth = Math.max(1, t * 0.08);
        ctx.stroke();
        break;
      }
      case 'claim': {
        const first = cellRect(layout, effect.cell);
        const last = cellRect(layout, Math.min(layout.cells - 1, effect.cell + effect.size - 1));
        const sparks = [first, last, cellRect(layout, Math.min(layout.cells - 1, effect.cell + Math.floor(effect.size / 2)))];
        ctx.fillStyle = colors.effectMake;
        ctx.strokeStyle = colors.pcOuter;
        ctx.lineWidth = Math.max(1, t * 0.06);
        sparks.forEach((rect, index) => {
          const lift = reducedMotion ? 0 : t * 0.6 * p;
          const size = t * (0.28 + 0.12 * Math.sin((p * 2 + index * 0.3) * Math.PI));
          star(ctx, rect.x + rect.w / 2, rect.y - lift + rect.h * 0.2, size * 0.35, size, 4, p * Math.PI);
          ctx.fill();
          ctx.stroke();
        });
        break;
      }
      case 'control': {
        if (effect.from === null) break;
        const a = centre(layout, effect.from);
        const lift = Math.max(t * 1.5, Math.hypot(x - a.x, y - a.y) * 0.25);
        const cx = (a.x + x) / 2;
        const cy = Math.min(a.y, y) - lift;
        ctx.strokeStyle = colors.control;
        ctx.lineWidth = Math.max(1.5, t * 0.1);
        ctx.setLineDash([t * 0.4, t * 0.3]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, x, y);
        ctx.stroke();
        ctx.setLineDash([]);
        const k = reducedMotion ? 1 : Math.min(1, p * 1.4);
        const bx = (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * cx + k * k * x;
        const by = (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * cy + k * k * y;
        ctx.fillStyle = colors.control;
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(2, t * 0.22), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'removed': {
        const grow = reducedMotion ? 1 : 0.5 + p;
        star(ctx, x, y, t * 0.6 * grow, t * 1.8 * grow, 9, p);
        ctx.fillStyle = colors.effectHit;
        ctx.fill();
        ctx.strokeStyle = colors.pcOuter;
        ctx.lineWidth = Math.max(1.5, t * 0.1);
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  }
};
