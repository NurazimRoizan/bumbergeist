import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { eventText, resultText, summarize, violationText } from '../../core/darwin';
import type { GameEventKind } from '../../core/darwin';
import { SPEEDS } from '../../store/darwinRunner';
import { darwinRunner, useDarwinStore } from '../../store/darwinRuntime';
import { useThemeStore } from '../../store/themeStore';
import { BottomSheet } from '../BottomSheet';
import { arenaColors } from './arena/arenaColors';
import {
  eventCell,
  filterEvents,
  graphLines,
  LOG_KIND_LABELS,
  LOG_KINDS,
  PAUSE_KINDS,
  PAUSE_LABELS,
  spaceTogglesPlay,
  tableRows,
} from './playbackModel';
import { friendlyEventText } from './playModel';

/**
 * The playback tools of Darwin 1961 (requirement 10, task 5): the controls with Space to play or pause, the timeline,
 * the event log, the pause-on-event choices, the population graph and the result sheet. They read the game from the
 * runner and re-render when the store's view changes (at most 15 times a second).
 */

const speedLabel = (speed: number): string => (speed === Infinity ? 'As fast as possible' : `${speed.toLocaleString('en-US')} a second`);
const n = (value: number): string => value.toLocaleString('en-US');

/**
 * `compact` (the game-first layout, spec `darwin-playable` 5.2) leaves out Play and the speed, which the play bar
 * shows; the Space key still plays and pauses.
 */
