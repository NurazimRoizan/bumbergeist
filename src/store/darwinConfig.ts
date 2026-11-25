import { assemble, brainTextFor, compile, DEFAULT_ARENA_SIZE, missionById, missionConfig, presetById, sizeCap, validateConfig } from '../core/darwin';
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

/** The name and source text a choice stands for, or null when a saved program has gone. A brain is compiled for these limits. */
export const choiceSource = (
  choice: SpeciesChoice,
  programs: readonly SavedProgram[],
  protectedLimit: number,
  arenaSize: number = DEFAULT_ARENA_SIZE,
): { name: string; text: string; problem?: string } | null => {
  if (choice.kind === 'preset') {
    const preset = presetById(choice.id);
    return { name: preset.name, text: preset.source(protectedLimit) };
  }
  const program = programs.find((entry) => entry.id === choice.id);
  if (program === undefined) return null;
  if (program.brain === undefined) return { name: program.name, text: program.text };
  const compiled = compile(program.brain, { protectedLimit, sizeCap: sizeCap(arenaSize) });
  if (compiled.ok) return { name: program.name, text: compiled.text };
  const first = compiled.problems.find((problem) => problem.severity === 'error') ?? compiled.problems[0];
  return { name: program.name, text: program.text, problem: first?.message ?? 'It cannot be built.' };
};

export const buildConfig = (setup: DarwinSetup, programs: readonly SavedProgram[]): BuildResult => {
  const problems: string[] = [];
  const slots: SlotProblem[] = [];
  const species: Species[] = [];
  setup.choices.forEach((choice, index) => {
    const source = choiceSource(choice, programs, setup.protectedLimit, setup.arenaSize);
    if (source === null) {
      problems.push(`Species ${index + 1}: that saved program no longer exists. Pick another one.`);
      return;
    }
    if (source.problem !== undefined) {
      problems.push(`${source.name} (species ${index + 1}) cannot be built for this game: ${source.problem}`);
      slots.push({ slot: index, name: source.name, errors: [] });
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

export type NextGame = { readonly ok: true; readonly config: GameConfig; readonly missionId: string | null } | { readonly ok: false; readonly problems: readonly string[] };

/**
 * The game "Play" starts now (spec `darwin-playable`, requirement 4): during a mission, the player's open creature
 * against the mission's opponent with the mission's rules; otherwise the setup's game.
 */
export const nextGameConfig = (state: {
  readonly mission: string | null;
  readonly setup: DarwinSetup;
  readonly programs: readonly SavedProgram[];
  readonly workshop: { readonly programId: string | null };
}): NextGame => {
  const mission = state.mission === null ? undefined : missionById(state.mission);
  if (mission === undefined) {
    const built = buildConfig(state.setup, state.programs);
    return built.ok ? { ok: true, config: built.config, missionId: null } : { ok: false, problems: built.problems };
  }
  const program = state.programs.find((entry) => entry.id === state.workshop.programId);
  if (program === undefined) return { ok: false, problems: ['Pick or make a creature in Build first.'] };
  let text = program.text;
  if (program.brain !== undefined) {
    const compiled = brainTextFor(mission, program.brain);
    if (!compiled.ok) return { ok: false, problems: [compiled.problem] };
    text = compiled.text;
  }
  const built = missionConfig(mission, text, program.name);
  return built.ok ? { ok: true, config: built.config, missionId: mission.id } : { ok: false, problems: [built.problem] };
};
