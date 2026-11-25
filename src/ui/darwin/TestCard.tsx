import { Flask } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { missionById, resultText } from '../../core/darwin';
import type { Brain, Game } from '../../core/darwin';
import type { NextGame } from '../../store/darwinConfig';
import { useDarwinStore } from '../../store/darwinRuntime';
import { StarRow } from './PlayArea';
import { blameInGame, groupNumbers, missionVerdict, sideNumbers, startersOf } from './playModel';
import type { Blame, MissionVerdict } from './playModel';
import { runTest } from './testRun';
import type { TestHandle } from './testRun';

/**
 * The Test button of the workshop (spec `darwin-playable`, requirements 5.3 to 5.5): plays the next game off screen
 * at full speed and says how it went, with the block to blame when the creature broke a rule. "Watch it" plays the
 * very same game in the arena (the game is decided by its settings, so it ends the same way).
 */

type TestState =
  | { readonly status: 'idle' }
  | { readonly status: 'problem'; readonly problems: readonly string[] }
  | { readonly status: 'running'; readonly t: number; readonly limit: number }
  | {
      readonly status: 'done';
      readonly brain: Brain;
      readonly summary: string;
      readonly you: string;
      readonly verdict: MissionVerdict | null;
      readonly missionTitle: string | null;
      readonly blame: Blame | null;
    };

const n = (value: number): string => value.toLocaleString('en-US');

const describeGame = (game: Game, brain: Brain, missionId: string | null): TestState => {
  const mission = missionId === null ? undefined : missionById(missionId);
  const [you] = sideNumbers(game, startersOf(game.config));
  const verdict = mission === undefined ? null : missionVerdict(mission, game);
  if (mission !== undefined && verdict !== null) useDarwinStore.getState().recordStars(mission.id, verdict.stars);
  return {
    status: 'done',
    brain,
    summary: game.result === null ? `Time ran out after ${n(game.t)} instructions.` : groupNumbers(resultText(game, game.result)),
    you: you === undefined ? '' : `Your creature: ${n(you.cells)} cells, ${n(you.copies)} copies made, ${n(you.removedEnemies)} removed.`,
    verdict,
    missionTitle: mission?.title ?? null,
    blame: blameInGame(game, brain),
  };
};

export function TestCard({ brain, testConfig, onWatch, onShowBlock }: { brain: Brain; testConfig: () => NextGame; onWatch: () => void; onShowBlock?: () => void }) {
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const handle = useRef<TestHandle | null>(null);
  useEffect(() => () => handle.current?.cancel(), []);

  const start = (): void => {
    handle.current?.cancel();
    const next = testConfig();
    if (!next.ok) {
      setTest({ status: 'problem', problems: next.problems });
      return;
    }
    const tested = brain;
    setTest({ status: 'running', t: 0, limit: next.config.timeLimit });
    handle.current = runTest(
      next.config,
      (t, limit) => setTest({ status: 'running', t, limit }),
      (game) => setTest(describeGame(game, tested, next.missionId)),
    );
  };

  return (
    <section className="test-card" aria-labelledby="test-card-title">
      <div className="test-card__head">
        <h3 id="test-card-title" className="visually-hidden">
          Test
        </h3>
        <button type="button" className="nb-button" onClick={start} disabled={test.status === 'running'}>
          <Flask size={22} weight="bold" aria-hidden="true" /> {test.status === 'done' ? 'Test again' : 'Test it now'}
        </button>
      </div>
      <div role="status" className="test-card__body">
        {test.status === 'idle' && <p className="darwin__hint">Plays the whole game at full speed, out of sight, and tells you how it went.</p>}
        {test.status === 'running' && (
          <p>
            Testing: instruction {n(test.t)} of {n(test.limit)}...
          </p>
        )}
        {test.status === 'problem' && (
          <ul className="darwin__errors">
            {test.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        {test.status === 'done' && (
          <>
            {test.verdict !== null && (
              <p className="test-card__stars">
                <StarRow stars={test.verdict.stars} /> {test.missionTitle}
              </p>
            )}
            <p className="test-card__summary">{test.summary}</p>
            <p>{test.you}</p>
            {test.verdict !== null && <p>{test.verdict.sentence}</p>}
            {test.blame !== null && (test.verdict === null || test.blame.blockName !== null) && (
              <p className="test-card__blame">
                {test.blame.sentence}{' '}
                {test.blame.blockId !== null && (
                  <button type="button" className="nb-button" onClick={() => {
                      useDarwinStore.getState().selectBlock(test.blame?.blockId ?? null);
                      onShowBlock?.();
                    }}>
                    Show me
                  </button>
                )}
              </p>
            )}
            {test.brain !== brain && <p className="darwin__hint">You changed the creature since this test. Test again to see the new version.</p>}
            <button type="button" className="nb-button nb-button--go" onClick={onWatch}>
              Watch it
            </button>
          </>
        )}
      </div>
    </section>
  );
}
