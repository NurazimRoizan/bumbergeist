import { Books, House, SlidersHorizontal } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getAudio } from '../../audio';
import { createDarwinCues } from '../../audio/darwinCues';
import type { KeyboardEvent } from 'react';
import { buildConfig } from '../../store/darwinConfig';
import { darwinRunner, onDarwinEvent, useDarwinStore } from '../../store/darwinRuntime';
import { SoundToggle } from '../SoundToggle';
import { ThemeToggle } from '../theme/ThemeToggle';
import { useScreenStore } from '../../store/screenStore';
import { ArenaCanvas } from './arena/ArenaCanvas';
import { useOpenInEditor } from './DiscardChanges';
import { EditorPane } from './EditorPane';
import { IntroCard } from './IntroCard';
import { LibrarySheet } from './LibrarySheet';
import { LiveSummary } from './LiveSummary';
import { Manual } from './ManualView';
import { BatchSheet } from './BatchSheet';
import { SetupSheet } from './SetupSheet';
import { Controls, EventLog, PauseOnMenu, PopulationGraph, ResultSheet, Timeline } from './Playback';
import './darwin.css';

/**
 * The Darwin 1961 screen. The game (setup, controls, timeline, arena, graph, log) comes first, in the wide column; the
 * editor and the Manual follow, as tabs, in the narrow one. The page order is the order on screen at every width,
 * so the keyboard and a screen reader meet things in the order they are seen, with the Library and the Setup as sheets. Opened from the home screen's Darwin 1961 button.
 */

type Tab = 'program' | 'manual';
const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: 'program', label: 'Program' },
  { id: 'manual', label: 'Manual' },
];

function GameStatusLine() {
  const view = useDarwinStore((s) => s.view);
  return (
    <p className="darwin__status">
      {darwinRunner.session === null ? 'Press New game to start.' : `Instruction ${view.t.toLocaleString('en-US')} of ${view.timeLimit.toLocaleString('en-US')}. ${view.summary}`}
    </p>
  );
}

export default function DarwinScreen() {
  const goHome = useScreenStore((s) => s.goHome);
  const programs = useDarwinStore((s) => s.programs);
  const setup = useDarwinStore((s) => s.setup);
  const problems = useDarwinStore((s) => s.setupProblems);
  const [tab, setTab] = useState<Tab>('program');
  const [sheet, setSheet] = useState<'library' | 'setup' | 'batch' | null>(null);
  const { request: openInEditor, sheet: discardSheet } = useOpenInEditor(() => setTab('program'));

  // Sounds for kills, claims, removals and the end (requirement 11.5). Only for new events: going back in time
  // replays events the player has already heard, and those stay quiet.
  useEffect(() => {
    const cue = createDarwinCues({ play: (name) => getAudio().play(name), now: () => performance.now() });
    return onDarwinEvent((event) => {
      const session = darwinRunner.session;
      if (session !== null && event.t > session.frontier) cue(event);
    });
  }, []);

  const newGame = useCallback((): void => {
    const store = useDarwinStore.getState();
    const built = buildConfig(store.setup, store.programs);
    if (!built.ok) {
      store.setSetupProblems(built.problems);
      return;
    }
    store.setSetupProblems([]);
    darwinRunner.load(built.config);
  }, []);

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = tab === 'program' ? 'manual' : 'program';
    setTab(next);
    document.getElementById(`darwin-tab-${next}`)?.focus();
  };

  // This screen does not follow the running game (the view changes 15 times a second); the parts that do subscribe
  // themselves, so the editor, the Library and the Setup are not drawn again while a game runs.
  // It does follow the status (rare changes), which is when a new game is loaded, so `session` and `cells` are current.
  useDarwinStore((s) => s.view.status);
  const session = darwinRunner.session;
  const cells = session === null ? setup.arenaSize : session.game.arena.size;
  const built = useMemo(() => buildConfig(setup, programs), [setup, programs]);
  const matchLine = built.ok
    ? `${built.config.species.map((species) => species.name).join(' against ')}, ${setup.arenaSize.toLocaleString('en-US')} cells, seed ${setup.seed}.`
    : 'The setup needs a look before the next game.';

  return (
    <div className="darwin">
      <header className="darwin__header">
        <button type="button" className="nb-button icon-button" aria-label="Home" onClick={goHome}>
          <House size={28} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="darwin__title">Darwin 1961</h1>
        <p className="darwin__tagline">The original rules, nearly as the Bell Labs engineers played it.</p>
        <div className="darwin__actions">
          <button type="button" className="nb-button" onClick={() => setSheet('library')}>
            <Books size={22} weight="bold" aria-hidden="true" /> Library
          </button>
          <button type="button" className="nb-button" onClick={() => setSheet('setup')}>
            <SlidersHorizontal size={22} weight="bold" aria-hidden="true" /> Setup
          </button>
          <div className="darwin__toggles">
            <SoundToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <IntroCard onManual={() => setTab('manual')} />
      <main className="darwin__main">
        <section className="darwin__panel" aria-labelledby="darwin-game">
          <h2 id="darwin-game">Game</h2>
          <div className="darwin__row">
            <p className="darwin__status">Next game: {matchLine}</p>
            <button type="button" className="nb-button" onClick={() => setSheet('setup')}>
              Change setup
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
          <GameStatusLine />
          <ArenaCanvas cells={cells} />
          <LiveSummary />
          <PopulationGraph />
          <EventLog />
          <ResultSheet onNewGame={newGame} />
        </section>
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

      </main>
      {/* A sheet's close handler only clears the state if that sheet is still the one open: closing Setup to open the
          batch sheet fires Setup's native close event, which must not close the batch sheet too. */}
      <LibrarySheet open={sheet === 'library'} onClose={() => setSheet((open) => (open === 'library' ? null : open))} onEdit={openInEditor} />
      <SetupSheet
        open={sheet === 'setup'}
        onClose={() => setSheet((open) => (open === 'setup' ? null : open))}
        onStart={newGame}
        onBatch={() => setSheet('batch')}
      />
      <BatchSheet
        open={sheet === 'batch'}
        onClose={() => setSheet((open) => (open === 'batch' ? null : open))}
        onWatch={(seed, timeLimit) => {
          useDarwinStore.getState().setSetup({ seed, timeLimit });
          setSheet(null);
          newGame();
        }}
      />
      {discardSheet}
    </div>
  );
}
