import { ARENA_SIZES, DEFAULT_TIME_LIMIT, PRESETS, PROTECTED_LIMITS, TIME_LIMITS } from '../../core/darwin';
import { buildConfig } from '../../store/darwinConfig';
import { useDarwinStore } from '../../store/darwinRuntime';
import { LOOP_LIMITS } from '../../store/darwinStorage';
import { BottomSheet } from '../BottomSheet';
import { Term } from './ManualView';
import { choiceKey, ORIGINAL_TIME_LIMIT, parseChoiceKey } from './setupModel';

/**
 * The game setup (requirement 10.1, 3.1, 3.3, 3.5): both species, the arena size, the protected-cell limit, the time
 * and loop limits, and the seed. It is saved as the player changes it. A setup that cannot be played says why in
 * plain words, and the start button stays off.
 */

const n = (value: number): string => value.toLocaleString('en-US');

export function SetupSheet({ open, onClose, onStart, onBatch }: { open: boolean; onClose: () => void; onStart: () => void; onBatch: () => void }) {
  const setup = useDarwinStore((s) => s.setup);
  const programs = useDarwinStore((s) => s.programs);
  const built = buildConfig(setup, programs);
  const store = useDarwinStore.getState;
  const options = [
    ...PRESETS.map((preset) => ({ key: `preset:${preset.id}`, label: preset.name })),
    ...programs.map((program) => ({ key: `program:${program.id}`, label: `${program.name} (yours)` })),
  ];

  return (
    <BottomSheet open={open} onClose={onClose} title="Game setup">
      <form
        className="setup"
        onSubmit={(event) => {
          event.preventDefault();
          if (!built.ok) return;
          onStart();
          onClose();
        }}
      >
        <fieldset className="darwin__fieldset">
          <legend>
            <Term id="species">Species</Term>
          </legend>
          {([0, 1] as const).map((slot) => (
            <label key={slot} className="setup__field">
              Species {slot + 1}
              <select
                value={choiceKey(setup.choices[slot])}
                onChange={(event) => {
                  const choice = parseChoiceKey(event.target.value);
                  if (choice !== null) store().setChoice(slot, choice);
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
        </fieldset>

        <fieldset className="darwin__fieldset">
          <legend>Rules</legend>
          <label className="setup__field">
            <Term id="arena">Arena</Term>
            <select
              value={String(setup.arenaSize)}
              onChange={(event) => {
                const arenaSize = Number(event.target.value);
                const timeLimit = arenaSize === 10_000 && setup.timeLimit === DEFAULT_TIME_LIMIT ? ORIGINAL_TIME_LIMIT : setup.timeLimit;
                store().setSetup({ arenaSize, timeLimit });
              }}
            >
              {ARENA_SIZES.map((size) => (
                <option key={size} value={String(size)}>
                  {size === 10_000 ? '10,000 cells (the original size)' : `${n(size)} cells`}
                </option>
              ))}
            </select>
          </label>
          <label className="setup__field">
            <Term id="protected">Protected</Term> cells per species, at most
            <select value={String(setup.protectedLimit)} onChange={(event) => store().setSetup({ protectedLimit: Number(event.target.value) })}>
              {PROTECTED_LIMITS.map((limit) => (
                <option key={limit} value={String(limit)}>
                  {limit === 20 ? '20 (as in 1961)' : limit === 0 ? '0 (control only passes when someone dies)' : String(limit)}
                </option>
              ))}
            </select>
          </label>
          <label className="setup__field">
            Time limit
            <select value={String(setup.timeLimit)} onChange={(event) => store().setSetup({ timeLimit: Number(event.target.value) })}>
              {TIME_LIMITS.map((limit) => (
                <option key={limit} value={String(limit)}>
                  {n(limit)} instructions
                </option>
              ))}
            </select>
          </label>
          <label className="setup__field">
            Loop limit (instructions without asking the <Term id="umpire">umpire</Term>)
            <select value={String(setup.loopLimit)} onChange={(event) => store().setSetup({ loopLimit: Number(event.target.value) })}>
              {LOOP_LIMITS.map((limit) => (
                <option key={limit} value={String(limit)}>
                  {n(limit)}
                </option>
              ))}
            </select>
          </label>
          <div className="setup__field">
            <label htmlFor="setup-seed">Seed (the same seed always plays the same game)</label>
            <div className="darwin__row">
              <input
                id="setup-seed"
                type="number"
                min={0}
                max={999_999}
                value={setup.seed}
                onChange={(event) => {
                  const seed = Number.parseInt(event.target.value, 10);
                  if (Number.isInteger(seed) && seed >= 0 && seed <= 999_999) store().setSetup({ seed });
                }}
              />
              <button type="button" className="nb-button" onClick={() => store().randomSeed()}>
                Random seed
              </button>
            </div>
          </div>
        </fieldset>

        {built.ok ? (
          <p className="darwin__status" role="status">
            Ready: {built.config.species.map((species) => species.name).join(' against ')}, {n(setup.arenaSize)} cells.
          </p>
        ) : (
          <ul className="darwin__errors" role="alert">
            {built.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
        <div className="confirm-sheet__buttons">
          <button type="button" className="nb-button" onClick={() => store().resetSetup()}>
            Back to the first game
          </button>
          <button type="button" className="nb-button" disabled={!built.ok} onClick={onBatch}>
            Run 20 seeds
          </button>
          <button type="submit" className="nb-button nb-button--go" disabled={!built.ok}>
            Start this game
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
