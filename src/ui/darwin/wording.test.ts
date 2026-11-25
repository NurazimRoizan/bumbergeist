import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../../core/darwin';
import { COACH_STEPS } from './coachModel';
import { HIDE_HELP, HIDE_MORE, SHELF } from './workshopModel';

/** Spec darwin-game-shell requirement 6.7: a hint, help text or tip is at most about 20 words in one or two short sentences. */
const words = (text: string): number => text.trim().split(/\s+/).length;
const sentences = (text: string): number => (text.match(/[.!?](\s|$)/g) ?? []).length;

describe('the wording of the main screens', () => {
  it('keeps the tour, the shelf help and the hiding help short', () => {
    for (const step of COACH_STEPS) {
      expect(words(step.text), step.text).toBeLessThanOrEqual(20);
      expect(sentences(step.text), step.text).toBeLessThanOrEqual(2);
    }
    for (const entry of SHELF) expect(words(entry.help), entry.help).toBeLessThanOrEqual(20);
    expect(words(HIDE_HELP)).toBeLessThanOrEqual(20);
    expect(sentences(HIDE_MORE)).toBeLessThanOrEqual(2);
  });

  it('keeps every mission goal and hint short', () => {
    for (const mission of MISSIONS) {
      expect(words(mission.goal), `${mission.id} goal: ${mission.goal}`).toBeLessThanOrEqual(20);
      expect(sentences(mission.goal), `${mission.id} goal`).toBeLessThanOrEqual(2);
      expect(words(mission.hint), `${mission.id} hint: ${mission.hint}`).toBeLessThanOrEqual(20);
      expect(sentences(mission.hint), `${mission.id} hint`).toBeLessThanOrEqual(2);
      for (const line of mission.starText) expect(words(line), line).toBeLessThanOrEqual(12);
    }
  });
});