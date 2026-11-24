import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { suspendIdle, resumeIdle } from '../../scene/critters/idle';
import { CoachOverlay } from '../../tutorial/CoachOverlay';
import { setGameScreenHidden } from '../../scene/pageActivity';
import { useScreenStore } from '../../store/screenStore';
import type { Screen } from '../../store/screenStore';
import { useSettingsSheetStore } from '../../store/settingsSheetStore';
import { useGameStore } from '../../store/useGameStore';
import { AdventureScreen } from '../adventure/AdventureScreen';
import { DailyScreen } from '../daily/DailyScreen';
import { HomeScreen } from '../home/HomeScreen';
import { useBoardLoadingView } from '../loading/boardLoading';
import { LoadingScreen } from '../loading/LoadingScreen';
import { SettingsSheet } from '../settings/SettingsSheet';
import { GameErrorBoundary } from './GameErrorBoundary';
import { GoHomeConfirm } from './GoHomeConfirm';
import { startHistorySync, wantsDarwinOnStart } from './historySync';
import { darwinGameInProgress, pauseDarwin, resumeDarwin } from '../../store/darwinResetHook';
import { useAppStartLoading, useGameMount } from './useShellLoading';
import { boardLoading } from '../loading/boardLoading';

/**
 * The game screen (header, the 3D scene, the dock) is its own script chunk, so the home screen paints from a small
 * first chunk (home-and-settings open question 14). Its download starts as soon as the home screen is up, in the
 * background; the board loading screen covers whatever is left of the wait.
 */
const loadGameScreen = () => import('../AppLayout').then((module) => ({ default: module.AppLayout }));
const AppLayout = lazy(loadGameScreen);

/** Darwin 1961 is its own chunk too, so the kids' game never downloads its engine (darwin-1961 design 10). */
const DarwinScreen = lazy(() => import('../darwin/DarwinScreen'));


/** The main control of each screen, which takes the focus when the screen opens (requirement 1.7). */
const MAIN_FOCUS_SELECTOR: Readonly<Record<Screen, string>> = {
  home: '.home__play',
  game: '.dock .nb-button--go',
  adventure: '.adventure .level-node--current',
  daily: '.daily .daily__play',
  darwin: '.darwin .darwin__play',
};

/**
 * Chooses the screen (home-and-settings design section 3). The home screen is only in the tree while it shows.
 * The game screen is mounted on the first visit (so the home screen paints before any 3D work) and then stays
 * mounted, `hidden` and `inert` while the home screen is up, so the match, the belt, the selection, the undo
 * history and the 3D scene survive trips home.
 *
 * While the game screen is covered it is also paused: the canvas stops drawing (`GameCanvas` reads the screen),
 * the ambient loops stop (`pageActivity`, plus the `screen` reason of the critters' idle loops) and a running
 * match is paused, exactly as when the tab is hidden. None of this goes through React state or `useFrame`.
 *
 * Browser Back on the game screen asks first (D45): `historySync` reports the request, the match is paused, and
 * `GoHomeConfirm` lets the player go home or keep playing.
 *
 * Loading (requirement 8): the app-start screen continues the splash until the home screen is drawn and the font
 * is in; the first entry to the game shows "Getting the board ready..." at once (D55) until the board has drawn
 * its first frame, and a failure shows the friendly message with Try again.
 */
