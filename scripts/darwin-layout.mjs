// Layout check of the Darwin 1961 screen (darwin-1961 task 8.1): at 360, 768 and 1400 px wide, in both themes, it
// starts a game and reports sideways scrolling, controls smaller than 44 px, which panel comes first, the arena width,
// and the theme toggle; it saves one screenshot per size and theme as docs/darwin-layout-<width>-<theme>.png.
//
//   npm run build && node scripts/darwin-layout.mjs
import { sleep, withPage } from './cdp.mjs';

const WIDTHS = [
  [320, 568, true],
  [360, 780, true],
  [768, 1000, false],
  [1400, 1000, false],
];
const THEMES = ['spooky-dark', 'bath-light'];

const report = await withPage({}, async ({ evaluate, waitFor, click, setViewport, screenshot, navigate, problems }) => {
  const rows = [];
  for (const theme of THEMES) {
    for (const [width, height, mobile] of WIDTHS) {
      await setViewport(width, height, mobile);
      await navigate('/');
      await evaluate(`(() => { localStorage.setItem('chompchomp.theme', ${JSON.stringify(theme)}); localStorage.setItem('chompchomp.darwin.seenIntro', '1'); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await sleep(800);
      const home = await evaluate(`(() => { const b = document.querySelector('.home__darwin').getBoundingClientRect(); const d = document.documentElement; return { button: Math.round(b.width) + 'x' + Math.round(b.height), buttonBottom: Math.round(b.bottom), viewport: innerHeight, scrolls: d.scrollHeight > d.clientHeight + 1, overflowX: d.scrollWidth - d.clientWidth }; })()`);
      await screenshot(`docs/darwin-home-${width}-${theme}.png`);
      // The settings modal (ui-polish-spacing 1.4): open it from the gear, save it, close it.
      await evaluate(`document.querySelector('.home__settings').click()`);
      await waitFor(`!!document.querySelector('dialog.bottom-sheet[open] .settings')`);
      await sleep(400);
      await screenshot(`docs/settings-${width}-${theme}.png`);
      await evaluate(`document.querySelector('dialog.bottom-sheet[open] button[aria-label=Close]')?.click()`);
      await waitFor(`!document.querySelector('dialog.bottom-sheet[open]')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.darwin')`);
      await click('New game');
      await sleep(300);
      await click('Play');
      await sleep(1500);
      await click('Pause');
      await sleep(300);
      const measured = await evaluate(`(() => {
        const doc = document.documentElement;
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]') && !el.closest('dialog:not([open])') && !el.closest('details:not([open]) > :not(summary)'); };
        const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || el.type || el.tagName).trim().slice(0, 40);
        const small = [...document.querySelectorAll('.darwin button, .darwin select, .darwin input:not([type=checkbox]):not([type=file]), .darwin summary, .darwin a[href]')]
          .filter(visible)
          .filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
          .map((el) => { const r = el.getBoundingClientRect(); return label(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); });
        const panels = [...document.querySelectorAll('.darwin__main > .darwin__panel')].filter((p) => p.getBoundingClientRect().height > 0).map((p) => ({ name: p.getAttribute('aria-label') || p.querySelector('h2')?.textContent, top: Math.round(p.getBoundingClientRect().top), left: Math.round(p.getBoundingClientRect().left) }));
        const wide = [...document.querySelectorAll('.darwin *')].filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1 && !el.closest('.arena__frame, .darwin__table, pre, .editor__box, .manual')).slice(0, 5).map((el) => el.className || el.tagName);
        const headRects = [...document.querySelectorAll('.darwin__header h1, .darwin__header p, .darwin__header button')].filter(visible).map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
        let headerRows = 0;
        let rowEnd = -Infinity;
        for (const r of headRects) { if (r.top >= rowEnd - 1) { headerRows += 1; rowEnd = r.bottom; } else rowEnd = Math.max(rowEnd, r.bottom); }
        const arenaTop = document.querySelector('.arena')?.getBoundingClientRect().top;
        const playBottom = [...document.querySelectorAll('.darwin button')].find((b) => b.textContent.trim() === 'Play' || b.textContent.trim() === 'Pause')?.getBoundingClientRect().bottom;
        return {
          headerRows,
          arenaTop: arenaTop === undefined ? null : Math.round(arenaTop + (document.querySelector('.darwin')?.scrollTop ?? 0)),
          playBottom: playBottom === undefined ? null : Math.round(playBottom + (document.querySelector('.darwin')?.scrollTop ?? 0)),
          overflowX: doc.scrollWidth - doc.clientWidth,
          wide,
          small: small.slice(0, 12),
          smallCount: small.length,
          first: panels.sort((a, b) => a.top - b.top || a.left - b.left)[0]?.name,
          sideBySide: panels.length === 2 && panels[0].top === panels[1].top,
          canvas: document.querySelector('.arena__canvas')?.style.width,
          themeShown: doc.dataset.theme,
          tile: getComputedStyle(doc).getPropertyValue('--color-canvas').trim(),
        };
      })()`);
      await screenshot(`docs/darwin-layout-${width}-${theme}.png`);
      rows.push({ theme, width, home, ...measured });
    }
  }
  // The theme toggle works on this screen.
  const before = await evaluate(`document.documentElement.dataset.theme`);
  await evaluate(`(() => { const b = document.querySelector('.darwin__toggles .theme-toggle'); b?.click(); return !!b; })()`);
  await sleep(800);
  const after = await evaluate(`document.documentElement.dataset.theme`);
  return { rows, toggle: { before, after }, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);

