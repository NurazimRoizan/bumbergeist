// Runs inside headless Chrome (bundled by render-sfx.mjs). Plays the game's own sound cues through the game's own
// audio engine into an OfflineAudioContext, so the video uses the exact sounds the game makes.
import { CUE_NAMES } from '../../src/audio/catalog';
import type { CueName } from '../../src/audio/catalog';
import { createAudioEngine } from '../../src/audio/engine';
import type { AudioContextLike } from '../../src/audio/engineTypes';
import type { ThemeId } from '../../src/ui/theme/themes';

const RATE = 44100;
const SECONDS = 2.4;

/** A small seeded random generator, so the noise and the pitch wobble are the same on every run. */
const seeded = (seed: number): (() => number) => {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const toBase64 = (bytes: Uint8Array): string => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

const renderCue = async (cue: CueName, theme: ThemeId): Promise<string> => {
  const offline = new OfflineAudioContext(1, Math.ceil(RATE * SECONDS), RATE);
  const context: AudioContextLike = {
    get currentTime() {
      return offline.currentTime;
    },
    sampleRate: offline.sampleRate,
    get state(): AudioContextState {
      return 'running';
    },
    destination: offline.destination,
    createGain: () => offline.createGain(),
    createOscillator: () => offline.createOscillator(),
    createBufferSource: () => offline.createBufferSource(),
    createBiquadFilter: () => offline.createBiquadFilter(),
    createDynamicsCompressor: () => offline.createDynamicsCompressor(),
    createBuffer: (channels, length, rate) => offline.createBuffer(channels, length, rate),
    resume: async () => undefined,
    suspend: async () => undefined,
    close: async () => undefined,
  };
  const engine = createAudioEngine({ createContext: () => context, rng: seeded(7), visibility: null, theme });
  engine.setVolume(1);
  engine.unlock();
  engine.play(cue);
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i] ?? 0)) * 32767);
  return toBase64(new Uint8Array(pcm.buffer));
};

declare global {
  interface Window {
    renderAllCues: (theme: ThemeId) => Promise<Record<string, string>>;
  }
}

window.renderAllCues = async (theme) => {
  const out: Record<string, string> = {};
  for (const cue of CUE_NAMES) out[cue] = await renderCue(cue, theme);
  return out;
};
