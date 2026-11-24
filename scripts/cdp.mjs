// A small helper for the browser checks: serves the built app (vite preview), starts headless Chrome or Edge, and
// drives one page over the DevTools protocol with Node's built-in WebSocket.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withPage({ appPort = 4181, debugPort = 9335 } = {}, run) {
  const browserPath = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].find((path) => existsSync(path));
  if (!browserPath) throw new Error('Chrome or Edge is needed');
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(appPort), '--strictPort'], { stdio: 'ignore' });
  const profile = mkdtempSync(join(tmpdir(), 'darwin-cdp-'));
  const browser = spawn(browserPath, ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], {
    stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 100; i += 1) {
      try {
        if ((await fetch(`http://localhost:${appPort}/`)).ok) break;
      } catch {}
      await sleep(200);
    }
    let targets = [];
    for (let i = 0; i < 50 && targets.length === 0; i += 1) {
      await sleep(200);
      try {
        targets = (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).filter((t) => t.type === 'page');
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
      evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && !x.disabled); if (!b) return false; b.click(); return true; })()`);
    const setViewport = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    const screenshot = async (file) => {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    };
    const navigate = async (path) => {
      await send('Page.navigate', { url: `http://localhost:${appPort}${path}` });
      await sleep(300);
    };
    await send('Runtime.enable');
    await send('Page.enable');
    const result = await run({ send, evaluate, waitFor, click, setViewport, screenshot, navigate, problems });
    ws.close();
    return result;
  } finally {
    browser.kill();
    server.kill();
  }
}
