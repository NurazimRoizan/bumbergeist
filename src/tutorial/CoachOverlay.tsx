import { HandPointing, SkipForward } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useScreenStore } from '../store/screenStore';
import { useBoardLoadingView } from '../ui/loading/boardLoading';
import { useSpeciesName } from '../ui/theme/useSpeciesName';
import { Guide } from './Guide';
import { nextLessonId, stepsFor } from './lessonScripts';
import { bob, breathe, riseIn, settleIn, stopMotion } from './motion';
import { insideSafeArea, overlaps, placeBubble, spotlightRect } from './placement';
import type { Rect, Size } from './placement';
import { StepPicture } from './StepPicture';
import { isWaitingToAppear } from './tutorialReducer';
import { tutorialController } from './tutorialRuntime';
import { useTutorialStore } from './tutorialStore';
import { asksForTap, fillText } from './tutorialScript';
import type { TutorialStep } from './tutorialScript';
import { useAnchorRect, useElementRect, useInsets, useViewport } from './useCoachGeometry';

/** How far the spotlight ring is drawn outside the anchor. */
const SPOT_PADDING = 8;
/** The corner radius of a spotlight hole; the same as the ring's (`--radius-md`). */
const SPOT_RADIUS = 18;
const HAND_SIZE = 56;
const SKIP_WIDTH = 88;
const SKIP_HEIGHT = 48;
const SKIP_GAP = 8;
/** Guess for the bubble's size until it has been measured (so the first frame is not far off). */
const FIRST_BUBBLE: Size = { width: 320, height: 150 };

/**
 * The coach overlay (tutorial requirement 6, design section 6): a dimmed screen with a spotlight on the element the
 * step points at, a hand, and a bubble from the guide with a picture, the words and a Next button for steps that only
 * explain. Strict guidance (D61): everything outside the spotlight is blocked, the header's Home and Settings
 * included; Skip and Escape are always there. It appears once the game screen is showing and the board has loaded.
 */
export function CoachOverlay() {
  const status = useTutorialStore((s) => s.run.status);
  const lessonId = useTutorialStore((s) => (s.run.status === 'running' ? s.run.lessonId : ''));
  const stepIndex = useTutorialStore((s) => (s.run.status === 'running' ? s.run.step : -1));
  const screen = useScreenStore((s) => s.screen);
  const board = useBoardLoadingView();

  // Not before the first board has drawn: the anchors do not exist yet, and the loading screen is still up (D55).
  // The phase stays 'ready' for the rest of the visit, because the board loads only once.
  if (status !== 'running' || screen !== 'game' || board.phase !== 'ready') return null;
  const steps = stepsFor(lessonId);
  const step = steps[stepIndex];
  if (step === undefined) return null;
  const isLast = stepIndex === steps.length - 1;
  return createPortal(<Coach step={step} isLast={isLast} following={isLast ? nextLessonId(lessonId) : null} />, document.body);
}

function Coach({ step, isLast, following }: { step: TutorialStep; isLast: boolean; following: string | null }) {
  const hint = useTutorialStore((s) => (s.run.status === 'running' ? s.run.hint : 0));
  const nudge = useTutorialStore((s) => s.run.status === 'running' && s.run.nudge);
  const watching = useTutorialStore((s) => s.run.status === 'running' && isWaitingToAppear(s.run, stepsFor(s.run.lessonId)));
  if (watching) return <Watching />;
  return <CoachStep step={step} isLast={isLast} following={following} hint={hint} nudge={nudge} />;
}

/**
 * While the child watches the starting belt fail, nothing covers the board: only the blockers (strict guidance) and
 * Skip, in the arena's corner. The next step appears, and the match pauses, when the failure happens.
 */
