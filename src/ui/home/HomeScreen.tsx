import { animate, stagger } from 'animejs';
import type { JSAnimation } from 'animejs';
import { CalendarCheck, Dna, GearSix, MapTrifold, Play, Question, Toolbox } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAudio } from '../../audio';
import { useDailyStore } from '../../daily/dailyRuntime';
import { dateKey } from '../../daily/dates';
import { dailyStatusLine } from '../../daily/statusLine';
import { useScreenStore } from '../../store/screenStore';
import { useSettingsSheetStore } from '../../store/settingsSheetStore';
import { useGameStore } from '../../store/useGameStore';
import { ArenaAtmosphere, ArenaBackdrop } from '../backdrop/ArenaBackdrop';
import { ThemeToggle } from '../theme/ThemeToggle';
import { playFromHome } from '../../tutorial/entry';
import { LessonsSheet } from '../../tutorial/LessonsSheet';
import { DARWIN_SUBTITLE, DARWIN_TITLE, notReadyMessage, visibleHomeSlots } from './homeSlots';
import { DarwinWarning } from './DarwinWarning';
import { Mascot } from './Mascot';

/** How long the "not ready yet" message stays. */
const NOTICE_MS = 3000;

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The front door (home-and-settings requirement 2). The sky and atmosphere of the game sit behind it (no 3D);
 * a mascot, one big Play button (lesson 1 the first time, then the campaign, D96), Campaign and Sandbox, the buttons of the next specs (not ready yet, D52), and
 * Settings and the theme switch in the corner. Settings is wired with the sheet in task 4.1.
 */
