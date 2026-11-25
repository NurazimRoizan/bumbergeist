import { describe, expect, it } from 'vitest';
import { COACH_STEPS, coachAfter, coachNext } from './coachModel';

describe('the first-run tour', () => {
  it('has four steps', () => {
    expect(COACH_STEPS.map((step) => step.id)).toEqual(['play', 'build', 'edit', 'again']);
  });

  it('moves on when the player does what a step asks', () => {
    const idle = { running: false, area: 'play' as const, edits: 0 };
    expect(coachAfter('play', idle)).toBe('play');
    expect(coachAfter('play', { ...idle, running: true })).toBe('build');
    expect(coachAfter('build', { ...idle, running: true })).toBe('build');
    expect(coachAfter('build', { ...idle, area: 'build' })).toBe('edit');
    expect(coachAfter('edit', { ...idle, area: 'build' })).toBe('edit');
    expect(coachAfter('edit', { ...idle, edits: 1 })).toBe('again');
    expect(coachAfter('again', idle)).toBe('again');
    expect(coachAfter('again', { ...idle, running: true })).toBeNull();
  });

  it('lets Next skip a step, and ends after the last', () => {
    expect(coachNext('play')).toBe('build');
    expect(coachNext('again')).toBeNull();
  });
});
