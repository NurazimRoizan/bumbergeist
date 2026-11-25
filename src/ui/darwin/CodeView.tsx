import { useMemo, useState } from 'react';
import { opInfoByName } from '../../core/darwin';
import type { BlockMap } from '../../core/darwin';
import { blockAtLine, lineInstruction } from './codeViewModel';

/**
 * The generated code (requirement 3.1, 3.2): read-only, grouped by block through the comment banners the compiler
 * writes, the selected block's lines lit, and a tapped line explained in plain words.
 */

export function CodeView({ text, map, selected, onSelect }: { text: string; map: BlockMap; selected: string | null; onSelect: (id: string) => void }) {
  const lines = useMemo(() => text.replace(/\n$/, '').split('\n'), [text]);
  const [explained, setExplained] = useState<number | null>(null);
  const range = selected === null ? undefined : map.lines.find((entry) => entry.blockId === selected);
  const instruction = explained === null ? null : lineInstruction(lines[explained - 1] ?? '');
  const info = instruction === null ? undefined : opInfoByName(instruction);
  return (
    <div className="codeview">
      <p className="darwin__hint">This is what the engine runs. Tap a line to see what it does; the lines of the selected block are lit.</p>
      <ol className="codeview__lines" aria-label="Generated code">
        {lines.map((line, index) => {
          const number = index + 1;
          const lit = range !== undefined && number >= range.from && number <= range.to;
          const banner = line.startsWith('; ') && map.lines.some((entry) => entry.from === number);
          return (
            <li
              key={number}
              className={['codeview__line', lit ? 'codeview__line--lit' : '', banner ? 'codeview__line--banner' : '', explained === number ? 'codeview__line--picked' : ''].filter(Boolean).join(' ')}
              onClick={() => {
                setExplained(number);
                const owner = blockAtLine(map, number);
                if (owner !== null) onSelect(owner);
              }}
            >
              {line === '' ? '\u200b' : line}
            </li>
          );
        })}
      </ol>
      <p className="codeview__explain" role="status">
        {explained === null
          ? ''
          : info === undefined
            ? `Line ${explained} is a label, a note or a setting, not an instruction.`
            : `Line ${explained}, ${info.name}: ${info.summary}`}
      </p>
    </div>
  );
}
