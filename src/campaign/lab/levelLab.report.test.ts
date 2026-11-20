import { describe, it } from 'vitest';
import { formatSummary, parseLabArgs } from './cli';
import { DEFAULT_BUDGET_MATCHES, DEFAULT_MAX_LENGTH, searchWins } from './search';
import { summarize } from './summary';
import { labTargets, pickTargets } from './targets';

/**
 * The level lab command (campaign requirement 4.4). Not part of the normal suite: `npm run level-lab -- <ids>` runs it
 * through `scripts/level-lab.mjs`, which sets LEVEL_LAB_ARGS (a JSON list of the words you typed). The project has no
 * TypeScript runner, so this follows the `balance.report.test.ts` pattern. Read the numbers as a map of the level, not
 * as a proof: a search with a budget can stop early and the report says so.
 */
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const raw = nodeEnv?.LEVEL_LAB_ARGS;
const run = raw === undefined ? describe.skip : describe;

run('level lab', () => {
  it(
    'prints a summary for each target asked for',
    () => {
      let words: unknown;
      try {
        words = JSON.parse(raw ?? '[]');
      } catch {
        throw new Error('LEVEL_LAB_ARGS is not JSON; use npm run level-lab');
      }
      if (!Array.isArray(words) || !words.every((w): w is string => typeof w === 'string')) {
        throw new Error('LEVEL_LAB_ARGS must be a list of words');
      }
      const parsed = parseLabArgs(words);
      if (!parsed.ok) throw new Error(parsed.error);
      const { args } = parsed;
      const { targets, unknown } = pickTargets(labTargets(args), args.ids);
      if (unknown.length > 0) throw new Error(`unknown level id: ${unknown.join(', ')}`);
      const lines: string[] = [
        `level lab: lengths ${args.minLength ?? 2} to ${args.maxLength ?? DEFAULT_MAX_LENGTH}, budget ${args.budget ?? DEFAULT_BUDGET_MATCHES} matches per level`,
      ];
      for (const target of targets) {
        const result = searchWins(target, { minLength: args.minLength, maxLength: args.maxLength, budgetMatches: args.budget });
        lines.push('', `${formatSummary(target.label, summarize(result))}`, `  stickers: ${target.allowed.join(', ')}`);
      }
      console.log(`\n${lines.join('\n')}\n`);
    },
    1_800_000,
  );
});
