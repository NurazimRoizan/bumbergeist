// Layout check of the Darwin 1961 screen (specs darwin-1961 task 8.1 and darwin-game-shell task 1.5). At each size, in
// both themes, it starts a game and reports:
//   - whether the screen scrolls (scrollHeight against clientHeight of `.darwin` and of the document), which it must not
//     when the shell fits, and may inside `.darwin` in fallback mode (but never sideways, and never the document);
//   - the top bar's height and number of rows, the tab bar or rail, controls smaller than 44 px (56 px for tabs);
//   - the arena's box and how much of it the canvas fills, so a size where the arena gets too small shows up.
// It saves one screenshot per size and theme as docs/darwin-layout-<width>x<height>-<theme>.png and the home screen and
// the settings modal at the portrait sizes.
//
//   npm run build && node scripts/darwin-layout.mjs
import { sleep, withPage } from './cdp.mjs';

// [width, height, mobile, kind]: "shell" must not scroll; "rail" is a phone held sideways; "fallback" is the scrolling column.
const SIZES = [
  [320, 568, true, 'shell'],
  [360, 780, true, 'shell'],
  [768, 1000, false, 'shell'],
  [1000, 800, false, 'shell'],
  [1400, 1000, false, 'shell'],
  [740, 360, true, 'rail'],
  [930, 430, true, 'rail'],
  [300, 568, true, 'fallback'],
  [568, 300, true, 'fallback'],
  // 400% zoom on a 1,280 x 1,000 window: 320 x 250 CSS pixels at four device pixels each.
  [320, 250, false, 'fallback', 4],
];
const THEMES = ['spooky-dark', 'bath-light'];
const PORTRAIT_SHOTS = new Set([320, 360, 768, 1400]);

