/**
 * The audio layer's public entry. `getAudio()` returns the one engine for the app, created lazily (creating it
 * opens no AudioContext; that waits for the first gesture). UI code calls `getAudio().play('uiTap')` and so on.
 * Tests swap in a fake with `setAudioForTests`.
 */
import { createAmbience } from './ambience';
import { createAudioEngine } from './engine';
import type { AudioEngine } from './engineTypes';

export type { AudioEngine, PlayOptions } from './engineTypes';
export type { CueName } from './catalog';

let engine: AudioEngine | null = null;

export const getAudio = (): AudioEngine => {
  engine ??= createAudioEngine({ createAmbience });
  return engine;
};

/** Replaces the engine (pass null to go back to a lazily created real one). Tests only. */
export const setAudioForTests = (next: AudioEngine | null): void => {
  engine = next;
};
