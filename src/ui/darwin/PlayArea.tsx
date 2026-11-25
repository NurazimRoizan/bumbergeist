import { ChartLine, DotsThree, Flag, Info, ListBullets, MagnifyingGlassPlus, Star } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { MISSIONS } from '../../core/darwin';
import type { Mission } from '../../core/darwin';
import { darwinRunner, useDarwinStore } from '../../store/darwinRuntime';
import { useThemeStore } from '../../store/themeStore';
import { arenaColors } from './arena/arenaColors';
import { SpeedPicker } from './Playback';
import { sideNumbers, startersOf, starsLabel } from './playModel';
import type { MissionVerdict } from './playModel';

/**
 * The Play area (spec `darwin-playable`, requirements 1.1, 4.4, 5.4): what the game is, one big button, and the
 * numbers that matter. Everything else of the old playback tools sits under "More controls" (see DarwinScreen).
 */

const n = (value: number): string => value.toLocaleString('en-US');

export function StarRow({ stars, size = 22 }: { stars: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={starsLabel(stars)}>
      {[1, 2, 3].map((index) => (
        <Star key={index} size={size} weight={index <= stars ? 'fill' : 'regular'} className={index <= stars ? 'stars__on' : 'stars__off'} aria-hidden="true" />
      ))}
    </span>
  );
}

/** The mission chip: number, title and stars in one line; it opens the mission drawer (requirement 4.2). */
export function MissionChip({ mission, onOpen }: { mission: Mission | undefined; onOpen: () => void }) {
  const best = useDarwinStore((s) => s.progress.stars[mission?.id ?? ''] ?? 0);
  const number = mission === undefined ? 0 : MISSIONS.indexOf(mission) + 1;
  return (
    <button type="button" id="mission-chip" className="hud-chip" aria-haspopup="dialog" onClick={onOpen}>
      <Flag size={22} weight="fill" aria-hidden="true" />
      {mission === undefined ? (
        <span className="hud-chip__text">Free game</span>
      ) : (
        <>
          <span className="hud-chip__text">
            Mission {number}: {mission.title}
          </span>
          <StarRow stars={best} size={18} />
        </>
      )}
    </button>
  );
}

