/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'vitest';
import { parsePoolJson } from './load';
import { describePuzzle, parseGenArgs, serializePool } from './cli';
import { DEFAULT_PARAMS, generatePool } from './generate';
import type { DropReason, SlotResult } from './generate';
import { labelForIndex } from '../pool';

/**
 * The pool generator command (daily-puzzle requirement 3.1). Not part of the normal suite: `npm run daily-gen -- ...`
 * runs it through `scripts/daily-gen.mjs`, which sets DAILY_GEN_ARGS (a JSON list of the words you typed). The project
 * has no TypeScript runner, so this follows the level lab's pattern. It runs only under Node and is never bundled.
 */
const raw = process.env.DAILY_GEN_ARGS;
const run = raw === undefined ? describe.skip : describe;

run('daily pool generator', () => {
  it(
    'generates the pool and writes it',
    () => {
      let words: unknown;
      try {
        words = JSON.parse(raw ?? '[]');
      } catch {
        throw new Error('DAILY_GEN_ARGS is not JSON; use npm run daily-gen');
      }
      if (!Array.isArray(words) || !words.every((w): w is string => typeof w === 'string')) {
        throw new Error('DAILY_GEN_ARGS must be a list of words');
      }
      const parsed = parseGenArgs(words);
      if (!parsed.ok) throw new Error(parsed.error);
      const { args } = parsed;
      const out = resolve(process.cwd(), args.out);
      const existing = args.resume && existsSync(out) ? parsePoolJson(readFileSync(out, 'utf8')) : [];
      const params = { ...DEFAULT_PARAMS, seed: args.seed, budgetMatches: args.budget, maxAttempts: args.maxAttempts };
      const started = Date.now();
      const log: string[] = [];
      const rates = new Map<string, number>();
      const drops: Partial<Record<DropReason, number>> = {};
      let attempts = 0;
      const onSlot = (index: number, slot: SlotResult): void => {
        attempts += slot.attempts;
        for (const [reason, n] of Object.entries(slot.drops)) drops[reason as DropReason] = (drops[reason as DropReason] ?? 0) + (n ?? 0);
        const stats = slot.stats;
        for (const line of slot.invalid) log.push(`  INVALID ${line}`);
        if (slot.puzzle !== null && stats !== null) rates.set(slot.puzzle.id, stats.ratePercent);
        log.push(
          slot.puzzle === null
            ? `slot ${index + 1} (${labelForIndex(index)}): nothing found in ${slot.attempts} candidates${slot.timedOut ? ' (time limit)' : ''}`
            : `slot ${index + 1} ${slot.puzzle.id} ${slot.puzzle.label}: ${slot.attempts} candidates, ${stats?.wins} wins of ${stats?.searched} (${stats?.ratePercent.toFixed(2)}%, belts up to ${stats?.searchLength}), solution ${slot.puzzle.solution.length} stickers`,
        );
      };
      const result = generatePool(args.count, params, { existing, timeLimitMs: args.timeLimitMinutes * 60_000, onSlot });
      const seconds = Math.round((Date.now() - started) / 1000);
      const dropText = Object.entries(drops).map(([k, v]) => `${k} ${v}`).join(', ');
      console.log(
        `\n${log.join('\n')}\n\npool: ${result.puzzles.length} of ${args.count} (${existing.length} kept from before), ${attempts} candidates in ${seconds} s, dropped: ${dropText || 'none'}${result.stoppedBy === null ? '' : `, STOPPED: ${result.stoppedBy}`}\n`,
      );
      if (args.describe) {
        console.log(result.puzzles.map((p, i) => describePuzzle(p, i, rates.get(p.id))).join('\n\n'));
      }
      if (args.dryRun) {
        console.log('dry run: nothing written');
      } else {
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, serializePool(result.puzzles), 'utf8');
        console.log(`wrote ${out}`);
      }
    },
    3_600_000,
  );
});
