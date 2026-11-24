// Smoke test of the Darwin 1961 screen in a real browser (darwin-1961 task 3.3): serves the built app, opens it
// with ?darwin in headless Chrome or Edge, starts a game, plays it, steps it, tries a broken program, and prints what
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
    evaluate(`(() => { const s = [...document.querySelectorAll('.darwin select')].at(-1); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
  const read = () =>
    evaluate(`(() => ({
      status: [...document.querySelectorAll('.darwin__status')].map((x) => x.textContent).join(' | '),
      play: document.querySelector('.darwin__play')?.textContent,
      arena: (document.querySelector('.darwin__arena')?.textContent ?? '').split('\\n').slice(0, 3).join('\\n'),
      events: [...document.querySelectorAll('.darwin__events li')].map((x) => x.textContent).slice(-4),
      problems: [...document.querySelectorAll('.darwin__errors li')].map((x) => x.textContent),
    }))()`);

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: `http://localhost:${APP_PORT}/?darwin` });
  const report = {};
  report.opened = await waitFor(`!!document.querySelector('.darwin')`);
  report.slots = await evaluate(`[...document.querySelectorAll('.darwin select')].slice(0, 2).map((s) => s.value)`);
  report.newGame = await click('New game');
  await sleep(300);
  report.afterNew = await read();
  await setSpeed('1000');
  report.play = await click('Play');
  await sleep(3000);
  report.after3s = await read();
  await setSpeed('Infinity');
  report.finished = await waitFor(`document.querySelector('.darwin__play')?.disabled === true`, 20000);
  report.end = await read();
  report.restart = await click('Restart');
  await sleep(200);
  report.steps = [await click('Step'), await click('To next umpire call'), await click('To next control change')];
  await sleep(300);
  report.stepped = await read();
  await evaluate(`(() => { const t = document.querySelector('.darwin__code'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, 'NOP\\nMVO 1, 2'); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(400);
  report.brokenEditor = (await read()).problems;
  await click('Save as species 1');
  await sleep(100);
  await click('New game');
  await sleep(200);
  report.brokenGame = (await read()).problems;
  // Back with a game loaded asks first (D130); Keep playing stays on the screen.
  await evaluate("(() => { [...document.querySelectorAll('.darwin select')].slice(0, 1).forEach((s) => { s.value = 'preset:replicator'; s.dispatchEvent(new Event('change', { bubbles: true })); }); return true; })()");
  await click('New game');
  await sleep(200);
  await evaluate('history.back()');
  report.backAsks = await waitFor(`[...document.querySelectorAll('h2, h1')].some((x) => x.textContent.includes('Go back home?'))`, 3000);
  await click('Keep playing');
  await sleep(300);
  report.stillOnDarwin = await evaluate(`!!document.querySelector('.darwin')`);
  report.savedKeys = await evaluate(`Object.keys(localStorage).filter((k) => k.startsWith('chompchomp.darwin'))`);
  report.consoleProblems = problems;
  console.log(JSON.stringify(report, null, 2));
  ws.close();
} finally {
  stop();
}
process.exit(0);
