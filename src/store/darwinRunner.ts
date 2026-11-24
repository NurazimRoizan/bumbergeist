import { cellsBySpecies, createSession, eventText, OP, resultText, summaryText } from '../core/darwin';
import type { GameConfig, GameEvent, GameEventKind, Session, StepResult } from '../core/darwin';
import type { DarwinView, PlaybackStatus } from './darwinStore';

/**
 * The run loop of Darwin 1961 (requirement 10.2, 10.3, 10.7; design 6). The game lives here, outside React state.
 * A frame callback (requestAnimationFrame in the browser, a fake in tests) runs as many instructions as the speed
 * asks for, cut off by a time budget so the page stays responsive, and the view is published at most 15 times a
 * second, plus at once whenever the status changes. Drawing code reads the game directly through `session`.
 */

/** Instructions per second offered by the speed control; `Infinity` is "as fast as possible". */
export const SPEEDS: readonly number[] = [1, 10, 100, 1000, 10_000, Infinity];
export const DEFAULT_SPEED = 100;

export interface RunnerClock {
  now(): number;
  requestFrame(callback: (time: number) => void): number;
  cancelFrame(handle: number): void;
}

export type ViewPatch = Partial<Omit<DarwinView, 'version'>>;

export interface RunnerOptions {
  readonly clock: RunnerClock;
  /** Receives the throttled view. */
  readonly publish: (patch: ViewPatch) => void;
  /** Called after every batch of instructions and every jump, so a canvas can redraw. Not throttled. */
  readonly onTick?: () => void;
  /** Called for every engine event as it happens (effects, sound). */
  readonly onEvent?: (event: GameEvent) => void;
  /** Most milliseconds of engine work per frame. */
  readonly budgetMs?: number;
  /** Most view updates per second while running. */
  readonly publishHz?: number;
}

export interface Runner {
  /** The session being played, or null before the first game. */
  readonly session: Session | null;
  readonly status: PlaybackStatus;
  readonly speed: number;
  /** Starts a new game from a config, paused at instruction 0. */
  load(config: GameConfig): void;
  play(): void;
  pause(): void;
  toggle(): void;
  /** Runs one instruction. */
  stepOne(): void;
  /** Runs up to and including the next umpire call (PROBE, KILL or CLAIM). */
  stepToCall(): void;
  /** Runs until control passes (or the game ends). */
  stepToControl(): void;
  /** Back to instruction 0 of the same game (the same seed gives the same game). */
  restart(): void;
  /** Jumps to an instruction count. */
  seek(t: number): void;
  setSpeed(speed: number): void;
  /** Pause the running game when one of these events happens (requirement 10.7). */
  setPauseOn(kinds: ReadonlySet<GameEventKind>): void;
  /** Keep PROBE events in the log from now on, in this game and the next ones. */
  setRecordProbes(on: boolean): void;
  dispose(): void;
}

const RECENT_EVENTS = 8;
/** Most instructions run between two checks of the clock. */
const SLICE = 4096;
/** The longest frame gap taken into account (a tab that slept does not cause a burst). */
const MAX_FRAME_GAP_MS = 250;

