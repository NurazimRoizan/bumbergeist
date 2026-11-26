/**
 * Scene look-and-feel for each theme, as pure data: numbers, strings and enums only, no Three.js
 * instances and no React, so it can be validated in Vitest's node environment. Components build the
 * Three.js objects from it. Fog color is not here: it comes from `palette.sceneFog` (decision D12,
 * the canvas is transparent and the CSS backdrop is the sky).
 *
 * Values are starting points from design.md section 2, tuned in the browser.
 * Re-exported through `ThemeDefinition.scene` in `src/ui/theme/themes.ts`.
 */
import type { SpeciesId } from '../../core';
import type { OverlayLabel } from '../effects';

/** Same literal union as `ThemeId` in the theme registry; kept local so this file imports nothing from it. */
export type SceneThemeKey = 'spooky-dark' | 'bath-light';

export type Vec3 = readonly [number, number, number];

export interface LightSpec {
  readonly color: string;
  readonly intensity: number;
}

export interface PositionedLightSpec extends LightSpec {
  readonly position: Vec3;
}

export type TileTextureKind = 'planks' | 'quilt' | 'bath';
export type FrameKind = 'fence' | 'tubRim';

export type PropKind =
  | 'candleJack'
  | 'gravestone'
  | 'batBunting'
  | 'candyPail'
  | 'soapBar'
  | 'sponge'
  | 'bubbleCluster'
  | 'shampooBottle'
  | 'swimRing'
  | 'towel';

export interface PropSpec {
  readonly kind: PropKind;
  /** Uniform size multiplier applied by the prop builder (1 = the builder's natural size). */
  readonly scale: number;
}

export type ParticleKind = 'fireflies' | 'wisps' | 'bubbles' | 'sparkles';

export interface ParticleSpec {
  readonly kind: ParticleKind;
  readonly count: number;
  readonly color: string;
  /** Optional tints handed out to the particles in turn (soap bubbles shimmer in several colors); color is used when absent. */
  readonly colors?: readonly string[];
  /** Instance radius in world units. */
  readonly size: number;
  readonly opacity: number;
}

export type RingShape = 'ring' | 'bubble';
export type HammerKind = 'candyMallet' | 'squeakyHammer';
export type PopOutKind = 'smoke' | 'bubbles';

export interface LabelStyle {
  /** The word or symbol drawn; limited to the allow-list in docs/assets-required.md (checked in task 5.1). */
  readonly text: string;
  /** Pill background. */
  readonly fill: string;
  /** Glyph color (and the outline of the lock-lost slash). */
  readonly stroke: string;
}

export interface CueStyle {
  /**
   * The colour of each side's Peek (ring, beam and label outline). Taken from the theme palette and at least 3:1
   * against the scene background (checked in cueStyle.test.ts). The ring shape differs too (solid / dashed).
   */
  readonly sides: Readonly<Record<SpeciesId, string>>;
  readonly ring: {
    readonly color: string;
    readonly innerRadius: number;
    readonly outerRadius: number;
    readonly shape: RingShape;
  };
  readonly hammer: HammerKind;
  readonly labels: Readonly<Record<OverlayLabel, LabelStyle>>;
  readonly popOut: { readonly kind: PopOutKind; readonly color: string };
}

export type ConfettiKind = 'star' | 'candyCorn' | 'bat' | 'bubble' | 'duck' | 'flower' | 'dot';

export interface ConfettiStyle {
  /** Piece kinds this theme may use, in the order `confettiKinds` cycles through them. */
  readonly kinds: readonly ConfettiKind[];
  readonly colors: readonly string[];
}

export interface SceneThemeConfig {
  readonly fog: { readonly near: number; readonly far: number };
  readonly lights: {
    readonly ambient: LightSpec;
    readonly hemisphere: { readonly sky: string; readonly ground: string; readonly intensity: number };
    readonly key: PositionedLightSpec;
    readonly rim: PositionedLightSpec | null;
  };
  readonly tiles: { readonly roughness: number; readonly texture: TileTextureKind; readonly thickness: number };
  readonly frame: { readonly kind: FrameKind; readonly color: string; readonly accent: string };
  readonly props: readonly PropSpec[];
  readonly particles: readonly ParticleSpec[];
  readonly cues: CueStyle;
  readonly confetti: ConfettiStyle;
}

/** Hard cap on ambient particle instances across a theme (requirement 4.2). */
export const MAX_PARTICLES = 40;
export const MIN_PROPS = 6;
export const MAX_PROPS = 10;

