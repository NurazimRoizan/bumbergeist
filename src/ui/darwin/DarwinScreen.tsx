import { House, List } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAudio } from '../../audio';
import { createDarwinCues } from '../../audio/darwinCues';
import { missionById, MISSIONS } from '../../core/darwin';
import type { Mission, Session } from '../../core/darwin';
import { nextGameConfig } from '../../store/darwinConfig';
import type { NextGame } from '../../store/darwinConfig';
import { darwinRunner, onDarwinEvent, useDarwinStore } from '../../store/darwinRuntime';
import type { DarwinTab } from '../../store/darwinStorage';
import { useScreenStore } from '../../store/screenStore';
import { BottomSheet } from '../BottomSheet';
import { SoundToggle } from '../SoundToggle';
import { ThemeToggle } from '../theme/ThemeToggle';
import { ArenaCanvas } from './arena/ArenaCanvas';
import { BatchSheet } from './BatchSheet';
import { Coach } from './Coach';
import { coachAfter, coachNext } from './coachModel';
import type { CoachStep } from './coachModel';
import { useOpenInEditor } from './DiscardChanges';
import { EditorPane } from './EditorPane';
import { LibrarySheet } from './LibrarySheet';
import { LiveSummary } from './LiveSummary';
import { Manual } from './ManualView';
import { MissionsSheet } from './MissionsSheet';
import { MissionBanner, MissionResult, PlayBar, ResultStrip } from './PlayArea';
import type { PrimaryAction } from './PlayArea';
import { Controls, EventLog, PauseOnMenu, PopulationGraph, ResultSheet, Timeline } from './Playback';
import { blameInGame, missionVerdict, sameGame } from './playModel';
import type { Blame, MissionVerdict } from './playModel';
import { SetupSheet } from './SetupSheet';
import { Workshop } from './Workshop';
import './darwin.css';

/**
 * The Darwin screen (spec `darwin-playable`, slice B): a game first. Play (the arena, one big button, the score) and
 * Build (the workshop) sit side by side on wide screens and are two areas on narrow ones; Missions, the Library, the
 * Setup and the Guide open as sheets. The old playback tools are all still here, under "More controls".
 */

type BuildMode = 'blocks' | 'code';
type Sheet = 'menu' | 'library' | 'setup' | 'batch' | 'missions' | 'guide';

/** Which mission each loaded game belongs to (null for a free game). */
const gameMissions = new WeakMap<Session, string | null>();

interface Finished {
  readonly session: Session;
  /** Set for a mission game. */
  readonly mission: { readonly mission: Mission; readonly verdict: MissionVerdict; readonly newBest: boolean } | null;
  /** The block that got the player's creature removed, when it was one (requirement 5.3). */
  readonly blame: Blame | null;
}

function GameStatusLine() {
  const view = useDarwinStore((s) => s.view);
  return (
    <p className="darwin__status">
      {darwinRunner.session === null ? 'Press Play to start.' : `Instruction ${view.t.toLocaleString('en-US')} of ${view.timeLimit.toLocaleString('en-US')}. ${view.summary}`}
    </p>
  );
}

/** Opens a creature to play with: the one open, else the last one, else any built from blocks, else a new one. */
const ensureCreature = (): void => {
  const store = useDarwinStore.getState();
  if (store.workshop.programId !== null) return;
  const creatures = store.programs.filter((program) => program.brain !== undefined);
  const last = creatures.find((program) => program.id === store.progress.lastCreature) ?? creatures[0];
  if (last !== undefined) store.openCreature(last.id);
  else store.newCreature();
};

