// Browser check of the Darwin workshop (spec darwin-playable, tasks 3.4 and 4.5). At 360, 768 and 1400 px in both
// themes it opens the Build tab, makes a creature, adds blocks with the shelf, uses a fix, undoes, shows the code,
// plays the creature, and reports: sideways scrolling, controls under 44 px in the workshop, the size line, the
// advice, the code lines, and the game it started. Screenshots: docs/darwin-workshop-<width>-<theme>.png.
//
//   npm run build && node scripts/darwin-workshop.mjs
import { sleep, withPage } from './cdp.mjs';

const WIDTHS = [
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
      await evaluate(`(() => { localStorage.clear(); localStorage.setItem('chompchomp.theme', ${JSON.stringify(theme)}); localStorage.setItem('chompchomp.darwin.progress', JSON.stringify({ version: 1, coachDone: true })); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.workshop')`);
      await click('Build');
      await sleep(200);
      const emptyState = await evaluate(`!!document.querySelector('.workshop__empty')`);
      await click('New creature');
      await waitFor(`!!document.querySelector('.block')`);
      const tile = (kind) => evaluate(`(() => { const b = document.querySelector('.shelf__tile--${kind}'); b?.click(); return !!b; })()`);
      // A bare Attack at the end: the checker offers to wrap it in "If it is an enemy".
      await tile('attack');
      await sleep(100);
      const adviceBefore = await evaluate(`[...document.querySelectorAll('.advice__item')].map((x) => x.textContent.trim())`);
      await click('Put it in If enemy');
      await sleep(100);
      const adviceAfterFix = await evaluate(`document.querySelectorAll('.advice__item').length`);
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
      await click('Show the code');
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
        const wide = [...ws.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1 && !el.closest('.codeview__lines')).slice(0, 5).map((el) => el.className || el.tagName);
        return {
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
      await evaluate(`document.querySelector('.brain').scrollIntoView({ block: 'start' })`);
      await sleep(200);
      await screenshot(`docs/darwin-workshop-${width}-${theme}.png`);
      // The Test button plays the whole game out of sight and reports it (task 8.2).
      await click('Test it now');
      await waitFor(`!!document.querySelector('.test-card__summary')`, 10000);
      const tested = await evaluate(`({ summary: document.querySelector('.test-card__summary')?.textContent ?? null, you: document.querySelector('.test-card__body p:nth-of-type(2)')?.textContent ?? null })`);
      await click('Play it');
      await sleep(300);
      await click('Arena');
      await sleep(1200);
      const game = await evaluate(`(() => ({ status: document.querySelector('.darwin__status')?.textContent, running: [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Pause') }))()`);
      rows.push({ theme, width, emptyState, adviceBefore, adviceAfterFix, stepAfterKnob, stepAfterUndo, ...measured, tested, game });
    }
  }
  return { rows, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