export const createRunner = ({ clock, publish, onTick, onEvent, budgetMs = 8, publishHz = 15 }: RunnerOptions): Runner => {
  let session: Session | null = null;
  let status: PlaybackStatus = 'idle';
  let speed = DEFAULT_SPEED;
  let pauseOn: ReadonlySet<GameEventKind> = new Set();
  let recordProbes = false;
  let frame: number | null = null;
  let lastFrameTime: number | null = null;
  let carry = 0;
  let lastPublish = -Infinity;

  const recentLines = (): string[] => {
    if (session === null) return [];
    const { game } = session;
    const events = game.events;
    const lines: string[] = [];
    for (let i = events.length - 1; i >= 0 && lines.length < RECENT_EVENTS; i -= 1) {
      if (events[i].t <= game.t) lines.unshift(eventText(game, events[i]));
    }
    return lines;
  };

  const viewNow = (): ViewPatch => {
    if (session === null) return { status, speed };
    const { game } = session;
    return {
      status,
      speed,
      t: game.t,
      timeLimit: game.config.timeLimit,
      names: game.species.map((runtime) => runtime.def.name),
      cells: cellsBySpecies(game),
      alive: game.species.map((runtime) => runtime.stats.alive),
      control: game.current === null ? null : game.current.species,
      summary: summaryText(game),
      result: game.result === null ? null : resultText(game, game.result),
      recent: recentLines(),
      frontier: session.frontier,
      eventCount: game.events.length,
      droppedEvents: game.droppedEvents,
    };
  };

  const publishNow = (): void => {
    lastPublish = clock.now();
    publish(viewNow());
  };

  const stopFrames = (): void => {
    if (frame !== null) clock.cancelFrame(frame);
    frame = null;
    lastFrameTime = null;
    carry = 0;
  };

  const setStatus = (next: PlaybackStatus): void => {
    if (next === status) return;
    status = next;
    if (status !== 'running') stopFrames();
    publishNow();
  };

  const afterRun = (result: StepResult | null): void => {
    onTick?.();
    if (session === null) return;
    if (session.game.result !== null) setStatus('finished');
    else if (result !== null && result.stoppedOn !== null && status === 'running') setStatus('paused');
  };

  const onFrame = (time: number): void => {
    frame = null;
    if (session === null || status !== 'running') return;
    const gap = lastFrameTime === null ? 0 : Math.min(MAX_FRAME_GAP_MS, Math.max(0, time - lastFrameTime));
    lastFrameTime = time;
    const started = clock.now();
    let want: number;
    if (speed === Infinity) want = Infinity;
    else {
      carry += (speed * gap) / 1000;
      want = Math.floor(carry + 1e-9); // 0.1 added ten times is 0.9999...
    }
    let result: StepResult | null = null;
    let done = 0;
    while (done < want && session.game.result === null) {
      const slice = Math.min(SLICE, want - done);
      result = session.advance(slice, { stopOn: pauseOn });
      done += result.executed;
      if (result.stoppedOn !== null || result.executed === 0) break;
      if (clock.now() - started >= budgetMs) break;
    }
    if (speed !== Infinity) {
      carry -= done;
      // Cut off by the budget: forget the backlog, so a slow machine runs slower instead of falling ever behind.
      if (carry > speed * 0.25 + 1) carry = 0;
    }
    afterRun(result);
    if (status === 'running') {
      if (clock.now() - lastPublish >= 1000 / publishHz) publishNow();
      frame = clock.requestFrame(onFrame);
    }
  };

  const runner: Runner = {
    get session() {
      return session;
    },
    get status() {
      return status;
    },
    get speed() {
      return speed;
    },
    load(config) {
      stopFrames();
      session = createSession(config);
      if (onEvent !== undefined) session.game.onEvent = onEvent;
      session.game.recordProbes = recordProbes;
      status = session.game.result === null ? 'paused' : 'finished';
      onTick?.();
      publishNow();
    },
    play() {
      if (session === null || session.game.result !== null || status === 'running') return;
      setStatus('running');
      frame = clock.requestFrame(onFrame);
    },
    pause() {
      if (status === 'running') setStatus('paused');
    },
    toggle() {
      if (status === 'running') runner.pause();
      else runner.play();
    },
    stepOne() {
      if (session === null || session.game.result !== null) return;
      runner.pause();
      afterRun(session.advance(1));
      publishNow();
    },
    stepToCall() {
      if (session === null || session.game.result !== null) return;
      runner.pause();
      const { game } = session;
      let result: StepResult | null = null;
      // The loop limit guarantees an umpire call or an extermination within loopLimit + 1 instructions.
      for (let i = 0; i <= game.config.loopLimit + 1 && game.result === null; i += 1) {
        const op = game.arena.op[game.pc];
        result = session.advance(1);
        if (op === OP.PROBE || op === OP.KILL || op === OP.CLAIM) break;
      }
      afterRun(result);
      publishNow();
    },
    stepToControl() {
      if (session === null || session.game.result !== null) return;
      runner.pause();
      afterRun(session.advance(session.game.config.timeLimit, { stopOn: new Set<GameEventKind>(['control', 'end']) }));
      publishNow();
    },
    restart() {
      if (session === null) return;
      stopFrames();
      session.seek(0);
      status = 'paused';
      onTick?.();
      publishNow();
    },
    seek(t) {
      if (session === null) return;
      const wasRunning = status === 'running';
      stopFrames();
      session.seek(t);
      status = session.game.result !== null ? 'finished' : 'paused';
      onTick?.();
      publishNow();
      if (wasRunning && status === 'paused') runner.play();
    },
    setSpeed(next) {
      speed = next;
      carry = 0;
      publishNow();
    },
    setPauseOn(kinds) {
      pauseOn = kinds;
    },
    setRecordProbes(on) {
      recordProbes = on;
      if (session !== null) session.game.recordProbes = on;
    },
    dispose() {
      stopFrames();
      session = null;
      status = 'idle';
    },
  };
  return runner;
};
