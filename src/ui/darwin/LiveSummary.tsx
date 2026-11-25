import { useEffect, useRef, useState } from 'react';
import { darwinRunner, useDarwinStore } from '../../store/darwinRuntime';
import { announcePlan } from './arena/inspect';
import { arenaText } from './arenaText';
import { groupNumbers } from './playModel';

/**
 * The text alternative of the arena (requirement 7.8): a polite live region that says how the game stands at a calm
 * pace (at most every 4 seconds while running, at once when paused or over), and a Details panel with the same
 * numbers and the arena as text.
 */
export function LiveSummary() {
  const view = useDarwinStore((s) => s.view);
  const [spoken, setSpoken] = useState('');
  const last = useRef({ text: '', at: -Infinity });

  const text = view.result ?? view.summary;
  const running = view.status === 'running';
  useEffect(() => {
    const plan = announcePlan(text, last.current.text, last.current.at, performance.now(), running);
    if (plan.say !== null) {
      last.current = { text: plan.say, at: performance.now() };
      setSpoken(plan.say);
      return undefined;
    }
    if (plan.retryIn === null) return undefined;
    const handle = window.setTimeout(() => {
      const latest = useDarwinStore.getState().view;
      const say = latest.result ?? latest.summary;
      last.current = { text: say, at: performance.now() };
      setSpoken(say);
    }, plan.retryIn);
    return () => window.clearTimeout(handle);
  }, [text, running]);

  return (
    <p className="darwin__live" aria-live="polite">
      {spoken}
    </p>
  );
}

/** The same numbers and the arena as plain text; it sits in the score drawer. */
export function DetailsAsText() {
  const view = useDarwinStore((s) => s.view);
  const session = darwinRunner.session;
  return (
    <>
      <details className="darwin__details">
        <summary>Details as text</summary>
        {session === null ? (
          <p>No game yet.</p>
        ) : (
          <>
            <table className="darwin__table">
              <caption>Instruction {view.t.toLocaleString('en-US')}</caption>
              <thead>
                <tr>
                  <th scope="col">Species</th>
                  <th scope="col">Cells</th>
                  <th scope="col">Individuals</th>
                </tr>
              </thead>
              <tbody>
                {view.names.map((name, index) => (
                  <tr key={name + String(index)}>
                    <th scope="row">{name}</th>
                    <td>{view.cells[index]}</td>
                    <td>{view.alive[index]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>{groupNumbers(view.result ?? view.summary)}</p>
            <pre className="darwin__arena" aria-label="The arena, one character per cell">
              {arenaText(session.game, session.game.arena.size >= 2000 ? 100 : 50)}
            </pre>
            <p className="darwin__legend">. free, : dead code, a and b the two species (capital: protected), * the cell running now.</p>
          </>
        )}
      </details>
    </>
  );
}
