import { assemble, presetById, sizeCap, validateConfig } from '../core/darwin';
import type { AssembleError, GameConfig, Species } from '../core/darwin';
import type { DarwinSetup, SavedProgram, SpeciesChoice } from './darwinStorage';

/** Turns the player's setup into an engine config (requirement 10.1), with plain reasons when it cannot be played. */

export interface SlotProblem {
  readonly slot: number;
  readonly name: string;
  readonly errors: readonly AssembleError[];
}

export type BuildResult =
  | { readonly ok: true; readonly config: GameConfig }
  | { readonly ok: false; readonly problems: readonly string[]; readonly slots: readonly SlotProblem[] };

/** The name and source text a choice stands for, or null when a saved program has gone. */
export const choiceSource = (choice: SpeciesChoice, programs: readonly SavedProgram[], protectedLimit: number): { name: string; text: string } | null => {
  if (choice.kind === 'preset') {
    const preset = presetById(choice.id);
    return { name: preset.name, text: preset.source(protectedLimit) };
  }
  const program = programs.find((entry) => entry.id === choice.id);
  return program === undefined ? null : { name: program.name, text: program.text };
};

export const buildConfig = (setup: DarwinSetup, programs: readonly SavedProgram[]): BuildResult => {
  const problems: string[] = [];
  const slots: SlotProblem[] = [];
  const species: Species[] = [];
  setup.choices.forEach((choice, index) => {
    const source = choiceSource(choice, programs, setup.protectedLimit);
    if (source === null) {
      problems.push(`Species ${index + 1}: that saved program no longer exists. Pick another one.`);
      return;
    }
    const result = assemble(source.text, { arenaSize: setup.arenaSize, protectedLimit: setup.protectedLimit, sizeCap: sizeCap(setup.arenaSize) });
    if (!result.ok) {
      const first = result.errors[0];
      problems.push(`${source.name} (species ${index + 1}) has ${result.errors.length === 1 ? 'a problem' : `${result.errors.length} problems`}. Line ${first.line}: ${first.message}`);
      slots.push({ slot: index, name: source.name, errors: result.errors });
      return;
    }
    // The program's own .name wins, unless it left the default.
    species.push(result.species.name === 'Untitled' ? { ...result.species, name: source.name } : result.species);
  });
  if (problems.length > 0) return { ok: false, problems, slots };
  const config: GameConfig = {
    species,
    arenaSize: setup.arenaSize,
    protectedLimit: setup.protectedLimit,
    timeLimit: setup.timeLimit,
    loopLimit: setup.loopLimit,
    seed: setup.seed,
  };
  const invalid = validateConfig(config);
  if (invalid.length > 0) return { ok: false, problems: invalid, slots };
  return { ok: true, config };
};
