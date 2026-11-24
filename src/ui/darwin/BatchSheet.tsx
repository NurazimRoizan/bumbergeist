import { useEffect, useRef, useState } from 'react';
import { consecutiveSeeds, createBatch, summarizeBatch, TIME_LIMITS } from '../../core/darwin';
import type { Batch, BatchGameResult } from '../../core/darwin';
import { buildConfig } from '../../store/darwinConfig';
import { darwinRunner, useDarwinStore } from '../../store/darwinRuntime';
import { MAX_SEED } from '../../store/darwinStorage';
import { BottomSheet } from '../BottomSheet';

/**
 * "Run 20 seeds" (requirement 13, task 10.1): the current two programs and settings on 20 consecutive seeds, run
 * without drawing in slices of about 8 ms, with a progress bar and Cancel, then wins, draws, average cells, and every
 * seed with a Watch button that opens that exact game.
 */

export const BATCH_SIZE = 20;
export const BATCH_TIME_LIMIT = 500_000;
const SLICE_MS = 8;
const SLICE_INSTRUCTIONS = 20_000;

const n = (value: number): string => value.toLocaleString('en-US');

const outcome = (result: BatchGameResult, names: readonly string[]): string => {
  if (result.winner === 'draw') return result.reason === 'time-out' ? 'Draw on time' : 'Draw';
  const name = names[result.winner - 1] ?? `Species ${result.winner}`;
  return result.reason === 'time-out' ? `${name}, on time` : `${name}, last one left`;
};

export function BatchSheet({ open, onClose, onWatch }: { open: boolean; onClose: () => void; onWatch: (seed: number, timeLimit: number) => void }) {
  const setup = useDarwinStore((s) => s.setup);
  const programs = useDarwinStore((s) => s.programs);
  const [timeLimit, setTimeLimit] = useState(BATCH_TIME_LIMIT);
  const [state, setState] = useState<{ status: 'idle' | 'running' | 'cancelled' | 'done'; finished: number; results: readonly BatchGameResult[] }>({
    status: 'idle',
    finished: 0,
    results: [],
  });
  const [names, setNames] = useState<readonly string[]>([]);
  // The time limit the shown results were played with, so Watch opens exactly that game.
  const [playedLimit, setPlayedLimit] = useState(BATCH_TIME_LIMIT);
  const job = useRef<{ batch: Batch; timer: number } | null>(null);

  const stop = (): void => {
    if (job.current !== null) window.clearTimeout(job.current.timer);
    job.current = null;
  };
  useEffect(() => stop, []);

  const built = buildConfig({ ...setup, timeLimit }, programs);

  const start = (): void => {
    if (!built.ok) return;
    stop();
    darwinRunner.pause();
    const { seed: _seed, ...config } = built.config;
    void _seed;
    const batch = createBatch(config, consecutiveSeeds(setup.seed, BATCH_SIZE, MAX_SEED));
    setNames(config.species.map((species) => species.name));
    setPlayedLimit(config.timeLimit);
    const slice = (): void => {
      const began = performance.now();
      while (!batch.done && performance.now() - began < SLICE_MS) batch.run(SLICE_INSTRUCTIONS);
      setState({ status: batch.done ? 'done' : 'running', finished: batch.finished, results: [...batch.results] });
      if (batch.done) job.current = null;
      else if (job.current !== null) job.current.timer = window.setTimeout(slice, 0);
    };
    job.current = { batch, timer: window.setTimeout(slice, 0) };
    setState({ status: 'running', finished: 0, results: [] });
  };

  const cancel = (): void => {
    stop();
    setState((previous) => ({ ...previous, status: 'cancelled' }));
  };

  const summary = summarizeBatch(state.results, names.length);
  const running = state.status === 'running';
  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (running) cancel();
        onClose();
      }}
      title="Run 20 seeds"
    >
      <div className="setup">
        <p>
          The same two programs and settings on {BATCH_SIZE} seeds in a row, from seed {setup.seed}, without drawing. One game can be luck; twenty say more.
        </p>
        <label className="setup__field">
          Time limit for each game
          <select value={String(timeLimit)} disabled={running} onChange={(event) => setTimeLimit(Number(event.target.value))}>
            {TIME_LIMITS.map((limit) => (
              <option key={limit} value={String(limit)}>
                {n(limit)} instructions{limit === BATCH_TIME_LIMIT ? ' (quick)' : ''}
              </option>
            ))}
          </select>
        </label>
        {!built.ok && (
          <ul className="darwin__errors" role="alert">
            {built.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        <div className="confirm-sheet__buttons">
          {running ? (
            <button type="button" className="nb-button" onClick={cancel}>
              Cancel
            </button>
          ) : (
            <button type="button" className="nb-button nb-button--go" disabled={!built.ok} onClick={start}>
              {state.status === 'idle' ? 'Run 20 seeds' : 'Run again'}
            </button>
          )}
        </div>
        {state.status !== 'idle' && (
          <>
            <label className="setup__field">
              {running ? 'Playing' : state.status === 'cancelled' ? 'Cancelled after' : 'Played'} {state.finished} of {BATCH_SIZE} games
              <progress max={BATCH_SIZE} value={state.finished} />
            </label>
            <p className="darwin__status" role="status">
              {state.status === 'done' ? `Done: ${names.map((name, index) => `${name} won ${summary.wins[index]}`).join(', ')}, ${summary.draws} draws.` : ''}
            </p>
            {summary.games > 0 && (
              <table className="darwin__table">
                <caption>After {summary.games} games</caption>
                <thead>
                  <tr>
                    <th scope="col">Species</th>
                    <th scope="col">Wins</th>
                    <th scope="col">Average cells at the end</th>
                  </tr>
                </thead>
                <tbody>
                  {names.map((name, index) => (
                    <tr key={name + String(index)}>
                      <th scope="row">{name}</th>
                      <td>{summary.wins[index]}</td>
                      <td>{n(summary.averageCells[index])}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">Draws</th>
                    <td>{summary.draws}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            )}
            <ol className="library__list">
              {state.results.map((result) => (
                <li key={result.seed} className="darwin__row">
                  <span>
                    Seed {result.seed}: {outcome(result, names)}, after {n(result.t)} instructions.
                  </span>
                  <button type="button" className="nb-button" onClick={() => onWatch(result.seed, playedLimit)}>
                    Watch seed {result.seed}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
