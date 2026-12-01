import { MusicNotes, SpeakerHigh, SpeakerNone, SpeakerSlash } from '@phosphor-icons/react';
import type { CSSProperties, Ref } from 'react';
import { getAudio } from '../audio';
import { useSoundStore } from '../audio/soundStore';

/**
 * The sound controls (decision D31): a Sound on/off switch, a volume slider (greyed out while Sound is off) and
 * the Music switch (ambience, default on, D35). Used by the header SoundToggle menu and the narrow-screen
 * header menu; a settings sheet can use it as is. It only reads and writes the sound store.
 */
export function SoundSettingsPanel({ firstRef }: { firstRef?: Ref<HTMLButtonElement> }) {
  const muted = useSoundStore((s) => s.muted);
  const volume = useSoundStore((s) => s.volume);
  const ambience = useSoundStore((s) => s.ambience);
  const percent = Math.round(volume * 100);

  // A short preview at the new level, when the thumb is let go or a key is released (silent when muted).
  const preview = (): void => getAudio().play('uiTap');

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
      <div className={`sound-panel__volume${muted ? ' sound-panel__volume--off' : ''}`}>
        <div className="sound-panel__volume-head">
          <label htmlFor="sound-volume">Volume</label>
          <span aria-hidden="true">{muted ? 'Sound is off' : `${percent}%`}</span>
        </div>
        <div className="sound-panel__slider-row">
          <SpeakerNone size={24} weight="bold" aria-hidden="true" />
          <input
            id="sound-volume"
            type="range"
            className="sound-panel__slider"
            aria-valuetext={muted ? 'Sound is off' : `${percent} percent`}
            min={0}
            max={100}
            step={1}
            value={percent}
            disabled={muted}
            style={{ '--fill': `${percent}%` } as CSSProperties}
            onChange={(event) => useSoundStore.getState().setVolume(Number(event.target.value) / 100)}
            onPointerUp={preview}
            onKeyUp={preview}
          />
          <SpeakerHigh size={24} weight="bold" aria-hidden="true" />
        </div>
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
