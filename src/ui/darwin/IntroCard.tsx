import { useDarwinStore } from '../../store/darwinRuntime';

/** Shown the first time the mode opens (requirement 1.3): what the game is, who it is for, and where to start. */
export function IntroCard({ onManual }: { onManual: () => void }) {
  const seen = useDarwinStore((s) => s.seenIntro);
  if (seen) return null;
  return (
    <section className="darwin__intro" aria-labelledby="darwin-intro-title">
      <h2 id="darwin-intro-title">Welcome to Darwin 1961</h2>
      <p>
        In 1961 three engineers at Bell Labs made a game in which programs fight programs: each player writes a small program, the game fills a shared memory
        with copies of it and of its rivals, and the copies try to spread and to remove each other. This mode follows their rules, so it is a puzzle for grown-ups
        and brave kids who like to tinker. Start with the five-step tutorial in the Manual, or press New game to watch the Replicator meet the Adaptive Hunter.
      </p>
      <div className="darwin__row">
        <button
          type="button"
          className="nb-button nb-button--go"
          onClick={() => {
            useDarwinStore.getState().markIntroSeen();
            onManual();
          }}
        >
          Open the Manual
        </button>
        <button type="button" className="nb-button" onClick={() => useDarwinStore.getState().markIntroSeen()}>
          Got it
        </button>
      </div>
    </section>
  );
}
