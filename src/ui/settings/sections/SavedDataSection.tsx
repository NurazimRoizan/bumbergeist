import { useEffect, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useSoundStore } from '../../../audio/soundStore';
import { getBrowserEnumerableStorage } from '../../../store/resetSavedData';
import { useScreenStore } from '../../../store/screenStore';
import { useSettingsSheetStore } from '../../../store/settingsSheetStore';
import { useSettingsStore } from '../../../store/settingsStore';
import { useThemeStore } from '../../../store/themeStore';
import { createHoldConfirm } from '../holdConfirm';
import type { HoldConfirm, HoldState } from '../holdConfirm';
import { resetApp } from '../resetApp';
import { tutorialController } from '../../../tutorial/tutorialRuntime';
import { useCampaignStore } from '../../../campaign/campaignRuntime';
import { useDailyStore } from '../../../daily/dailyRuntime';
import { resetDarwinInMemory } from '../../../store/darwinResetHook';
import { mapScroll } from '../../adventure/nodeLabel';

const TEXT: Readonly<Record<HoldState, string>> = {
  idle: 'Hold the button for one second to erase your saved choices.',
  holding: 'Keep holding...',
  hint: 'Keep holding the button to erase. A quick tap does nothing.',
  armed: 'Press again to confirm.',
};

const resetEverything = (): void => {
  const storage = getBrowserEnumerableStorage();
  resetApp({
    tutorial: tutorialController,
    campaign: useCampaignStore.getState(),
    daily: useDailyStore.getState(),
    darwin: { reset: resetDarwinInMemory },
    settings: useSettingsStore.getState(),
    theme: useThemeStore.getState(),
    sound: useSoundStore.getState(),
    screen: useScreenStore.getState(),
    storage,
  });
  mapScroll.forget(); // the Adventure map opens on level 1 again
  useSettingsSheetStore.getState().closeSheet();
};

/**
 * Saved data (requirement 4.3): one destructive button that needs a deliberate action. A pointer must hold for
 * about a second (a ring fills); a keyboard or a screen reader presses once to arm and once more to confirm.
 * A plain tap only shows how to confirm. The timing is `holdConfirm.ts`; this is the thin React side.
 */
export function SavedDataSection() {
  const [hold] = useState<HoldConfirm>(() =>
    createHoldConfirm({
      onConfirm: resetEverything,
      timers: { set: (callback, ms) => window.setTimeout(callback, ms), clear: (handle) => window.clearTimeout(handle as number) },
    }),
  );
  useEffect(() => () => hold.dispose(), [hold]);
  const state = useSyncExternalStore(hold.subscribe, hold.getState);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0) return;
    hold.pressStart();
  };
  // Enter, Space and a screen reader's activation arrive as a click with no pointer (`detail` is 0).
  const onClick = (event: { detail: number }): void => {
    if (event.detail === 0) hold.keyActivate();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    // A held-down key repeats; only the first press counts.
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  };

  return (
    <div className="settings-saved">
      <button
        type="button"
        className={`nb-button settings-reset settings-reset--${state}`}
        onPointerDown={onPointerDown}
        onPointerUp={() => hold.pressEnd()}
        onPointerLeave={() => hold.cancel()}
        onPointerCancel={() => hold.cancel()}
        onContextMenu={(event) => event.preventDefault()}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <span className="settings-reset__fill" aria-hidden="true" />
        <span className="settings-reset__label">{state === 'armed' ? 'Press again to confirm' : 'Reset saved data'}</span>
      </button>
      <p className="settings-note" role="status">
        {TEXT[state]}
      </p>
    </div>
  );
}
