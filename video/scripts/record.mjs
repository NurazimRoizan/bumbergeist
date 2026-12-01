// A small screen recorder for the game: serves the built app (vite preview), drives headless Chrome over the
// DevTools protocol, saves the screencast frames with their timestamps, and joins them into a 30 fps mp4 with
// Remotion's bundled ffmpeg. Run from the repo root after `npm run build`.
//
//   node video/scripts/record.mjs <scenario> [--size=1920x1080]      scenarios: theme | campaign-test
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browserPath = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((path) => existsSync(path));
if (!browserPath) throw new Error('Chrome or Edge is needed');

const APP_PORT = 4183;
const DEBUG_PORT = 9337;

export async function record({ width = 1920, height = 1080, out, extraArgs = [] }, scenario) {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(APP_PORT), '--strictPort'], { stdio: 'ignore' });
  const profile = mkdtempSync(join(tmpdir(), 'video-rec-'));
  const browser = spawn(
    browserPath,
    ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, '--hide-scrollbars', '--force-device-scale-factor=1', ...extraArgs, 'about:blank'],
    { stdio: 'ignore' },
  );
  const frames = [];
  const framesDir = mkdtempSync(join(tmpdir(), 'video-frames-'));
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
    let counter = 0;
    ws.addEventListener('message', (message) => {
      const data = JSON.parse(message.data);
      if (data.id && pending.has(data.id)) {
        pending.get(data.id)(data);
        pending.delete(data.id);
      } else if (data.method === 'Page.screencastFrame') {
        const file = join(framesDir, `f${String(counter).padStart(6, '0')}.jpg`);
        counter += 1;
        writeFileSync(file, Buffer.from(data.params.data, 'base64'));
        frames.push({ file, t: data.params.metadata.timestamp });
        send('Page.screencastFrameAck', { sessionId: data.params.sessionId });
      } else if (data.method === 'Runtime.exceptionThrown') {
        problems.push(`exception: ${data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text}`);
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
    const screenshot = async (file) => {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    };
    const navigate = async (path) => {
      await send('Page.navigate', { url: `http://localhost:${APP_PORT}${path}` });
      await sleep(400);
    };

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

    const marks = [];
    const recording = { mark: (name) => marks.push({ name, at: Date.now() / 1000 }), start: () => send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: width, maxHeight: height, everyNthFrame: 1 }), stop: () => send('Page.stopScreencast') };
    await scenario({ send, evaluate, waitFor, click, screenshot, navigate, recording, sleep, problems });

    if (frames.length < 2) throw new Error(`only ${frames.length} frames were captured`);
    // Hold each frame until the next one arrives; the last frame is held for a third of a second.
    const lines = [];
    frames.forEach((frame, index) => {
      const next = frames[index + 1];
      const duration = next === undefined ? 0.33 : Math.max(0.001, next.t - frame.t);
      lines.push(`file '${frame.file.replaceAll('\\', '/')}'`, `duration ${duration.toFixed(4)}`);
    });
    lines.push(`file '${frames[frames.length - 1].file.replaceAll('\\', '/')}'`);
    const list = join(framesDir, 'list.txt');
    writeFileSync(list, lines.join('\n'));
    mkdirSync(new URL('../public/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), { recursive: true });
    const spanSeconds = frames[frames.length - 1].t - frames[0].t;
    const command = `npx remotion ffmpeg -y -f concat -safe 0 -i "${list}" -r 30 -pix_fmt yuv420p -c:v libx264 -crf 16 -preset medium "${out}"`;
    const result = spawnSync(command, { cwd: 'video', shell: true, encoding: 'utf8' });
    const fps = frames.length / Math.max(0.001, spanSeconds);
    const timeline = Object.fromEntries(marks.map((m) => [m.name, +(m.at - frames[0].t).toFixed(2)]));
    writeFileSync(out.replace(/\.mp4$/, '.json').replace(/^/, 'video/'), JSON.stringify({ seconds: +spanSeconds.toFixed(2), marks: timeline }));
    console.log('marks (s from first frame):', JSON.stringify(timeline));
    console.log(`${frames.length} frames over ${spanSeconds.toFixed(1)} s (${fps.toFixed(1)} captured fps) -> ${out} (ffmpeg exit ${result.status})`);
    if (result.status !== 0) console.log(result.stderr?.split('\n').slice(-8).join('\n'));
    if (problems.length > 0) console.log('page problems:', problems.slice(0, 5));
    ws.close();
  } finally {
    browser.kill();
    server.kill();
    try {
      rmSync(framesDir, { recursive: true, force: true });
    } catch {}
  }
}
