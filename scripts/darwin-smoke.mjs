// Smoke test of the Darwin 1961 screen in a real browser (darwin-1961 task 3.3): serves the built app, opens it
// from its home button in headless Chrome or Edge, starts a game, plays it, steps it, tries a broken program, and prints what
// the screen showed plus any console errors. Uses the DevTools protocol over Node's built-in WebSocket.
//
//   npm run build && node scripts/darwin-smoke.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const APP_PORT = 4179;
const DEBUG_PORT = 9333;
const browserPath = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((path) => existsSync(path));
if (!browserPath) throw new Error('Chrome or Edge is needed');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(APP_PORT), '--strictPort'], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'darwin-smoke-'));
const browser = spawn(browserPath, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, '--window-size=1400,1000', 'about:blank'], {
  stdio: 'ignore',
});
const stop = () => {
  browser.kill();
  server.kill();
};

try {
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(`http://localhost:${APP_PORT}/`)).ok) break;
    } catch {}
    await sleep(200);
  }
  let targets = [];
  for (let i = 0; i < 50 && targets.length === 0; i += 1) {
    await sleep(200);
    try {
      targets = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json()).filter((t) => t.type === 'page');
    } catch {}
  }
  const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve));
  let id = 0;
  const pending = new Map();
  const problems = [];
  ws.addEventListener('message', (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    } else if (data.method === 'Runtime.exceptionThrown') {
      problems.push(`exception: ${data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text}`);
    } else if (data.method === 'Runtime.consoleAPICalled' && (data.params.type === 'error' || data.params.type === 'warning')) {
      problems.push(`console.${data.params.type}: ${data.params.args.map((a) => a.value ?? a.description).join(' ')}`);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (reply.result?.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails));
    return reply.result?.result?.value;
  };
  const waitFor = async (expression, ms = 15000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      if (await evaluate(expression)) return true;
      await sleep(100);
    }
    return false;
  };
  const click = (text) =>
    evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (!b || b.disabled) return false; b.click(); return true; })()`);
  const setSpeed = (value) =>
    evaluate(`(() => { const s = [...document.querySelectorAll('.darwin select')].find((x) => [...x.options].some((o) => o.value === 'Infinity')); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
  const read = () =>
    evaluate(`(() => ({
      status: [...document.querySelectorAll('.darwin__status')].map((x) => x.textContent).join(' | '),
      play: document.querySelector('.darwin__play')?.textContent,
      arena: (document.querySelector('.darwin__arena')?.textContent ?? '').split('\\n').slice(0, 3).join('\\n'),
      events: [...document.querySelectorAll('.darwin__log .darwin__event')].map((x) => x.textContent).slice(0, 3),
      problems: [...document.querySelectorAll('.darwin__errors li')].map((x) => x.textContent),
    }))()`);

  // The draw-time budget (spec darwin-game-shell 3.5, 7.4): a mean frame under one 60 Hz frame, and no frame over 100 ms.
  const DRAW_BUDGET = { meanMs: 16, maxMs: 100 };
  // The arena zoomed in about 4 times with the magnifier on and the pointer over it, playing: what a busy moment costs.
  const zoomedDrawTimes = async () => {
    // A game that already ended draws nothing: start it again at a speed that keeps it going for the three seconds.
    await click('Restart');
    await setSpeed('3000');
    await click('Play');
    await sleep(300);
    await evaluate(`(() => { const f = document.querySelector('.arena__frame'); f.focus(); for (const key of ['+', '+', '+', 'm']) f.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); return true; })()`);
    await sleep(200);
    await evaluate(`(() => { const st = window.darwinArenaStats; st.frames = 0; st.totalMs = 0; st.maxMs = 0; const c = document.querySelector('.arena__canvas'); const r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); return true; })()`);
    await sleep(3000);
    const times = await evaluate(`(() => { const st = window.darwinArenaStats; return { frames: st.frames, meanMs: +(st.totalMs / Math.max(1, st.frames)).toFixed(2), maxMs: +st.maxMs.toFixed(2), magnifier: !document.querySelector('.arena__magnifier').hidden, map: !!document.querySelector('.arena__map') }; })()`);
    await evaluate(`(() => { const f = document.querySelector('.arena__frame'); f.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true })); f.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true })); return true; })()`);
    return times;
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: `http://localhost:${APP_PORT}/?darwin-debug` });
  const report = {};
  // Open the mode from its home button (task 9.1).
  report.homeButton = await waitFor(`!!document.querySelector('.home__darwin')`);
  report.homeButtonText = await evaluate(`[...document.querySelectorAll('.home__darwin .home__daily-text span')].map((x) => x.textContent)`);
  await evaluate(`document.querySelector('.home__darwin').click()`);
  report.opened = await waitFor(`!!document.querySelector('.darwin')`);
  // A first visit (darwin-playable): mission 1 with a starter creature, and the tour instead of the old intro card.
  report.firstMission = await evaluate(`document.querySelector('#mission-chip')?.textContent ?? null`);
  report.coach = await evaluate(`!!document.querySelector('.darwin-tour')`);
  await click('Skip the tour');
  await sleep(150);
  report.coachGone = await evaluate(`!document.querySelector('.darwin-tour') && JSON.parse(localStorage.getItem('bumbergeist.darwin.progress') ?? '{}').coachDone === true`);
  // The rest of this check plays free games, as before.
  // The mission chip opens the mission drawer, which has the way out.
  await evaluate(`document.querySelector('#mission-chip').click()`);
  await waitFor(`!!document.querySelector('dialog[open]')`, 3000);
  report.missionDrawer = await evaluate(`({ title: document.querySelector('dialog[open] .bottom-sheet__title')?.textContent, hint: /Hint:/.test(document.querySelector('dialog[open]')?.textContent ?? '') })`);
  report.leftMission = await click('Leave the mission');
  await sleep(150);
  report.slots = await evaluate(`[...document.querySelectorAll('.setup select')].slice(0, 2).map((s) => s.value)`);
  report.newGame = await click('New game');
  await sleep(300);
  report.afterNew = await read();
  // The drawers: each opens from its button, only one is open at a time, Escape closes it.
  const escape = async () => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  };
  report.drawers = [];
  for (const [selector, title] of [
    ['[aria-label="Score details"]', 'Score'],
    ['[aria-label="Log"]', 'Event log'],
    ['[aria-label="Graph"]', 'Graph'],
    ['[aria-label="More"]', 'More controls'],
    ['#mission-chip', 'Free game'],
  ]) {
    await evaluate(`document.querySelector(${JSON.stringify('.darwin ' + selector)}).click()`);
    await waitFor(`!!document.querySelector('dialog[open]')`, 3000);
    await sleep(350);
    const opened = await evaluate(`({ open: document.querySelectorAll('dialog[open]').length, title: document.querySelector('dialog[open] .bottom-sheet__title')?.textContent, scrollsPage: document.querySelector('.darwin').scrollHeight > document.querySelector('.darwin').clientHeight + 4 })`);
    await escape();
    const closed = await waitFor(`!document.querySelector('dialog[open]')`, 3000);
    report.drawers.push({ title, ...opened, closedByEscape: closed });
  }
  await setSpeed('1000');
  report.play = await click('Play');
  await sleep(3000);
  report.after3s = await read();
  await setSpeed('Infinity');
  report.finished = await waitFor(`document.querySelector('.darwin__play')?.textContent.trim() === 'Play again'`, 20000);
  report.end = await read();
  report.resultSheet = await evaluate(`[...document.querySelectorAll('h2, h1')].some((x) => x.textContent.trim() === 'Game over' && x.offsetParent !== null)`);
  report.resultLine = await evaluate(`document.querySelector('.darwin__result-line')?.textContent`);
  report.sources = await evaluate(`document.querySelectorAll('.darwin__result details').length`);
  report.graphLines = await evaluate(`[...document.querySelectorAll('.darwin__graph polyline')].map((p) => p.getAttribute('points').split(' ').length)`);
  report.logLines = await evaluate(`document.querySelectorAll('.darwin__log .darwin__event').length`);
  report.logFirst = await evaluate(`document.querySelector('.darwin__log .darwin__event')?.textContent`);
  // The event rows (spec darwin-game-shell 6.6): an icon, the instruction number grouped (and plain in data-t), swatches before side names, 44 px tall.
  await evaluate(`(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelector('.darwin [aria-label="Log"]').click(); return true; })()`);
  await sleep(500);
  report.logRows = await evaluate(`(() => { const rows = [...document.querySelectorAll('.darwin__log .darwin__event')].filter((r) => r.getBoundingClientRect().height > 0); const kill = rows.find((r) => r.querySelector('.darwin__event-swatch')); return { rows: rows.length, allHaveIcon: rows.every((r) => !!r.querySelector('svg')), tColumn: rows.every((r) => r.querySelector('.darwin__event-t')?.textContent.replace(/,/g, '') === r.dataset.t), grouped: rows.some((r) => /\\d,\\d{3}/.test(r.querySelector('.darwin__event-t').textContent)), withSwatches: !!kill, minHeight: Math.min(...rows.map((r) => Math.round(r.getBoundingClientRect().height))) }; })()`);
  await evaluate(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
  await sleep(200);
  // Choose an older log line: the timeline jumps there and the cell is selected.
  report.logJump = await evaluate(`(() => { const items = [...document.querySelectorAll('.darwin__log .darwin__event')]; const item = items[Math.min(3, items.length - 1)]; const t = Number(item.dataset.t); item.click(); return t; })()`);
  await sleep(300);
  report.afterJump = await evaluate(`document.getElementById('darwin-timeline')?.value`);
  report.cursorAfterJump = await evaluate(`document.getElementById('arena-cursor')?.textContent`);
  // The timeline itself.
  await evaluate(`(() => { const r = document.getElementById('darwin-timeline'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(r, '1000'); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(300);
  report.afterScrub = await read();
  // Space plays and pauses (focus on the page, not on a button). Going back in time closed the result sheet.
  await setSpeed('10');
  await sleep(200);
  await evaluate(`(() => { document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); return true; })()`);
  await sleep(300);
  report.spacePlay = (await read()).play;
  await evaluate(`(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); return true; })()`);
  await sleep(200);
  report.spacePause = (await read()).play;  await sleep(200);
  report.steps = [await click('Step'), await click('To next umpire call'), await click('To next control change')];
  await sleep(300);
  report.stepped = await read();
  // The Build tab opens on blocks (darwin-playable); the text editor is behind "Code".
  report.workshopFirst = await evaluate(`!!document.querySelector('.workshop') && !document.querySelector('.editor__text')`);
  await evaluate(`document.querySelector('[aria-label="Show the code"]').click()`);
  await sleep(300);
  await click('Code editor');
  await sleep(200);
  await sleep(200);
  await evaluate(`(() => { const t = document.querySelector('.editor__text'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, 'NOP\\nMVO 1, 2'); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(400);
  report.brokenEditor = (await read()).problems;
  report.saveDisabledWhenBroken = await evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save and play as species 1')?.disabled`);
  report.gutterMarks = await evaluate(`[...document.querySelectorAll('.editor__line--error')].map((x) => x.textContent)`);
  await click('Save');
  await sleep(100);
  await evaluate(`(() => { const s = [...document.querySelectorAll('.setup select')].slice(0, 2).find((x) => [...x.options].some((o) => o.textContent === 'My program (yours)')); s.value = [...s.options].find((o) => o.textContent === 'My program (yours)').value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(100);
  await click('New game');
  await sleep(200);
  report.brokenGame = (await read()).problems;
  // Unsaved changes: switching program asks first; Keep editing keeps the text.
  await evaluate(`(() => { const t = document.querySelector('.editor__text'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, 'NOP\\nNOP'); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(200);
  await evaluate(`(() => { const s = document.querySelector('.editor select'); s.value = 'new'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(200);
  report.discardAsks = await evaluate(`[...document.querySelectorAll('h2')].some((x) => x.textContent.includes('Throw away your changes?') && x.offsetParent !== null)`);
  await click('Keep editing');
  await sleep(200);
  report.textKept = await evaluate(`document.querySelector('.editor__text').value`);
  // The Guide (the old Manual tab, now in the Menu), and its examples are blocked while there are unsaved changes.
  const closeSheets = () => evaluate(`(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return true; })()`);
  const openGuide = async () => {
    await click('Menu');
    await sleep(150);
    await click('Guide');
    await sleep(200);
  };
  await openGuide();
  report.manualSections = await evaluate(`document.querySelectorAll('dialog[open] .manual__section').length`);
  report.manualBlockedNote = await evaluate(`!!document.querySelector('dialog[open] .manual .darwin__hint')`);
  await closeSheets();
  await click('Build');
  await click('Save');
  await sleep(100);
  await openGuide();
  report.tryIt = await click('Put this in the editor');
  await sleep(200);
  report.afterTryIt = await evaluate(`({ mode: document.querySelector('.darwin__mode-button[aria-pressed=true]')?.textContent, guideClosed: !document.querySelector('dialog[open] .manual'), text: document.querySelector('.editor__text').value.split('\\n')[0] })`);  // Back with a game loaded asks first (D130); Keep playing stays on the screen.
  await evaluate("(() => { [...document.querySelectorAll('.setup select')].slice(0, 1).forEach((s) => { s.value = 'preset:replicator'; s.dispatchEvent(new Event('change', { bubbles: true })); }); return true; })()");
  await click('New game');
  await sleep(200);
  await evaluate('history.back()');
  report.backAsks = await waitFor(`[...document.querySelectorAll('h2, h1')].some((x) => x.textContent.includes('Go back home?'))`, 3000);
  await click('Keep playing');
  await sleep(300);
  report.stillOnDarwin = await evaluate(`!!document.querySelector('.darwin')`);
  // The canvas: it draws, the keyboard cursor works, and the draw time at 2,000 cells.
  report.canvas = await evaluate(`(() => { const c = document.querySelector('.arena__canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i + 3] > 0) lit += 1; return { width: c.width, height: c.height, litSamples: lit }; })()`);
  await evaluate(`(() => { const f = document.querySelector('.arena__frame'); f.focus(); for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) f.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); return true; })()`);
  await sleep(200);
  report.cursorText = await evaluate(`document.getElementById('arena-cursor')?.textContent`);
  report.inspector = await evaluate(`document.querySelector('.arena__inspector')?.textContent`);
  // Zoom, pan, the overview map and the magnifier (spec darwin-game-shell requirement 3).
  const frameKey = (key) => evaluate(`(() => { const f = document.querySelector('.arena__frame'); f.focus(); f.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true })); return true; })()`);
  const pixels = () => evaluate(`(() => { const c = document.querySelector('.arena__canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4 * 61) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000003; return h; })()`);
  const pointer = (target, type, x, y, kind = 'mouse', id = 1) =>
    evaluate(`(() => { const el = ${target}; const r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { bubbles: true, pointerId: ${id}, pointerType: ${JSON.stringify(kind)}, isPrimary: true, buttons: ${type === 'pointerup' ? 0 : 1}, clientX: r.left + ${x}, clientY: r.top + ${y} })); return true; })()`);
  const canvasEl = "document.querySelector('.arena__canvas')";
  const mapEl = "document.querySelector('.arena__map')";
  const state = () => evaluate(`({ map: !!document.querySelector('.arena__map'), magnifier: !document.querySelector('.arena__magnifier').hidden, canvasW: document.querySelector('.arena__canvas').style.width, frameW: Math.round(document.querySelector('.arena__frame').getBoundingClientRect().width) + 'px', cursor: document.getElementById('arena-cursor')?.textContent.slice(0, 12) })`);
  const frames = (n = 2) => sleep(n * 120);
  report.zoom = { start: await state() };
  await frameKey('+');
  await frameKey('+');
  await frames();
  report.zoom.zoomedIn = await state();
  const pixelsBefore = await pixels();
  await pointer(canvasEl, 'pointerdown', 300, 200);
  await pointer(canvasEl, 'pointermove', 200, 120);
  await pointer(canvasEl, 'pointermove', 120, 60);
  await pointer(canvasEl, 'pointerup', 120, 60);
  await frames();
  const afterDrag = await pixels();
  await evaluate(`document.querySelector('.arena__frame').dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 150 }))`);
  await frames();
  const afterWheel = await pixels();
  await pointer(mapEl, 'pointerdown', 10, 6);
  await frames();
  const afterMap = await pixels();
  report.zoom.panChangesPicture = { drag: pixelsBefore !== afterDrag, wheel: afterDrag !== afterWheel, map: afterWheel !== afterMap };
  // The magnifier: M turns it on (it follows a mouse), a finger held for a moment shows it, and lifting selects the cell.
  await frameKey('m');
  await pointer(canvasEl, 'pointermove', 200, 150);
  await frames();
  report.zoom.magnifierMouse = (await state()).magnifier;
  await frameKey('m');
  await pointer(canvasEl, 'pointermove', 210, 160);
  await frames();
  report.zoom.magnifierOff = !(await state()).magnifier;
  await pointer(canvasEl, 'pointerdown', 250, 180, 'touch', 7);
  await sleep(450);
  report.zoom.touchHold = (await state()).magnifier;
  const cursorBefore = await evaluate(`document.getElementById('arena-cursor')?.textContent`);
  await pointer(canvasEl, 'pointerup', 250, 180, 'touch', 7);
  await frames();
  report.zoom.touchLift = { hidden: !(await state()).magnifier, cursorMoved: (await evaluate(`document.getElementById('arena-cursor')?.textContent`)) !== cursorBefore };
  // The Zoom drawer: slider, "Whole arena", and the keys 0 and -.
  await evaluate(`document.querySelector('.darwin [aria-label="Zoom"]').click()`);
  await sleep(400);
  report.zoom.drawer = await evaluate(`(() => { const d = document.querySelector('dialog[open]'); return { title: d?.querySelector('.bottom-sheet__title')?.textContent, slider: d?.querySelector('input[type=range]')?.value, level: d?.querySelector('.zoompanel__level')?.textContent }; })()`);
  await evaluate(`(() => { const s = document.querySelector('dialog[open] input[type=range]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(s, '6'); s.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(150);
  report.zoom.drawerLevel = await evaluate(`document.querySelector('dialog[open] .zoompanel__level')?.textContent`);
  await click('Whole arena');
  await sleep(150);
  report.zoom.wholeArena = { map: (await state()).map, level: await evaluate(`document.querySelector('dialog[open] .zoompanel__level')?.textContent`) };
  await evaluate(`document.querySelectorAll('dialog[open]').forEach((d) => d.close())`);
  await sleep(150);
  await frameKey('+');
  await frameKey('0');
  await frames();
  report.zoom.keyZero = { map: (await state()).map };
  await evaluate(`(() => { const s = [...document.querySelectorAll('.setup select')].find((x) => [...x.options].some((o) => o.value === '2000')); s.value = '2000'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await click('New game');
  await sleep(300);
  await evaluate(`(() => { const st = window.darwinArenaStats; st.frames = 0; st.totalMs = 0; st.maxMs = 0; return true; })()`);
  await setSpeed('10000');
  await click('Play');
  await sleep(3000);
  report.canvas2000 = await evaluate(`(() => { const c = document.querySelector('.arena__canvas'); return { w: c.width, h: c.height, cssW: c.style.width }; })()`);
  report.draw2000 = await evaluate(`(() => { const st = window.darwinArenaStats; return { frames: st.frames, meanMs: +(st.totalMs / Math.max(1, st.frames)).toFixed(2), maxMs: +st.maxMs.toFixed(2) }; })()`);
  report.draw2000Zoomed = await zoomedDrawTimes();
  await click('Pause');
  // The original size, 10,000 cells.
  await evaluate(`(() => { const s = [...document.querySelectorAll('.setup select')].find((x) => [...x.options].some((o) => o.value === '10000')); s.value = '10000'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await click('New game');
  await sleep(300);
  await evaluate(`(() => { const st = window.darwinArenaStats; st.frames = 0; st.totalMs = 0; st.maxMs = 0; return true; })()`);
  await click('Play');
  await sleep(3000);
  report.draw10000 = await evaluate(`(() => { const st = window.darwinArenaStats; return { frames: st.frames, meanMs: +(st.totalMs / Math.max(1, st.frames)).toFixed(2), maxMs: +st.maxMs.toFixed(2) }; })()`);
  report.draw10000Zoomed = await zoomedDrawTimes();
  await click('Pause');
  report.drawBudget = { meanMs: DRAW_BUDGET.meanMs, maxMs: DRAW_BUDGET.maxMs, within: [report.draw2000, report.draw10000, report.draw2000Zoomed, report.draw10000Zoomed].every((d) => d.meanMs <= DRAW_BUDGET.meanMs && d.maxMs <= DRAW_BUDGET.maxMs) };
  report.liveRegion = await evaluate(`document.querySelector('.darwin__live')?.textContent`);  // Library: copy a preset, rename, duplicate, delete (asks first), paste a broken and a good program.
  const libraryCount = () => evaluate(`[...document.querySelectorAll('#library-mine ~ ul .library__item, .library__list')].length && document.querySelectorAll('section[aria-labelledby=library-mine] .library__item').length`);
  await click('Menu');
  await sleep(150);
  await click('Library');
  await sleep(200);
  report.libraryOpen = await evaluate(`[...document.querySelectorAll('h2')].some((x) => x.textContent === 'Library' && x.offsetParent !== null)`);
  const before = await libraryCount();
  await click('Copy the code to my programs');
  await sleep(150);
  report.copied = (await libraryCount()) - before;
  report.libraryMessage = await evaluate(`document.querySelector('.library .darwin__status')?.textContent`);
  const itemButton = (name, label) =>
    evaluate(`(() => { const item = [...document.querySelectorAll('section[aria-labelledby=library-mine] .library__item')].find((x) => x.querySelector('strong')?.textContent === ${JSON.stringify(name)}); const b = item && [...item.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
  report.renameOpened = await itemButton('Hard-shell Virus (my copy)', 'Rename');
  await sleep(100);
  await evaluate(`(() => { const input = document.querySelector('section[aria-labelledby=library-mine] form input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'Shelly'); input.dispatchEvent(new Event('input', { bubbles: true })); input.form.requestSubmit(); return true; })()`);
  await sleep(150);
  report.renamed = await evaluate(`[...document.querySelectorAll('section[aria-labelledby=library-mine] .library__item strong')].map((x) => x.textContent)`);
  await itemButton('Shelly', 'Duplicate');
  await sleep(150);
  report.afterDuplicate = await libraryCount();
  await itemButton('Shelly copy', 'Delete');
  await sleep(200);
  report.deleteAsks = await evaluate(`[...document.querySelectorAll('h2')].some((x) => x.textContent === 'Delete this program?' && x.offsetParent !== null)`);
  await evaluate(`(() => { const dialog = [...document.querySelectorAll('dialog[open]')].at(-1); [...dialog.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Delete').click(); return true; })()`);
  await sleep(150);
  report.afterDelete = await libraryCount();
  const pasteText = (text) =>
    evaluate(`(() => { const t = document.querySelector('.library__paste textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await pasteText('NOP\nMVO 1, 2');
  await sleep(100);
  await click('Check and add');
  await sleep(150);
  report.pasteBroken = await evaluate(`[...document.querySelectorAll('.library .darwin__errors li')].map((x) => x.textContent)`);
  await pasteText('.name Pasted one\nloop: PROBE =500, r\nJMP loop\nr: DAT\nDAT\nDAT');
  await sleep(100);
  await click('Check and add');
  await sleep(150);
  report.pasteAdded = await evaluate(`[...document.querySelectorAll('section[aria-labelledby=library-mine] .library__item strong')].map((x) => x.textContent)`);
  await evaluate(`(() => { window.__exports = []; const original = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__exports.push({ name: this.download, text: decodeURIComponent(this.href.split(',')[1]) }); return; } return original.call(this); }; return true; })()`);
  await itemButton('Pasted one', 'Export .txt');
  await sleep(100);
  report.exported = await evaluate(`window.__exports[0] && { name: window.__exports[0].name, firstLine: window.__exports[0].text.split('\\n')[0] }`);
  await evaluate(`document.querySelector('dialog[open]')?.close()`);
  await sleep(150);
  // Setup: a species too big for the arena is refused in plain words, and Start stays off.
  await click('Menu');
  await sleep(150);
  await click('Setup');
  await sleep(200);
  await evaluate(`(() => { const [a, b] = [...document.querySelectorAll('.setup select')]; b.value = 'preset:hunter'; b.dispatchEvent(new Event('change', { bubbles: true })); const arena = [...document.querySelectorAll('.setup select')].find((x) => [...x.options].some((o) => o.value === '400')); arena.value = '400'; arena.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(200);
  report.setupProblem = await evaluate(`document.querySelector('.setup .darwin__errors li')?.textContent`);
  report.startDisabled = await evaluate(`[...document.querySelectorAll('.setup button')].find((x) => x.textContent.trim() === 'Start this game')?.disabled`);
  await click('Back to the first game');
  await sleep(200);
  report.setupReady = await evaluate(`document.querySelector('.setup .darwin__status')?.textContent`);
  await evaluate(`document.querySelector('dialog[open]')?.close()`);
  report.savedKeys = await evaluate(`Object.keys(localStorage).filter((k) => k.startsWith('bumbergeist.darwin'))`);
  report.consoleProblems = problems;
  console.log(JSON.stringify(report, null, 2));
  ws.close();
} finally {
  stop();
}
process.exit(0);