import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { assemble, sizeCap } from '../../core/darwin';
import type { AssembleResult } from '../../core/darwin';
import { useDarwinStore } from '../../store/darwinRuntime';
import { useThemeStore } from '../../store/themeStore';
import { BottomSheet } from '../BottomSheet';
import { arenaColors } from './arena/arenaColors';
import { errorsByLine, insertTab, isDirty, lineCount, lineRange, statusText } from './editorModel';

/**
 * The program editor (requirement 8.1, 8.2, 8.6): a plain text box with line numbers and error markers, assembled
 * again 150 ms after typing stops, a status line, a strip preview of the block, and saving. The text lives in the
 * store for the session, so leaving the screen keeps unsaved work; switching programs or closing the page asks first.
 *
 * Tab moves the focus out of the box, as everywhere else, unless the player turns on "Tab key types a tab"; then
 * Escape followed by Tab still leaves, so a keyboard user is never trapped.
 */
export function EditorPane() {
  const editor = useDarwinStore((s) => s.editor);
  const programs = useDarwinStore((s) => s.programs);
  const setup = useDarwinStore((s) => s.setup);
  const [checked, setChecked] = useState(editor.text);
  const [tabTypes, setTabTypes] = useState(false);
  const [pending, setPending] = useState<string | null | undefined>(undefined);
  const leaveOnTab = useRef(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const statusId = useId();

  useEffect(() => {
    const handle = window.setTimeout(() => setChecked(editor.text), 150);
    return () => window.clearTimeout(handle);
  }, [editor.text]);

  const cap = sizeCap(setup.arenaSize);
  const result: AssembleResult = useMemo(
    () => assemble(checked, { arenaSize: setup.arenaSize, protectedLimit: setup.protectedLimit, sizeCap: cap }),
    [checked, setup.arenaSize, setup.protectedLimit, cap],
  );
  const errors = result.ok ? [] : result.errors;
  const marks = errorsByLine(errors);
  const dirty = isDirty(editor.text, editor.savedText, editor.name, editor.savedName);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const open = (id: string | null): void => {
    if (dirty) setPending(id);
    else useDarwinStore.getState().openInEditor(id);
  };

  const selectLine = (line: number): void => {
    const box = textRef.current;
    if (box === null) return;
    const { start, end } = lineRange(box.value, line);
    box.focus();
    box.setSelectionRange(start, end);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Escape') {
      leaveOnTab.current = true;
      return;
    }
    if (event.key === 'Tab' && tabTypes && !leaveOnTab.current && !event.shiftKey) {
      event.preventDefault();
      const box = event.currentTarget;
      const next = insertTab(box.value, box.selectionStart, box.selectionEnd);
      useDarwinStore.getState().setEditorText(next.text);
      requestAnimationFrame(() => box.setSelectionRange(next.caret, next.caret));
      return;
    }
    leaveOnTab.current = false;
  };

  const lines = lineCount(editor.text);
  const saveAndUse = (): void => {
    const store = useDarwinStore.getState();
    const id = store.saveEditor();
    if (id !== null) store.setChoice(0, { kind: 'program', id });
  };

  return (
    <div className="editor">
      <div className="darwin__row">
        <label>
          Program{' '}
          <select value={editor.programId ?? 'new'} onChange={(event) => open(event.target.value === 'new' ? null : event.target.value)}>
            {editor.programId === null && <option value="new">{editor.name} (not saved)</option>}
            {programs.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name}
              </option>
            ))}
            {editor.programId !== null && <option value="new">New program from the template</option>}
          </select>
        </label>
        <label>
          Name{' '}
          <input className="editor__name" value={editor.name} maxLength={40} onChange={(event) => useDarwinStore.getState().setEditorName(event.target.value)} />
        </label>
      </div>
      <div className="editor__box">
        <div ref={gutterRef} className="editor__gutter" aria-hidden="true">
          {Array.from({ length: lines }, (_, index) => {
            const mark = marks.get(index + 1);
            return (
              <div key={index} className={mark === undefined ? 'editor__line' : 'editor__line editor__line--error'} title={mark?.message}>
                {mark === undefined ? '' : '! '}
                {index + 1}
              </div>
            );
          })}
        </div>
        <textarea
          ref={textRef}
          className="editor__text"
          value={editor.text}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          aria-label="Program text"
          aria-describedby={statusId}
          aria-invalid={errors.length > 0}
          onChange={(event) => useDarwinStore.getState().setEditorText(event.target.value)}
          onKeyDown={onKeyDown}
          onScroll={(event) => {
            if (gutterRef.current !== null) gutterRef.current.scrollTop = event.currentTarget.scrollTop;
          }}
        />
      </div>
      <label className="darwin__check">
        <input type="checkbox" checked={tabTypes} onChange={(event) => setTabTypes(event.target.checked)} /> Tab key types a tab (press Escape, then Tab, to leave the box)
      </label>
      <p id={statusId} className="darwin__status" role="status">
        {statusText(result, setup.protectedLimit, cap)}
        {dirty ? ' Not saved yet.' : ''}
      </p>
      {errors.length > 0 && (
        <ul className="darwin__errors">
          {errors.slice(0, 12).map((error) => (
            <li key={`${error.line}:${error.column}:${error.message}`}>
              <button type="button" className="editor__error" onClick={() => selectLine(error.line)}>
                Line {error.line}, column {error.column}: {error.message}
                {error.hint === undefined ? '' : ` ${error.hint}`}
              </button>
            </li>
          ))}
          {errors.length > 12 && <li>... and {errors.length - 12} more.</li>}
        </ul>
      )}
      {result.ok && <StripPreview size={result.species.size} entry={result.species.entry} protectedOffsets={result.species.protectedOffsets} />}
      <div className="darwin__row">
        <button type="button" className="nb-button" disabled={!dirty && editor.programId !== null} onClick={() => useDarwinStore.getState().saveEditor()}>
          Save
        </button>
        <button type="button" className="nb-button" onClick={() => useDarwinStore.getState().saveEditor(true)}>
          Save as a new program
        </button>
        <button type="button" className="nb-button nb-button--go" disabled={!result.ok} onClick={saveAndUse}>
          Save and play as species 1
        </button>
      </div>
      <BottomSheet open={pending !== undefined} onClose={() => setPending(undefined)} title="Throw away your changes?">
        <p className="confirm-sheet__text">&quot;{editor.name}&quot; has changes that are not saved.</p>
        <div className="confirm-sheet__buttons">
          <button type="button" className="nb-button nb-button--go" onClick={() => setPending(undefined)}>
            Keep editing
          </button>
          <button
            type="button"
            className="nb-button"
            onClick={() => {
              if (pending !== undefined) useDarwinStore.getState().openInEditor(pending);
              setPending(undefined);
            }}
          >
            Throw them away
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}

