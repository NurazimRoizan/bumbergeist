/**
 * Compiles the Replicator's blocks with the game's own compiler and saves the code and the block-to-line map.
 * Usage: npm run gen:code. Output: src/data/replicator.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { compile, presetBrain } from '../../src/core/darwin/index';

const brain = presetBrain('replicator');
const result = compile(brain, { protectedLimit: 20, sizeCap: 100 });
if (!result.ok) throw new Error(JSON.stringify(result.problems));

const lines = result.text.split('\n').filter((line, index, all) => line !== '' || index < all.length - 1);
const out = {
  name: brain.name,
  size: result.size,
  lines,
  blocks: result.map.lines,
};

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/replicator.json', import.meta.url), JSON.stringify(out));
console.log(`${brain.name}: ${lines.length} lines, ${result.size} words, blocks ${JSON.stringify(result.map.lines)}`);
