// Checks that the Guide's contents links work inside its drawer (owner's bug report: they used to be #links that went
// home): a link scrolls the Guide's own body to its section, focuses the heading, and the screen stays on Darwin. It
// also checks that the screen itself does not scroll while it does (spec darwin-game-shell requirement 1).
//   npm run build && node scripts/darwin-scroll-check.mjs
import { sleep, withPage } from './cdp.mjs';

const report = await withPage({ appPort: 4183, debugPort: 9337 }, async ({ evaluate, waitFor, click, setViewport, navigate, problems }) => {
  const out = {};
  for (const [width, height] of [
    [1400, 900],
    [360, 740],
  ]) {
    await setViewport(width, height, width < 500);
    await navigate('/');
    await evaluate(`localStorage.setItem('bumbergeist.darwin.seenIntro', '1')`);
    await navigate('/');
    await waitFor(`!!document.querySelector('.home__darwin')`);
    await evaluate(`document.querySelector('.home__darwin').click()`);
    await waitFor(`!!document.querySelector('.darwin')`);
    await sleep(300);
    await click('Menu');
    await sleep(300);
    await click('Guide');
    await waitFor(`!!document.querySelector('dialog[open] .manual__toc-link')`);
    await sleep(300);
    await evaluate(`[...document.querySelectorAll('dialog[open] .manual__toc-link')].find((b) => b.textContent === 'Words').click()`);
    await sleep(900);
    out[`${width}x${height}`] = await evaluate(`(() => {
      const heading = document.querySelector('#manual-words h3');
      const body = document.querySelector('dialog[open] .bottom-sheet__body');
      const r = heading.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      const d = document.querySelector('.darwin');
      return {
        stillOnDarwin: !!d,
        headingInView: r.top >= b.top - 1 && r.top < b.bottom,
        guideBodyScrolled: body.scrollTop > 0,
        focused: document.activeElement === heading,
        screenScrolls: d.scrollHeight - d.clientHeight > 1 || document.documentElement.scrollHeight - document.documentElement.clientHeight > 1,
        hash: location.hash,
      };
    })()`);
  }
  return { ...out, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
