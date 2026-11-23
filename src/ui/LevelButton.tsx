import { CaretDown } from '@phosphor-icons/react';
import { useState } from 'react';
import { getAudio } from '../audio';
import { levelById } from '../campaign/levels';
import { selectOpponentId } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { useScreenStore } from '../store/screenStore';
import { DAILY_NAME } from './daily/dailyCopy';
import { SandboxSheet } from './SandboxSheet';
import { LessonsSheet } from '../tutorial/LessonsSheet';
import { useLessonsSheetStore } from '../tutorial/lessonsSheetStore';
import { useEditorStore } from '../store/editorStore';

/**
 * What is on the board (a campaign level, a lesson, the sandbox, today's puzzle) as one big button. Tapping it opens the campaign\n * map (campaign requirement 8.2, D96), the Daily screen while a daily puzzle is on the board (D100), or the sandbox sheet\n * with Start over in the sandbox (D114), or the lessons list during a lesson (D116).
 */
export function LevelButton() {
  const opponentId = useGameStore(selectOpponentId);
  const lessonName = useGameStore((s) => s.lessonName);
  const campaignLevel = useGameStore((s) => (s.campaign === null ? undefined : levelById(s.campaign.levelId)));
  const isDaily = opponentId === 'DAILY';
  const isSandbox = opponentId === 'CUSTOM';
  const isLesson = opponentId === 'LESSON';
  // The lessons list for a lesson's header button. Only while the game screen shows: home and the map draw their own.
  const onGameScreen = useScreenStore((s) => s.screen === 'game');
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const startOver = (): void => {
    setSandboxOpen(false);
    useGameStore.getState().resetSandbox();
    // The old edits no longer apply to this setup.
    useEditorStore.getState().clearUndo();
    useEditorStore.getState().clearSelection();
    getAudio().play('uiTap'); // after the edit, which cancels pending sounds
  };
  const openMap = (): void => {
    getAudio().play('uiTap');
    // While a daily puzzle is on the board the button opens the Daily screen (D100), not the map (D96); in the sandbox
    // it opens the sandbox sheet (D114).
    if (isSandbox) setSandboxOpen(true);
    else if (isLesson) useLessonsSheetStore.getState().openSheet();
    else if (isDaily) useScreenStore.getState().goDaily();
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
  } else {
    name = 'Sandbox';
    content = <span className="level-button__name">Sandbox</span>;
  }

  return (
    <>
      <button
        type="button"
        className="nb-button level-button"
        aria-label={`${name}. ${isSandbox ? 'Sandbox options' : isLesson ? 'Open the lessons' : isDaily ? "Open today's puzzle" : 'Open the campaign map'}`}
        aria-haspopup={isSandbox || isLesson ? 'dialog' : undefined}
        onClick={openMap}
      >
        {content}
        <CaretDown size={20} weight="bold" aria-hidden="true" />
      </button>
      <SandboxSheet open={sandboxOpen} onClose={() => setSandboxOpen(false)} onStartOver={startOver} />
      {onGameScreen && <LessonsSheet />}
    </>
  );
}