/** The block the program will occupy (requirement 8.2): one square per word, the entry outlined, protected cells with a dome. */
function StripPreview({ size, entry, protectedOffsets }: { size: number; entry: number; protectedOffsets: readonly number[] }) {
  const themeId = useThemeStore((s) => s.themeId);
  const colors = arenaColors(themeId);
  const style = colors.species[0];
  const perRow = Math.min(size, 25);
  const cell = 16;
  const gap = 2;
  const rows = Math.ceil(size / perRow);
  const width = perRow * (cell + gap);
  const height = rows * (cell + gap + 2);
  const guarded = new Set(protectedOffsets);
  return (
    <figure className="editor__preview">
      <svg width={width + 8} height={height + 8} viewBox={`-4 -4 ${width + 8} ${height + 8}`} role="img" aria-label={`The block: ${size} cells, entry at ${entry}, ${protectedOffsets.length} protected.`} style={{ background: colors.background }}>
        {Array.from({ length: size }, (_, offset) => {
          const x = (offset % perRow) * (cell + gap);
          const y = Math.floor(offset / perRow) * (cell + gap + 2);
          return (
            <g key={offset}>
              <rect x={x} y={y} width={cell} height={cell} rx={4} fill={style.fill} />
              {guarded.has(offset) && <path d={`M${x + 2} ${y + 8} A4 4 0 0 1 ${x + 10} ${y + 8} Z`} fill={style.mark} />}
              {offset === entry && <rect x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={3} fill="none" stroke={colors.pcOuter} strokeWidth={3} />}
              {offset === entry && <rect x={x + 2.5} y={y + 2.5} width={cell - 5} height={cell - 5} rx={2} fill="none" stroke={colors.pcInner} strokeWidth={1.5} />}
            </g>
          );
        })}
      </svg>
      <figcaption className="darwin__hint">One square per word. The ringed square is the entry point; a dome marks a protected cell.</figcaption>
    </figure>
  );
}
