import { Sun, SunDim } from '@phosphor-icons/react';
import { useRef } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { LIGHT_LEVEL_SCALE, LIGHT_LEVELS } from '../../../store/lightLevel';
import type { LightLevel } from '../../../store/lightLevel';
import { useSettingsStore } from '../../../store/settingsStore';
import { useThemeStore } from '../../../store/themeStore';
import { FigureSolo } from '../../banner/WinnerArt';

const CHOICES: Readonly<Record<LightLevel, { readonly label: string; readonly icon: ReactNode }>> = {
  dim: { label: 'Dim', icon: <SunDim size={30} weight="bold" aria-hidden="true" /> },
  normal: { label: 'Normal', icon: <Sun size={30} weight="bold" aria-hidden="true" /> },
  bright: { label: 'Bright', icon: <Sun size={30} weight="fill" aria-hidden="true" /> },
};

/**
 * Light (home-and-settings requirement 9.1 and 9.6): three large radio buttons, each with an icon and a word, and a
 * small live preview. The sheet covers most of a phone, so the board cannot be seen while choosing; the preview is
 * a pair of tiles with the player's mother, brightened by the same factor the scene's fill light gets. The choice
 * is applied at once and saved through the settings store; the stage follows it by ref (`ThemedStage`).
 */
export function LightControl() {
  const level = useSettingsStore((s) => s.lightLevel);
  const themeId = useThemeStore((s) => s.themeId);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const choose = (index: number): void => {
    const next = LIGHT_LEVELS[index];
    if (next === undefined) return;
    useSettingsStore.getState().setLightLevel(next);
    refs.current[index]?.focus();
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const last = LIGHT_LEVELS.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(last, index + 1);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, index - 1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = last;
    if (next === null) return;
    event.preventDefault();
    choose(next);
  };

  return (
    <div className="settings-light">
      <h4 className="settings-subheading" id="settings-light-heading">
        Light
      </h4>
      <div className="settings-light__row">
        <div role="radiogroup" aria-labelledby="settings-light-heading" className="settings-light__choices">
          {LIGHT_LEVELS.map((value, i) => {
            const on = level === value;
            return (
              <button
                key={value}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                className={`nb-button settings-radio settings-light__choice${on ? ' settings-radio--on' : ''}`}
                onClick={() => choose(i)}
                onKeyDown={(event) => onKey(event, i)}
              >
                {CHOICES[value].icon}
                <span className="settings-radio__label">{CHOICES[value].label}</span>
              </button>
            );
          })}
        </div>
        {/* Decoration only: the radio buttons already say the choice. */}
        <div className="settings-light__preview" aria-hidden="true" style={{ '--light-scale': LIGHT_LEVEL_SCALE[level] } as CSSProperties}>
          <FigureSolo themeId={themeId} species="PLAYER" />
        </div>
      </div>
    </div>
  );
}
