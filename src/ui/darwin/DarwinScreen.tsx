import { House } from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { ARENA_SIZES, assemble, PRESETS, sizeCap } from '../../core/darwin';
import type { AssembleResult, PresetId } from '../../core/darwin';
import { buildConfig, choiceSource } from '../../store/darwinConfig';
import { SPEEDS } from '../../store/darwinRunner';
import { darwinRunner, useDarwinStore } from '../../store/darwinRuntime';
import type { SpeciesChoice } from '../../store/darwinStorage';
import { useScreenStore } from '../../store/screenStore';
import { ArenaCanvas } from './arena/ArenaCanvas';
import { LiveSummary } from './LiveSummary';
import './darwin.css';

/**
 * Darwin 1961, bare-bones version (darwin-1961 task 3.3): a program box, the opponent, the seed, playback controls
 * and the arena printed as text. It exists to try the engine in the browser before the real arena view (task 4)
 * and the full layout (task 8). Reached with `?darwin` in the address only; the home screen is unchanged.
 */

const MY_PROGRAM = 'My program';

const speedLabel = (speed: number): string => (speed === Infinity ? 'As fast as possible' : `${speed.toLocaleString('en-US')} a second`);

const choiceKey = (choice: SpeciesChoice): string => `${choice.kind}:${choice.id}`;
const parseChoiceKey = (key: string): SpeciesChoice | null => {
  const [kind, id] = key.split(':');
  if (kind === 'preset' && PRESETS.some((preset) => preset.id === id)) return { kind: 'preset', id: id as PresetId };
  if (kind === 'program' && id !== undefined && id !== '') return { kind: 'program', id };
  return null;
};

const statusLine = (result: AssembleResult, limit: number, cap: number): string =>
  result.ok
    ? `Size ${result.species.size} of ${cap}, entry ${result.species.entry}, ${result.species.protectedOffsets.length} of ${limit} protected.`
    : `${result.errors.length} ${result.errors.length === 1 ? 'problem' : 'problems'}.`;