export function AppShell() {
  const screen = useScreenStore((s) => s.screen);
  const gameMounted = useGameMount(screen);
  const appStart = useAppStartLoading();
  const board = useBoardLoadingView();

  // Fetch the game screen's code in the background once the home screen is up, so Play usually finds it ready.
  useEffect(() => {
    if (appStart !== 'gone') return undefined;
    const handle = window.setTimeout(() => void loadGameScreen().catch(() => undefined), 0);
    return () => window.clearTimeout(handle);
  }, [appStart]);

  const [confirmOpen, setConfirmOpen] = useState(false);
  // The dialog also reports `close` after it was closed from here, so the answers are guarded by this ref.
  const asked = useRef(false);
  // True when the question paused a running match, so keeping on playing can start it again.
  const pausedByQuestion = useRef(false);
  // Which screen asked: the kids' game or Darwin 1961 (D130).
  const askedFor = useRef<'game' | 'darwin'>('game');

  useEffect(() => {
    const apply = (current: Screen): void => {
      const covered = current !== 'game';
      setGameScreenHidden(covered);
      if (covered) {
        suspendIdle('screen');
        useGameStore.getState().pause(); // a running match is paused; it stays paused when the player comes back
      } else {
        resumeIdle('screen');
      }
    };
    apply(useScreenStore.getState().screen);
    const stopScreen = useScreenStore.subscribe((state, previous) => {
      if (state.screen !== previous.screen) apply(state.screen);
    });
    // Opening the settings pauses a running match, like leaving the game screen does (requirement 3.7).
    const stopSheet = useSettingsSheetStore.subscribe((state, previous) => {
      if (state.open && !previous.open) useGameStore.getState().pause();
    });
    return () => {
      stopScreen();
      stopSheet();
    };
  }, []);

  useEffect(
    () =>
      startHistorySync({
        history: window.history,
        window,
        screenStore: useScreenStore,
        darwinInProgress: darwinGameInProgress,
        onBackRequest(screen) {
          if (!asked.current) {
            askedFor.current = screen;
            if (screen === 'darwin') pausedByQuestion.current = pauseDarwin();
            else {
              pausedByQuestion.current = useGameStore.getState().playback === 'playing';
              useGameStore.getState().pause();
            }
          }
          asked.current = true;
          setConfirmOpen(true);
        },
      }),
    [],
  );

  // `?darwin` opens Darwin 1961 once the app has started (after the history sync, which keeps reloads on home).
  useEffect(() => {
    if (wantsDarwinOnStart(window.location.search)) useScreenStore.getState().goDarwin();
  }, []);

  const closeQuestion = useCallback((): boolean => {
    if (!asked.current) return false;
    asked.current = false;
    setConfirmOpen(false);
    return true;
  }, []);

  const keepPlaying = useCallback((): void => {
    if (!closeQuestion()) return;
    if (pausedByQuestion.current) {
      if (askedFor.current === 'darwin') resumeDarwin();
      else useGameStore.getState().play();
    }
    pausedByQuestion.current = false;
  }, [closeQuestion]);

  const goHome = useCallback((): void => {
    if (!closeQuestion()) return;
    pausedByQuestion.current = false; // stays paused, like any trip home
    useScreenStore.getState().goHome();
  }, [closeQuestion]);

  // The new screen's main control takes the focus once it exists (the game screen is mounted a moment after the
  // screen changes). Not at the first render, and React's development double run of effects does not count.
  const shownScreen = useRef(screen);
  const focusPending = useRef(false);
  useEffect(() => {
    if (shownScreen.current !== screen) {
      shownScreen.current = screen;
      focusPending.current = true;
    }
    if (!focusPending.current) return;
    const target = document.querySelector<HTMLElement>(MAIN_FOCUS_SELECTOR[screen]);
    if (target) {
      target.focus();
      focusPending.current = false;
    }
  }, [screen, gameMounted]);

  return (
    <>
      {screen === 'home' && <HomeScreen />}
      {screen === 'adventure' && <AdventureScreen />}
      {screen === 'daily' && <DailyScreen />}
      {screen === 'darwin' && (
        <Suspense fallback={null}>
          <DarwinScreen />
        </Suspense>
      )}
      {gameMounted && (
        <div className="screen-host" hidden={screen !== 'game'} inert={screen !== 'game'}>
          <GameErrorBoundary onError={() => boardLoading.fail()}>
            <Suspense fallback={null}>
              <AppLayout />
            </Suspense>
          </GameErrorBoundary>
        </div>
      )}
      <GoHomeConfirm open={confirmOpen} onStay={keepPlaying} onGoHome={goHome} />
      <SettingsSheet />
      <CoachOverlay />
      {board.visible && <LoadingScreen message="board" failed={board.phase === 'failed'} />}
      {appStart !== 'gone' && <LoadingScreen message="app" leaving={appStart === 'leaving'} />}
    </>
  );
}
