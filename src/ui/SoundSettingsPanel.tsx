import { MusicNotes, SpeakerHigh, SpeakerLow, SpeakerNone, SpeakerSlash } from '@phosphor-icons/react';
import { useRef } from 'react';
import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { getAudio } from '../audio';
import { VOLUME_STEPS } from '../audio/soundSettings';
import { useSoundStore } from '../audio/soundStore';
import type { VolumeStep } from '../audio/soundStore';

const STEP_LABEL: Readonly<Record<VolumeStep, string>> = { 0: 'Quiet', 1: 'Medium', 2: 'Loud' };
const STEP_ICON: Readonly<Record<VolumeStep, ReactNode>> = {
  0: <SpeakerNone size={24} weight="bold" aria-hidden="true" />,
  1: <SpeakerLow size={24} weight="bold" aria-hidden="true" />,
  2: <SpeakerHigh size={24} weight="bold" aria-hidden="true" />,
};

/**
 * The sound controls (decision D31): a Sound on/off switch, 3 volume steps (a radio group with arrow keys) and
 * the Music switch (ambience, default on, D35). Used by the header SoundToggle menu and the narrow-screen
 * header menu; a settings sheet can use it as is. It only reads and writes the sound store.
 */
export function SoundSettingsPanel({ firstRef }: { firstRef?: Ref<HTMLButtonElement> }) {
  const muted = useSoundStore((s) => s.muted);
  const volume = useSoundStore((s) => s.volume);
  const ambience = useSoundStore((s) => s.ambience);
  const radioRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const chooseVolume = (step: VolumeStep): void => {
    useSoundStore.getState().setVolume(step);
    radioRefs.current[step]?.focus();
    // A short preview at the new level (after the store change, so it plays at that level; silent when muted).
    getAudio().play('uiTap');
  };

  const onRadioKey = (event: KeyboardEvent<HTMLButtonElement>, step: VolumeStep): void => {
    const last = VOLUME_STEPS.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(last, step + 1);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, step - 1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;
    const target = VOLUME_STEPS[next ?? -1];
    if (target === undefined) return;
    event.preventDefault();
    chooseVolume(target);
  };

  return (
    <div className="sound-panel">
      <button
        ref={firstRef}
        type="button"
        role="switch"
        aria-checked={!muted}
        className={`nb-button sound-panel__switch${muted ? '' : ' sound-panel__switch--on'}`}
        onClick={() => useSoundStore.getState().toggleMuted()}
      >
        {muted ? <SpeakerSlash size={24} weight="bold" aria-hidden="true" /> : <SpeakerHigh size={24} weight="bold" aria-hidden="true" />}
        <span>Sound</span>
        <span className="sound-panel__state" aria-hidden="true">
          {muted ? 'Off' : 'On'}
        </span>
      </button>
      <div role="radiogroup" aria-label="Volume" className="sound-panel__steps">
        {VOLUME_STEPS.map((step) => (
          <button
            key={step}
            ref={(el) => {
              radioRefs.current[step] = el;
            }}
            type="button"
            role="radio"
            aria-checked={volume === step}
            tabIndex={volume === step ? 0 : -1}
            className={`nb-button sound-panel__step${volume === step ? ' sound-panel__step--on' : ''}`}
            onClick={() => chooseVolume(step)}
            onKeyDown={(event) => onRadioKey(event, step)}
          >
            {STEP_ICON[step]}
            <span>{STEP_LABEL[step]}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={ambience}
        className={`nb-button sound-panel__switch${ambience ? ' sound-panel__switch--on' : ''}`}
        onClick={() => useSoundStore.getState().setAmbience(!ambience)}
      >
        <MusicNotes size={24} weight="bold" aria-hidden="true" />
        <span>Music</span>
        <span className="sound-panel__state" aria-hidden="true">
          {ambience ? 'On' : 'Off'}
        </span>
      </button>
    </div>
  );
}
