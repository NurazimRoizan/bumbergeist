import { MISSIONS } from '../../core/darwin';
import { useDarwinStore } from '../../store/darwinRuntime';
import { BottomSheet } from '../BottomSheet';
import { StarRow } from './PlayArea';

/**
 * The missions (spec `darwin-playable`, requirement 4): eight goals that teach one idea each. Nothing is locked
 * (D138): any mission can be started at any time, and the free game is one tap away.
 */

const rulesLine = (arenaSize: number, protectedLimit: number): string =>
  `${arenaSize.toLocaleString('en-US')} cells, ${protectedLimit === 0 ? 'nobody may hide' : `up to ${protectedLimit} hidden cells each`}`;

export function MissionsSheet({ open, onClose, onStart, onFreeGame }: { open: boolean; onClose: () => void; onStart: (id: string) => void; onFreeGame: () => void }) {
  const stars = useDarwinStore((s) => s.progress.stars);
  const current = useDarwinStore((s) => s.mission);
  const total = Object.values(stars).reduce((sum, value) => sum + value, 0);
  return (
    <BottomSheet open={open} onClose={onClose} title="Missions">
      <div className="missions">
        <p className="darwin__status">
          {total} of {MISSIONS.length * 3} stars. Every mission is open: play them in any order, and every block is always yours to use.
        </p>
        <ol className="missions__list">
          {MISSIONS.map((mission, index) => (
            <li key={mission.id} className={mission.id === current ? 'missions__item missions__item--current' : 'missions__item'}>
              <div className="missions__head">
                <span className="missions__number" aria-hidden="true">
                  {index + 1}
                </span>
                <strong>{mission.title}</strong>
                <StarRow stars={stars[mission.id] ?? 0} size={18} />
              </div>
              <span>{mission.goal}</span>
              <span className="darwin__hint">
                Against {mission.opponentName}. {rulesLine(mission.rules.arenaSize, mission.rules.protectedLimit)}.
              </span>
              <button
                type="button"
                className={`nb-button${mission.id === current ? '' : ' nb-button--go'}`}
                aria-label={`Play mission ${index + 1}: ${mission.title}`}
                onClick={() => {
                  onStart(mission.id);
                  onClose();
                }}
              >
                {mission.id === current ? 'Playing now: start again' : (stars[mission.id] ?? 0) > 0 ? 'Play again' : 'Play'}
              </button>
            </li>
          ))}
        </ol>
        <section className="missions__free" aria-labelledby="missions-free">
          <h3 id="missions-free">Free game</h3>
          <p>Any creature against any other, with your own rules. The original 1961 game lives here.</p>
          <button
            type="button"
            className="nb-button"
            onClick={() => {
              onFreeGame();
              onClose();
            }}
          >
            Set up a free game
          </button>
        </section>
      </div>
    </BottomSheet>
  );
}
