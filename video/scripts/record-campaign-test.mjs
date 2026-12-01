// Feasibility test: capture a short play-through of campaign level 1 in headless Chrome and report the frame rate.
//   node video/scripts/record-campaign-test.mjs        (from the repo root, after npm run build)
import { record, sleep } from './record.mjs';

const ARGS = ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

await record({ out: 'public/campaign-test.mp4', extraArgs: ARGS }, async ({ evaluate, waitFor, click, navigate, recording, screenshot }) => {
  await navigate('/');
  await waitFor(`!!document.querySelector('.home__darwin')`);
  await click('Campaign');
  await sleep(1200);
  await evaluate(`[...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? '').startsWith('Level 1,')).click()`);
  await sleep(900);
  await evaluate(`[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Play').click()`);
  const loaded = await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Mega Bonk')`, 30000);
  console.log('board loaded:', loaded);
  await sleep(2500);
  await click('Mega Bonk');
  await sleep(600);
  await screenshot('video/out/camp-4-belt.png');
  recording.mark('play');
  await recording.start();
  await evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Play' && b.offsetParent !== null && !b.closest('dialog'))?.click()`);
  await sleep(9000);
  await recording.stop();
  await screenshot('video/out/camp-4-end.png');
});