export default function DarwinScreen() {
  const goHome = useScreenStore((s) => s.goHome);
  const programs = useDarwinStore((s) => s.programs);
  const setup = useDarwinStore((s) => s.setup);
  const workshop = useDarwinStore((s) => s.workshop);
  const missionId = useDarwinStore((s) => s.mission);
  const problems = useDarwinStore((s) => s.setupProblems);
  const coachDone = useDarwinStore((s) => s.progress.coachDone);
  const [area, setAreaState] = useState<DarwinTab>(() => useDarwinStore.getState().progress.lastTab);
  const [mode, setMode] = useState<BuildMode>('blocks');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [coach, setCoach] = useState<CoachStep | null>(coachDone ? null : 'play');
  const [finished, setFinished] = useState<Finished | null>(null);
  const mission = missionId === null ? undefined : missionById(missionId);
  const areaRef = useRef(area);

  const setArea = useCallback((next: DarwinTab): void => {
    setAreaState(next);
    areaRef.current = next;
    useDarwinStore.getState().setProgress({ lastTab: next });
    setCoach((step) => (step === null ? null : coachAfter(step, { running: darwinRunner.status === 'running', area: next, edits: 0 })));
    document.getElementById(next === 'play' ? 'darwin-game' : 'darwin-build')?.scrollIntoView({ block: 'start' });
  }, []);

  const { request: openInEditor, sheet: discardSheet } = useOpenInEditor(() => {
    setSheet(null);
    setArea('build');
    setMode('code');
  });

  // Sounds for kills, claims, removals and the end. Only for new events: going back in time stays quiet.
  useEffect(() => {
    const cue = createDarwinCues({ play: (name) => getAudio().play(name), now: () => performance.now() });
    return onDarwinEvent((event) => {
      const session = darwinRunner.session;
      if (session !== null && event.t > session.frontier) cue(event);
    });
  }, []);

  // Where the player left off (requirement 1.5). A first visit starts the first mission with a starter creature,
  // so the first screen is a game with something to press (requirement 1.1).
  useEffect(() => {
    const store = useDarwinStore.getState();
    if (store.mission === null && store.progress.lastMission !== null && missionById(store.progress.lastMission) !== undefined) {
      store.setMission(store.progress.lastMission);
    } else if (store.mission === null && !store.progress.coachDone && !store.programs.some((program) => program.brain !== undefined)) {
      store.setMission(MISSIONS[0].id);
    }
    if (useDarwinStore.getState().mission !== null) ensureCreature();
  }, []);

  const load = useCallback((next: NextGame & { ok: true }): void => {
    darwinRunner.load(next.config);
    if (darwinRunner.session !== null) gameMissions.set(darwinRunner.session, next.missionId);
  }, []);

  /** Loads the game Play would start now. Returns false (and shows why) when it cannot be played. */
  const newGame = useCallback((): boolean => {
    const store = useDarwinStore.getState();
    const next = nextGameConfig(store);
    if (!next.ok) {
      store.setSetupProblems(next.problems);
      return false;
    }
    store.setSetupProblems([]);
    load(next);
    return true;
  }, [load]);

  const playNew = useCallback((): void => {
    if (newGame()) darwinRunner.play();
  }, [newGame]);

  // The arena always shows the game Play would start, as long as that game has not begun.
  const next = useMemo(() => nextGameConfig({ mission: missionId, setup, programs, workshop }), [missionId, setup, programs, workshop]);
  useEffect(() => {
    if (!next.ok || darwinRunner.status === 'running') return;
    const session = darwinRunner.session;
    if (session === null || (session.game.t === 0 && !sameGame(session.game.config, next.config))) {
      useDarwinStore.getState().setSetupProblems([]);
      load(next);
    }
  }, [next, load]);

  // A mission game that ends gets its stars (requirement 4.4). The runner changes the status outside React, so this
  // listens to the store rather than reacting in an effect.
  const status = useDarwinStore((s) => s.view.status);
  const started = useDarwinStore((s) => s.view.t > 0);
  useEffect(
    () =>
      useDarwinStore.subscribe(
        (s) => s.view.status,
        (now) => {
          if (now !== 'finished') return;
          const session = darwinRunner.session;
          if (session === null) {
            setFinished(null);
            return;
          }
          const state = useDarwinStore.getState();
          const creature = state.programs.find((program) => program.id === state.workshop.programId)?.brain;
          const blame = creature === undefined ? null : blameInGame(session.game, creature);
          const id = gameMissions.get(session) ?? null;
          const finishedMission = id === null ? undefined : missionById(id);
          if (finishedMission === undefined) {
            setFinished({ session, mission: null, blame });
            return;
          }
          const verdict = missionVerdict(finishedMission, session.game);
          const newBest = state.recordStars(finishedMission.id, verdict.stars);
          setFinished({ session, mission: { mission: finishedMission, verdict, newBest }, blame });
        },
      ),
    [],
  );

  // The tour moves on when the player does what it asks: plays, opens Build, changes the creature, plays again.
  const advanceCoach = useCallback((signals: { running: boolean; edited: boolean }): void => {
    setCoach((step) => (step === null ? null : coachAfter(step, { running: signals.running, area: areaRef.current, edits: signals.edited && step === 'edit' ? 1 : 0 })));
  }, []);
  useEffect(
    () =>
      useDarwinStore.subscribe((state, previous) => {
        advanceCoach({ running: state.view.status === 'running', edited: state.programs !== previous.programs });
      }),
    [advanceCoach],
  );
  // When the tour ends (finished or skipped), remember it.
  useEffect(() => {
    if (coach === null && !useDarwinStore.getState().progress.coachDone) useDarwinStore.getState().setProgress({ coachDone: true });
  }, [coach]);

  const startMission = (id: string): void => {
    useDarwinStore.getState().setMission(id);
    ensureCreature();
    setFinished(null);
    newGame();
    setArea('play');
  };
  const leaveMission = (): void => {
    useDarwinStore.getState().setMission(null);
    newGame();
  };

  const playCreature = (): void => {
    const store = useDarwinStore.getState();
    const id = store.workshop.programId;
    if (id === null) return;
    if (store.mission === null) store.setChoice(0, { kind: 'program', id });
    setArea('play');
    playNew();
  };

  /** Edit as code: a separate text copy opens in the editor; the creature keeps its blocks. */
  const editAsCode = (name: string, text: string): void => {
    const id = useDarwinStore.getState().addProgram(name, text);
    if (id !== null) openInEditor(id);
  };

  // The one big button (requirement 1.1).
  const session = darwinRunner.session;
  const fresh = session !== null && next.ok && sameGame(session.game.config, next.config);
  let action: PrimaryAction;
  let note: string | null = null;
  if (status === 'running') action = { label: 'Pause', disabled: false, run: () => darwinRunner.pause() };
  else if (!next.ok) action = { label: 'Play', disabled: session === null || status === 'finished', run: () => darwinRunner.play() };
  else if (status === 'finished') action = { label: 'Play again', disabled: false, run: playNew };
  else if (fresh) action = { label: started ? 'Keep playing' : 'Play', disabled: false, run: () => darwinRunner.play() };
  else if (started) {
    action = { label: 'Play the new version', disabled: false, run: playNew };
    note = 'Your creature or the rules changed since this game started, so Play starts the game again with the new version.';
  } else action = { label: 'Play', disabled: false, run: playNew };

  const names = next.ok ? next.config.species.map((species) => species.name) : [];
  const showResult = finished !== null && finished.session === session;
  const nextMission = showResult && finished.mission !== null ? MISSIONS[MISSIONS.indexOf(finished.mission.mission) + 1] : undefined;
  const resultHeader = showResult ? (
    <>
      {finished.mission !== null && <MissionResult mission={finished.mission.mission} verdict={finished.mission.verdict} newBest={finished.mission.newBest} />}
      {finished.blame !== null && (finished.mission === null || finished.blame.blockName !== null) && <p className="result-blame">{finished.blame.sentence}</p>}
    </>
  ) : undefined;
  const blamedBlock = showResult ? (finished.blame?.blockId ?? null) : null;
  const openSheet = (which: Sheet): void => setSheet(which);
  const closeSheet = (which: Sheet) => (): void => setSheet((open) => (open === which ? null : open));

  return (
    <div className="darwin" data-coach={coach ?? undefined}>
      <header className="darwin__header">
        <button type="button" className="nb-button icon-button" aria-label="Home" onClick={goHome}>
          <House size={28} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="darwin__title">Darwin 1961</h1>
        <p className="darwin__tagline">Build a creature. Watch it fight for the memory of a 1961 computer.</p>
        <div className="darwin__actions">
          <button type="button" className="nb-button" onClick={() => openSheet('menu')}>
            <List size={22} weight="bold" aria-hidden="true" /> Menu
          </button>
          <div className="darwin__toggles">
            <SoundToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <nav className="darwin__nav" aria-label="Darwin areas">
        <button type="button" className="darwin__nav-button" aria-pressed={area === 'play'} onClick={() => setArea('play')}>
          Arena
        </button>
        <button type="button" className="darwin__nav-button darwin__nav-build" aria-pressed={area === 'build'} onClick={() => setArea('build')}>
          Build
        </button>
        <button type="button" className="darwin__nav-button" onClick={() => openSheet('missions')}>
          Missions
        </button>
      </nav>

      {coach !== null && (
        <Coach
          step={coach}
          onNext={() => setCoach(coachNext(coach))}
          onSkip={() => setCoach(null)}
        />
      )}

      <main className="darwin__main" data-area={area}>
        <section className="darwin__panel darwin__panel--play" aria-labelledby="darwin-game">
          <h2 id="darwin-game">Arena</h2>
          {mission !== undefined ? (
            <MissionBanner mission={mission} onMissions={() => openSheet('missions')} onLeave={leaveMission} />
          ) : (
            <div className="darwin__row">
              <p className="darwin__status">{next.ok ? `Free game: ${names.join(' against ')}, ${setup.arenaSize.toLocaleString('en-US')} cells.` : 'The setup needs a look before the next game.'}</p>
              <button type="button" className="nb-button" onClick={() => openSheet('setup')}>
                Change setup
              </button>
              <button type="button" className="nb-button" onClick={() => openSheet('missions')}>
                Try a mission
              </button>
            </div>
          )}
          {problems.length > 0 && (
            <ul className="darwin__errors" role="alert">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
          <PlayBar action={action} note={note} />
          <ArenaCanvas cells={session === null ? (next.ok ? next.config.arenaSize : setup.arenaSize) : session.game.arena.size} />
          <ResultStrip />
          <GameStatusLine />
          <LiveSummary />
          <details className="darwin__details darwin__more">
            <summary>More controls</summary>
            <div className="darwin__more-body">
              <Controls onNewGame={newGame} compact />
              <Timeline />
              <PauseOnMenu />
              <PopulationGraph />
              <EventLog />
            </div>
          </details>
        </section>

        <section className="darwin__panel darwin__panel--build" aria-labelledby="darwin-build">
          <h2 id="darwin-build">Build</h2>
          <div className="darwin__mode" role="group" aria-label="Build with">
            <button type="button" className="darwin__mode-button" aria-pressed={mode === 'blocks'} onClick={() => setMode('blocks')}>
              Blocks
            </button>
            <button type="button" className="darwin__mode-button" aria-pressed={mode === 'code'} onClick={() => setMode('code')}>
              Code
            </button>
          </div>
          {mode === 'blocks' ? (
            <Workshop
              onPlay={playCreature}
              onEditAsCode={editAsCode}
              playLabel={mission === undefined ? 'Play it' : 'Try it in the mission'}
              testConfig={() => {
                const state = useDarwinStore.getState();
                const id = state.workshop.programId;
                // Outside a mission, the creature plays species 1 against the setup's species 2, as "Play it" does.
                const setupNow = state.mission !== null || id === null ? state.setup : { ...state.setup, choices: [{ kind: 'program', id }, state.setup.choices[1]] as const };
                return nextGameConfig({ ...state, setup: setupNow });
              }}
            />
          ) : (
            <EditorPane />
          )}
        </section>
      </main>

      {/* Outside the panels: on a phone the Arena panel is hidden while Build shows, and the result must still open. */}
      <ResultSheet
        onNewGame={() => {
          setArea('play');
          playNew();
        }}
        newGameLabel="Play again"
        header={resultHeader}
        actions={[
          ...(blamedBlock !== null
            ? [
                {
                  label: 'Show me the block',
                  run: () => {
                    useDarwinStore.getState().selectBlock(blamedBlock);
                    setMode('blocks');
                    setArea('build');
                  },
                },
              ]
            : [{ label: 'Try a change', run: () => setArea('build') }]),
          ...(nextMission !== undefined ? [{ label: `Next: ${nextMission.title}`, run: () => startMission(nextMission.id) }] : []),
        ]}
      />
      <BottomSheet open={sheet === 'menu'} onClose={closeSheet('menu')} title="Menu">
        <ul className="menu">
          <li>
            <button type="button" className="nb-button" onClick={() => openSheet('library')}>
              Library
            </button>
            <span className="darwin__hint">Your creatures and programs, the famous ones from 1961, import and export.</span>
          </li>
          <li>
            <button type="button" className="nb-button" onClick={() => openSheet('setup')}>
              Setup
            </button>
            <span className="darwin__hint">A free game: who plays, the arena size and the rules.</span>
          </li>
          <li>
            <button type="button" className="nb-button" onClick={() => openSheet('guide')}>
              Guide
            </button>
            <span className="darwin__hint">How the game works, every instruction, and the story of 1961.</span>
          </li>
          {coachDone && (
            <li>
              <button
                type="button"
                className="nb-button"
                onClick={() => {
                  setSheet(null);
                  useDarwinStore.getState().setProgress({ coachDone: false });
                  setCoach('play');
                }}
              >
                Show the tour again
              </button>
            </li>
          )}
        </ul>
      </BottomSheet>
      <BottomSheet open={sheet === 'guide'} onClose={closeSheet('guide')} title="Guide">
        <Manual
          onOpenEditor={() => {
            setSheet(null);
            setArea('build');
            setMode('code');
          }}
        />
      </BottomSheet>
      <MissionsSheet open={sheet === 'missions'} onClose={closeSheet('missions')} onStart={startMission} onFreeGame={() => {
        useDarwinStore.getState().setMission(null);
        setSheet('setup');
      }} />
      <LibrarySheet
        open={sheet === 'library'}
        onClose={closeSheet('library')}
        onEdit={openInEditor}
        onOpenBlocks={(id) => {
          useDarwinStore.getState().openCreature(id);
          setArea('build');
          setMode('blocks');
        }}
      />
      <SetupSheet
        open={sheet === 'setup'}
        onClose={closeSheet('setup')}
        onStart={() => {
          useDarwinStore.getState().setMission(null);
          newGame();
          setArea('play');
        }}
        onBatch={() => setSheet('batch')}
      />
      <BatchSheet
        open={sheet === 'batch'}
        onClose={closeSheet('batch')}
        onWatch={(seed, timeLimit) => {
          const store = useDarwinStore.getState();
          store.setMission(null);
          store.setSetup({ seed, timeLimit });
          setSheet(null);
          newGame();
        }}
      />
      {discardSheet}
    </div>
  );
}
