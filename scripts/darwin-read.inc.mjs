// The readability audit of the Darwin screen (spec darwin-game-shell requirement 6, design 7.4). It is a string that
// darwin-a11y.mjs evaluates in the page, once for every view (the Arena, Build, each drawer, the Guide, ...). For every
// visible piece of text under `.darwin` it reports what breaks a rule:
//   size      text of more than 5 words under 16 px (14 px is for short labels only);
//   leading   text that wraps onto more than one line with a line height under 1.5 (headings: under 1.2);
//   measure   a line that runs over 75 characters;
//   grey      more than 5 words in the soft grey (--color-ink-soft);
//   spacing   list items stacked with less than 8 px between them and no separator line;
//   overflow  text or a control wider than its own box, or sticking out of the box that clips it (the tray's row, the
//             tables and the code may scroll sideways; nothing else may).
// Code (pre, code, the editor and the code view) has its own rule: 15 px and a line height of 1.6.
export const READ = `(() => {
  const root = document.querySelector('.darwin');
  const probe = document.createElement('span');
  probe.style.color = 'var(--color-ink-soft)';
  root.appendChild(probe);
  const grey = getComputedStyle(probe).color;
  probe.remove();
  const canvas = document.createElement('canvas').getContext('2d');
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false; for (let a = el; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden') return false; if (a.tagName === 'DETAILS' && !a.open && a !== el && !(el.closest('summary') && el.closest('summary').parentElement === a)) return false; if (a.tagName === 'DIALOG' && !a.open) return false; if (a.classList.contains('visually-hidden') || a.classList.contains('darwin__live') || a.classList.contains('arena__cursor-text')) return false; } return true; };
  const isCode = (el) => !!el.closest('pre, code, textarea, .editor__gutter, .editor__text, .editor__mirror, .codeview__lines, .darwin__arena, .manual__code');
  const findings = { size: [], leading: [], measure: [], grey: [], spacing: [], code: [], overflow: [] };
  const describe = (el) => (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName.toLowerCase()) + ' "' + el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
  const seen = new Set();
  for (const el of root.querySelectorAll('*')) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    if (isCode(el)) {
      if (el.matches('pre, .editor__text, .codeview__lines, .darwin__code, .editor__gutter, .darwin__source, .darwin__arena')) {
        const lh = cs.lineHeight === 'normal' ? fs * 1.2 : parseFloat(cs.lineHeight);
        if (fs < 15 || lh / fs < 1.59) findings.code.push(describe(el) + ' ' + fs + 'px / ' + (lh / fs).toFixed(2));
      }
      continue;
    }
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\\s+/g, ' ').trim();
    if (own === '') continue;
    const words = own.split(' ').length;
    const key = describe(el);
    if (seen.has(key)) continue;
    seen.add(key);
    const heading = /^H[1-6]$/.test(el.tagName);
    if (fs < 15.9 && words > 5) findings.size.push(key + ' ' + fs + 'px, ' + words + ' words');
    // Line height and line length, for block-level text.
    if (cs.display !== 'inline') {
      const lh = cs.lineHeight === 'normal' ? fs * 1.2 : parseFloat(cs.lineHeight);
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top / 4))).size;
      if (lines > 1 && lh / fs < (heading ? 1.19 : 1.49)) findings.leading.push(key + ' ' + (lh / fs).toFixed(2));
      if (words > 5 && !/^(TD|TH)$/.test(el.tagName)) {
        canvas.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
        const avg = canvas.measureText(own).width / Math.max(1, own.length);
        const width = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        const chars = Math.round(Math.min(width, el.getBoundingClientRect().width) / avg);
        if (chars > 75 && own.length > 75) findings.measure.push(key + ' ~' + chars + ' characters');
      }
    }
    if (cs.color === grey && words > 5) findings.grey.push(key + ' ' + words + ' words');
  }
  for (const list of root.querySelectorAll('ul, ol')) {
    if (!visible(list) || isCode(list)) continue; // a listing of code has no space between its lines
    const items = [...list.children].filter((li) => li.tagName === 'LI' && visible(li));
    for (let i = 1; i < items.length; i += 1) {
      const a = items[i - 1].getBoundingClientRect();
      const b = items[i].getBoundingClientRect();
      if (b.top < a.bottom - 1) continue; // side by side, not stacked
      const separated = [items[i - 1], items[i]].some((li) => parseFloat(getComputedStyle(li).borderBottomWidth) > 0 || parseFloat(getComputedStyle(li).borderTopWidth) > 0);
      if (b.top - a.bottom < 7.5 && !separated) { findings.spacing.push(describe(items[i]) + ' gap ' + Math.round(b.top - a.bottom)); break; }
    }
  }
  // Overflow: nothing spills out of its own box or out of the box that clips it.
  const MAY_SCROLL = '.darwin__table, .manual__table, pre, .editor__box, .codeview__lines, .darwin__arena, .darwin__source, .arena__frame';
  for (const el of root.querySelectorAll('*')) {
    if (!visible(el) || el.matches('.shelf__tiles') || el.closest('svg, canvas, ' + MAY_SCROLL)) continue;
    const box = el.getBoundingClientRect();
    if (box.width <= 2 || box.height <= 2) continue; // text for screen readers only
    const cs = getComputedStyle(el);
    const ellipsis = cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible';
    // A one-word label must stay on one line: a word broken in two is as bad as one that sticks out.
    if (el.matches('.shelf__tile strong') && box.height > parseFloat(cs.lineHeight) * 1.5) findings.overflow.push(describe(el) + ' is broken over lines in its tile');
    const spill = el.scrollWidth - el.clientWidth;
    // A text field shows what fits and scrolls the rest as you type; a dialog is on top of everything, not clipped by what it sits in.
    const field = el.matches('input, textarea');
    if (spill > 1 && el.clientWidth > 0 && !ellipsis && !field) findings.overflow.push(describe(el) + ' is ' + spill + ' px wider than its box (overflow ' + cs.overflowX + ')');
    for (let up = el.tagName === 'DIALOG' ? null : el.parentElement; up && up !== document.body; up = up.parentElement) {
      if (getComputedStyle(up).overflowX === 'visible') continue;
      if (up.matches('.shelf__tiles')) break; // the tray's row scrolls sideways on a phone
      const clip = up.getBoundingClientRect();
      if (box.right > clip.right + 1.5 || box.left < clip.left - 1.5) findings.overflow.push(describe(el) + ' sticks out of ' + describe(up).slice(0, 30) + ' by ' + Math.round(Math.max(box.right - clip.right, clip.left - box.left)) + ' px');
      break;
    }
  }
  const out = {};
  for (const [name, list] of Object.entries(findings)) out[name] = [...new Set(list)].slice(0, 8);
  out.total = Object.values(findings).reduce((sum, list) => sum + new Set(list).size, 0);
  return out;
})()`;
