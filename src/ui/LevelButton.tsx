import { CaretDown } from '@phosphor-icons/react';
import { getAudio } from '../audio';
import { levelById } from '../campaign/levels';
import { OPPONENT_PRESETS } from '../core';
import { selectOpponentId } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { useScreenStore } from '../store/screenStore';
import { DAILY_NAME } from './daily/dailyCopy';
import { levelName } from './levelCopy';

/**
 * What is on the board (a campaign level, a lesson, the sandbox) as one big button; tapping it opens the campaign map
 * (campaign requirement 8.2, decision D96: the old Levels sheet is gone).
 */
export function LevelButton() {
  const opponentId = useGameStore(selectOpponentId);
  const lessonName = useGameStore((s) => s.lessonName);
  const campaignLevel = useGameStore((s) => (s.campaign === null ? undefined : levelById(s.campaign.levelId)));
  const isDaily = opponentId === 'DAILY';
  const preset = OPPONENT_PRESETS.find((p) => `L${p.level}` === opponentId);
  const openMap = (): void => {
    getAudio().play('uiTap');
    // While a daily puzzle is on the board the button opens the Daily screen (D100), not the map (D96).
    if (isDaily) useScreenStore.getState().goDaily();
    else useScreenStore.getState().goAdventure();
  };

  let name: string;
  let content;
  if (opponentId === 'CAMPAIGN' && campaignLevel !== undefined) {
    name = `Level ${campaignLevel.number}, ${campaignLevel.name}`;
    content = (
      <span className="level-button__text">
        <span className="level-button__level">Level {campaignLevel.number}</span>
        <span className="level-button__name">{campaignLevel.name}</span>
      </span>
    );
  } else if (isDaily) {
    name = DAILY_NAME;
    content = (
      <span className="level-button__text">
        <span className="level-button__level">Daily</span>
        <span className="level-button__name">{DAILY_NAME}</span>
      </span>
    );
  } else if (opponentId === 'LESSON') {
    name = `Lesson, ${lessonName ?? ''}`;
    content = (
      <span className="level-button__text">
        <span className="level-button__level">Lesson</span>
        <span className="level-button__name">{lessonName}</span>
      </span>
    );
  } else if (preset !== undefined) {
    name = `Level ${preset.level}, ${levelName(preset.id)}`;
    content = (
      <span className="level-button__text">
        <span className="level-button__level">Level {preset.level}</span>
        <span className="level-button__name">{levelName(preset.id)}</span>
      </span>
    );
  } else {
    name = 'Custom Sandbox';
    content = <span className="level-button__name">Custom Sandbox</span>;
  }

  return (
    <button type="button" className="nb-button level-button" aria-label={`${name}. ${isDaily ? "Open today's puzzle" : "Open the campaign map"}`} onClick={openMap}>
      {content}
      <CaretDown size={20} weight="bold" aria-hidden="true" />
    </button>
  );
}
