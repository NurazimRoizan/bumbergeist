import { animate } from 'animejs';
import { BookOpen, House, Star } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getAudio } from '../../audio';
import { useCampaignStore } from '../../campaign/campaignRuntime';
import { CHAPTERS, LEVELS, levelById } from '../../campaign/levels';
import { currentLevelId, recordOf, unlockedLevels } from '../../campaign/progress';
import type { CampaignLevel } from '../../campaign/types';
import { useScreenStore } from '../../store/screenStore';
import { LessonsSheet } from '../../tutorial/LessonsSheet';
import { useLessonsSheetStore } from '../../tutorial/lessonsSheetStore';
import { useTutorialStore } from '../../tutorial/tutorialStore';
import { hasSeenTutorial } from '../../tutorial/tutorialStorage';
import { ArenaAtmosphere, ArenaBackdrop } from '../backdrop/ArenaBackdrop';
import { LevelCard } from './LevelCard';
import { LevelNode } from './LevelNode';
import { mapScroll } from './nodeLabel';
import type { NodeState } from './nodeLabel';
import { MIN_MAP_WIDTH, mapLayout, scrollToCentre } from './mapLayout';

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How long the "locked" line stays. */
const NOTICE_MS = 2500;

/**
 * The Adventure screen (campaign requirement 6): the game's sky behind a vertical path of levels from the bottom up,
 * grouped by chapter, with the Learn node (the lessons, D78) at the very start. Only the map scrolls; the header with
 * the Home button stays. An open node opens its card; a locked one says why in a short line.
 */
export function AdventureScreen() {
  const progress = useCampaignStore((s) => s.progress);
  const tutorialProgress = useTutorialStore((s) => s.progress);
  const goHome = useScreenStore((s) => s.goHome);
  const goGame = useScreenStore((s) => s.goGame);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number>(MIN_MAP_WIDTH);
  const [chosen, setChosen] = useState<CampaignLevel | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  const open = useMemo(() => unlockedLevels(progress), [progress]);
  const learnHighlighted = !hasSeenTutorial(tutorialProgress);
  // Until lesson 1 is done or skipped only the Learn node is highlighted (D93).
  const currentId = useMemo(() => (learnHighlighted ? null : currentLevelId(progress)), [progress, learnHighlighted]);
  const map = useMemo(() => mapLayout(LEVELS, width, { currentId }), [width, currentId]);
  const totalStars = LEVELS.reduce((sum, level) => sum + recordOf(progress, level.id).stars, 0);

  // The map follows the width of its scroll box (plain layout state, not in a render loop).
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return undefined;
    const measure = (): void => setWidth(box.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // On open: back to where the player was, or the current node in the middle the first time.
  const placed = useRef(false);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    // Wait for the measured width, so the first scroll uses the real layout.
    if (!box || placed.current || width !== box.clientWidth) return;
    placed.current = true;
    const saved = mapScroll.get();
    if (saved !== null) {
      box.scrollTop = saved;
      return;
    }
    const target = map.nodes.find((n) => n.current) ?? map.learn;
    box.scrollTop = scrollToCentre(target.y, box.clientHeight, map.height);
  }, [map, width]);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // A slow breathing ring round the highlighted node (task 4.3): anime.js on the ring's own element, so React never
  // sets its transform and the button's pressed look is untouched; once every 1.6 s, far under 3 flashes a second;
  // nothing under reduced motion.
  const mapRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const halos = mapRef.current?.querySelectorAll<HTMLElement>('.level-node__halo');
    if (!halos || halos.length === 0) return undefined;
    const animation = animate(halos, { scale: [1, 1.12], opacity: [0.9, 0.25], duration: 1600, loop: true, alternate: true, ease: 'inOutSine' });
    const onVisibility = (): void => {
      if (document.hidden) animation.pause();
      else animation.play();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      animation.cancel();
    };
  }, [currentId, learnHighlighted]);

  const remember = (): void => {
    if (scrollRef.current) mapScroll.set(scrollRef.current.scrollTop);
  };

  const showNotice = (text: string): void => {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const select = (id: string): void => {
    const level = levelById(id);
    if (!level) return;
    if (!open.has(id)) {
      showNotice(`Win level ${level.number - 1} first!`);
      return;
    }
    getAudio().play('uiTap');
    setChosen(level);
  };

  const play = (level: CampaignLevel): void => {
    setChosen(null);
    if (!useCampaignStore.getState().startLevel(level.id)) return;
    remember();
    getAudio().play('playStart'); // after the edit, which cancels pending sounds
    goGame();
  };

  const stateOf = (id: string): NodeState => (!open.has(id) ? 'locked' : id === currentId ? 'current' : 'open');

  return (
    <div className="adventure">
      <ArenaBackdrop followGameScreen={false} />
      <ArenaAtmosphere followGameScreen={false} />
      <header className="adventure__header">
        <button
          type="button"
          className="nb-button icon-button adventure__home"
          aria-label="Home"
          onClick={() => {
            remember();
            goHome();
          }}
        >
          <House size={28} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="adventure__title">Campaign</h1>
        <p className="adventure__total" aria-label={`${totalStars} stars of ${LEVELS.length * 3}`}>
          <Star size={22} weight="fill" aria-hidden="true" className="level-node__star--on" />
          <span aria-hidden="true">{totalStars}</span>
        </p>
      </header>
      <div ref={scrollRef} className="adventure__scroll" onScroll={remember}>
        <div ref={mapRef} className="adventure__map" style={{ width: map.width, height: map.height }}>
          <svg className="adventure__path" width={map.width} height={map.height} aria-hidden="true">
            <path d={map.path} className="adventure__path-line" />
          </svg>
          {map.banners.map((banner) => (
            <p key={banner.chapter} className="adventure__banner" style={{ top: banner.y, height: banner.height }}>
              <span>
                Chapter {banner.chapter}: {CHAPTERS.find((c) => c.number === banner.chapter)?.name ?? ''}
              </span>
            </p>
          ))}
          <button
            type="button"
            className={`nb-button level-node level-node--learn${learnHighlighted ? ' level-node--current' : ''}`}
            style={{ left: map.learn.x - map.learn.size / 2, top: map.learn.y - map.learn.size / 2, width: map.learn.size, height: map.learn.size }}
            aria-label={`Learn: the lessons${learnHighlighted ? ', start here' : ''}`}
            aria-haspopup="dialog"
            onClick={() => {
              getAudio().play('uiTap');
              useLessonsSheetStore.getState().openSheet();
            }}
          >
            {learnHighlighted && <span className="level-node__halo" aria-hidden="true" />}
            <BookOpen size={28} weight="bold" aria-hidden="true" />
            <span className="level-node__caption" aria-hidden="true">
              Learn
            </span>
          </button>
          <ol className="adventure__levels">
            {map.nodes.map((node) => (
              <li key={node.id}>
                <LevelNode node={node} state={stateOf(node.id)} stars={recordOf(progress, node.id).stars} onSelect={select} />
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="adventure__notice" role="status" data-open={notice !== null}>
        {notice}
      </p>
      <LevelCard level={chosen} progress={progress} onClose={() => setChosen(null)} onPlay={play} />
      <LessonsSheet />
    </div>
  );
}
