import { useRef, useState } from 'react';
import { presetBrain, PRESETS } from '../../core/darwin';
import type { Brain } from '../../core/darwin';
import { useDarwinStore } from '../../store/darwinRuntime';
import type { SavedProgram } from '../../store/darwinStorage';
import { BottomSheet } from '../BottomSheet';
import { Drawer } from './Drawer';
import { checkImport, exportText, fileNameFor, nameFromFile, programInfo } from './libraryModel';

/**
 * The Library (requirement 8.4, 8.5, 9.1): the three presets with their stories, the template, and the player's
 * programs, with rename, duplicate, export, delete (asks first) and import from a .txt file or the paste box.
 * A preset is never edited in place: it is copied into the player's programs first.
 */
export function LibrarySheet({ open, onClose, onEdit, onOpenBlocks }: {
  open: boolean;
  onClose: () => void;
  onEdit: (id: string | null, text?: string) => void;
  /** Opens a creature built from blocks in the workshop. */
  onOpenBlocks: (id: string) => void;
}) {
  const programs = useDarwinStore((s) => s.programs);
  const setup = useDarwinStore((s) => s.setup);
  const [message, setMessage] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<SavedProgram | null>(null);
  const [paste, setPaste] = useState({ name: '', text: '' });
  const [problems, setProblems] = useState<readonly string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const add = (name: string, text: string, brain?: Brain): string | null => {
    const id = useDarwinStore.getState().addProgram(name, text, brain);
    setMessage(id === null ? 'Your library is full (100 programs). Delete one first.' : `Added "${name}" to your programs${brain === undefined ? '' : ', with its blocks'}.`);
    return id;
  };

  const importText = (text: string, fallbackName: string): boolean => {
    const check = checkImport(text, fallbackName);
    if (!check.ok) {
      setProblems(check.problems);
      setMessage('Not added: the program has problems.');
      return false;
    }
    setProblems([]);
    return add(check.name, check.text, check.brain) !== null;
  };

  const exportProgram = (program: SavedProgram): void => {
    // A data link: a program is at most 20,000 characters, so it needs no object URL.
    const link = document.createElement('a');
    link.href = `data:text/plain;charset=utf-8,${encodeURIComponent(exportText(program.text, program.brain))}`;
    link.download = fileNameFor(program.name);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setMessage(`Saved "${link.download}" to your downloads.`);
  };

  return (
    <Drawer open={open} onClose={onClose} title="Library">
      <div className="library">
        <p className="darwin__status" role="status">
          {message}
        </p>

        <section aria-labelledby="library-presets">
          <h3 id="library-presets">From the story of the game</h3>
          <p className="darwin__hint">These are our reconstructions: the 1971 letter tells what the programs did, not their code.</p>
          <ul className="library__list">
            {PRESETS.map((preset) => {
              const text = preset.source(setup.protectedLimit);
              return (
                <li key={preset.id} className="library__item">
                  <strong>{preset.name}</strong>
                  <span>{preset.story}</span>
                  <span className="darwin__hint">{programInfo(text, setup.arenaSize, setup.protectedLimit)}</span>
                  <details>
                    <summary>Read the program</summary>
                    <pre className="darwin__source">{text}</pre>
                  </details>
                  <div className="darwin__row">
                    <button
                      type="button"
                      className="nb-button nb-button--go"
                      onClick={() => {
                        const id = useDarwinStore.getState().newCreature({ ...presetBrain(preset.id), name: `${preset.name} (study)` });
                        setMessage(id === null ? 'Your library is full (100 programs). Delete one first.' : '');
                        if (id !== null) {
                          onOpenBlocks(id);
                          onClose();
                        }
                      }}
                    >
                      Study this creature
                    </button>
                    <button type="button" className="nb-button" onClick={() => add(`${preset.name} (my copy)`, text)}>
                      Copy the code to my programs
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="nb-button"
            onClick={() => {
              onEdit(null);
              onClose();
            }}
          >
            Start a new program from the template
          </button>
        </section>

        <section aria-labelledby="library-mine">
          <h3 id="library-mine">Your programs</h3>
          {programs.length === 0 && <p className="darwin__hint">None yet. Save one from the editor, copy a preset, or import a .txt file.</p>}
          <ul className="library__list">
            {programs.map((program) => (
              <li key={program.id} className="library__item">
                {renaming?.id === program.id ? (
                  <form
                    className="darwin__row"
                    onSubmit={(event) => {
                      event.preventDefault();
                      useDarwinStore.getState().updateProgram(program.id, { name: renaming.name });
                      setRenaming(null);
                    }}
                  >
                    <label>
                      New name <input value={renaming.name} maxLength={40} onChange={(event) => setRenaming({ id: program.id, name: event.target.value })} />
                    </label>
                    <button type="submit" className="nb-button">
                      Rename
                    </button>
                    <button type="button" className="nb-button" onClick={() => setRenaming(null)}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <strong>{program.name}</strong>
                )}
                <span className="darwin__hint">{programInfo(program.text, setup.arenaSize, setup.protectedLimit)}</span>
                <div className="darwin__row">
                  <button
                    type="button"
                    className="nb-button"
                    onClick={() => {
                      if (program.brain !== undefined) onOpenBlocks(program.id);
                      else onEdit(program.id);
                      onClose();
                    }}
                  >
                    {program.brain === undefined ? 'Edit' : 'Edit blocks'}
                  </button>
                  <button type="button" className="nb-button" onClick={() => setRenaming({ id: program.id, name: program.name })}>
                    Rename
                  </button>
                  <button type="button" className="nb-button" onClick={() => useDarwinStore.getState().duplicateProgram(program.id)}>
                    Duplicate
                  </button>
                  <button type="button" className="nb-button" onClick={() => exportProgram(program)}>
                    Export .txt
                  </button>
                  <button type="button" className="nb-button" onClick={() => setDeleting(program)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="library-import">
          <h3 id="library-import">Import</h3>
          <div className="darwin__row">
            <label className="nb-button library__file">
              Choose a .txt file
              <input
                ref={fileRef}
                type="file"
                accept=".txt,text/plain"
                className="library__file-input"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file === undefined) return;
                  if (file.size > 100_000) {
                    setProblems(['The file is too big for a program.']);
                    return;
                  }
                  void file.text().then((text) => importText(text, nameFromFile(file.name)));
                  if (fileRef.current !== null) fileRef.current.value = '';
                }}
              />
            </label>
          </div>
          <label className="library__paste">
            Or paste a program
            <textarea className="darwin__source" rows={6} spellCheck={false} value={paste.text} onChange={(event) => setPaste({ ...paste, text: event.target.value })} />
          </label>
          <div className="darwin__row">
            <label>
              Name <input value={paste.name} maxLength={40} placeholder="Pasted program" onChange={(event) => setPaste({ ...paste, name: event.target.value })} />
            </label>
            <button
              type="button"
              className="nb-button"
              disabled={paste.text.trim() === ''}
              onClick={() => {
                if (importText(paste.text, paste.name || 'Pasted program')) setPaste({ name: '', text: '' });
              }}
            >
              Check and add
            </button>
          </div>
          {problems.length > 0 && (
            <ul className="darwin__errors" role="alert">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <BottomSheet open={deleting !== null} onClose={() => setDeleting(null)} title="Delete this program?">
        <p className="confirm-sheet__text">&quot;{deleting?.name}&quot; will be gone from this device. Export it first if you want to keep a copy.</p>
        <div className="confirm-sheet__buttons">
          <button type="button" className="nb-button nb-button--go" onClick={() => setDeleting(null)}>
            Keep it
          </button>
          <button
            type="button"
            className="nb-button"
            onClick={() => {
              if (deleting !== null) {
                useDarwinStore.getState().deleteProgram(deleting.id);
                setMessage(`Deleted "${deleting.name}".`);
              }
              setDeleting(null);
            }}
          >
            Delete
          </button>
        </div>
      </BottomSheet>
    </Drawer>
  );
}