const SPOOKY_DARK_SCENE: SceneThemeConfig = {
  fog: { near: 9, far: 30 },
  lights: {
    ambient: { color: '#6C63B5', intensity: 0.45 },
    hemisphere: { sky: '#7B8CFF', ground: '#2A1F4F', intensity: 0.5 },
    key: { color: '#BFD0FF', intensity: 1.25, position: [-4, 10, 5] },
    rim: { color: '#FF9A3C', intensity: 0.7, position: [5, 3, -3] },
  },
  tiles: { roughness: 0.85, texture: 'planks', thickness: 0.18 },
  frame: { kind: 'fence', color: '#6E566C', accent: '#A58EA0' },
  props: [
    { kind: 'candleJack', scale: 1 },
    { kind: 'candleJack', scale: 0.85 },
    { kind: 'candleJack', scale: 1.1 },
    { kind: 'gravestone', scale: 1 },
    { kind: 'batBunting', scale: 1 },
    { kind: 'candyPail', scale: 1 },
  ],
  particles: [
    { kind: 'fireflies', count: 24, color: '#FFE08A', size: 0.1, opacity: 0.9 },
    { kind: 'wisps', count: 6, color: '#CFC4FF', size: 0.22, opacity: 0.3 },
  ],
  cues: {
    sides: { PLAYER: '#D6F3FF', ENEMY: '#FF8A1F' },
    ring: { color: '#FFB347', innerRadius: 0.34, outerRadius: 0.48, shape: 'ring' },
    hammer: 'candyMallet',
    labels: {
      BONK: { text: 'BOO!', fill: '#FF8A1F', stroke: '#15112B' },
      MISS: { text: '?', fill: '#221A42', stroke: '#F4EEFF' },
      ZZZ: { text: 'Zzz', fill: '#2D2354', stroke: '#F4EEFF' },
      SHELL: { text: '', fill: '#3A2E68', stroke: '#F4EEFF' },
      LOCK_LOST: { text: '!', fill: '#FF5C93', stroke: '#15112B' },
      TOO_FAR: { text: 'TOO FAR', fill: '#221A42', stroke: '#F4EEFF' },
      SPOTTED: { text: '', fill: '#7CF5B0', stroke: '#15112B' },
      NO_TARGET: { text: '', fill: '#2D2354', stroke: '#F4EEFF' },
      BLOCKED: { text: '', fill: '#FFE066', stroke: '#15112B' },
      NO_ROOM: { text: '', fill: '#B79BFF', stroke: '#15112B' },
      SHIELDED: { text: '', fill: '#3A2E68', stroke: '#F4EEFF' },
    },
    popOut: { kind: 'smoke', color: '#9C94C4' },
  },
  confetti: {
    kinds: ['star', 'candyCorn', 'bat', 'dot'],
    colors: ['#FF8A1F', '#B79BFF', '#7CF5B0', '#FFE066'],
  },
};

const BATH_LIGHT_SCENE: SceneThemeConfig = {
  fog: { near: 20, far: 55 },
  lights: {
    ambient: { color: '#FFFFFF', intensity: 0.55 },
    hemisphere: { sky: '#DDF1FF', ground: '#FFF3D6', intensity: 0.7 },
    key: { color: '#FFF4D9', intensity: 1.25, position: [4, 10, 6] },
    rim: null,
  },
  tiles: { roughness: 0.35, texture: 'bath', thickness: 0.12 },
  frame: { kind: 'tubRim', color: '#FFFFFF', accent: '#C9D3DD' },
  props: [
    { kind: 'shampooBottle', scale: 1 },
    { kind: 'sponge', scale: 0.85 },
    { kind: 'bubbleCluster', scale: 0.85 },
    { kind: 'soapBar', scale: 1 },
    { kind: 'towel', scale: 1 },
    { kind: 'swimRing', scale: 0.75 },
  ],
  particles: [
    // Shimmering soap bubbles (a pastel rainbow of tints) and twinkling sparkles of sunlight.
    { kind: 'bubbles', count: 10, color: '#FFFFFF', colors: ['#FFFFFF', '#7FCBFF', '#FF9FCF', '#B79BFF', '#FFD84D', '#7FE3B5'], size: 0.26, opacity: 1 },
    { kind: 'sparkles', count: 12, color: '#FFC21F', size: 0.2, opacity: 1 },
  ],
  cues: {
    sides: { PLAYER: '#1F7AB0', ENEMY: '#E5483A' },
    ring: { color: '#FFFFFF', innerRadius: 0.34, outerRadius: 0.48, shape: 'bubble' },
    hammer: 'squeakyHammer',
    labels: {
      BONK: { text: 'BONK!', fill: '#FFD43B', stroke: '#1F2A44' },
      MISS: { text: '?', fill: '#FFFFFF', stroke: '#1F2A44' },
      ZZZ: { text: 'Zzz', fill: '#E6F4FF', stroke: '#1F2A44' },
      SHELL: { text: '', fill: '#FDEFD3', stroke: '#1F2A44' },
      LOCK_LOST: { text: '!', fill: '#E5336B', stroke: '#FFFFFF' },
      TOO_FAR: { text: 'TOO FAR', fill: '#FFFFFF', stroke: '#1F2A44' },
      SPOTTED: { text: '', fill: '#8EF0B8', stroke: '#1F2A44' },
      NO_TARGET: { text: '', fill: '#FFFFFF', stroke: '#1F2A44' },
      BLOCKED: { text: '', fill: '#FFD43B', stroke: '#1F2A44' },
      NO_ROOM: { text: '', fill: '#FDEFD3', stroke: '#1F2A44' },
      SHIELDED: { text: '', fill: '#E6F4FF', stroke: '#1F2A44' },
    },
    popOut: { kind: 'bubbles', color: '#FFFFFF' },
  },
  confetti: {
    kinds: ['bubble', 'duck', 'dot', 'flower'],
    colors: ['#7CC8FF', '#FFD43B', '#FF6B57', '#FFFFFF'],
  },
};

export const SCENE_CONFIGS: Readonly<Record<SceneThemeKey, SceneThemeConfig>> = {
  'spooky-dark': SPOOKY_DARK_SCENE,
  'bath-light': BATH_LIGHT_SCENE,
};
