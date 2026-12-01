import { CaretRight, Flag, GameController, Hammer, House, List } from '@phosphor-icons/react';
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
import { SoundToggle } from '../SoundToggle';
import { ThemeToggle } from '../theme/ThemeToggle';
import { ArenaCanvas, GoToAddress } from './arena/ArenaCanvas';
import { BatchSheet } from './BatchSheet';
import { Drawer } from './Drawer';
import { Coach } from './Coach';
import { coachAfter, coachNext } from './coachModel';
import type { CoachStep } from './coachModel';
import { useOpenInEditor } from './DiscardChanges';
import { EditorPane } from './EditorPane';
import { LibrarySheet } from './LibrarySheet';
import { DetailsAsText, LiveSummary } from './LiveSummary';
import { Manual } from './ManualView';
import { MissionsSheet } from './MissionsSheet';
import { ControlBar, MissionChip, MissionPanel, MissionResult, ScoreBar, ScoreDetails } from './PlayArea';
import type { PrimaryAction } from './PlayArea';
import { Controls, EventLog, PauseOnMenu, PopulationGraph, ResultSheet, Timeline } from './Playback';
import { blameInGame, groupNumbers, missionVerdict, sameGame } from './playModel';
import type { Blame, MissionVerdict } from './playModel';
import { useShellFits } from './shellMedia';
import { SetupSheet } from './SetupSheet';
import { Workshop } from './Workshop';
import type { BuildMode, WorkshopSheet } from './Workshop';
import { ZoomPanel } from './ZoomPanel';
import './darwin.css';

/**
 * The Darwin screen (specs `darwin-playable` and `darwin-game-shell`): a fixed game screen that never scrolls. The Arena
 * (a score bar and a mission chip on top, the arena in the middle, a control bar below) and Build (the workshop) sit
 * side by side on wide screens and are two areas on narrow ones, switched by a tab bar. Everything else opens as a
 * drawer: the score, the mission, the log, the graph, more controls, the result, the Menu, the Library, the Setup and
 * the Guide.
 */

