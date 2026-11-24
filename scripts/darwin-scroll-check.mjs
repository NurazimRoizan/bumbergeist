// Checks that the Darwin screen scrolls and that the Manual's contents stay on the screen (owner's bug report).
//   npm run build && node scripts/darwin-scroll-check.mjs
import { sleep, withPage } from './cdp.mjs';

const report = await withPage({ appPort: 4183, debugPort: 9337 }, async ({ evaluate, waitFor, setViewport, navigate, problems }) => {
  const out = {};
  for (const [width, height] of [
    [1400, 900],
    [360, 740],
  ]) {
    await setViewport(width, height, width < 500);
    await navigate('/');
    await evaluate(`localStorage.setItem('chompchomp.darwin.seenIntro', '1')`);
    await navigate('/');
    await waitFor(`!!document.querySelector('.home__darwin')`);
    await evaluate(`document.querySelector('.home__darwin').click()`);
    await waitFor(`!!document.querySelector('.darwin')`);
    await sleep(300);
    const scroll = await evaluate(`(() => { const d = document.querySelector('.darwin'); const max = d.scrollHeight - d.clientHeight; d.scrollTop = 600; return { scrollable: max > 0, movedTo: d.scrollTop }; })()`);
    // The Manual tab and one of its contents links.
    await evaluate(`[...document.querySelectorAll('[role=tab]')].find((b) => b.textContent === 'Manual').click()`);
    await sleep(200);
    await evaluate(`[...document.querySelectorAll('.manual__toc-link')].find((b) => b.textContent === 'Words').click()`);
    await sleep(900);
    const link = await evaluate(`(() => { const h = document.querySelector('#manual-words h3'); const r = h.getBoundingClientRect(); return { stillOnDarwin: !!document.querySelector('.darwin'), headingOnScreen: r.top >= 0 && r.top < innerHeight, focused: document.activeElement === h, hash: location.hash }; })()`);
    out[`${width}x${height}`] = { ...scroll, ...link };
  }
  return { ...out, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
