// Opens the Darwin Setup and Library dialogs at 360 and 1,400 px in both themes (ui-polish-spacing 5.2 to 5.4), reports
// whether each dialog fits the viewport, scrolls sideways, or holds a control under 44 px, and saves
// docs/darwin-sheet-<name>-<width>-<theme>.png.
//
//   npm run build && node scripts/darwin-sheets.mjs
import { sleep, withPage } from './cdp.mjs';

const SIZES = [
  [360, 780, true],
  [1400, 1000, false],
];
const THEMES = ['spooky-dark', 'bath-light'];
const SHEETS = ['Setup', 'Library'];

const report = await withPage({}, async ({ evaluate, waitFor, click, setViewport, screenshot, navigate }) => {
  const rows = [];
  for (const theme of THEMES) {
    for (const [width, height, mobile] of SIZES) {
      await setViewport(width, height, mobile);
      await navigate('/');
      await evaluate(`(() => { localStorage.setItem('bumbergeist.theme', ${JSON.stringify(theme)}); localStorage.setItem('bumbergeist.darwin.seenIntro', '1'); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.darwin')`);
      for (const name of SHEETS) {
        // Through the Menu, as a player does.
        await click('Menu');
        await waitFor(`!!document.querySelector('dialog[open]')`);
        await sleep(300);
        await click(name);
        await waitFor(`!!document.querySelector('dialog[open]')`);
        await sleep(800);
        const measured = await evaluate(`(() => {
          const d = document.querySelector('dialog[open]');
          const r = d.getBoundingClientRect();
          const small = [...d.querySelectorAll('button, select, input:not([type=checkbox]):not([type=file]):not([type=radio]), summary')]
            .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 43.5 || b.width < 43.5); })
            .map((el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30) + ' ' + Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height));
          const stage = document.querySelector('.darwin__main').getBoundingClientRect();
          const placement = d.classList.contains('bottom-sheet--side') ? 'side' : d.classList.contains('bottom-sheet--bottom') ? 'bottom' : 'other';
          const placedRight = placement === 'side' ? Math.abs(r.right - innerWidth) < 2 && Math.round(r.width) <= 480 : placement === 'bottom' ? Math.abs(r.bottom - innerHeight) < 2 && r.width >= innerWidth - 2 && r.height <= innerHeight * 0.85 : false;
          return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], placement, placedRight, fitsHeight: r.height <= innerHeight + 1, sideways: d.scrollWidth - d.clientWidth, small: small.slice(0, 8), title: d.querySelector('.bottom-sheet__title')?.textContent };
        })()`);
        await screenshot(`docs/darwin-sheet-${name.toLowerCase()}-${width}-${theme}.png`);
        rows.push({ theme, width, sheet: name, ...measured });
        await evaluate(`document.querySelector('dialog[open] button[aria-label=Close]')?.click()`);
        await waitFor(`!document.querySelector('dialog[open]')`);
      }
    }
  }
  return rows;
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
