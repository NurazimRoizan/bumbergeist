import { ArrowUUpLeft, ArrowUUpRight, Code, Flask, GraduationCap, Lightbulb, PencilSimple, Play, Plus, Shield } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  applyFix,
  brainOutline,
  compile,
  findBlock,
  idMakerAfter,
  insertBlock,
  MAX_HIDE,
  missionById,
  moveBlock,
  moveBlockTo,
  newBlock,
  presetBrain,
  PRESETS,
  removeBlock,
  replaceBlock,
  sizeCap,
} from '../../core/darwin';
import type { Block, BlockKind, Brain, Parent, Problem } from '../../core/darwin';
import type { NextGame } from '../../store/darwinConfig';
import { useDarwinStore } from '../../store/darwinRuntime';
import { BlockList, Stepper } from './BlockCard';
import type { BlockActions } from './BlockCard';
import { BLOCK_ICONS } from './blockIcons';
import { CodeView } from './CodeView';
import { Drawer } from './Drawer';
import { StripPreview } from './EditorPane';
import { useIsWide } from './shellMedia';
import { TestCard } from './TestCard';
import { HIDE_HELP, HIDE_MORE, kindsInBrain, sentence, SHELF, shelfEntry } from './workshopModel';

/**
 * The workshop (specs `darwin-playable` requirements 2 and 3, `darwin-game-shell` requirement 5): build a creature from
 * blocks, as a workbench with three fixed parts. A header row (creature, name, undo, redo, how many cells to hide,
 * Play it, Test, Code), the brain panel, which scrolls by itself, and the tray of blocks along the bottom, with a
 * status line between them (size, tips, and any problem that must be fixed). Test, Code, Advice and Study open as
 * drawers. Every change is saved at once and can be undone. "Edit as code" hands the compiled code to the text editor.
 */

/** The drawers of the workshop. The screen owns which one is open, so only one drawer is ever open. */
export type WorkshopSheet = 'test' | 'code' | 'advice' | 'study';
export type BuildMode = 'blocks' | 'code';

interface Target {
  readonly parent: Parent;
  readonly label: string;
}

const TOP: Target = { parent: null, label: 'at the end of the brain' };