const report = await withPage({}, async ({ send, evaluate, waitFor, click, screenshot, navigate, problems }) => {
  const rows = [];
  for (const theme of THEMES) {
    for (const [width, height, mobile, kind, scale = 1] of SIZES) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
      await navigate('/');
      await evaluate(`(() => { localStorage.setItem('bumbergeist.theme', ${JSON.stringify(theme)}); localStorage.setItem('bumbergeist.darwin.seenIntro', '1'); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await sleep(600);
      const tag = `${width}x${height}${scale === 1 ? '' : `-zoom${scale * 100}`}-${theme}`;
      let home = null;
      if (kind === 'shell' && PORTRAIT_SHOTS.has(width)) {
        home = await evaluate(`(() => { const b = document.querySelector('.home__darwin').getBoundingClientRect(); const d = document.documentElement; return { button: Math.round(b.width) + 'x' + Math.round(b.height), scrolls: d.scrollHeight > d.clientHeight + 1, overflowX: d.scrollWidth - d.clientWidth }; })()`);
        await screenshot(`docs/darwin-home-${width}-${theme}.png`);
        // The settings modal (ui-polish-spacing 1.4): open it from the gear, save it, close it.
        await evaluate(`document.querySelector('.home__settings').click()`);
        await waitFor(`!!document.querySelector('dialog.bottom-sheet[open] .settings')`);
        await sleep(400);
        await screenshot(`docs/settings-${width}-${theme}.png`);
        await evaluate(`document.querySelector('dialog.bottom-sheet[open] button[aria-label=Close]')?.click()`);
        await waitFor(`!document.querySelector('dialog.bottom-sheet[open]')`);
      }
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.darwin')`);
      await sleep(400);
      // Skip the tour so it does not sit over the arena, then play a little.
      await click('Skip the tour');
      await evaluate(`document.querySelector('.darwin__play').click()`);
      await sleep(1200);
      await evaluate(`document.querySelector('.darwin__play').click()`);
      await sleep(300);
      const measured = await evaluate(`(() => {
        const doc = document.documentElement;
        const root = document.querySelector('.darwin');
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]') && !el.closest('dialog:not([open])') && !el.closest('details:not([open]) > :not(summary)'); };
        const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || el.type || el.tagName).trim().slice(0, 40);
        const small = [...document.querySelectorAll('.darwin button, .darwin select, .darwin input:not([type=checkbox]):not([type=file]), .darwin summary, .darwin a[href]')]
          .filter(visible)
          .filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
          .map((el) => { const r = el.getBoundingClientRect(); return label(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); });
        const rect = (el) => { const r = el?.getBoundingClientRect(); return r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null; };
        const topRects = [...document.querySelectorAll('.darwin__header h1, .darwin__header button, .darwin__actions button')].filter(visible).map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
        let topRows = 0;
        let rowEnd = -Infinity;
        for (const r of topRects) { if (r.top >= rowEnd - 1) { topRows += 1; rowEnd = r.bottom; } else rowEnd = Math.max(rowEnd, r.bottom); }
        const frame = document.querySelector('.arena__frame');
        const arenaPanel = document.querySelector('.darwin__panel--play');
        const nav = rect(document.querySelector('.darwin__nav'));
        const wide = [...document.querySelectorAll('.darwin *')].filter((el) => visible(el) && el.getBoundingClientRect().right > doc.clientWidth + 1 && !el.closest('.arena__frame, .darwin__table, pre, .editor__box, .manual')).slice(0, 5).map((el) => el.className || el.tagName);
        return {
          shellMode: root.dataset.shell ?? 'fixed',
          screenScrolls: { darwin: root.scrollHeight - root.clientHeight, document: doc.scrollHeight - doc.clientHeight },
          overflowX: doc.scrollWidth - doc.clientWidth,
          wide,
          topBar: { rows: topRows, bottom: Math.max(...topRects.map((r) => Math.round(r.bottom))) },
          nav,
          arenaBox: rect(frame),
          arenaPanel: rect(arenaPanel),
          canvas: document.querySelector('.arena__canvas')?.style.width + ' x ' + document.querySelector('.arena__canvas')?.style.height,
          playBottom: Math.round(document.querySelector('.darwin__play').getBoundingClientRect().bottom),
          small: small.slice(0, 10),
          smallCount: small.length,
          themeShown: doc.dataset.theme,
        };
      })()`);
      await screenshot(`docs/darwin-layout-${tag}.png`);
      rows.push({ theme, size: `${width}x${height}${scale === 1 ? '' : ` at ${scale * 100}%`}`, kind, home, ...measured });
    }
  }
  // The theme toggle works on this screen.
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(300);
  const before = await evaluate(`document.documentElement.dataset.theme`);
  await evaluate(`(() => { const b = document.querySelector('.darwin__toggles .theme-toggle'); b?.click(); return !!b; })()`);
  await sleep(800);
  const after = await evaluate(`document.documentElement.dataset.theme`);
  return { rows, toggle: { before, after }, problems };
});

// The verdict: the screen must not scroll where the shell fits, and the document must never scroll or overflow sideways.
const failures = [];
for (const row of report.rows) {
  const scrolls = row.screenScrolls.darwin > 1 || row.screenScrolls.document > 1;
  if (row.kind !== 'fallback' && scrolls) failures.push(`${row.theme} ${row.size}: the screen scrolls ${JSON.stringify(row.screenScrolls)}`);
  if (row.kind === 'fallback' && (row.screenScrolls.document > 1 || row.shellMode !== 'scroll')) failures.push(`${row.theme} ${row.size}: fallback is not in effect or the document scrolls`);
  if (row.kind !== 'fallback' && row.shellMode !== 'fixed') failures.push(`${row.theme} ${row.size}: fell back to scrolling`);
  if (row.overflowX > 0) failures.push(`${row.theme} ${row.size}: scrolls sideways by ${row.overflowX}`);
  if (row.smallCount > 0) failures.push(`${row.theme} ${row.size}: controls under 44 px ${JSON.stringify(row.small)}`);
}
console.log(JSON.stringify(report, null, 1));
console.log(failures.length === 0 ? 'LAYOUT OK: the screen does not scroll where the shell fits.' : `LAYOUT PROBLEMS:\n${failures.join('\n')}`);
process.exit(0);
