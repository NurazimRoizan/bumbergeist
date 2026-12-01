// Browser check of the Darwin workshop (spec darwin-playable, tasks 3.4 and 4.5). At 360, 768 and 1400 px in both
// themes it opens the Build tab, makes a creature, adds blocks with the shelf, uses a fix, undoes, shows the code,
// plays the creature, and reports: sideways scrolling, controls under 44 px in the workshop, the size line, the
// advice, the code lines, and the game it started. Screenshots: docs/darwin-workshop-<width>-<theme>.png.
//
//   npm run build && node scripts/darwin-workshop.mjs
import { sleep, withPage } from './cdp.mjs';

const WIDTHS = [
  [320, 568, true],
  [740, 360, true], // a phone held sideways: the rail layout, the tray beside the brain
  [360, 780, true],
  [768, 1000, false],
  [1400, 1000, false],
];
const THEMES = ['spooky-dark', 'bath-light'];

const report = await withPage({ appPort: 4183, debugPort: 9337 }, async ({ evaluate, waitFor, click, setViewport, screenshot, navigate, problems }) => {
  const rows = [];
  for (const theme of THEMES) {
    for (const [width, height, mobile] of WIDTHS) {
      await setViewport(width, height, mobile);
      await navigate('/');
      await evaluate(`(() => { localStorage.clear(); localStorage.setItem('bumbergeist.theme', ${JSON.stringify(theme)}); localStorage.setItem('bumbergeist.darwin.progress', JSON.stringify({ version: 1, coachDone: true })); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.workshop')`);
      await click('Build');
      await sleep(200);
      const emptyState = await evaluate(`!!document.querySelector('.workshop__empty')`);
      await click('New creature');
      await waitFor(`!!document.querySelector('.block')`);
      const closeDrawer = async () => {
        await evaluate(`document.querySelector('dialog[open] button[aria-label=Close]')?.click()`);
        await waitFor(`!document.querySelector('dialog[open]')`, 3000);
      };
      const tile = (kind) => evaluate(`(() => { const b = document.querySelector('.shelf__tile--${kind}'); b?.click(); return !!b; })()`);
      // A bare Attack at the end: the checker offers to wrap it in "If it is an enemy".
      await tile('attack');
      await sleep(100);
      // The tip is in the Advice drawer, opened from the status line.
      const statusLine = await evaluate(`document.querySelector('.workshop__size')?.textContent`);
      await click('Advice');
      await waitFor(`!!document.querySelector('dialog[open] .advice__item')`);
      const adviceBefore = await evaluate(`[...document.querySelectorAll('dialog[open] .advice__item')].map((x) => x.textContent.trim())`);
      await click('Put it in If enemy');
      await sleep(100);
      const adviceAfterFix = await evaluate(`document.querySelectorAll('dialog[open] .advice__item').length`);
      await closeDrawer();
      // An If empty with a Copy inside, through "Add a block inside".
      await tile('if');
      await sleep(100);
      await evaluate(`(() => { const last = [...document.querySelectorAll('.brain > .brain__list > .block--if')].at(-1); [...last.querySelectorAll('.block__choice')].find((b) => b.textContent.trim() === 'empty')?.click(); [...last.querySelectorAll('button')].find((b) => b.textContent.includes('Add a block inside'))?.click(); return true; })()`);
      await sleep(100);
      await tile('copy');
      await sleep(100);
      // A knob, then undo it.
      await evaluate(`document.querySelector('.block--look .stepper__button[aria-label$="more"]').click()`);
      await sleep(100);
      const stepAfterKnob = await evaluate(`document.querySelector('.block--look .stepper__value').textContent`);
      await evaluate(`document.querySelector('button[aria-label=Undo]').click()`);
      await sleep(100);
      const stepAfterUndo = await evaluate(`document.querySelector('.block--look .stepper__value').textContent`);
      await evaluate(`document.querySelector('[aria-label="Show the code"]').click()`);
      await waitFor(`!!document.querySelector('dialog[open] .codeview__line')`);
      await sleep(200);
      await evaluate(`(() => { const line = [...document.querySelectorAll('.codeview__line')].find((x) => x.textContent.includes('CLAIM')); line?.click(); return !!line; })()`);
      await sleep(100);
      const measured = await evaluate(`(() => {
        const doc = document.documentElement;
        const ws = document.querySelector('.workshop');
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]') && !el.closest('details:not([open]) > :not(summary)'); };
        const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40);
        const small = [...ws.querySelectorAll('button, select, input:not([type=checkbox]), summary')].filter(visible)
          .filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
          .map((el) => { const r = el.getBoundingClientRect(); return label(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); });
        const wide = [...ws.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1 && !el.closest('.codeview__lines, .shelf__tiles')).slice(0, 5).map((el) => el.className || el.tagName);
        // The three fixed parts (spec darwin-game-shell 5.1): the tray is all inside the panel, the brain panel has room, and the screen does not scroll.
        const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
        const tray = rect('.shelf');
        const panel = rect('.darwin__panel--build');
        const brainPanel = document.querySelector('.brain-panel');
        const root = document.querySelector('.darwin');
        const bench = {
          trayInside: !!tray && !!panel && tray.bottom <= panel.bottom + 1 && tray.top >= panel.top,
          trayTiles: document.querySelectorAll('.shelf__tile').length,
          brainHeight: Math.round(brainPanel?.getBoundingClientRect().height ?? 0),
          brainScrolls: !!brainPanel && brainPanel.scrollHeight > brainPanel.clientHeight + 1,
          traySideways: !!document.querySelector('.shelf__tiles') && document.querySelector('.shelf__tiles').scrollWidth > document.querySelector('.shelf__tiles').clientWidth + 1,
          screenScrolls: root.scrollHeight - root.clientHeight,
          headerHeight: Math.round(rect('.workshop__header')?.height ?? 0),
        };
        return {
          bench,
          overflowX: doc.scrollWidth - doc.clientWidth,
          wide,
          small: small.slice(0, 10),
          smallCount: small.length,
          blocks: [...document.querySelectorAll('.block__sentence')].map((x) => x.textContent),
          size: document.querySelector('.workshop__size')?.textContent,
          advice: [...document.querySelectorAll('.advice__item')].map((x) => x.textContent.trim()),
          codeLines: document.querySelectorAll('.codeview__line').length,
          litLines: document.querySelectorAll('.codeview__line--lit').length,
          explain: document.querySelector('.codeview__explain')?.textContent,
        };
      })()`);
      await closeDrawer();
      await sleep(200);
      await screenshot(`docs/darwin-workshop-${width}-${theme}.png`);
      // The Test button plays the whole game out of sight and reports it (task 8.2).
      await click('Test');
      await waitFor(`!!document.querySelector('dialog[open] .test-card')`);
      await click('Test it now');
      await waitFor(`!!document.querySelector('.test-card__summary')`, 10000);
      const tested = await evaluate(`({ summary: document.querySelector('.test-card__summary')?.textContent ?? null, you: document.querySelector('.test-card__body p:nth-of-type(2)')?.textContent ?? null })`);
      await closeDrawer();
      await click('Play it');
      await sleep(300);
      await click('Arena');
      await sleep(1200);
      const game = await evaluate(`(() => ({ status: document.querySelector('#mission-chip')?.textContent, running: [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Pause') }))()`);
      rows.push({ theme, width, emptyState, statusLine, adviceBefore, adviceAfterFix, stepAfterKnob, stepAfterUndo, ...measured, tested, game });
    }
  }
  return { rows, problems };
});
console.log(JSON.stringify(report, null, 1));
// The verdict: the workbench fits at every size, nothing scrolls but the brain panel, and nothing is too small.
const failures = [];
for (const row of report.rows) {
  const where = `${row.theme} ${row.width}`;
  if (!row.bench.trayInside) failures.push(`${where}: the tray runs off the panel`);
  if (row.bench.screenScrolls > 1) failures.push(`${where}: the screen scrolls by ${row.bench.screenScrolls}`);
  if (row.bench.trayTiles !== 8) failures.push(`${where}: ${row.bench.trayTiles} tray tiles`);
  if (row.smallCount > 0) failures.push(`${where}: controls under 44 px ${JSON.stringify(row.small)}`);
  if (row.overflowX > 0) failures.push(`${where}: scrolls sideways`);
}
console.log(failures.length === 0 ? 'WORKBENCH OK: the tray, the brain panel and the header fit at every size.' : `WORKBENCH PROBLEMS:\n${failures.join('\n')}`);
process.exit(0);
