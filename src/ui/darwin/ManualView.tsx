import type { ReactNode } from 'react';
import { useDarwinStore } from '../../store/darwinRuntime';
import { isDirty } from './editorModel';
import { MANUAL, TERMS, type ManualBlock, type TermId } from './manual';

/** A term of art with its meaning as a tooltip (requirement 11.2); the Manual's "Words" section has them all. */
export function Term({ id, children }: { id: TermId; children: ReactNode }) {
  return (
    <abbr className="darwin__term" title={TERMS[id]}>
      {children}
    </abbr>
  );
}

function Block({ block, onTry }: { block: ManualBlock; onTry: (text: string) => void }) {
  switch (block.kind) {
    case 'p':
      return <p>{block.text}</p>;
    case 'list':
      return (
        <ul className="read-list read-list--dots">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case 'code':
      return (
        <figure className="manual__code">
          {block.caption !== undefined && <figcaption>{block.caption}</figcaption>}
          <pre className="darwin__source">{block.text}</pre>
          {block.tryIt === true && (
            <button type="button" className="nb-button" onClick={() => onTry(block.text)}>
              Put this in the editor
            </button>
          )}
        </figure>
      );
    case 'table':
      return (
        <table className="darwin__table manual__table">
          <thead>
            <tr>
              {block.head.map((cell) => (
                <th key={cell} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row) => (
              <tr key={row.join('|')}>
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={cell} scope="row">
                      <code>{cell}</code>
                    </th>
                  ) : (
                    <td key={cell}>{cell}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      );
  }
}

/** The Manual (requirement 8.3): the rules in plain words, the language, every instruction, a tutorial, the differences. */
export function Manual({ onOpenEditor }: { onOpenEditor: () => void }) {
  const editor = useDarwinStore((s) => s.editor);
  const dirty = isDirty(editor.text, editor.savedText, editor.name, editor.savedName);
  const tryIt = (text: string): void => {
    if (dirty) return;
    useDarwinStore.getState().openInEditor(null, text);
    onOpenEditor();
  };
  return (
    <article className="manual" aria-label="Manual">
      <nav aria-label="Manual sections">
        <ul className="manual__toc">
          {MANUAL.map((section) => (
            <li key={section.id}>
              {/* A button, not a #link: a hash change fires popstate, which the history sync takes for Back. */}
              <button
                type="button"
                className="manual__toc-link"
                onClick={() => {
                  const target = document.getElementById(`manual-${section.id}`);
                  target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  target?.querySelector<HTMLElement>('h3')?.focus();
                }}
              >
                {section.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {dirty && <p className="darwin__hint">Save or throw away your editor changes to use "Put this in the editor".</p>}
      {MANUAL.map((section) => (
        <section key={section.id} id={`manual-${section.id}`} className="manual__section">
          <h3 tabIndex={-1}>{section.title}</h3>
          {section.blocks.map((block, index) => (
            <Block key={`${section.id}:${index}`} block={block} onTry={tryIt} />
          ))}
        </section>
      ))}
    </article>
  );
}