/** Everything that opens over the stage. Only one is open at a time (spec darwin-game-shell 4.5). */
type Sheet = 'menu' | 'library' | 'setup' | 'batch' | 'missions' | 'guide' | 'score' | 'mission' | 'log' | 'graph' | 'zoom' | 'more' | 'result' | WorkshopSheet;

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
      {darwinRunner.session === null ? 'Press Play to start.' : `Instruction ${view.t.toLocaleString('en-US')} of ${view.timeLimit.toLocaleString('en-US')}. ${groupNumbers(view.summary)}`}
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
  const shellFits = useShellFits();
  const [coach, setCoach] = useState<CoachStep | null>(coachDone ? null : 'play');
  const [finished, setFinished] = useState<Finished | null>(null);
  const mission = missionId === null ? undefined : missionById(missionId);
  const areaRef = useRef(area);

  const setArea = useCallback((next: DarwinTab): void => {
    setAreaState(next);
    areaRef.current = next;
    useDarwinStore.getState().setProgress({ lastTab: next });
    setCoach((step) => (step === null ? null : coachAfter(step, { running: darwinRunner.status === 'running', area: next, edits: 0 })));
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
          if (now !== 'finished') {
            setSheet((open) => (open === 'result' ? null : open));
            return;
          }
          // The result opens over the arena by itself (Q6), whatever drawer was open.
          setSheet('result');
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

  const arenaCells = session === null ? (next.ok ? next.config.arenaSize : setup.arenaSize) : session.game.arena.size;
  const freeSummary = next.ok ? `Free game: ${names.join(' against ')}, ${setup.arenaSize.toLocaleString('en-US')} cells.` : 'The setup needs a look before the next game.';
  const noteId = note === null ? undefined : 'darwin-play-note';
  const resultReady = status === 'finished' && session !== null && session.game.result !== null;

  return (
    <div className="darwin" data-coach={coach ?? undefined} data-shell={shellFits ? undefined : 'scroll'}>
      <header className="darwin__header">
        <button type="button" className="nb-button icon-button" aria-label="Home" onClick={goHome}>
          <House size={28} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="darwin__title">Darwin 1961</h1>
      </header>

      <div className="darwin__actions" role="group" aria-label="Menu and settings">
        <button type="button" className="nb-button darwin__menu-button" aria-label="Menu" onClick={() => openSheet('menu')}>
          <List size={22} weight="bold" aria-hidden="true" /> <span className="darwin__menu-text">Menu</span>
        </button>
        <div className="darwin__toggles">
          <SoundToggle />
          <ThemeToggle />
        </div>
      </div>

      <main className="darwin__main" data-area={area}>
        {coach !== null && <Coach step={coach} onNext={() => setCoach(coachNext(coach))} onSkip={() => setCoach(null)} />}
        <section className="darwin__panel darwin__panel--play" aria-labelledby="darwin-game">
          <h2 id="darwin-game" className="visually-hidden">
            Arena
          </h2>
          <div className="hud-top">
            <ScoreBar onDetails={() => openSheet('score')} />
            <div className="hud-top__row">
              <MissionChip mission={mission} onOpen={() => openSheet('mission')} />
              {resultReady && sheet !== 'result' && (
                <button type="button" className="nb-button" onClick={() => openSheet('result')}>
                  Show the result
                </button>
              )}
            </div>
            {problems.length > 0 && (
              <ul className="darwin__errors" role="alert">
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            )}
          </div>
          <ArenaCanvas cells={arenaCells} />
          <ControlBar action={action} noteId={noteId} onOpen={(which) => openSheet(which)} />
          {note !== null && (
            <p id={noteId} className="visually-hidden">
              {note}
            </p>
          )}
          <LiveSummary />
        </section>

        <section className="darwin__panel darwin__panel--build" aria-labelledby="darwin-build">
          <h2 id="darwin-build" className="visually-hidden">
            Build
          </h2>
          {mode === 'blocks' ? (
            <Workshop
              drawer={sheet === 'test' || sheet === 'code' || sheet === 'advice' || sheet === 'study' ? sheet : null}
              onOpenDrawer={openSheet}
              onCloseDrawer={(which) => closeSheet(which)()}
              mode={mode}
              onMode={setMode}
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
            <>
              <div className="darwin__mode" role="group" aria-label="Build with">
                <button type="button" className="darwin__mode-button" aria-pressed={false} onClick={() => setMode('blocks')}>
                  Blocks
                </button>
                <button type="button" className="darwin__mode-button" aria-pressed={true}>
                  Code editor
                </button>
              </div>
              <div className="build__scroll">
                <EditorPane />
              </div>
            </>
          )}
        </section>
      </main>

      <nav className="darwin__nav" aria-label="Darwin areas">
        <button
          type="button"
          className="darwin__nav-button"
          aria-current={area === 'play' ? 'page' : undefined}
          onClick={() => setArea('play')}
        >
          <GameController size={24} weight={area === 'play' ? 'fill' : 'regular'} aria-hidden="true" />
          <span className="darwin__nav-text">Arena</span>
        </button>
        <button
          type="button"
          className="darwin__nav-button darwin__nav-build"
          aria-current={area === 'build' ? 'page' : undefined}
          onClick={() => setArea('build')}
        >
          <Hammer size={24} weight={area === 'build' ? 'fill' : 'regular'} aria-hidden="true" />
          <span className="darwin__nav-text">Build</span>
        </button>
        <button type="button" className="darwin__nav-button" aria-haspopup="dialog" onClick={() => openSheet('missions')}>
          <Flag size={24} weight="regular" aria-hidden="true" />
          <span className="darwin__nav-text">Missions</span>
        </button>
      </nav>

      {/* Drawers: one open at a time, and outside the panels, so one opens whichever area is showing. */}
      <Drawer open={sheet === 'score'} onClose={closeSheet('score')} title="Score">
        <div className="drawer-stack">
          <GameStatusLine />
          {note !== null && <p>{note}</p>}
          <ScoreDetails />
          <DetailsAsText />
        </div>
      </Drawer>
      <Drawer open={sheet === 'mission'} onClose={closeSheet('mission')} title={mission === undefined ? 'Free game' : `Mission ${MISSIONS.indexOf(mission) + 1} of ${MISSIONS.length}: ${mission.title}`}>
        <MissionPanel
          mission={mission}
          freeSummary={freeSummary}
          onMissions={() => openSheet('missions')}
          onLeave={() => {
            leaveMission();
            setSheet(null);
          }}
          onSetup={() => openSheet('setup')}
        />
      </Drawer>
      <Drawer open={sheet === 'log'} onClose={closeSheet('log')} title="Event log">
        <EventLog />
      </Drawer>
      <Drawer open={sheet === 'graph'} onClose={closeSheet('graph')} title="Graph">
        <PopulationGraph />
      </Drawer>
      <Drawer open={sheet === 'zoom'} onClose={closeSheet('zoom')} title="Zoom">
        <ZoomPanel />
      </Drawer>
      <Drawer open={sheet === 'more'} onClose={closeSheet('more')} title="More controls">
        <div className="drawer-stack">
          <Controls onNewGame={newGame} compact />
          <Timeline />
          <PauseOnMenu />
          <GoToAddress cells={arenaCells} />
        </div>
      </Drawer>
      <ResultSheet
        open={sheet === 'result' && resultReady}
        onClose={closeSheet('result')}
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
      <Drawer open={sheet === 'menu'} onClose={closeSheet('menu')} title="Menu">
        <p className="darwin__tagline">Build a creature. Watch it fight for the memory of a 1961 computer.</p>
        <ul className="menu">
          <li>
            <button type="button" className="nb-button menu__item" onClick={() => openSheet('library')}>
              <span className="menu__text">
                <span className="menu__title">Library</span>
                <span className="menu__desc">Your creatures, the famous ones from 1961, import and export.</span>
              </span>
              <CaretRight size={20} weight="bold" aria-hidden="true" />
            </button>
          </li>
          <li>
            <button type="button" className="nb-button menu__item" onClick={() => openSheet('setup')}>
              <span className="menu__text">
                <span className="menu__title">Setup</span>
                <span className="menu__desc">A free game: who plays, the arena size, the rules.</span>
              </span>
              <CaretRight size={20} weight="bold" aria-hidden="true" />
            </button>
          </li>
          <li>
            <button type="button" className="nb-button menu__item" onClick={() => openSheet('guide')}>
              <span className="menu__text">
                <span className="menu__title">Guide</span>
                <span className="menu__desc">How it works, every instruction, and the story of 1961.</span>
              </span>
              <CaretRight size={20} weight="bold" aria-hidden="true" />
            </button>
          </li>
          {coachDone && (
            <li className="menu__footer">
              <button
                type="button"
                className="nb-button nb-button--quiet menu__tour"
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
      </Drawer>
      <Drawer open={sheet === 'guide'} onClose={closeSheet('guide')} title="Guide">
        <Manual
          onOpenEditor={() => {
            setSheet(null);
            setArea('build');
            setMode('code');
          }}
        />
      </Drawer>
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