function Watching() {
  const arena = useAnchorRect('arena');
  const skip = useCallback(() => tutorialController.skip(), []);
  const left = arena === null ? 8 : arena.x + arena.width - SKIP_WIDTH - 8;
  const top = arena === null ? 8 : arena.y + arena.height - SKIP_HEIGHT - 8;
  return (
    <div className="coach" role="dialog" aria-label="How to play" aria-modal="false" onPointerDown={(event) => event.stopPropagation()}>
      <div className="coach__blocker" style={{ left: 0, top: 0, width: '100%', height: '100%' }} />
      <button type="button" className="nb-button coach__skip" style={{ left, top, width: SKIP_WIDTH, height: SKIP_HEIGHT }} onClick={skip}>
        <SkipForward size={20} weight="bold" aria-hidden="true" />
        <span>Skip</span>
      </button>
    </div>
  );
}

interface CoachStepProps {
  step: TutorialStep;
  isLast: boolean;
  /** The lesson after this one, offered on the last step (D64), or null. */
  following: string | null;
  hint: number;
  nudge: boolean;
}

function CoachStep({ step, isLast, following, hint, nudge }: CoachStepProps) {
  const mine = useSpeciesName('PLAYER');
  const theirs = useSpeciesName('ENEMY');
  const text = fillText(nudge && step.nudge !== undefined ? step.nudge : step.text, { mine, theirs });

  const viewport = useViewport();
  const insets = useInsets();
  // The step's own anchor, or its fallback while that is not in the page (the cross closes after a wrong tap).
  const primaryRect = useAnchorRect(step.anchor);
  const fallbackRect = useAnchorRect(step.fallbackAnchor ?? 'none');
  const anchorRect = primaryRect ?? fallbackRect;
  const spot: Rect | null = anchorRect === null ? null : spotlightRect(anchorRect, SPOT_PADDING, viewport);
  // A second spotlight (the board while the child watches the spotted chip): it is lit, but cannot be tapped.
  const extraRect = useAnchorRect(step.alsoSpot ?? 'none');
  const extraSpot: Rect | null = extraRect === null || spot === null ? null : spotlightRect(extraRect, SPOT_PADDING, viewport);
  const spots = [spot, extraSpot].filter((r): r is Rect => r !== null);

  const bubbleRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [bubbleSize, setBubbleSize] = useState<Size>(FIRST_BUBBLE);
  // The bubble's size decides where it goes, so it is measured (and measured again when its text changes).
  useEffect(() => {
    const element = bubbleRef.current;
    if (element === null) return undefined;
    const observer = new ResizeObserver(() => {
      const box = element.getBoundingClientRect();
      setBubbleSize((previous) =>
        Math.abs(previous.width - box.width) < 0.5 && Math.abs(previous.height - box.height) < 0.5 ? previous : { width: box.width, height: box.height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Each new step: the bubble rises in (before the first paint, so it never shows finished for a frame).
  useLayoutEffect(() => {
    const element = bubbleRef.current;
    if (element === null) return undefined;
    const animation = riseIn(element);
    return () => stopMotion([animation]);
  }, [step.id]);

  const place = placeBubble(spot, bubbleSize, viewport, insets, { prefer: step.bubble, avoid: extraSpot === null ? [] : [extraSpot] });
  const bubbleRect: Rect = { x: place.x, y: place.y, width: bubbleSize.width, height: bubbleSize.height };

  // A step that only explains takes taps on Next (or on the bubble); the others take the child's own tap on the
  // spotlighted control. Strict: only those steps open a hole in the blockers, and only as big as the control.
  const explains = step.waitFor === 'next';
  // The hand only where the child must tap the lit control; on the steps where the child only looks, the ring breathes.
  const tap = asksForTap(step);
  const hole = anchorRect !== null && !explains ? anchorRect : null;

  // Skip stays with the bubble, right-aligned just below it (or above it when there is no room), and never covers the
  // spotlight, so it does not sit on top of the header's own buttons (a tap meant for the gear must not skip).
  const skipSpot = (() => {
    const x = bubbleRect.x + bubbleRect.width - SKIP_WIDTH;
    const candidates: Rect[] = [
      { x, y: bubbleRect.y + bubbleRect.height + SKIP_GAP, width: SKIP_WIDTH, height: SKIP_HEIGHT },
      { x, y: bubbleRect.y - SKIP_GAP - SKIP_HEIGHT, width: SKIP_WIDTH, height: SKIP_HEIGHT },
      { x: bubbleRect.x + bubbleRect.width + SKIP_GAP, y: bubbleRect.y, width: SKIP_WIDTH, height: SKIP_HEIGHT },
      { x: bubbleRect.x - SKIP_GAP - SKIP_WIDTH, y: bubbleRect.y, width: SKIP_WIDTH, height: SKIP_HEIGHT },
      { x: insets.left, y: insets.top, width: SKIP_WIDTH, height: SKIP_HEIGHT },
      { x: viewport.width - SKIP_WIDTH - insets.right, y: viewport.height - SKIP_HEIGHT - insets.bottom, width: SKIP_WIDTH, height: SKIP_HEIGHT },
    ];
    const clear = (c: Rect): boolean => insideSafeArea(c, viewport, insets) && spots.every((s) => !overlaps(c, s)) && !overlaps(c, bubbleRect);
    return candidates.find(clear) ?? candidates[0]!;
  })();
  // The hand points up at the control: at the one part the step names (the Down arrow), else at the spotlight's lower
  // right corner. Kept on the screen. The fingertip of the icon is near 40% of its width.
  const pointRect = useElementRect(step.pointAt !== undefined && primaryRect !== null ? `[data-tour="${step.anchor}"] ${step.pointAt}` : null);
  const handLeft =
    pointRect !== null
      ? pointRect.x + pointRect.width / 2 - HAND_SIZE * 0.4
      : spot === null
        ? 0
        : spot.x + spot.width - HAND_SIZE - 6;
  const handTopRaw = pointRect !== null ? pointRect.y + pointRect.height * 0.6 : spot === null ? 0 : spot.y + spot.height - HAND_SIZE * 0.7;
  const handX = Math.min(Math.max(handLeft, 4), viewport.width - HAND_SIZE - 4);
  const handY = Math.min(handTopRaw, viewport.height - HAND_SIZE - 4);

  const advance = useCallback(() => tutorialController.next(), []);
  const nextLesson = useCallback(() => void tutorialController.nextLesson(), []);
  const skip = useCallback(() => tutorialController.skip(), []);

  // Escape skips on a desktop keyboard (requirement 1.3), unless a dialog is open and wants the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]') !== null) return;
      tutorialController.skip();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Focus follows the step: Next for an explaining step, the control itself for the others (requirement 7.1).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (explains) {
        nextRef.current?.focus({ preventScroll: true });
        return;
      }
      const anchor = step.anchor === 'none' ? null : document.querySelector<HTMLElement>(`[data-tour="${step.anchor}"]`);
      const target = anchor?.matches('button, [tabindex]') ? anchor : anchor?.querySelector<HTMLElement>('button:not([disabled])');
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [step.id, step.anchor, explains]);

  return (
    // Taps on the overlay must not reach the document, where the belt editor closes itself on any tap elsewhere.
    <div className={`coach${hint >= 1 ? ' coach--hint' : ''}`} role="dialog" aria-label="How to play" aria-modal="false" onPointerDown={(event) => event.stopPropagation()}>
      <Dim spots={spots} viewport={viewport} />
      {spot !== null && <Spot key={step.id} rect={spot} breathing={!tap} />}
      {extraSpot !== null && <Spot key={`${step.id}-also`} rect={extraSpot} breathing={!tap} />}

      {hole === null ? (
        <div className="coach__blocker" style={{ left: 0, top: 0, width: '100%', height: '100%' }} />
      ) : (
        <>
          <div className="coach__blocker" style={{ left: 0, top: 0, width: '100%', height: Math.max(0, hole.y) }} />
          <div className="coach__blocker" style={{ left: 0, top: hole.y + hole.height, width: '100%', height: Math.max(0, viewport.height - hole.y - hole.height) }} />
          <div className="coach__blocker" style={{ left: 0, top: hole.y, width: Math.max(0, hole.x), height: hole.height }} />
          <div className="coach__blocker" style={{ left: hole.x + hole.width, top: hole.y, width: Math.max(0, viewport.width - hole.x - hole.width), height: hole.height }} />
        </>
      )}

      <div
        ref={bubbleRef}
        className={`coach__bubble${nudge ? ' coach__bubble--nudge' : ''}`}
        style={{ left: place.x, top: place.y }}
        onClick={explains ? advance : undefined}
      >
        <div className="coach__row">
          <Guide />
          <StepPicture picture={step.picture} />
          <p className="coach__text">{text}</p>
        </div>
        {explains && (
          <div className="coach__buttons">
            {isLast && following !== null && (
              <button ref={nextRef} type="button" className="nb-button nb-button--go coach__next" onClick={(event) => {
                  event.stopPropagation();
                  nextLesson();
                }}>
                Next lesson
              </button>
            )}
            <button
              ref={isLast && following !== null ? undefined : nextRef}
              type="button"
              className={`nb-button coach__next${isLast && following !== null ? ' coach__next--quiet' : ' nb-button--go'}`}
              onClick={(event) => {
                event.stopPropagation(); // the bubble itself also advances on a tap
                advance();
              }}
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        )}
      </div>

      {spot !== null && tap && <Hand left={handX} top={handY} />}

      <button type="button" className="nb-button coach__skip" style={{ left: skipSpot.x, top: skipSpot.y, width: SKIP_WIDTH, height: SKIP_HEIGHT }} onClick={skip}>
        <SkipForward size={20} weight="bold" aria-hidden="true" />
        <span>Skip</span>
      </button>

      <p className="coach__live" role="status" aria-live="polite">
        {text}
      </p>
    </div>
  );
}

/**
 * The dim layer: the whole screen darkened except for a rounded hole over each spotlight. An SVG mask, because the
 * spotlights may be two (the board and the spotted chip) and one huge box-shadow per box would darken the other box.
 */
function Dim({ spots, viewport }: { spots: readonly Rect[]; viewport: Size }) {
  const maskId = useId();
  return (
    <svg className="coach__dim" width={viewport.width} height={viewport.height} aria-hidden="true" focusable="false">
      <defs>
        <mask id={maskId}>
          <rect className="coach__mask-show" x={0} y={0} width={viewport.width} height={viewport.height} />
          {spots.map((r, i) => (
            <rect key={i} className="coach__mask-hole" x={r.x} y={r.y} width={r.width} height={r.height} rx={SPOT_RADIUS} ry={SPOT_RADIUS} />
          ))}
        </mask>
      </defs>
      <rect className="coach__dim-fill" x={0} y={0} width={viewport.width} height={viewport.height} mask={`url(#${maskId})`} />
    </svg>
  );
}

/** The ring around the control. It remounts for each step, so it settles in again every time, or breathes on a look-only step. */
function Spot({ rect, breathing }: { rect: Rect; breathing: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Rounded, so the ring is not restarted by sub-pixel changes; a real resize restarts the breath at the new size.
  const width = Math.round(rect.width);
  const height = Math.round(rect.height);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    // One scale animation per ring: two on the same property would cut each other off.
    const animation = breathing ? breathe(element, { width, height }) : settleIn(element);
    return () => stopMotion([animation]);
  }, [breathing, width, height]);
  return <div ref={ref} className="coach__spot" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />;
}

/** The pointing hand, bobbing slowly on its own ref (React sets only where it is). */
function Hand({ left, top }: { left: number; top: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    const animation = bob(element);
    return () => stopMotion([animation]);
  }, []);
  return (
    <span ref={ref} className="coach__hand" aria-hidden="true" style={{ left, top }}>
      <HandPointing size={HAND_SIZE} weight="fill" />
    </span>
  );
}