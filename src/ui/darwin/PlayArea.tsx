import { Flag, Star } from '@phosphor-icons/react';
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

/** The mission in play: its goal, the stars so far, and the way out (requirement 4.4). */
export function MissionBanner({ mission, onMissions, onLeave }: { mission: Mission; onMissions: () => void; onLeave: () => void }) {
  const best = useDarwinStore((s) => s.progress.stars[mission.id] ?? 0);
  const number = MISSIONS.indexOf(mission) + 1;
  return (
    <section className="mission-banner" aria-labelledby="mission-banner-title">
      <div className="mission-banner__head">
        <Flag size={26} weight="fill" aria-hidden="true" />
        <h3 id="mission-banner-title">
          Mission {number} of {MISSIONS.length}: {mission.title}
        </h3>
        <StarRow stars={best} />
      </div>
      <p className="mission-banner__goal">{mission.goal}</p>
      <details className="darwin__details">
        <summary>Stars, hint, and leaving</summary>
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
      </details>
    </section>
  );
}

export interface PrimaryAction {
  readonly label: string;
  readonly disabled: boolean;
  readonly run: () => void;
}

/** One big button and the speed (requirement 1.1). */
export function PlayBar({ action, note }: { action: PrimaryAction; note: string | null }) {
  return (
    <div className="playbar">
      <button type="button" className="nb-button nb-button--go darwin__play playbar__main" disabled={action.disabled} onClick={action.run} aria-keyshortcuts="Space">
        {action.label}
      </button>
      <SpeedPicker />
      {note !== null && <p className="darwin__hint playbar__note">{note}</p>}
    </div>
  );
}

/** Cells, copies and removed enemies for each side, with a bar of who holds the arena (requirement 5.4). */
export function ResultStrip() {
  const version = useDarwinStore((s) => s.view.version);
  const themeId = useThemeStore((s) => s.themeId);
  const session = darwinRunner.session;
  const config = session?.game.config;
  const starters = useMemo(() => (config === undefined ? [] : startersOf(config)), [config]);
  if (session === null) return null;
  void version; // re-read the game whenever the view changes
  const sides = sideNumbers(session.game, starters);
  const colors = arenaColors(themeId);
  const size = session.game.arena.size;
  return (
    <div className="strip" aria-label="Score">
      <div className="strip__bar" aria-hidden="true">
        {sides.map((side, index) => (
          <span key={side.name + String(index)} style={{ width: `${(side.cells / size) * 100}%`, background: colors.species[index]?.fill }} />
        ))}
      </div>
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
    </div>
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
      <p>{verdict.sentence}</p>
    </section>
  );
}
