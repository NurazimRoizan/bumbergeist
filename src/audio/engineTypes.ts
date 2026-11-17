/**
 * Types for the audio engine (themed-audio design section 4). `AudioEngine` is what the rest of the game talks
 * to; tests use a fake. The `*Like` interfaces are the small part of the Web Audio API the engine uses, so the
 * test double in `test-utils.ts` can stand in for a real `AudioContext` in the node environment. A real
 * `AudioContext` satisfies `AudioContextLike` (checked by the compiler in `engine.ts`).
 */
import type { ThemeId } from '../ui/theme/themes';
import type { CueName } from './catalog';

export interface PlayOptions {
  /** Start this many ms from now (scheduled with Web Audio `start(when)`, not a timer). */
  readonly delayMs?: number;
  /** Duck the ambience even if the recipe is not marked important. */
  readonly important?: boolean;
}

export interface AudioEngine {
  /** Call from a user gesture: creates the context the first time and resumes it when suspended. */
  unlock(): void;
  play(cue: CueName, opts?: PlayOptions): void;
  setMuted(muted: boolean): void;
  /** Master gain 0..1. */
  setVolume(volume: number): void;
  /** Switches the recipes (and the ambience bed). */
  setTheme(id: ThemeId): void;
  setAmbience(on: boolean): void;
  /** Stops sound effects that are scheduled or playing, and leaves the ambience. */
  cancelPending(): void;
  /** Stops sound effects and the ambience. */
  stopAll(): void;
  dispose(): void;
}

// ---- The subset of Web Audio the engine uses -------------------------------------------------------------

export interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
  cancelScheduledValues(time: number): unknown;
}

export interface NodeLike {
  connect(destination: NodeLike): unknown;
  disconnect(): void;
}

export interface GainLike extends NodeLike {
  readonly gain: ParamLike;
}

export interface SourceLike extends NodeLike {
  start(when?: number, offset?: number): void;
  stop(when?: number): void;
  onended: ((event: Event) => unknown) | null;
}

export interface OscillatorLike extends SourceLike {
  type: OscillatorType;
  readonly frequency: ParamLike;
  readonly detune: ParamLike;
}

export interface BufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface BufferSourceLike extends SourceLike {
  buffer: AudioBuffer | BufferLike | null;
  loop: boolean;
}

export interface FilterLike extends NodeLike {
  type: BiquadFilterType;
  readonly frequency: ParamLike;
  readonly Q: ParamLike;
}

export interface CompressorLike extends NodeLike {
  readonly threshold: ParamLike;
  readonly knee: ParamLike;
  readonly ratio: ParamLike;
  readonly attack: ParamLike;
  readonly release: ParamLike;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState;
  readonly destination: NodeLike;
  createGain(): GainLike;
  createOscillator(): OscillatorLike;
  createBufferSource(): BufferSourceLike;
  createBiquadFilter(): FilterLike;
  createDynamicsCompressor(): CompressorLike;
  createBuffer(channels: number, length: number, sampleRate: number): BufferLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

/** Page visibility, injectable so tests can hide and show the "tab". */
export interface VisibilitySource {
  isHidden(): boolean;
  /** Calls `listener` on every visibility change; returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
}
