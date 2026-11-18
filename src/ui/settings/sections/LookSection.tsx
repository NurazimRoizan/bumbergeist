import { Bathtub, Ghost } from '@phosphor-icons/react';
import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { useThemeStore } from '../../../store/themeStore';
import { LightControl } from './LightControl';
import type { ThemeId } from '../../theme/themes';

const CHOICES: readonly { readonly id: ThemeId; readonly label: string; readonly icon: ReactNode }[] = [
  { id: 'spooky-dark', label: 'Spooky', icon: <Ghost size={30} weight="bold" aria-hidden="true" /> },
  { id: 'bath-light', label: 'Bath time', icon: <Bathtub size={30} weight="bold" aria-hidden="true" /> },
];

/**
 * Look (requirement 3.3): the two themes as two large radio buttons. A choice changes the theme at once through
 * the theme store, so the page and the scene transition as usual. The Light control (LightControl) sits under them.
 */
export function LookSection() {
  const themeId = useThemeStore((s) => s.themeId);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const choose = (index: number): void => {
    const choice = CHOICES[index];
    if (!choice) return;
    useThemeStore.getState().setTheme(choice.id);
    refs.current[index]?.focus();
  };

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(CHOICES.length - 1, index + 1);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, index - 1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = CHOICES.length - 1;
    if (next === null) return;
    event.preventDefault();
    choose(next);
  };

  return (
    <div className="settings-look">
      <div role="radiogroup" aria-label="Theme" className="settings-radios">
        {CHOICES.map((choice, i) => {
          const on = themeId === choice.id;
          return (
            <button
              key={choice.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              className={`nb-button settings-radio${on ? ' settings-radio--on' : ''}`}
              onClick={() => choose(i)}
              onKeyDown={(event) => onKey(event, i)}
            >
              {choice.icon}
              <span className="settings-radio__label">{choice.label}</span>
            </button>
          );
        })}
      </div>
      <LightControl />
    </div>
  );
}
