// Records the Darwin 1961 screen: a match plays, the theme toggle flips to Bath Time and back.
//   node video/scripts/record-theme.mjs        (from the repo root, after npm run build)
import { record, sleep } from './record.mjs';

const TOGGLE = `document.querySelector('[role="switch"][aria-label="Dark mode"]').click()`;

await record({ out: 'public/darwin-theme.mp4' }, async ({ evaluate, waitFor, click, navigate, recording }) => {
  await navigate('/');
  await waitFor(`!!document.querySelector('.home__darwin')`);
  await evaluate(`document.querySelector('.home__darwin').click()`);
  await sleep(600);
  await click("I'm ready");
  await waitFor(`!!document.querySelector('.darwin')`);
  await sleep(800);
  await click('Skip the tour');
  await sleep(300);
  await waitFor(`!!document.querySelector('#mission-chip')`, 5000);
  // A free game instead of the first mission, so both sides are real programs.
  await evaluate(`document.querySelector('#mission-chip').click()`);
  await waitFor(`!!document.querySelector('dialog[open]')`, 3000);
  await click('Leave the mission');
  await sleep(200);
  await click('New game');
  await sleep(400);
  await evaluate(`(() => { const s = [...document.querySelectorAll('.darwin select')].find((x) => [...x.options].some((o) => o.value === '1000')); s.value = '1000'; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);

  await recording.start();
  await click('Play');
  await sleep(1500);
  recording.mark('toBath');
  await evaluate(TOGGLE);
  await sleep(1700);
  recording.mark('toSpooky');
  await evaluate(TOGGLE);
  await sleep(1300);
  await recording.stop();
});
