/**
 * Polyphony cap and per-cue rate limit (themed-audio requirements 1.5 and 1.6). Pure bookkeeping with no
 * Web Audio types, so it is tested in the node environment. One "voice" here is one played cue (which may use
 * several oscillators inside the engine).
 *
 * Use: ask `accept` first. When it says `ok`, stop and `release` the `steal` voice if one is named, then build
 * the new sound and `register` it; call `release` when it ends.
 */

export interface VoiceLimiterOptions {
  readonly maxVoices: number;
  readonly defaultGapMs: number;
}

export interface AcceptResult {
  readonly ok: boolean;
  /** A voice the caller must stop and release to make room. Only present when `ok`. */
  readonly steal?: number;
}

export interface VoiceLimiter {
  /** `gapMs` overrides the default minimum time since the last accepted play of the same cue. */
  accept(cue: string, nowMs: number, gapMs?: number): AcceptResult;
  register(id: number, cue: string): void;
  release(id: number): void;
  /** Forget every voice and every gap (after a stop-all). */
  clear(): void;
  readonly count: number;
}

interface ActiveVoice {
  readonly id: number;
  readonly cue: string;
}

export const createVoiceLimiter = (options: VoiceLimiterOptions): VoiceLimiter => {
  /** Oldest first. */
  let active: ActiveVoice[] = [];
  const lastAccepted = new Map<string, number>();

  return {
    accept(cue, nowMs, gapMs = options.defaultGapMs) {
      const last = lastAccepted.get(cue);
      if (last !== undefined && nowMs - last < gapMs) return { ok: false };
      lastAccepted.set(cue, nowMs);
      if (active.length < options.maxVoices) return { ok: true };
      const victim = active.find((voice) => voice.cue === cue) ?? active[0];
      return victim ? { ok: true, steal: victim.id } : { ok: true };
    },
    register(id, cue) {
      active.push({ id, cue });
    },
    release(id) {
      active = active.filter((voice) => voice.id !== id);
    },
    clear() {
      active = [];
      lastAccepted.clear();
    },
    get count() {
      return active.length;
    },
  };
};
