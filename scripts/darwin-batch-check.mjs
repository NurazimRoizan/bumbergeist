// Checks "Run 20 seeds" in a browser (darwin-1961 task 10.1): it finishes, the page keeps drawing frames while it
// runs, Cancel stops it, and Watch opens the same game (same winner, same length).
//   npm run build && node scripts/darwin-batch-check.mjs
import { sleep, withPage } from './cdp.mjs';

const report = await withPage({ appPort: 4184, debugPort: 9338 }, async ({ evaluate, waitFor, click, setViewport, navigate, problems }) => {
  const out = {};
  await setViewport(1400, 1000);
  await navigate('/');
  await evaluate(`localStorage.setItem('bumbergeist.darwin.seenIntro', '1')`);
  await navigate('/');
  await waitFor(`!!document.querySelector('.home__darwin')`);
  await evaluate(`document.querySelector('.home__darwin').click()`);
  await waitFor(`!!document.querySelector('.darwin')`);
  await click('Setup');
  await sleep(200);
  await evaluate(`[...document.querySelectorAll('dialog[open] .setup button')].find((b) => b.textContent.trim() === 'Run 20 seeds').click()`);
  await sleep(300);
  out.openDialogs = await evaluate(`[...document.querySelectorAll('dialog[open]')].map((d) => d.querySelector('h2')?.textContent + ': ' + [...d.querySelectorAll('button')].map((b) => b.textContent.trim()).join('|'))`);
  out.sheetOpen = await evaluate(`[...document.querySelectorAll('h2')].some((h) => h.textContent === 'Run 20 seeds' && h.offsetParent !== null)`);
  // A frame ticker: the longest gap between animation frames while the batch runs.
  await evaluate(`(() => { window.__gap = 0; let last = performance.now(); const tick = (now) => { window.__gap = Math.max(window.__gap, now - last); last = now; if (!window.__stopTick) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return true; })()`);
  const started = Date.now();
  await evaluate(`[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Run 20 seeds').click()`);
  out.finished = await waitFor(`/Played 20 of 20/.test(document.querySelector('dialog[open]')?.textContent ?? '')`, 120000);
  out.seconds = Math.round((Date.now() - started) / 100) / 10;
  await evaluate(`window.__stopTick = true`);
  out.longestFrameGapMs = await evaluate(`Math.round(window.__gap)`);
  out.summary = await evaluate(`document.querySelector('dialog[open] [role=status]')?.textContent`);
  out.rows = await evaluate(`document.querySelectorAll('dialog[open] .library__list li').length`);
  const pick = await evaluate(`(() => { const li = document.querySelectorAll('dialog[open] .library__list li')[4]; return li.querySelector('span').textContent; })()`);
  out.picked = pick;
  // Watch that seed and play it to the end as fast as possible.
  await evaluate(`document.querySelectorAll('dialog[open] .library__list li')[4].querySelector('button').click()`);
  await sleep(300);
  await evaluate(`(() => { const s = [...document.querySelectorAll('.darwin select')].find((x) => [...x.options].some((o) => o.value === 'Infinity')); s.value = 'Infinity'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await click('Play');
  await waitFor(`document.querySelector('.darwin__play')?.disabled === true`, 60000);
  await sleep(300);
  out.watched = await evaluate(`document.querySelector('.darwin__result-line')?.textContent`);
  await evaluate(`document.querySelector('dialog[open]')?.close()`);
  // Cancel: two Viruses can never kill each other, so every game runs to its 10,000,000-instruction limit.
  await click('Setup');
  await sleep(200);
  await evaluate(`(() => { const [a, b] = [...document.querySelectorAll('dialog[open] .setup select')]; for (const s of [a, b]) { s.value = 'preset:virus'; s.dispatchEvent(new Event('change', { bubbles: true })); } return true; })()`);
  await sleep(200);
  await evaluate(`[...document.querySelectorAll('dialog[open] .setup button')].find((b) => b.textContent.trim() === 'Run 20 seeds').click()`);
  await sleep(300);
  await evaluate(`(() => { const s = [...document.querySelectorAll('dialog[open] select')][0]; s.value = '10000000'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await evaluate(`[...document.querySelectorAll('dialog[open] button')].find((b) => /Run (20 seeds|again)/.test(b.textContent.trim())).click()`);
  await sleep(400);
  await evaluate(`[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Cancel')?.click()`);
  await sleep(200);
  const a = await evaluate(`document.querySelector('dialog[open] progress')?.value`);
  await sleep(600);
  const b = await evaluate(`document.querySelector('dialog[open] progress')?.value`);
  out.cancel = { label: await evaluate(`/Cancelled after/.test(document.querySelector('dialog[open]')?.textContent ?? '')`), stoppedAt: a, stillAt: b, startButtonBack: await evaluate(`[...document.querySelectorAll('dialog[open] button')].some((x) => x.textContent.trim() === 'Run again')`) };
  return { ...out, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