export function Workshop({ onPlay, onEditAsCode, playLabel, testConfig, drawer, onOpenDrawer, onCloseDrawer, mode, onMode }: {
  onPlay: () => void;
  onEditAsCode: (name: string, text: string) => void;
  playLabel: string;
  /** The game a test plays: the mission's, or this creature against the setup's species 2. */
  testConfig: () => NextGame;
  drawer: WorkshopSheet | null;
  onOpenDrawer: (which: WorkshopSheet) => void;
  onCloseDrawer: (which: WorkshopSheet) => void;
  mode: BuildMode;
  onMode: (mode: BuildMode) => void;
}) {
  const programs = useDarwinStore((s) => s.programs);
  const workshop = useDarwinStore((s) => s.workshop);
  const setup = useDarwinStore((s) => s.setup);
  const missionId = useDarwinStore((s) => s.mission);
  const tryBlocks: readonly BlockKind[] = (missionId === null ? undefined : missionById(missionId))?.tryBlocks ?? [];
  const creatures = programs.filter((program) => program.brain !== undefined);
  const program = programs.find((entry) => entry.id === workshop.programId);
  const brain = program?.brain;
  const selectedId = useDarwinStore((s) => s.selectedBlock);
  const setSelected = (id: string | null): void => useDarwinStore.getState().selectBlock(id);
  const selected = brain !== undefined && selectedId !== null && findBlock(brain, selectedId) !== null ? selectedId : null;
  // "Show me" on a result selects a block from outside: bring it into view.
  useEffect(() => {
    if (selected !== null) document.querySelector(`[data-block="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  const [target, setTarget] = useState<Target>(TOP);
  // Choosing "Add a block inside" shows where the block will land, even when that part of the brain is scrolled out of sight.
  useEffect(() => {
    if (target.parent !== null) document.querySelector('.block__slot')?.scrollIntoView({ block: 'nearest' });
  }, [target.parent]);
  const isWide = useIsWide();
  // On a phone the brain is edited in its own full-height drawer, with the block shelf docked under it.
  const [brainOpen, setBrainOpen] = useState(false);
  const seenSelection = useRef(selected);
  useEffect(() => {
    // A block picked from outside (Advice, a result) is shown by opening the brain.
    if (selected !== null && selected !== seenSelection.current && !isWide) setBrainOpen(true);
    seenSelection.current = selected;
  }, [selected, isWide]);
  const [announce, setAnnounce] = useState('');
  const dragging = useRef<string | null>(null);

  const cap = sizeCap(setup.arenaSize);
  const result = useMemo(() => (brain === undefined ? null : compile(brain, { protectedLimit: setup.protectedLimit, sizeCap: cap })), [brain, setup.protectedLimit, cap]);

  const edit = (change: (current: Brain) => Brain, message?: string): void => {
    useDarwinStore.getState().editBrain(change);
    if (message !== undefined) setAnnounce(message);
  };
  const nameOf = (id: string): string => {
    const block = brain === undefined ? null : findBlock(brain, id);
    return block === null ? 'the block' : shelfEntry(block.kind).name;
  };

  const actions: BlockActions = {
    change: (next) => edit((current) => replaceBlock(current, next)),
    move: (id, direction) => edit((current) => moveBlock(current, id, direction), `Moved ${nameOf(id)} ${direction === -1 ? 'up' : 'down'}.`),
    remove: (id) => {
      edit((current) => removeBlock(current, id), `Removed ${nameOf(id)}.`);
      if (target.parent === id) setTarget(TOP);
    },
    current: target.parent,
    target: (parent, label) => {
      // The same button again goes back to the end of the brain.
      if (parent === target.parent) {
        setTarget(TOP);
        setAnnounce(`The next block goes ${TOP.label}.`);
        return;
      }
      setTarget({ parent, label });
      setAnnounce(`The next block goes ${label}. Pick one below.`);
    },
    select: setSelected,
    dragStart: (id) => {
      dragging.current = id;
    },
    drop: (parent, index) => {
      const id = dragging.current;
      dragging.current = null;
      if (id !== null) edit((current) => moveBlockTo(current, id, parent, index), `Moved ${nameOf(id)}.`);
    },
  };

  const add = (kind: BlockKind): void => {
    if (brain === undefined) return;
    const block: Block = newBlock(kind, idMakerAfter(brain));
    const into = target.parent !== null && findBlock(brain, target.parent) !== null ? target.parent : null;
    edit((current) => insertBlock(current, into, Number.MAX_SAFE_INTEGER, block), `Added ${shelfEntry(kind).name} ${into === null ? TOP.label : target.label}.`);
    setSelected(block.id);
  };

  if (brain === undefined || program === undefined) {
    return (
      <div className="workshop">
        <div className="workshop__empty">
          <h3>Build a creature</h3>
          <p>Snap blocks together to tell your creature what to do: look around, attack enemies, copy itself into free space, hide. No code needed.</p>
          <button type="button" className="nb-button nb-button--go" onClick={() => useDarwinStore.getState().newCreature()}>
            <Plus size={22} weight="bold" aria-hidden="true" /> New creature
          </button>
          {creatures.length > 0 && <CreaturePicker creatures={creatures} value={null} />}
          <button type="button" className="nb-button" aria-haspopup="dialog" onClick={() => onOpenDrawer('study')}>
            <GraduationCap size={22} weight="bold" aria-hidden="true" /> Study
          </button>
        </div>
        <StudyDrawer open={drawer === 'study'} onClose={() => onCloseDrawer('study')} onDone={() => onCloseDrawer('study')} />
      </div>
    );
  }

  const problems = result?.problems ?? [];
  const errors = problems.filter((problem) => problem.severity === 'error');
  const tips = problems.length - errors.length;
  const size = result === null ? null : result.size;
  const canPlay = result !== null && result.ok;
  const highlighted = new Set(problems.map((problem) => problem.blockId).filter((id): id is string => id !== null));
  const nowHidden = Math.min(brain.hide, setup.protectedLimit, size ?? brain.hide);
  const used = kindsInBrain(brain);
  const sizeText = size === null ? 'Fix the problems to see the size.' : `Body: ${size} of ${cap} cells${size > cap ? ', too big for this arena' : ''}.`;
  const statusText = `${sizeText}${errors.length > 0 ? ` ${errors.length} to fix.` : ''}${tips > 0 ? ` ${tips} ${tips === 1 ? 'tip' : 'tips'}.` : ''}`;

  /** The same status in a few words, for a small phone screen. */
  const shortStatus = [size === null ? 'Needs fixes' : `${size} of ${cap} cells`, errors.length > 0 ? `${errors.length} to fix` : '', tips > 0 ? `${tips} ${tips === 1 ? 'tip' : 'tips'}` : ''].filter((part) => part !== '').join(' \u00b7 ');

  const show = (id: string): void => {
    setSelected(id);
    if (drawer === 'advice') onCloseDrawer('advice');
  };
  const fix = (problem: Problem): void => {
    const change = problem.fix;
    if (change !== undefined) edit((current) => applyFix(current, change, idMakerAfter(current)), 'Fixed.');
  };

  const brainPanel = (
    <div className="brain-panel">
      <div className="workshop__hide-help">
        <p className="darwin__hint">{HIDE_HELP}</p>
        <p className="darwin__meta">
          {nowHidden} of {setup.protectedLimit} allowed
        </p>
        <details className="darwin__details">
          <summary>More about hiding</summary>
          <p>{HIDE_MORE}</p>
        </details>
      </div>
      <section className="brain" aria-labelledby="brain-title">
        <h3 id="brain-title">Brain</h3>
        <p className="darwin__hint">Runs top to bottom, then starts over.</p>
        {brain.steps.length === 0 && <p className="darwin__hint">Empty. Add a block below, Look around is a good first one.</p>}
        <BlockList blocks={brain.steps} parent={null} depth={0} actions={actions} selected={selected} highlighted={highlighted} />
      </section>
      <details className="darwin__details">
        <summary>The brain as text</summary>
        <ol className="workshop__outline">
          {brainOutline(brain, sentence).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </details>
    </div>
  );

  const shelf = (
    <section className={target.parent === null ? 'shelf' : 'shelf shelf--inside'} aria-labelledby="shelf-title">
      <h3 id="shelf-title" className="shelf__title visually-hidden">
        Add a block
      </h3>
      <div className={target.parent === null ? 'shelf__head shelf__head--idle' : 'shelf__head'}>
        <p className="darwin__hint shelf__target" title={`Next block goes ${target.parent === null ? TOP.label : target.label}.`}>
          Next block goes {target.parent === null ? TOP.label : target.label}.
        </p>
        {target.parent !== null && (
          <button type="button" className="nb-button" onClick={() => setTarget(TOP)}>
            Add at the end instead
          </button>
        )}
      </div>
      <div id="workshop-shelf" className="shelf__tiles" tabIndex={-1}>
        {SHELF.map((entry) => {
          const TileIcon = BLOCK_ICONS[entry.kind];
          // The mission's tag goes away once the block is in the brain.
          const suggested = tryBlocks.includes(entry.kind) && !used.has(entry.kind);
          return (
            <button
              key={entry.kind}
              type="button"
              className={`shelf__tile shelf__tile--${entry.kind}${suggested ? ' shelf__tile--try' : ''}`}
              title={entry.help}
              aria-label={`${entry.name}: ${entry.blurb}${suggested ? '. Worth trying in this mission' : ''}`}
              onClick={() => add(entry.kind)}
            >
              <TileIcon size={24} weight="bold" aria-hidden="true" />
              <strong>{entry.short}</strong>
              <span>{entry.blurb}</span>
              {suggested && <em className="shelf__try">Try this</em>}
            </button>
          );
        })}
      </div>
    </section>
  );

  const outline = brainOutline(brain, sentence);
  const brainCard = (
    <section className="brain-card" aria-labelledby="brain-card-title">
      <div className="brain-card__head">
        <h3 id="brain-card-title">Brain</h3>
        <span className="darwin__meta">{brain.steps.length === 0 ? 'No blocks yet' : `${brain.steps.length} ${brain.steps.length === 1 ? 'block' : 'blocks'}`}</span>
      </div>
      {outline.length === 0 ? (
        <p className="darwin__hint">Empty. Open the brain to add your first block.</p>
      ) : (
        <ol className="brain-card__lines">
          {outline.slice(0, 4).map((line) => (
            <li key={line}>{line}</li>
          ))}
          {outline.length > 4 && <li className="brain-card__more">and {outline.length - 4} more</li>}
        </ol>
      )}
      <button type="button" className="nb-button brain-card__edit" aria-haspopup="dialog" onClick={() => setBrainOpen(true)}>
        <PencilSimple size={22} weight="bold" aria-hidden="true" /> {brain.steps.length === 0 ? 'Add blocks' : 'Edit the brain'}
      </button>
    </section>
  );
  return (
    <div className="workshop">
      <p className="darwin__live" aria-live="polite">
        {announce}
      </p>

      <div className="workshop__header">
        <div className="workshop__top">
          <CreaturePicker creatures={creatures} value={program.id} />
          <label className="workshop__field">
            <span className="workshop__label">Name</span>
            <input value={brain.name} maxLength={40} onChange={(event) => edit((current) => ({ ...current, name: event.target.value }))} />
          </label>
        </div>
        <div className="workshop__row">
          <div className="workshop__hide">
            <Shield size={24} weight="bold" aria-hidden="true" />
            <span>Hide</span>
            <Stepper label="Cells to hide" value={brain.hide} min={0} max={MAX_HIDE} onChange={(hide) => edit((current) => ({ ...current, hide }))} />
            <span className="workshop__cells-word">cells</span>
          </div>
          <div className="workshop__history">
            <button type="button" className="nb-button icon-button" aria-label="Undo" disabled={workshop.past.length === 0} onClick={() => useDarwinStore.getState().undoBrain()}>
              <ArrowUUpLeft size={22} weight="bold" aria-hidden="true" />
            </button>
            <button type="button" className="nb-button icon-button" aria-label="Redo" disabled={workshop.future.length === 0} onClick={() => useDarwinStore.getState().redoBrain()}>
              <ArrowUUpRight size={22} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="workshop__actions">
          <button type="button" className="nb-button nb-button--go" disabled={!canPlay} onClick={onPlay}>
            <Play size={22} weight="bold" aria-hidden="true" /> {playLabel}
          </button>
          <button type="button" className="nb-button" aria-haspopup="dialog" onClick={() => onOpenDrawer('test')}>
            <Flask size={22} weight="bold" aria-hidden="true" /> <span className="workshop__btn-text">Test</span>
          </button>
          <button type="button" className="nb-button" aria-haspopup="dialog" aria-label="Show the code" onClick={() => onOpenDrawer('code')}>
            <Code size={22} weight="bold" aria-hidden="true" /> <span className="workshop__btn-text">Code</span>
          </button>
        </div>
      </div>

      {isWide ? brainPanel : brainCard}

      <section className="workshop__check" aria-label="Size and advice">
        <div className="workshop__statusrow">
          <p className="workshop__size" role="status">
            <span className="workshop__size-long">{statusText}</span>
            <span className="workshop__size-short" aria-hidden="true">{shortStatus}</span>
          </p>
          <div className="workshop__statusbuttons">
            {problems.length > 0 && (
              <button type="button" className="nb-button" aria-haspopup="dialog" onClick={() => onOpenDrawer('advice')}>
                <Lightbulb size={22} weight="bold" aria-hidden="true" /> <span className="workshop__btn-text">Advice</span>
              </button>
            )}
            <button type="button" className="nb-button" aria-haspopup="dialog" onClick={() => onOpenDrawer('study')}>
              <GraduationCap size={22} weight="bold" aria-hidden="true" /> <span className="workshop__btn-text">Study</span>
            </button>
          </div>
        </div>
        {errors.length > 0 && <AdviceList problems={errors.slice(0, 2)} nameOf={nameOf} onShow={show} onFix={fix} />}
        {errors.length > 2 && <p className="darwin__hint">And {errors.length - 2} more to fix. Open Advice to see them.</p>}
      </section>

      {isWide && shelf}

      {!isWide && (
        <Drawer open={brainOpen} onClose={() => setBrainOpen(false)} title="Brain" tall>
          <div className="brain-editor">
            {brainPanel}
            {shelf}
          </div>
        </Drawer>
      )}
      <Drawer open={drawer === 'test'} onClose={() => onCloseDrawer('test')} title="Test">
        <TestCard brain={brain} testConfig={testConfig} onWatch={() => { onCloseDrawer('test'); onPlay(); }} onShowBlock={() => onCloseDrawer('test')} />
      </Drawer>
      <Drawer open={drawer === 'code'} onClose={() => onCloseDrawer('code')} title="Code">
        <div className="drawer-stack">
          <div className="darwin__mode" role="group" aria-label="Build with">
            <button type="button" className="darwin__mode-button" aria-pressed={mode === 'blocks'} onClick={() => onCloseDrawer('code')}>
              Blocks
            </button>
            <button
              type="button"
              className="darwin__mode-button"
              aria-pressed={mode === 'code'}
              onClick={() => {
                onCloseDrawer('code');
                onMode('code');
              }}
            >
              Code editor
            </button>
          </div>
          {result?.ok === true ? (
            <section className="workshop__code" aria-label="Code">
              <CodeView text={result.text} map={result.map} selected={selected} onSelect={setSelected} />
              <button type="button" className="nb-button" onClick={() => onEditAsCode(`${brain.name} (code)`.slice(0, 40), result.text)}>
                Edit as code
              </button>
              <p className="darwin__hint">Edit as code makes a separate text copy. This creature keeps its blocks.</p>
            </section>
          ) : (
            <p className="darwin__hint">Fix the problems to see the code.</p>
          )}
        </div>
      </Drawer>
      <Drawer open={drawer === 'advice'} onClose={() => onCloseDrawer('advice')} title="Advice">
        <div className="drawer-stack">
          <p className="darwin__status">{sizeText}</p>
          {size !== null && size <= cap && result?.ok === true && <StripPreview size={size} entry={0} protectedOffsets={Array.from({ length: nowHidden }, (_, offset) => offset)} />}
          {problems.length === 0 ? <p className="darwin__hint">Nothing to fix. Looks good.</p> : <AdviceList problems={problems} nameOf={nameOf} onShow={show} onFix={fix} />}
        </div>
      </Drawer>
      <StudyDrawer open={drawer === 'study'} onClose={() => onCloseDrawer('study')} onDone={() => onCloseDrawer('study')} />
    </div>
  );
}

function CreaturePicker({ creatures, value }: { creatures: readonly { id: string; name: string }[]; value: string | null }) {
  return (
    <label className="workshop__field">
      <span className="workshop__label">Creature</span>
      <select
        value={value ?? ''}
        onChange={(event) => {
          if (event.target.value === 'new') useDarwinStore.getState().newCreature();
          else useDarwinStore.getState().openCreature(event.target.value === '' ? null : event.target.value);
        }}
      >
        {value === null && <option value="">Pick one</option>}
        {creatures.map((creature) => (
          <option key={creature.id} value={creature.id}>
            {creature.name}
          </option>
        ))}
        <option value="new">New creature</option>
      </select>
    </label>
  );
}

/** The advice for the brain: each tip or problem with a way to see its block and, when there is one, a fix. */
function AdviceList({ problems, nameOf, onShow, onFix }: { problems: readonly Problem[]; nameOf: (id: string) => string; onShow: (id: string) => void; onFix: (problem: Problem) => void }) {
  return (
    <ul className="advice">
      {problems.map((problem, index) => (
        <li key={`${problem.blockId ?? 'brain'}-${index}`} className={`advice__item advice__item--${problem.severity}`}>
          <span>
            <strong>{problem.severity === 'error' ? 'Must fix' : 'Tip'}</strong>
            {problem.blockId !== null ? ` (${nameOf(problem.blockId)})` : ''}: {problem.message}
          </span>
          {problem.blockId !== null && (
            <button type="button" className="nb-button" onClick={() => problem.blockId !== null && onShow(problem.blockId)}>
              Show me
            </button>
          )}
          {problem.fix !== undefined && (
            <button type="button" className="nb-button" onClick={() => onFix(problem)}>
              {problem.fixLabel ?? 'Fix it'}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** "Study this creature" (requirement 4.6): opens a preset as a brain the player owns. */
function StudyDrawer({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }): ReactNode {
  return (
    <Drawer open={open} onClose={onClose} title="Study a famous creature">
      <div className="drawer-stack">
        <p className="darwin__hint">Opens a copy as blocks, so you can see how it works and change it.</p>
        <div className="darwin__row">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="nb-button"
              title={preset.story}
              onClick={() => {
                useDarwinStore.getState().newCreature({ ...presetBrain(preset.id), name: `${preset.name} (study)` });
                onDone();
              }}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>
    </Drawer>
  );
}
