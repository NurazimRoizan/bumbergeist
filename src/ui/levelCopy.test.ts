import { describe, expect, it } from 'vitest';
import { OPPONENT_PRESETS } from '../core';
import { LEVEL_COPY, levelDescription, levelName } from './levelCopy';

describe('level copy', () => {
  it('lists every core preset, and nothing else', () => {
    expect(Object.keys(LEVEL_COPY).sort()).toEqual(OPPONENT_PRESETS.map((p) => p.id).sort());
  });

  it('uses the approved text (decision D14)', () => {
    expect(levelName('SLEEPY_BLOB')).toBe('Sleepyhead');
    expect(levelName('BUNNY_SWARM')).toBe('Copy Crowd');
    expect(levelName('SNEAKY_FOX')).toBe('Sneaky Snoop');
    expect(levelDescription('BUNNY_SWARM')).toBe('Lots of buddies! They multiply and bonk.');
    expect(levelDescription('SNEAKY_FOX')).toBe('Sneaks around, bonks, then makes more buddies.');
  });

  it('falls back to the core text when there is no override', () => {
    const lil = OPPONENT_PRESETS.find((p) => p.id === 'LIL_BONKER');
    expect(levelName('LIL_BONKER')).toBe(lil?.name);
    expect(levelDescription('LIL_BONKER')).toBe(lil?.description);
    expect(levelDescription('SLEEPY_BLOB')).toBe(OPPONENT_PRESETS.find((p) => p.id === 'SLEEPY_BLOB')?.description);
  });

  it('never returns an empty string for a real level', () => {
    for (const preset of OPPONENT_PRESETS) {
      expect(levelName(preset.id).length).toBeGreaterThan(0);
      expect(levelDescription(preset.id).length).toBeGreaterThan(0);
    }
  });

  it('mentions no animal or theme character', () => {
    const banned = /blob|bunny|bunnies|fox|foxes|spike|ghost|pumpkin|duck|crab/i;
    for (const preset of OPPONENT_PRESETS) {
      expect(levelName(preset.id), preset.id).not.toMatch(banned);
      expect(levelDescription(preset.id), preset.id).not.toMatch(banned);
    }
  });
});