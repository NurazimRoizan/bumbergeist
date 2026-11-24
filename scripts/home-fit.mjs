// Checks that every home-screen button is on screen or reachable by scrolling on short phones (darwin-1961 task 9.1).
//   npm run build && node scripts/home-fit.mjs
import { sleep, withPage } from './cdp.mjs';

const report = await withPage({ appPort: 4182, debugPort: 9336 }, async ({ evaluate, waitFor, setViewport, navigate, screenshot, problems }) => {
  const rows = [];
  for (const [width, height] of [
    [360, 640],
    [320, 568],
    [390, 844],
  ]) {
    await setViewport(width, height, true);
    await navigate('/');
    await waitFor(`!!document.querySelector('.home__darwin')`);
    await sleep(900);
    rows.push({
      width,
      height,
      ...(await evaluate(`(() => {
        const buttons = [...document.querySelectorAll('.home button')].filter((b) => b.getBoundingClientRect().height > 0);
        const scroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p; } return document.scrollingElement; };
        const hidden = buttons.filter((b) => {
          const r = b.getBoundingClientRect();
          if (r.bottom <= innerHeight && r.top >= 0) return false;
          const s = scroller(b);
          return !(s && s.scrollHeight > s.clientHeight);
        }).map((b) => b.textContent.trim().slice(0, 30));
        const last = buttons.at(-1).getBoundingClientRect();
        return { buttons: buttons.length, lastBottom: Math.round(last.bottom), unreachable: hidden };
      })()`)),
    });
    await screenshot(`docs/darwin-home-${width}x${height}.png`);
  }
  return { rows, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
