// Renders the game's sound cues to WAV files in video/public/sfx/ with the game's own audio engine.
//   node scripts/render-sfx.mjs [spooky-dark|bath-light]        (run from video/)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const theme = process.argv[2] ?? 'spooky-dark';
const RATE = 44100;
const DEBUG_PORT = 9338;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browserPath = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].find((path) => existsSync(path));
if (!browserPath) throw new Error('Chrome or Edge is needed');

const bundle = await build({ entryPoints: ['scripts/sfx-entry.ts'], bundle: true, format: 'iife', platform: 'browser', write: false, logLevel: 'error' });
const code = bundle.outputFiles[0].text;

const wav = (pcm) => {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
};

/** Cuts the silent tail so each file is only as long as its sound. */
const trim = (pcm) => {
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
  let last = samples.length - 1;
  while (last > 0 && Math.abs(samples[last]) < 40) last -= 1;
  const end = Math.min(samples.length, last + Math.round(RATE * 0.05));
  return Buffer.from(pcm.subarray(0, end * 2));
};

const profile = mkdtempSync(join(tmpdir(), 'sfx-'));
const browser = spawn(browserPath, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
try {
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
  ws.addEventListener('message', (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    }
  });
  const evaluate = (expression) =>
    new Promise((resolve, reject) => {
      id += 1;
      pending.set(id, (reply) => {
        if (reply.result?.exceptionDetails) reject(new Error(JSON.stringify(reply.result.exceptionDetails)));
        else resolve(reply.result?.result?.value);
      });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });

  await evaluate(code);
  const cues = await evaluate(`window.renderAllCues(${JSON.stringify(theme)})`);
  mkdirSync('public/sfx', { recursive: true });
  for (const [name, base64] of Object.entries(cues)) {
    const pcm = trim(Buffer.from(base64, 'base64'));
    writeFileSync(`public/sfx/${name}.wav`, wav(pcm));
    console.log(`${name}.wav  ${(pcm.length / 2 / RATE).toFixed(2)} s`);
  }
  ws.close();
} finally {
  browser.kill();
  await sleep(300);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {}
}