export function HomeScreen() {
  const goGame = useScreenStore((s) => s.goGame);
  // Today's puzzle has its own full-width button under Play (D113); the other slots stay in the row below.
  const allSlots = visibleHomeSlots();
  const dailySlot = allSlots.find((slot) => slot.id === 'daily');
  const slots = allSlots.filter((slot) => slot.id !== 'daily');
  // The small status under Today's puzzle (daily-puzzle requirement 4.1); the daily store refreshes it at midnight.
  const dailyState = useDailyStore((s) => s.status);
  const dailyStreak = useDailyStore((s) => s.streak);
  const dailyStars = useDailyStore((s) => s.saved.history.find((e) => e.date === dateKey(s.today))?.stars ?? 0);
  const dailyLine = dailyStatusLine(dailyState, dailyStars, dailyStreak);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // The calm entrance (requirement 7.3): each block rises 12 px and fades in, 60 ms apart, then the mascot bobs
  // slowly. anime.js on refs only (React never sets these transforms); nothing at all under reduced motion.
  const cornerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const mascotRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const blocks = [cornerRef.current, titleRef.current, mascotRef.current, ...Array.from(actionsRef.current?.children ?? [])].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('home__notice'),
    );
    const bobTarget = mascotRef.current?.querySelector('svg') ?? null;
    const animations: JSAnimation[] = [
      animate(blocks, {
        opacity: [0, 1],
        translateY: [12, 0],
        duration: 350,
        delay: stagger(60),
        ease: 'outQuad',
        // Hand the transform back to the stylesheet, or the buttons' pressed look (a CSS transform) would be overridden.
        onComplete: () => {
          for (const el of blocks) {
            el.style.removeProperty('transform');
            el.style.removeProperty('opacity');
          }
        },
      }),
    ];
    if (bobTarget) {
      animations.push(animate(bobTarget, { translateY: [0, -6], duration: 1400, delay: 800, loop: true, alternate: true, ease: 'inOutSine' }));
    }
    const onVisibility = (): void => {
      for (const a of animations) {
        if (document.hidden) a.pause();
        else a.play();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      for (const a of animations) a.cancel();
    };
  }, []);

  // Lesson 1 the first time (tutorial D68: `?tutorial=off` or `on` in the URL overrides it), else the board.
  const play = (): void => playFromHome();

  const sandbox = (): void => {
    // Already in the sandbox: keep the match as it is (picking it again would start a fresh one).
    if (useGameStore.getState().opponentId !== 'CUSTOM') useGameStore.getState().selectOpponent('CUSTOM');
    getAudio().play('playStart'); // after the edit, which cancels pending sounds
    goGame();
  };

  // The campaign map (D96: it took the place of the old Levels button).
  const campaign = (): void => {
    getAudio().play('uiTap');
    useScreenStore.getState().goAdventure();
  };

  // Darwin 1961, the original rules (darwin-1961 requirement 1.1). Its code is a separate download, fetched when the screen opens.
  // The button opens a warning first (the mode is for adults); "I'm ready" goes in.
  const [darwinWarningOpen, setDarwinWarningOpen] = useState(false);
  const darwin = (): void => {
    getAudio().play('uiTap');
    setDarwinWarningOpen(true);
  };
  const enterDarwin = (): void => {
    setDarwinWarningOpen(false);
    useScreenStore.getState().goDarwin();
  };

  const showNotice = (text: string): void => {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  };

  return (
    <div className="home">
      <ArenaBackdrop followGameScreen={false} />
      <ArenaAtmosphere followGameScreen={false} />
      <div className="home__content">
        <div ref={cornerRef} className="home__corner">
          <ThemeToggle />
          <button
            type="button"
            className="nb-button icon-button home__settings"
            aria-label="Settings"
            aria-haspopup="dialog"
            onClick={() => useSettingsSheetStore.getState().openSheet()}
          >
            <GearSix size={28} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <main className="home__main">
          <h1 ref={titleRef} className="home__title">Bumbergeist</h1>
          <Mascot rootRef={mascotRef} />
        </main>

        <div ref={actionsRef} className="home__actions">
          <button type="button" className="nb-button nb-button--go home__play" onClick={play}>
            <Play size={36} weight="fill" aria-hidden="true" />
            <span className="home__play-label">Play</span>
          </button>
          {dailySlot !== undefined && (
            <button type="button" className="nb-button home__button home__daily" onClick={dailySlot.onSelect}>
              <CalendarCheck size={26} weight="bold" aria-hidden="true" />
              <span className="home__daily-text">
                <span>{dailySlot.label}</span>
                <span className="home__slot-status">{dailyLine}</span>
              </span>
            </button>
          )}
          <button type="button" className="nb-button home__button home__daily home__darwin" onClick={darwin}>
            <Dna size={26} weight="bold" aria-hidden="true" />
            <span className="home__daily-text">
              <span>{DARWIN_TITLE}</span>
              <span className="home__slot-status">{DARWIN_SUBTITLE}</span>
            </span>
          </button>
          <div className="home__secondary">
            <button type="button" className="nb-button home__button" onClick={campaign}>
              <MapTrifold size={26} weight="bold" aria-hidden="true" />
              <span>Campaign</span>
            </button>
            <button type="button" className="nb-button home__button" onClick={sandbox}>
              <Toolbox size={26} weight="bold" aria-hidden="true" />
              <span>Sandbox</span>
            </button>
          </div>
          {slots.length > 0 && (
            <nav className="home__more" aria-label="More ways to play">
              {slots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  className={`nb-button home__button home__button--soon${slot.ready ? '' : ' home__button--not-ready'}`}
                  aria-disabled={slot.ready ? undefined : true}
                  onClick={slot.ready ? slot.onSelect : () => showNotice(notReadyMessage(slot))}
                >
                  {slot.id === 'tutorial' && <Question size={26} weight="bold" aria-hidden="true" />}
                  {slot.label}
                </button>
              ))}
            </nav>
          )}
          {/* The live region is always in the page, so a screen reader announces the text when it appears. */}
          <p className="home__notice" role="status" data-open={notice !== null}>
            {notice}
          </p>
        </div>
      </div>
      <LessonsSheet />
      <DarwinWarning open={darwinWarningOpen} onClose={() => setDarwinWarningOpen(false)} onConfirm={enterDarwin} />
    </div>
  );
}