export function Controls({ onNewGame, compact = false }: { onNewGame: () => void; compact?: boolean }) {
  const view = useDarwinStore((s) => s.view);
  const loaded = darwinRunner.session !== null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== ' ' || event.repeat || !spaceTogglesPlay(event.target)) return;
      // Not while a sheet (the result, the settings) is open over the game.
      if (darwinRunner.session === null || document.querySelector('dialog[open]') !== null) return;
      event.preventDefault();
      darwinRunner.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="darwin__controls" role="group" aria-label="Playback">
      <div className="darwin__group darwin__group--transport">
        {!compact && (
          <button type="button" className="nb-button nb-button--go darwin__play" disabled={!loaded || view.status === 'finished'} onClick={() => darwinRunner.toggle()} aria-keyshortcuts="Space">
            {view.status === 'running' ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" className="nb-button" disabled={!loaded} onClick={() => darwinRunner.stepOne()}>
          Step
        </button>
      </div>
      <div className="darwin__group darwin__group--jump">
        <button type="button" className="nb-button" disabled={!loaded} onClick={() => darwinRunner.stepToCall()}>
          To next umpire call
        </button>
        <button type="button" className="nb-button" disabled={!loaded} onClick={() => darwinRunner.stepToControl()}>
          To next control change
        </button>
      </div>
      <div className="darwin__group darwin__group--game">
        <button type="button" className="nb-button" disabled={!loaded} onClick={() => darwinRunner.restart()}>
          Restart
        </button>
        <button type="button" className="nb-button" onClick={onNewGame}>
          New game
        </button>
      </div>
      {!compact && (
        <div className="darwin__speed">
          <label>
            Speed{' '}
            <select value={String(view.speed)} onChange={(event) => darwinRunner.setSpeed(Number(event.target.value))}>
              {SPEEDS.map((speed) => (
                <option key={speed} value={String(speed)}>
                  {speedLabel(speed)}
                </option>
              ))}
            </select>
          </label>
          <span className="darwin__hint">Space plays or pauses.</span>
        </div>
      )}
    </div>
  );
}

/** The speed choice on its own, for the play bar. */
export function SpeedPicker() {
  const speed = useDarwinStore((s) => s.view.speed);
  return (
    <label className="playbar__speed">
      Speed{' '}
      <select value={String(speed)} onChange={(event) => darwinRunner.setSpeed(Number(event.target.value))}>
        {SPEEDS.map((value) => (
          <option key={value} value={String(value)}>
            {speedLabel(value)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Drag or use the arrow keys to move through the game; it replays from the nearest snapshot (requirement 10.4). */
export function Timeline() {
  const view = useDarwinStore((s) => s.view);
  if (darwinRunner.session === null) return null;
  const max = Math.max(1, view.frontier, view.t);
  return (
    <div className="darwin__timeline">
      <label htmlFor="darwin-timeline">Instruction</label>
      <input
        id="darwin-timeline"
        type="range"
        min={0}
        max={max}
        step={1}
        value={view.t}
        aria-valuetext={`Instruction ${n(view.t)} of ${n(max)} reached so far`}
        onChange={(event) => darwinRunner.seek(Number(event.target.value))}
      />
      <output htmlFor="darwin-timeline">
        {n(view.t)} of {n(max)} (limit {n(view.timeLimit)})
      </output>
    </div>
  );
}

export function PauseOnMenu() {
  const pauseOn = useDarwinStore((s) => s.pauseOn);
  const toggle = (kind: GameEventKind): void => {
    const next = pauseOn.includes(kind) ? pauseOn.filter((k) => k !== kind) : [...pauseOn, kind];
    useDarwinStore.getState().setPauseOn(next);
  };
  return (
    <fieldset className="darwin__fieldset darwin__fieldset--choices">
      <legend>Pause at</legend>
      {PAUSE_KINDS.map((kind) => (
        <label key={kind} className="darwin__check">
          <input type="checkbox" checked={pauseOn.includes(kind)} onChange={() => toggle(kind)} /> {PAUSE_LABELS[kind]}
        </label>
      ))}
    </fieldset>
  );
}

export function EventLog() {
  const view = useDarwinStore((s) => s.view);
  const recordProbes = useDarwinStore((s) => s.recordProbes);
  const [species, setSpecies] = useState<number | null>(null);
  const [kinds, setKinds] = useState<ReadonlySet<GameEventKind>>(() => new Set(LOG_KINDS.filter((kind) => kind !== 'probe')));
  /** The log in game words by default (darwin-playable 5.2); the machine's own wording on request. */
  const [machineWords, setMachineWords] = useState(false);
  const session = darwinRunner.session;
  const game = session?.game;
  // The events are mutable, so this is worked out on every render: when the view changes (at most 15 times a
  // second) or a filter does. It walks at most the 50,000 kept events.
  const { shown, matching } = game === undefined ? { shown: [], matching: 0 } : filterEvents(game.events, { species, kinds }, (id) => game.individualSpecies[id] ?? null);
  if (game === undefined) return null;

  const toggleKind = (kind: GameEventKind): void => {
    const next = new Set(kinds);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    setKinds(next);
  };

  return (
    <section className="darwin__log" aria-labelledby="darwin-log-title">
      <h3 id="darwin-log-title">Event log</h3>
      <div className="darwin__row">
        <label>
          Species{' '}
          <select value={species === null ? 'all' : String(species)} onChange={(event) => setSpecies(event.target.value === 'all' ? null : Number(event.target.value))}>
            <option value="all">All</option>
            {game.species.map((runtime) => (
              <option key={runtime.number} value={String(runtime.number)}>
                {runtime.def.name}
              </option>
            ))}
          </select>
        </label>
        {LOG_KINDS.map((kind) => (
          <label key={kind} className="darwin__check">
            <input type="checkbox" checked={kinds.has(kind)} onChange={() => toggleKind(kind)} /> {LOG_KIND_LABELS[kind]}
          </label>
        ))}
        <label className="darwin__check">
          <input type="checkbox" checked={recordProbes} onChange={(event) => useDarwinStore.getState().setRecordProbes(event.target.checked)} /> Record probes from now on
        </label>
        <label className="darwin__check">
          <input type="checkbox" checked={machineWords} onChange={(event) => setMachineWords(event.target.checked)} /> Machine wording
        </label>
      </div>
      <p className="darwin__hint">
        {matching === 0 ? 'Nothing yet.' : `Newest first. Showing ${n(shown.length)} of ${n(matching)}. Choose a line to go back to that moment.`}
        {view.droppedEvents > 0 ? ` The oldest ${n(view.droppedEvents)} events were dropped to keep the log at ${n(game.eventCap)}.` : ''}
      </p>
      <ol className="darwin__events">
        {shown.map((event, index) => (
          <li key={`${event.t}:${index}`}>
            <button
              type="button"
              className="darwin__event"
              onClick={() => {
                darwinRunner.seek(event.t);
                const cell = eventCell(event);
                if (cell !== null) useDarwinStore.getState().setCursor(cell);
              }}
            >
              {machineWords ? eventText(game, event) : friendlyEventText(game, event)}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

const DASHES = ['', '8 5', '2 4', '10 4 2 4'];

export function PopulationGraph() {
  const view = useDarwinStore((s) => s.view);
  const themeId = useThemeStore((s) => s.themeId);
  const colors = arenaColors(themeId);
  const session = darwinRunner.session;
  if (session === null) return null;
  const { game, population } = session;
  const width = 600;
  const height = 180;
  const tMax = Math.max(1, view.frontier);
  const lines = graphLines(population.points, game.arena.size, tMax, width, height);
  const cursorX = (Math.min(view.t, tMax) / tMax) * width;
  const rows = tableRows(population.points.filter((point) => point.t <= tMax));
  return (
    <section className="darwin__graph" aria-labelledby="darwin-graph-title">
      <h3 id="darwin-graph-title">Cells held over time</h3>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Cells held by each species over time. The table below has the same numbers." style={{ background: colors.background }}>
        {[0.25, 0.5, 0.75].map((share) => (
          <line key={share} x1={0} x2={width} y1={height * share} y2={height * share} stroke={colors.tile} strokeWidth={1} />
        ))}
        {lines.map((line) => (
          <polyline
            key={line.species}
            points={line.points}
            fill="none"
            stroke={colors.species[line.species - 1]?.fill}
            strokeWidth={3}
            strokeDasharray={DASHES[line.species - 1]}
            strokeLinejoin="round"
          />
        ))}
        <line x1={cursorX} x2={cursorX} y1={0} y2={height} stroke={colors.pcInner} strokeWidth={2} />
      </svg>
      <ul className="darwin__key">
        {game.species.map((runtime) => (
          <li key={runtime.number}>
            <svg width="36" height="10" aria-hidden="true">
              <line x1={0} x2={36} y1={5} y2={5} stroke={colors.species[runtime.number - 1]?.fill} strokeWidth={3} strokeDasharray={DASHES[runtime.number - 1]} />
            </svg>{' '}
            {runtime.def.name}
          </li>
        ))}
      </ul>
      <details>
        <summary>The numbers as a table</summary>
        <table className="darwin__table">
          <thead>
            <tr>
              <th scope="col">Instruction</th>
              {game.species.map((runtime) => (
                <th key={runtime.number} scope="col">
                  {runtime.def.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((point) => (
              <tr key={point.t}>
                <th scope="row">{n(point.t)}</th>
                {point.cells.map((cells, index) => (
                  <td key={String(index)}>{n(cells)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/** Opens by itself when a game ends; every program is shown (the honesty rule, requirement 6.3). */
export function ResultSheet({ onNewGame, header, newGameLabel = 'New game', actions = [] }: {
  onNewGame: () => void;
  header?: ReactNode;
  newGameLabel?: string;
  /** More buttons; each closes the sheet first. */
  actions?: readonly { readonly label: string; readonly run: () => void }[];
}) {
  const status = useDarwinStore((s) => s.view.status);
  // Shown when a game ends, unless the player closed it for this very ending; "Show the result" opens it again.
  const [closed, setClosed] = useState<{ readonly session: unknown; readonly t: number } | null>(null);
  const session = darwinRunner.session;
  const endT = session?.game.result?.t;
  const open = status === 'finished' && session !== null && endT !== undefined && !(closed !== null && closed.session === session && closed.t === endT);
  const setOpen = (next: boolean): void => setClosed(next ? null : { session, t: endT ?? -1 });
  if (status === 'finished' && session !== null && !open) {
    return (
      <button type="button" className="nb-button" onClick={() => setOpen(true)}>
        Show the result
      </button>
    );
  }  if (session === null || session.game.result === null) return null;
  const { game } = session;
  const result = game.result;
  if (result === null) return null;
  const rows = summarize(game);
  return (
    <BottomSheet open={open} onClose={() => setOpen(false)} title="Game over">
      <div className="darwin__result">
        {header}
        <p className="darwin__result-line">{resultText(game, result)}</p>
        <table className="darwin__table">
          <thead>
            <tr>
              <th scope="col">Species</th>
              <th scope="col">Cells</th>
              <th scope="col">Individuals</th>
              <th scope="col">Made</th>
              <th scope="col">Kills made</th>
              <th scope="col">Killed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.number}>
                <th scope="row">{row.name}</th>
                <td>{n(row.cells)}</td>
                <td>{n(row.alive)}</td>
                <td>{n(row.created)}</td>
                <td>{n(row.killsMade)}</td>
                <td>{n(row.killsSuffered)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows
          .filter((row) => row.exterminated !== null)
          .map((row) => (
            <p key={row.number}>
              {row.name} was removed at instruction {row.exterminated === null ? '' : n(game.events.find((e) => e.kind === 'exterminated' && e.species === row.number)?.t ?? 0)}: it{' '}
              {row.exterminated === null ? '' : violationText(row.exterminated)}.
            </p>
          ))}
        <p className="darwin__hint">
          Seed {game.config.seed}, {n(game.config.arenaSize)} cells, protected limit {game.config.protectedLimit}. The same settings always give the same game.
        </p>
        <h3>Every program (the honesty rule)</h3>
        {rows.map((row) => (
          <details key={row.number}>
            <summary>{row.name}</summary>
            <pre className="darwin__source">{row.source}</pre>
          </details>
        ))}
        <div className="confirm-sheet__buttons">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="nb-button"
              onClick={() => {
                setOpen(false);
                action.run();
              }}
            >
              {action.label}
            </button>
          ))}
          <button
            type="button"
            className="nb-button"
            onClick={() => {
              setOpen(false);
              darwinRunner.restart();
            }}
          >
            Watch again
          </button>
          <button
            type="button"
            className="nb-button nb-button--go"
            onClick={() => {
              setOpen(false);
              onNewGame();
            }}
          >
            {newGameLabel}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
