// Browser check of the game-first Darwin screen (spec darwin-playable, slice B, task 7.2). From a fresh device at
// 360, 768 and 1400 px in both themes it checks the first screen (a mission, an arena with creatures, one big Play
// button, no editor, the tour), plays mission 1 through the tour to its stars, opens the missions, leaves a mission,
// and reloads to see the player is back where they left off. It reports sideways scrolling and controls under 44 px
// on the whole screen, and saves docs/darwin-game-<width>-<theme>.png (the first screen) and
// docs/darwin-result-<width>-<theme>.png (the result sheet).
//
//   npm run build && node scripts/darwin-game.mjs
import { sleep, withPage } from './cdp.mjs';

const WIDTHS = [
  [360, 780, true],
  [768, 1000, false],
  [1400, 1000, false],
];
const THEMES = ['spooky-dark', 'bath-light'];

const report = await withPage({ appPort: 4185, debugPort: 9339 }, async ({ evaluate, waitFor, click, setViewport, screenshot, navigate, problems }) => {
  const rows = [];
  const measure = () =>
    evaluate(`(() => {
      const doc = document.documentElement;
      const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]') && !el.closest('dialog:not([open])') && !el.closest('details:not([open]) > :not(summary)') && getComputedStyle(el).display !== 'none'; };
      const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40);
      const small = [...document.querySelectorAll('.darwin button, .darwin select, .darwin input:not([type=checkbox]):not([type=range]):not([type=file]), .darwin summary')].filter(visible)
        .filter((el) => { const r = el.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; })
        .map((el) => { const r = el.getBoundingClientRect(); return label(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); });
      const wide = [...document.querySelectorAll('.darwin *')].filter((el) => visible(el) && el.getBoundingClientRect().right > doc.clientWidth + 1 && !el.closest('.arena__frame, .darwin__table, pre, .editor__box, .codeview__lines')).slice(0, 5).map((el) => el.className || el.tagName);
      return { overflowX: doc.scrollWidth - doc.clientWidth, wide, small: small.slice(0, 8), smallCount: small.length };
    })()`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent?.trim() ?? null`);
  // Does the tour bubble cover the control it points at? (design 3: it must not.)
  const covers = (target) =>
    evaluate(`(() => { const a = document.querySelector('.darwin-tour')?.getBoundingClientRect(); const b = document.querySelector(${JSON.stringify(target)})?.getBoundingClientRect(); if (!a || !b || b.width === 0) return null; return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); })()`);
  const shown = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none'; })()`);

  for (const theme of THEMES) {
    for (const [width, height, mobile] of WIDTHS) {
      await setViewport(width, height, mobile);
      await navigate('/');
      await evaluate(`(() => { localStorage.clear(); localStorage.setItem('bumbergeist.theme', ${JSON.stringify(theme)}); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.darwin__play')`);
      await sleep(600);
      const first = {
        mission: await text('#mission-chip'),
        play: await text('.darwin__play'),
        playEnabled: await evaluate(`!document.querySelector('.darwin__play').disabled`),
        arenaDrawn: await evaluate(`(() => { const c = document.querySelector('.arena__canvas'); if (!c) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i + 3] > 0) lit += 1; return lit > 0; })()`),
        status: await text('.hud-top__row'),
        editorShown: await shown('.editor__text'),
        manualShown: await shown('.manual'),
        coach: await text('.darwin-tour__text'),
        dataCoach: await evaluate(`document.querySelector('.darwin').dataset.coach ?? null`),
        playAboveFold: await evaluate(`document.querySelector('.darwin__play').getBoundingClientRect().bottom <= innerHeight`),
        ...(await measure()),
      };
      first.bubbleCoversPlay = await covers('.darwin__play');
      await screenshot(`docs/darwin-game-${width}-${theme}.png`);

      // The tour: Play, then Build, then an edit, then Play again. The main button is pressed directly: other buttons
      // (in the closed Missions sheet) are also called "Play".
      const pressMain = () => evaluate(`(() => { const b = document.querySelector('.darwin__play'); const label = b.textContent.trim(); b.click(); return label; })()`);
      await evaluate(`(() => { const s = document.querySelector('.controlbar__speed select'); s.value = '1000'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      await pressMain();
      await sleep(300);
      const afterPlay = await evaluate(`document.querySelector('.darwin').dataset.coach ?? null`);
      await pressMain();
      const bubbleAtBuildStep = await covers('.darwin__nav-build');
      await click('Build');
      await sleep(300);
      const afterBuild = await evaluate(`document.querySelector('.darwin').dataset.coach ?? null`);
      const bubbleAtEditStep = await covers('.brain');
      const buildAlone = mobile ? !(await shown('.darwin__panel--play')) : await shown('.darwin__panel--play');
      await evaluate(`document.querySelector('.block--look .stepper__button[aria-label$="more"]').click()`);
      await sleep(300);
      const afterEdit = await evaluate(`document.querySelector('.darwin').dataset.coach ?? null`);
      const noteAfterEdit = await text('#darwin-play-note');
      const pressedAfterEdit = await pressMain();
      await sleep(300);
      const tourDone = { coach: await shown('.darwin-tour'), saved: await evaluate(`JSON.parse(localStorage.getItem('bumbergeist.darwin.progress') ?? '{}').coachDone === true`) };
      await evaluate(`(() => { const s = document.querySelector('.controlbar__speed select'); s.value = 'Infinity'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      const ended = await waitFor(`[...document.querySelectorAll('h2, h1')].some((x) => x.textContent.trim() === 'Game over' && x.offsetParent !== null)`, 20000);
      await sleep(300);
      const result = {
        ended,
        stars: await evaluate(`document.querySelector('.mission-result .stars')?.getAttribute('aria-label') ?? null`),
        sentence: await evaluate(`[...document.querySelectorAll('.mission-result > p')].map((p) => p.textContent).join(' | ')`),
        best: await shown('.mission-result__best'),
        buttons: await evaluate(`[...document.querySelectorAll('dialog[open] .confirm-sheet__buttons button')].map((b) => b.textContent.trim())`),
        saved: await evaluate(`JSON.parse(localStorage.getItem('bumbergeist.darwin.progress') ?? '{}').stars ?? null`),
        playLabel: await text('.darwin__play'),
      };
      await screenshot(`docs/darwin-result-${width}-${theme}.png`);
      // Next mission from the result sheet.
      await click('Next: Grow');
      await sleep(400);
      const nextMission = await text('#mission-chip');
      const tryTiles = await evaluate(`[...document.querySelectorAll('.shelf__tile--try strong')].map((x) => x.textContent)`);

      // The missions sheet, and leaving a mission.
      await click('Missions');
      await sleep(300);
      const missions = {
        count: await evaluate(`document.querySelectorAll('dialog[open] .missions__item').length`),
        starsLine: await text('dialog[open] .missions .darwin__status'),
        ...(await measure()),
      };
      await evaluate(`document.querySelector('dialog[open] button[aria-label="Play mission 7: Beat the Replicator"]').click()`);
      await sleep(400);
      const seventh = await text('#mission-chip');
      await click('Leave the mission');
      await sleep(300);
      const free = await text('#mission-chip');

      // Back to the same mission after a reload.
      await click('Missions');
      await sleep(200);
      await evaluate(`document.querySelector('dialog[open] button[aria-label="Play mission 4: Hard shell"]').click()`);
      await sleep(300);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.darwin__play')`);
      await sleep(400);
      const reopened = { mission: await text('#mission-chip'), coach: await shown('.darwin-tour'), creature: await evaluate(`document.querySelector('.workshop__top select')?.selectedOptions[0]?.textContent ?? null`) };

      rows.push({ theme, width, first, tour: { bubbleAtBuildStep, bubbleAtEditStep, afterPlay, afterBuild, buildAlone, afterEdit, noteAfterEdit, pressedAfterEdit, ...tourDone }, result, nextMission, tryTiles, missions, seventh, free, reopened });
    }
  }
  return { rows, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