export default function DarwinScreen() {
  const goHome = useScreenStore((s) => s.goHome);
  const programs = useDarwinStore((s) => s.programs);
  const setup = useDarwinStore((s) => s.setup);
  const problems = useDarwinStore((s) => s.setupProblems);
  const view = useDarwinStore((s) => s.view);

  const mine = programs.find((program) => program.name === MY_PROGRAM);
  const [draft, setDraft] = useState<string>(() => mine?.text ?? choiceSource({ kind: 'preset', id: 'replicator' }, [], setup.protectedLimit)?.text ?? '');
  const [checked, setChecked] = useState(draft);
  useEffect(() => {
    const handle = window.setTimeout(() => setChecked(draft), 150);
    return () => window.clearTimeout(handle);
  }, [draft]);
  const cap = sizeCap(setup.arenaSize);
  const assembled = useMemo(
    () => assemble(checked, { arenaSize: setup.arenaSize, protectedLimit: setup.protectedLimit, sizeCap: cap }),
    [checked, setup.arenaSize, setup.protectedLimit, cap],
  );

  const useAsSpecies1 = (): void => {
    const store = useDarwinStore.getState();
    const existing = store.programs.find((program) => program.name === MY_PROGRAM);
    const id = existing === undefined ? store.addProgram(MY_PROGRAM, draft) : (store.updateProgram(existing.id, { text: draft }), existing.id);
    if (id !== null) store.setChoice(0, { kind: 'program', id });
  };

  const newGame = (): void => {
    const store = useDarwinStore.getState();
    const built = buildConfig(store.setup, store.programs);
    if (!built.ok) {
      store.setSetupProblems(built.problems);
      return;
    }
    store.setSetupProblems([]);
    darwinRunner.load(built.config);
  };

  const session = darwinRunner.session;
  const cells = session === null ? setup.arenaSize : session.game.arena.size;

  const options = [
    ...PRESETS.map((preset) => ({ key: `preset:${preset.id}`, label: preset.name })),
    ...programs.map((program) => ({ key: `program:${program.id}`, label: `${program.name} (yours)` })),
  ];

  return (
    <div className="darwin">
      <header className="darwin__header">
        <button type="button" className="nb-button icon-button" aria-label="Home" onClick={goHome}>
          <House size={28} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="darwin__title">Darwin 1961</h1>
        <p className="darwin__tagline">The original rules, nearly as the Bell Labs engineers played it. (Test screen.)</p>
      </header>
      <main className="darwin__main">
        <section className="darwin__panel" aria-labelledby="darwin-program">
          <h2 id="darwin-program">Your program</h2>
          <textarea
            className="darwin__code"
            value={draft}
            spellCheck={false}
            aria-label="Program text"
            onChange={(event) => setDraft(event.target.value)}
          />
          <p className="darwin__status" role="status">
            {statusLine(assembled, setup.protectedLimit, cap)}
          </p>
          {!assembled.ok && (
            <ul className="darwin__errors">
              {assembled.errors.slice(0, 8).map((error) => (
                <li key={`${error.line}:${error.column}:${error.message}`}>
                  Line {error.line}: {error.message} {error.hint ?? ''}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="nb-button" onClick={useAsSpecies1}>
            Save as species 1
          </button>
        </section>

        <section className="darwin__panel" aria-labelledby="darwin-game">
          <h2 id="darwin-game">Game</h2>
          <div className="darwin__row">
            {([0, 1] as const).map((slot) => (
              <label key={slot}>
                Species {slot + 1}{' '}
                <select
                  value={choiceKey(setup.choices[slot])}
                  onChange={(event) => {
                    const choice = parseChoiceKey(event.target.value);
                    if (choice !== null) useDarwinStore.getState().setChoice(slot, choice);
                  }}
                >
                  {options.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Arena{' '}
              <select value={String(setup.arenaSize)} onChange={(event) => useDarwinStore.getState().setSetup({ arenaSize: Number(event.target.value) })}>
                {ARENA_SIZES.map((size) => (
                  <option key={size} value={String(size)}>
                    {size === 10_000 ? '10,000 (the original size)' : `${size.toLocaleString('en-US')} cells`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Seed{' '}
              <input
                type="number"
                min={0}
                value={setup.seed}
                onChange={(event) => {
                  const seed = Number.parseInt(event.target.value, 10);
                  if (Number.isInteger(seed) && seed >= 0 && seed <= 999_999) useDarwinStore.getState().setSetup({ seed });
                }}
              />
            </label>
            <button type="button" className="nb-button" onClick={() => useDarwinStore.getState().randomSeed()}>
              Random seed
            </button>
            <button type="button" className="nb-button nb-button--go" onClick={newGame}>
              New game
            </button>
          </div>
          {problems.length > 0 && (
            <ul className="darwin__errors" role="alert">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <div className="darwin__row">
            <button type="button" className="nb-button darwin__play" disabled={session === null || view.status === 'finished'} onClick={() => darwinRunner.toggle()}>
              {view.status === 'running' ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="nb-button" disabled={session === null} onClick={() => darwinRunner.stepOne()}>
              Step
            </button>
            <button type="button" className="nb-button" disabled={session === null} onClick={() => darwinRunner.stepToCall()}>
              To next umpire call
            </button>
            <button type="button" className="nb-button" disabled={session === null} onClick={() => darwinRunner.stepToControl()}>
              To next control change
            </button>
            <button type="button" className="nb-button" disabled={session === null} onClick={() => darwinRunner.restart()}>
              Restart
            </button>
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
          </div>
          <p className="darwin__status">
            {session === null ? 'Press New game to start.' : `Instruction ${view.t.toLocaleString('en-US')} of ${view.timeLimit.toLocaleString('en-US')}. ${view.summary}`}
          </p>
          <ArenaCanvas cells={cells} />
          <LiveSummary />
          {view.recent.length > 0 && (
            <ol className="darwin__events">
              {view.recent.map((line, index) => (
                <li key={`${index}:${line}`}>{line}</li>
              ))}
            </ol>
          )}
        </section>
      </main>
    </div>
  );
}
