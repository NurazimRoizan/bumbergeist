// Accessibility sweep of the Darwin screen (spec darwin-playable, task 9.1). In both themes, at 360 and 1400 px, on
// the first screen and in Build it checks: every control has a name; Tab reaches the controls in page order and each
// shows a focus ring; text has WCAG AA contrast (4.5:1, or 3:1 for large text) against what is behind it; and with
// reduced motion the tour's pulse stops. Prints the failures.
//
//   npm run build && node scripts/darwin-a11y.mjs
import { sleep, withPage } from './cdp.mjs';

const THEMES = ['spooky-dark', 'bath-light'];
const WIDTHS = [
  [360, 780, true],
  [1400, 1000, false],
];

const AUDIT = `(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false; for (let a = el; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') return false; if (a.tagName === 'DETAILS' && !a.open && a !== el && !el.closest('summary')) return false; if (a.tagName === 'DIALOG' && !a.open) return false; } return true; };
  const rgba = (text) => { const m = text.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const behind = (el) => { const layers = []; for (let a = el; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.backgroundImage !== 'none') return { gradient: true }; const c = rgba(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255 }; for (const c of layers.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }; return base; };
  const root = document.querySelector('.darwin');
  const controls = [...root.querySelectorAll('button, select, input, summary, textarea, a[href]')].filter(visible);
  const nameOf = (el) => (el.getAttribute('aria-label') || el.textContent || (el.id && document.querySelector('label[for=' + JSON.stringify(el.id) + ']')?.textContent) || el.closest('label')?.textContent || el.getAttribute('title') || '').trim();
  const unnamed = controls.filter((el) => nameOf(el) === '').map((el) => el.outerHTML.slice(0, 80));
  const lowContrast = [];
  for (const el of root.querySelectorAll('*')) {
    if (!visible(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() !== '');
    if (!own) continue;
    const cs = getComputedStyle(el);
    const fg = rgba(cs.color);
    const bg = behind(el);
    if (!fg || bg.gradient) continue;
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const opacity = [...(function* () { for (let a = el; a; a = a.parentElement) yield Number(getComputedStyle(a).opacity); })()].reduce((p, q) => p * q, 1);
    if (opacity < 0.99) continue; // disabled or crossed-out text, not required to meet AA
    const value = ratio(fg, bg);
    if (value < need) lowContrast.push(el.className + ' "' + el.textContent.trim().slice(0, 30) + '" ' + value.toFixed(2) + ' < ' + need);
  }
  return { controls: controls.length, unnamed, lowContrast: [...new Set(lowContrast)].slice(0, 15) };
})()`;

const report = await withPage({ appPort: 4189, debugPort: 9343 }, async ({ send, evaluate, waitFor, click, setViewport, navigate, problems }) => {
  const rows = [];
  const tab = async () => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  };
  for (const theme of THEMES) {
    for (const [width, height, mobile] of WIDTHS) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await setViewport(width, height, mobile);
      await navigate('/');
      await evaluate(`(() => { localStorage.clear(); localStorage.setItem('chompchomp.theme', ${JSON.stringify(theme)}); return true; })()`);
      await navigate('/');
      await waitFor(`!!document.querySelector('.home__darwin')`);
      await evaluate(`document.querySelector('.home__darwin').click()`);
      await waitFor(`!!document.querySelector('.darwin__play')`);
      await sleep(600);
      const first = await evaluate(AUDIT);

      // Keyboard: Tab from the top through the first 40 stops.
      await evaluate(`(() => { document.activeElement?.blur(); window.scrollTo(0, 0); return true; })()`);
      const stops = [];
      for (let i = 0; i < 40; i += 1) {
        await tab();
        stops.push(
          await evaluate(`(() => { const el = document.activeElement; if (!el || el === document.body) return null; const cs = getComputedStyle(el); const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow.includes('rgb') && el.matches(':focus-visible'); return { name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30), ring, top: Math.round(el.getBoundingClientRect().top + document.querySelector('.darwin').scrollTop) }; })()`),
        );
      }
      const reached = stops.filter(Boolean);
      const noRing = reached.filter((stop) => !stop.ring).map((stop) => stop.name);
      const names = reached.map((stop) => stop.name);
      const reachedPlay = names.includes('Play');
      const backwards = reached.filter((stop, i) => i > 0 && stop.top < reached[i - 1].top - 200).map((stop) => stop.name);

      // Build, where the workshop is.
      await evaluate(`(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return true; })()`);
      await click('Skip the tour');
      await click('Build');
      await sleep(300);
      await evaluate(`(() => { document.querySelector('.block .block__tool[aria-label^="What does"]')?.click(); return true; })()`);
      await click('Test it now');
      await waitFor(`!!document.querySelector('.test-card__summary')`, 10000);
      const build = await evaluate(AUDIT);

      // Reduced motion: the tour's pulse stops.
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await click('Menu');
      await sleep(150);
      await click('Show the tour again');
      await click('Arena');
      await sleep(300);
      const pulse = await evaluate(`getComputedStyle(document.querySelector('.darwin__play')).animationName`);
      rows.push({ theme, width, first, keyboard: { stops: reached.length, reachedPlay, noRing, backwards, firstStops: names.slice(0, 8) }, build, reducedMotionPulse: pulse });
    }
  }
  return { rows, problems };
});
console.log(JSON.stringify(report, null, 1));
process.exit(0);
