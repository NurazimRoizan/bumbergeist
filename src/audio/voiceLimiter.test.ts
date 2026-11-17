import { describe, expect, it } from 'vitest';
import { createVoiceLimiter } from './voiceLimiter';

const make = () => createVoiceLimiter({ maxVoices: 12, defaultGapMs: 40 });

describe('voice limiter', () => {
  it('accepts the first play of a cue', () => {
    expect(make().accept('uiTap', 0)).toEqual({ ok: true });
  });

  it('rejects the same cue inside the default gap and accepts it after', () => {
    const limiter = make();
    expect(limiter.accept('uiTap', 100).ok).toBe(true);
    expect(limiter.accept('uiTap', 139).ok).toBe(false);
    expect(limiter.accept('uiTap', 140).ok).toBe(true);
  });

  it('measures the gap from the last accepted play, not the last rejected one', () => {
    const limiter = make();
    limiter.accept('uiTap', 0);
    limiter.accept('uiTap', 30);
    expect(limiter.accept('uiTap', 45).ok).toBe(true);
  });

  it('does not rate-limit different cues against each other', () => {
    const limiter = make();
    limiter.accept('uiTap', 0);
    expect(limiter.accept('stickerAdd', 1).ok).toBe(true);
  });

  it('uses a per-cue gap override', () => {
    const limiter = make();
    limiter.accept('bonkHit', 0, 120);
    expect(limiter.accept('bonkHit', 119, 120).ok).toBe(false);
    expect(limiter.accept('bonkHit', 120, 120).ok).toBe(true);
  });

  it('asks for no steal below the cap', () => {
    const limiter = make();
    for (let i = 0; i < 11; i += 1) limiter.register(i, `cue${i}`);
    expect(limiter.accept('x', 0)).toEqual({ ok: true });
  });

  it('steals the oldest voice of the same cue at the cap', () => {
    const limiter = make();
    for (let i = 0; i < 12; i += 1) limiter.register(i, i % 2 === 0 ? 'a' : 'b');
    // Oldest overall is id 0 ('a'); oldest 'b' is id 1.
    expect(limiter.accept('b', 0)).toEqual({ ok: true, steal: 1 });
  });

  it('steals the oldest voice overall when the cue has none playing', () => {
    const limiter = make();
    for (let i = 0; i < 12; i += 1) limiter.register(i + 10, 'a');
    expect(limiter.accept('z', 0)).toEqual({ ok: true, steal: 10 });
  });

  it('release frees a slot and forgets the voice', () => {
    const limiter = make();
    for (let i = 0; i < 12; i += 1) limiter.register(i, 'a');
    expect(limiter.count).toBe(12);
    limiter.release(3);
    expect(limiter.count).toBe(11);
    expect(limiter.accept('z', 0)).toEqual({ ok: true });
    limiter.release(999); // unknown ids are ignored
    expect(limiter.count).toBe(11);
  });

  it('clear forgets voices and gaps', () => {
    const limiter = make();
    limiter.register(1, 'a');
    limiter.accept('a', 0);
    limiter.clear();
    expect(limiter.count).toBe(0);
    expect(limiter.accept('a', 1).ok).toBe(true);
  });
});
