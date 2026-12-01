// Checks that the Darwin editor wraps long lines and keeps its line numbers level with them (ui-polish-spacing 4.2).
// It types a program with one very long line followed by a line with a mistake, at 360 px and then at 1,400 px, and checks:
//   a) the text box does not scroll sideways,
//   b) the hidden mirror is as wide as the text box,
//   c) every gutter row starts at the same height as its source line (measured on the mirror), and the gutter is as tall as the text,
//   d) the long line takes more than one row at 360 px and fewer at 1,400 px,
//   e) the mistake is marked with "!" on its own line, the one after the long line.
//
//   npm run build && node scripts/darwin-editor-wrap-check.mjs
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sleep, withPage } from './cdp.mjs';

const LONG = `; ${'a long comment that goes on and on '.repeat(6)}`;
const PROGRAM = ['.name Wrap check', '.protect 0-0', 'start: JMP start', LONG, 'MVO 1, 2', 'JMP start'].join('\n');
const MISTAKE_LINE_INDEX = 4;
const LONG_LINE_INDEX = 3;

const report = await withPage({}, async ({ evaluate, waitFor, setViewport, navigate, screenshot }) => {
  const results = [];
  // A headless page draws no frames until asked, and a resize (ResizeObserver) or a debounced check is only seen after one.
  const settle = async () => {
    await sleep(300);
    await screenshot(join(tmpdir(), 'darwin-editor-wrap-check.png'));
    await sleep(300);
  };
  await setViewport(360, 780, true);
  await navigate('/');
  await evaluate(`localStorage.setItem('bumbergeist.darwin.seenIntro', '1')`);
  await navigate('/');
  await waitFor(`!!document.querySelector('.home__darwin')`);
  await evaluate(`document.querySelector('.home__darwin').click()`);
  await waitFor(`!!document.querySelector('.darwin__nav-build')`);
  // Build opens on blocks (darwin-playable); the editor is behind the Code switch.
  await evaluate(`(() => { document.querySelector('.darwin__nav-build').click(); return true; })()`);
  await waitFor(`!!document.querySelector('[aria-label="Show the code"]')`);
  await evaluate(`document.querySelector('[aria-label="Show the code"]').click()`);
  await sleep(300);
  await evaluate(`[...document.querySelectorAll('.darwin__mode-button')].find((b) => b.textContent.trim() === 'Code editor').click()`);
  await waitFor(`!!document.querySelector('.editor__text')`);
  await evaluate(`(() => {
    const box = document.querySelector('.editor__text');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(box, ${JSON.stringify(PROGRAM)});
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await settle();

  const measure = () =>
    evaluate(`(() => {
      const box = document.querySelector('.editor__text');
      const gutter = document.querySelector('.editor__gutter');
      const mirror = document.querySelector('.editor__mirror');
      const gutterRows = [...gutter.children];
      const lines = [...mirror.children];
      const gutterTop = gutter.getBoundingClientRect().top;
      const mirrorTop = mirror.getBoundingClientRect().top;
      const padTop = parseFloat(getComputedStyle(gutter).paddingTop);
      const offsets = gutterRows.map((row, i) => ({
        gutter: Math.round(row.getBoundingClientRect().top - gutterTop - padTop),
        text: Math.round(lines[i].getBoundingClientRect().top - mirrorTop),
      }));
      return {
        sidewaysScroll: box.scrollWidth - box.clientWidth,
        mirrorWidth: Math.round(parseFloat(mirror.style.width)),
        boxWidth: box.clientWidth,
        rowCount: gutterRows.length,
        lineCount: lines.length,
        offsets,
        gutterHeight: gutter.scrollHeight,
        textHeight: box.scrollHeight,
        longLineRows: Math.round(lines[${LONG_LINE_INDEX}].getBoundingClientRect().height / 21),
        errorMarks: gutterRows.map((row, i) => (row.textContent.trim().startsWith('!') ? i : -1)).filter((i) => i >= 0),
      };
    })()`);

  const judge = (width, m) => {
    const level = m.offsets.every((o) => Math.abs(o.gutter - o.text) <= 1);
    return {
      width,
      noSidewaysScroll: m.sidewaysScroll <= 1,
      mirrorMatchesBox: Math.abs(m.mirrorWidth - m.boxWidth) <= 1,
      oneNumberPerLine: m.rowCount === m.lineCount && m.lineCount === PROGRAM.split('\n').length,
      numbersLevelWithLines: level,
      gutterAsTallAsText: Math.abs(m.gutterHeight - m.textHeight) <= 2,
      mistakeOnItsLine: m.errorMarks.length === 1 && m.errorMarks[0] === MISTAKE_LINE_INDEX,
      longLineRows: m.longLineRows,
      errorMarks: m.errorMarks,
      offsets: level ? undefined : m.offsets,
    };
  };

  const narrow = judge(360, await measure());
  results.push(narrow);

  await setViewport(1400, 1000, false);
  await settle();
  const wide = judge(1400, await measure());
  results.push(wide);

  const checks = results.flatMap((r) => Object.entries(r).filter(([, v]) => typeof v === 'boolean').map(([k, v]) => [`${r.width}px ${k}`, v]));
  checks.push(['long line takes more rows at 360 px than at 1,400 px', narrow.longLineRows > 1 && narrow.longLineRows > wide.longLineRows]);
  return { results, failed: checks.filter(([, ok]) => !ok).map(([name]) => name) };
});
console.log(JSON.stringify(report, null, 1));
process.exit(report.failed.length === 0 ? 0 : 1);
