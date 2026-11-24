// Spec-note helper for the darwin-1961 spec: applies text replacements and refuses to lose punctuation.
// Usage: node scripts/darwin-notes.mjs <edits.json>, where the file is [{ "file", "old", "new" } | { "file", "append" }].
// An edit with "code": true may remove punctuation (code changes); spec files keep the guard.
import { readFileSync, writeFileSync } from 'node:fs';

const edits = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
const files = new Map();
const codeFiles = new Set();
const read = (file) => files.get(file) ?? readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
for (const edit of edits) {
  let text = read(edit.file);
  if (edit.append !== undefined) text = text.trimEnd() + '\n' + edit.append + '\n';
  else {
    if (!text.includes(edit.old)) throw new Error(`${edit.file}: missing ${edit.old.slice(0, 80)}`);
    text = text.replace(edit.old, edit.new);
  }
  files.set(edit.file, text);
  if (edit.code === true) codeFiles.add(edit.file);
}
for (const [file, text] of files) {
  const before = readFileSync(file, 'utf8');
  const dots = (s) => (s.match(/[.;]/g) ?? []).length;
  if (!codeFiles.has(file) && dots(text) < dots(before)) throw new Error(`${file}: would lose punctuation`);
  writeFileSync(file, text, 'utf8');
}
console.log(`ok: ${edits.length} edits in ${files.size} files`);
