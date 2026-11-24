import { House } from '@phosphor-icons/react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ARENA_SIZES, PRESETS } from '../../core/darwin';
import type { PresetId } from '../../core/darwin';
import { buildConfig } from '../../store/darwinConfig';
import { darwinRunner, useDarwinStore } from '../../store/darwinRuntime';
import type { SpeciesChoice } from '../../store/darwinStorage';
import { useScreenStore } from '../../store/screenStore';
import { ArenaCanvas } from './arena/ArenaCanvas';
import { EditorPane } from './EditorPane';
import { LiveSummary } from './LiveSummary';
import { Manual, Term } from './ManualView';
import { Controls, EventLog, PauseOnMenu, PopulationGraph, ResultSheet, Timeline } from './Playback';
import './darwin.css';

/**
 * The Darwin 1961 screen. Left: the editor and the Manual, as tabs. Right: the game (setup, controls, timeline,
 * arena, graph, log). Reached with `?darwin` until its home button lands (task 9.1). The library, the full setup
 * sheet and the final layout are tasks 7 and 8.
 */

const choiceKey = (choice: SpeciesChoice): string => `${choice.kind}:${choice.id}`;
const parseChoiceKey = (key: string): SpeciesChoice | null => {
  const [kind, id] = key.split(':');
  if (kind === 'preset' && PRESETS.some((preset) => preset.id === id)) return { kind: 'preset', id: id as PresetId };
  if (kind === 'program' && id !== undefined && id !== '') return { kind: 'program', id };
  return null;
};

type Tab = 'program' | 'manual';
const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: 'program', label: 'Program' },
  { id: 'manual', label: 'Manual' },
];

export default function DarwinScreen() {
  const goHome = useScreenStore((s) => s.goHome);
  const programs = useDarwinStore((s) => s.programs);
  const setup = useDarwinStore((s) => s.setup);
  const problems = useDarwinStore((s) => s.setupProblems);
  const view = useDarwinStore((s) => s.view);
  const [tab, setTab] = useState<Tab>('program');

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

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = tab === 'program' ? 'manual' : 'program';
    setTab(next);
    document.getElementById(`darwin-tab-${next}`)?.focus();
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
        <p className="darwin__tagline">The original rules, nearly as the Bell Labs engineers played it.</p>
      </header>
      <main className="darwin__main">
        <section className="darwin__panel" aria-label="Program and manual">
          <div className="darwin__tabs" role="tablist" aria-label="Left panel">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                id={`darwin-tab-${entry.id}`}
                type="button"
                role="tab"
                className="darwin__tab"
                aria-selected={tab === entry.id}
                aria-controls={`darwin-panel-${entry.id}`}
                tabIndex={tab === entry.id ? 0 : -1}
                onClick={() => setTab(entry.id)}
                onKeyDown={onTabKey}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div id="darwin-panel-program" role="tabpanel" aria-labelledby="darwin-tab-program" hidden={tab !== 'program'}>
            <EditorPane />
          </div>
          <div id="darwin-panel-manual" role="tabpanel" aria-labelledby="darwin-tab-manual" hidden={tab !== 'manual'}>
            <Manual onOpenEditor={() => setTab('program')} />
          </div>
        </section>

        <section className="darwin__panel" aria-labelledby="darwin-game">
          <h2 id="darwin-game">Game</h2>
          <div className="darwin__row">
            {([0, 1] as const).map((slot) => (
              <label key={slot}>
                <Term id="species">Species</Term> {slot + 1}{' '}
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
              <Term id="arena">Arena</Term>{' '}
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
          </div>
          {problems.length > 0 && (
            <ul className="darwin__errors" role="alert">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <Controls onNewGame={newGame} />
          <Timeline />
          <PauseOnMenu />
          <p className="darwin__status">
            {session === null ? 'Press New game to start.' : `Instruction ${view.t.toLocaleString('en-US')} of ${view.timeLimit.toLocaleString('en-US')}. ${view.summary}`}
          </p>
          <ArenaCanvas cells={cells} />
          <LiveSummary />
          <PopulationGraph />
          <EventLog />
          <ResultSheet onNewGame={newGame} />
        </section>
      </main>
    </div>
  );
}
