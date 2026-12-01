import { ArrowDown, ArrowUp, Check, Plus, Question, Trash } from '@phosphor-icons/react';
import { useState } from 'react';
import type { DragEvent } from 'react';
import { allowedOperandKinds, CONDITION_NAMES, CONDITIONS, CORE_CELLS, KNOBS, opInfoByName, rawProblem } from '../../core/darwin';
import type { Block, BlockOfKind, Condition, CoreCell, OpName, Parent, RawOperand, RawOperandKind } from '../../core/darwin';
import { BLOCK_ICONS } from './blockIcons';
import { OP_CHOICES, OPERAND_LABELS, sentence, shelfEntry } from './workshopModel';

/** One block of the brain (requirement 2.1 to 2.3): icon, sentence, knobs, and the move and remove buttons. */

export interface BlockActions {
  change(next: Block): void;
  move(id: string, direction: -1 | 1): void;
  remove(id: string): void;
  /** Where the tray adds the next block: the end of the brain (null), or inside an If. Choosing the one already chosen goes back to the end. */
  target(parent: Parent, label: string): void;
  /** Where the next block goes now. */
  current: Parent;
  select(id: string): void;
  dragStart(id: string): void;
  drop(parent: Parent, index: number): void;
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" className="stepper__button" aria-label={`${label}: less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </button>
      <output className="stepper__value" aria-live="polite">
        {value}
      </output>
      <button type="button" className="stepper__button" aria-label={`${label}: more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </button>
    </span>
  );
}

const NUMBER_KINDS: readonly RawOperandKind[] = ['number', 'here', 'points', 'cell', 'addressOf'];

function OperandPicker({ label, operand, role, optional, onChange }: {
  label: string;
  operand: RawOperand | null;
  role: Parameters<typeof allowedOperandKinds>[0];
  optional: boolean;
  onChange: (next: RawOperand | null) => void;
}) {
  const kinds = allowedOperandKinds(role);
  if (kinds.length === 0) return null;
  const setKind = (kind: string): void => {
    if (kind === 'none') onChange(null);
    else if (kind === 'named' || kind === 'pointedBy') onChange({ kind, name: operand !== null && 'name' in operand ? operand.name : 'ptr' });
    else onChange({ kind: kind as Exclude<RawOperandKind, 'named' | 'pointedBy'>, n: operand !== null && 'n' in operand ? operand.n : 0 });
  };
  return (
    <span className="block__operand">
      <label>
        {label}{' '}
        <select value={operand?.kind ?? 'none'} onChange={(event) => setKind(event.target.value)}>
          {optional && <option value="none">nothing</option>}
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {OPERAND_LABELS[kind]}
            </option>
          ))}
        </select>
      </label>
      {operand !== null && 'n' in operand && NUMBER_KINDS.includes(operand.kind) && (
        <input
          type="number"
          aria-label={`${label}: ${OPERAND_LABELS[operand.kind]}`}
          value={operand.n}
          step={1}
          onChange={(event) => {
            const n = Math.trunc(Number(event.target.value));
            if (Number.isFinite(n)) onChange({ kind: operand.kind as Exclude<RawOperandKind, 'named' | 'pointedBy'>, n });
          }}
        />
      )}
      {operand !== null && 'name' in operand && (
        <select aria-label={`${label}: which cell`} value={operand.name} onChange={(event) => onChange({ kind: operand.kind as 'named' | 'pointedBy', name: event.target.value as CoreCell })}>
          {CORE_CELLS.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      )}
    </span>
  );
}

function RawKnobs({ block, onChange }: { block: BlockOfKind<'raw'>; onChange: (next: Block) => void }) {
  const info = opInfoByName(block.op);
  const problem = rawProblem(block);
  return (
    <>
      <label>
        Instruction{' '}
        <select
          value={block.op}
          onChange={(event) => {
            const next = opInfoByName(event.target.value);
            if (next === undefined) return;
            onChange({ ...block, op: next.name as OpName, a: next.maxOperands >= 1 ? block.a : null, b: next.maxOperands >= 2 ? block.b : null });
          }}
        >
          {OP_CHOICES.map((choice) => (
            <option key={choice.name} value={choice.name}>
              {choice.name}
            </option>
          ))}
        </select>
      </label>
      {info !== undefined && <p className="darwin__hint block__op-summary">{info.summary}</p>}
      {info !== undefined && info.maxOperands >= 1 && (
        <OperandPicker label="First" operand={block.a} role={info.a} optional={info.minOperands < 1} onChange={(a) => onChange({ ...block, a, b: a === null ? null : block.b })} />
      )}
      {info !== undefined && info.maxOperands >= 2 && block.a !== null && (
        <OperandPicker label="Second" operand={block.b} role={info.b} optional={info.minOperands < 2} onChange={(b) => onChange({ ...block, b })} />
      )}
      {problem !== null && <span className="block__problem">{problem}</span>}
    </>
  );
}

function Knobs({ block, onChange }: { block: Block; onChange: (next: Block) => void }) {
  switch (block.kind) {
    case 'look':
      return <Stepper label="Cells to jump" value={block.step} min={KNOBS.lookStep.min} max={KNOBS.lookStep.max} onChange={(step) => onChange({ ...block, step })} />;
    case 'if':
      return (
        <span className="block__choices" role="radiogroup" aria-label="When">
          {CONDITIONS.map((when: Condition) => (
            <button key={when} type="button" role="radio" aria-checked={block.when === when} className="block__choice" onClick={() => onChange({ ...block, when })}>
              {CONDITION_NAMES[when].replace(/^it is (an? )?/, '')}
            </button>
          ))}
        </span>
      );
    case 'poke':
      return (
        <>
          <Stepper label="Cells deeper" value={block.distance} min={KNOBS.pokeDistance.min} max={KNOBS.pokeDistance.max} onChange={(distance) => onChange({ ...block, distance })} />
          <label className="darwin__check">
            <input type="checkbox" checked={block.adapt} onChange={(event) => onChange({ ...block, adapt: event.target.checked })} /> Change the distance after a failed poke
          </label>
        </>
      );
    case 'wait':
      return <Stepper label="Steps" value={block.count} min={KNOBS.waitCount.min} max={KNOBS.waitCount.max} onChange={(count) => onChange({ ...block, count })} />;
    case 'raw':
      return <RawKnobs block={block} onChange={onChange} />;
    default:
      return null;
  }
}

export function BlockList({ blocks, parent, depth, actions, selected, highlighted }: {
  blocks: readonly Block[];
  parent: Parent;
  depth: number;
  actions: BlockActions;
  selected: string | null;
  highlighted: ReadonlySet<string>;
}) {
  const allowDrop = (event: DragEvent): void => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };
  return (
    <ol className="brain__list" aria-label={parent === null ? 'Brain' : 'Inside the If'}>
      {blocks.map((block, index) => (
        <BlockCard
          key={block.id}
          block={block}
          index={index}
          count={blocks.length}
          parent={parent}
          depth={depth}
          actions={actions}
          selected={selected}
          highlighted={highlighted}
          onDragOver={allowDrop}
        />
      ))}
      <li
        className="brain__drop"
        onDragOver={allowDrop}
        onDrop={(event) => {
          event.preventDefault();
          actions.drop(parent, blocks.length);
        }}
        aria-hidden="true"
      />
    </ol>
  );
}

function BlockCard({ block, index, count, parent, depth, actions, selected, highlighted, onDragOver }: {
  block: Block;
  index: number;
  count: number;
  parent: Parent;
  depth: number;
  actions: BlockActions;
  selected: string | null;
  highlighted: ReadonlySet<string>;
  onDragOver: (event: DragEvent) => void;
}) {
  const BlockIcon = BLOCK_ICONS[block.kind];
  const entry = shelfEntry(block.kind);
  const [helpOpen, setHelpOpen] = useState(false);
  const name = entry.name;
  const atTop = index === 0 && parent === null;
  const atBottom = index === count - 1 && parent === null;
  const classes = ['block', `block--${block.kind}`, selected === block.id ? 'block--selected' : '', highlighted.has(block.id) ? 'block--lit' : '', actions.current === block.id ? 'block--target' : ''].filter(Boolean).join(' ');
  return (
    <li
      className={classes}
      data-block={block.id}
      onDragOver={onDragOver}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        actions.drop(parent, index);
      }}
    >
      <div className="block__body" onFocusCapture={() => actions.select(block.id)} onClick={() => actions.select(block.id)}>
        <div className="block__head">
          <span
            className="block__handle"
            draggable
            title="Drag to move"
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', block.id);
              actions.dragStart(block.id);
            }}
            aria-hidden="true"
          >
            <BlockIcon size={24} weight="bold" />
          </span>
          <span className="block__sentence">{sentence(block)}</span>
        </div>
        <div className="block__knobs">
          <Knobs block={block} onChange={actions.change} />
        </div>
        <div className="block__tools">
          <button type="button" className="block__tool" aria-label={`What does ${name} do?`} aria-expanded={helpOpen} onClick={() => setHelpOpen((open) => !open)}>
            <Question size={20} weight="bold" aria-hidden="true" />
          </button>
          <button type="button" className="block__tool" aria-label={`Move ${name} up`} disabled={atTop} onClick={() => actions.move(block.id, -1)}>
            <ArrowUp size={20} weight="bold" aria-hidden="true" />
          </button>
          <button type="button" className="block__tool" aria-label={`Move ${name} down`} disabled={atBottom} onClick={() => actions.move(block.id, 1)}>
            <ArrowDown size={20} weight="bold" aria-hidden="true" />
          </button>
          <button type="button" className="block__tool" aria-label={`Remove ${name}`} onClick={() => actions.remove(block.id)}>
            <Trash size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </div>
      {helpOpen && (
        <div className="block__help">
          <p>{entry.help}</p>
          {entry.more !== null && (
            <details className="darwin__details">
              <summary>More about this block</summary>
              <p>{entry.more}</p>
            </details>
          )}
        </div>
      )}
      {block.kind === 'if' && (
        <div className="block__inside">
          <BlockList blocks={block.then} parent={block.id} depth={depth + 1} actions={actions} selected={selected} highlighted={highlighted} />
          {actions.current === block.id && (
            <p className="block__slot" role="status">
              The next block you pick goes here.
            </p>
          )}
          <button
            type="button"
            className={actions.current === block.id ? 'nb-button block__add block__add--on' : 'nb-button block__add'}
            aria-pressed={actions.current === block.id}
            onClick={() => actions.target(block.id, `inside "${sentence(block).replace(/:.*$/, '')}"`)}
          >
            {actions.current === block.id ? <Check size={18} weight="bold" aria-hidden="true" /> : <Plus size={18} weight="bold" aria-hidden="true" />}{' '}
            {actions.current === block.id ? 'Adding inside. Tap to stop' : 'Add a block inside'}
          </button>
        </div>
      )}
    </li>
  );
}
