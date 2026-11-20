import { describe, expect, it } from 'vitest';
import { OPPONENT_PRESETS, entriesOf, makeBelt } from '../core';
import { buildMatch } from '../store/useGameStore';
import type { OpponentId } from '../store/useGameStore';
import { buildLessonState } from '../store/lessonMatch';
import { presetByLevel, presetMatch } from './presetMatch';

const PLAYER = entriesOf(makeBelt(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG']));

describe('presetMatch', () => {
  it.each(OPPONENT_PRESETS.map((p) => [p.level, p] as const))(
    'level %i builds exactly the match the store builds for the preset',
    (level, preset) => {
      const id = `L${level}` as OpponentId;
      const fromPreset = buildLessonState(presetMatch(preset), PLAYER);
      expect(fromPreset.ok).toBe(true);
      if (!fromPreset.ok) return;
      expect(fromPreset.value).toEqual(buildMatch(PLAYER, id, []));
    },
  );

  it('uses the preset belt, the umpire start cells and the default settings', () => {
    const match = presetMatch(OPPONENT_PRESETS[0]!);
    expect(match.enemyBelt).toEqual(entriesOf(makeBelt(OPPONENT_PRESETS[0]!.belt)));
    expect(match.playerHead).toBeNull();
    expect(match.enemyHead).toBeNull();
    expect(match.maxRounds).toBe(60);
    expect(match.playerPatience).toBe(8);
  });

  it('finds a preset by level number', () => {
    expect(presetByLevel(3)?.id).toBe('LIL_BONKER');
    expect(presetByLevel(9)).toBeUndefined();
  });
});