/** What the mission chip opens: the goal, the stars, the hint and the way out. Outside a mission, the setup summary. */
export function MissionPanel({
  mission,
  freeSummary,
  onMissions,
  onLeave,
  onSetup,
}: {
  mission: Mission | undefined;
  freeSummary: string;
  onMissions: () => void;
  onLeave: () => void;
  onSetup: () => void;
}) {
  const best = useDarwinStore((s) => s.progress.stars[mission?.id ?? ''] ?? 0);
  if (mission === undefined) {
    return (
      <div className="drawer-stack">
        <p className="darwin__status">{freeSummary}</p>
        <div className="darwin__row">
          <button type="button" className="nb-button" onClick={onSetup}>
            Change setup
          </button>
          <button type="button" className="nb-button" onClick={onMissions}>
            Try a mission
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="drawer-stack">
      <p className="mission-banner__goal">{mission.goal}</p>
      <StarRow stars={best} />
      <ol className="mission-banner__stars">
        {mission.starText.map((text, index) => (
          <li key={text} className={index < best ? 'mission-banner__star--met' : ''}>
            <Star size={16} weight={index < best ? 'fill' : 'regular'} aria-hidden="true" /> {text}
          </li>
        ))}
      </ol>
      <p>Hint: {mission.hint}</p>
      <div className="darwin__row">
        <button type="button" className="nb-button" onClick={onMissions}>
          All missions
        </button>
        <button type="button" className="nb-button" onClick={onLeave}>
          Leave the mission
        </button>
      </div>
    </div>
  );
}

export interface PrimaryAction {
  readonly label: string;
  readonly disabled: boolean;
  readonly run: () => void;
}

export type HudDrawer = 'log' | 'graph' | 'zoom' | 'more';

const DRAWER_BUTTONS: readonly { readonly id: HudDrawer; readonly label: string; readonly Icon: typeof ListBullets }[] = [
  { id: 'log', label: 'Log', Icon: ListBullets },
  { id: 'graph', label: 'Graph', Icon: ChartLine },
  { id: 'zoom', label: 'Zoom', Icon: MagnifyingGlassPlus },
  { id: 'more', label: 'More', Icon: DotsThree },
];

/** The control bar along the bottom of the arena: the one big button, the speed, and a button for each drawer (requirement 4.3). */
export function ControlBar({ action, noteId, onOpen }: { action: PrimaryAction; noteId: string | undefined; onOpen: (drawer: HudDrawer) => void }) {
  return (
    <div className="controlbar" role="group" aria-label="Controls">
      <button
        type="button"
        className="nb-button nb-button--go darwin__play controlbar__main"
        disabled={action.disabled}
        onClick={action.run}
        aria-keyshortcuts="Space"
        aria-describedby={noteId}
      >
        {action.label}
      </button>
      <SpeedPicker />
      <div className="controlbar__drawers">
        {DRAWER_BUTTONS.map(({ id, label, Icon }) => (
          <button key={id} type="button" className="hud-button" aria-haspopup="dialog" aria-label={label} onClick={() => onOpen(id)}>
            <Icon size={22} weight="bold" aria-hidden="true" />
            <span className="hud-button__text">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The score bar along the top of the arena: who holds the arena, each side's name and cells, and a button for the details. */
export function ScoreBar({ onDetails }: { onDetails: () => void }) {
  const version = useDarwinStore((s) => s.view.version);
  const themeId = useThemeStore((s) => s.themeId);
  const session = darwinRunner.session;
  const config = session?.game.config;
  const starters = useMemo(() => (config === undefined ? [] : startersOf(config)), [config]);
  void version; // re-read the game whenever the view changes
  const sides = session === null ? [] : sideNumbers(session.game, starters);
  const colors = arenaColors(themeId);
  const size = session?.game.arena.size ?? 1;
  return (
    <div className="scorebar" aria-label="Score">
      <div className="strip__bar" aria-hidden="true">
        {sides.map((side, index) => (
          <span key={side.name + String(index)} style={{ width: `${(side.cells / size) * 100}%`, background: colors.species[index]?.fill }} />
        ))}
      </div>
      <div className="scorebar__row">
        <ul className="scorebar__sides">
          {sides.map((side, index) => (
            <li key={side.name + String(index)} className={side.out ? 'scorebar__side strip__side--out' : 'scorebar__side'}>
              <span className="strip__swatch" style={{ background: colors.species[index]?.fill }} aria-hidden="true" />
              <span className="scorebar__name">{side.name}</span>
              <strong>{n(side.cells)}</strong>
            </li>
          ))}
        </ul>
        <button type="button" className="hud-button hud-button--icon" aria-haspopup="dialog" aria-label="Score details" onClick={onDetails}>
          <Info size={24} weight="bold" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/** The per-side numbers (alive, copies made, removed), for the score drawer (requirement 4.4). */
export function ScoreDetails() {
  const version = useDarwinStore((s) => s.view.version);
  const themeId = useThemeStore((s) => s.themeId);
  const session = darwinRunner.session;
  const config = session?.game.config;
  const starters = useMemo(() => (config === undefined ? [] : startersOf(config)), [config]);
  if (session === null) return null;
  void version;
  const sides = sideNumbers(session.game, starters);
  const colors = arenaColors(themeId);
  return (
    <ul className="strip__sides">
      {sides.map((side, index) => (
        <li key={side.name + String(index)} className={side.out ? 'strip__side strip__side--out' : 'strip__side'}>
          <span className="strip__swatch" style={{ background: colors.species[index]?.fill }} aria-hidden="true" />
          <strong>{index === 0 ? `${side.name} (you)` : side.name}</strong>
          <span>
            {n(side.cells)} cells, {n(side.alive)} alive, {n(side.copies)} copies made, {n(side.removedEnemies)} removed
            {side.out ? '. Out of the game.' : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}
/** The mission part of the result sheet. */
export function MissionResult({ mission, verdict, newBest }: { mission: Mission; verdict: MissionVerdict; newBest: boolean }) {
  return (
    <section className="mission-result" aria-label={`Mission result: ${starsLabel(verdict.stars)}`}>
      <h3>
        {mission.title}: {verdict.stars === 3 ? 'Perfect!' : verdict.stars > 0 ? 'Well done!' : 'Not yet'}
      </h3>
      <StarRow stars={verdict.stars} size={36} />
      {newBest && <p className="mission-result__best">New best!</p>}
      <ol className="mission-banner__stars">
        {mission.starText.map((text, index) => (
          <li key={text} className={verdict.met[index] ? 'mission-banner__star--met' : ''}>
            <Star size={16} weight={verdict.met[index] ? 'fill' : 'regular'} aria-hidden="true" /> {text}
          </li>
        ))}
      </ol>
      {verdict.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </section>
  );
}
