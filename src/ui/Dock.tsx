import { useEffect, useMemo, useState } from 'react';
import { getAudio } from '../audio';
import { entriesOf, getSticker } from '../core';
import type { BeltEntry, Direction, SpeciesId, StartFacing, StickerType } from '../core';
import {
  appendSticker,
  canAddSticker,
  canRemoveSticker,
  defaultEntry,
  insertAt,
  moveSticker,
  moveToIndex,
  parseBeltKey,
  removeAt,
  setDirectionAt,
} from '../store/beltModel';
import { useEditorStore, validSelectionIndex } from '../store/editorStore';
import { selectBeltKeyOf, selectHasHammerOf, selectMatchId, selectOpponentId } from '../store/selectors';
import { captureBelt, captureFacing, capturePatience } from '../store/undoModel';
import { useGameStore } from '../store/useGameStore';
import { Belt } from './Belt';
import { DragLayer } from './DragLayer';
import { registerDropHandlers } from './drag/dragController';
import { useDragStore } from './drag/dragStore';
import { Nudge } from './Nudge';
import { SandboxPanel } from './SandboxPanel';
import { SlotPopover } from './SlotPopover';
import { useSpeciesName } from './theme/useSpeciesName';
import { Toybox } from './Toybox';

const KEY_SELECTORS = { PLAYER: selectBeltKeyOf('PLAYER'), ENEMY: selectBeltKeyOf('ENEMY') } as const;
const HAMMER_SELECTORS = { PLAYER: selectHasHammerOf('PLAYER'), ENEMY: selectHasHammerOf('ENEMY') } as const;

const HAMMER = '\u{1F528}';
const MESSAGE_FULL = 'The belt is full! Remove a sticker first.';
const MESSAGE_MIN = 'Keep at least 2 stickers on the belt.';

/** Elements that keep the selection when tapped; a tap anywhere else closes it. */
const KEEP_SELECTION = '.slot, .slot-popover, .sticker-card, .undo-toast';

/**
 * Sticker Belt + Toybox. Tap a slot to select it (it wobbles and a popover offers a direction
 * pad, Move, Remove). Tap a Toybox sticker to add it. Every edit applies at once through the
 * store (which restarts the match) and shows an Undo toast; there is no confirmation step.
 */
export function Dock() {
  const opponentId = useGameStore(selectOpponentId);
  const matchId = useGameStore(selectMatchId);
  const setSpeciesBelt = useGameStore((s) => s.setSpeciesBelt);
  const editTarget = useGameStore((s) => s.editTarget);
  const setEditTarget = useGameStore((s) => s.setEditTarget);
  const matchFresh = useGameStore((s) => s.sim.turnNumber === 0);

  const selection = useEditorStore((s) => s.selection);
  const wobbleSlot = useEditorStore((s) => s.wobbleSlot);
  const wobbleToken = useEditorStore((s) => s.wobbleToken);
  const captionType = useEditorStore((s) => s.captionType);
  const select = useEditorStore((s) => s.select);
  const clearSelection = useEditorStore((s) => s.clearSelection);
  const setCaption = useEditorStore((s) => s.setCaption);
  const showNotice = useEditorStore((s) => s.showNotice);
  const pushUndo = useEditorStore((s) => s.pushUndo);

  const dragging = useDragStore((s) => s.active !== null);
  const [beltElement, setBeltElement] = useState<HTMLOListElement | null>(null);
  const [focusPopover, setFocusPopover] = useState(false);

  const isCustom = opponentId === 'CUSTOM';
  // Presets can't be edited: the store keeps the edit target on the Player outside the sandbox.
  const target: SpeciesId = isCustom ? editTarget : 'PLAYER';
  const targetName = useSpeciesName(target);

  const beltKey = useGameStore(KEY_SELECTORS[target]);
  const hasHammer = useGameStore(HAMMER_SELECTORS[target]);
  const types = useMemo(() => parseBeltKey(beltKey), [beltKey]);

  const selectedIndex = validSelectionIndex(selection, matchId, target, types.length);
  const selectedEntry = selectedIndex === null ? undefined : types[selectedIndex];
  const selectedDirection: Direction | null =
    selectedEntry !== undefined && getSticker(selectedEntry.type).directional ? selectedEntry.direction : null;

  // A selection from another match, species or a slot that no longer exists is dropped.
  useEffect(() => {
    if (selection !== null && selectedIndex === null) clearSelection();
  }, [selection, selectedIndex, clearSelection]);

  /** Closes the selection; when focus was inside the popover, hands it back to the slot. */
  const closeSelection = (restoreFocusTo: number | null): void => {
    const hadFocusInside = document.activeElement?.closest('.slot-popover') != null;
    clearSelection();
    setFocusPopover(false);
    if (restoreFocusTo !== null && hadFocusInside) {
      requestAnimationFrame(() =>
        beltElement?.querySelector<HTMLElement>(`[data-slot-index="${restoreFocusTo}"]`)?.focus(),
      );
    }
  };

  // While a slot is selected: a tap elsewhere or Escape closes it.
  useEffect(() => {
    if (selectedIndex === null) return;
    const index = selectedIndex;
    const onPointerDown = (event: PointerEvent): void => {
      const element = event.target;
      if (element instanceof Element && element.closest(KEEP_SELECTION) !== null) return;
      clearSelection();
      setFocusPopover(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const hadFocusInside = document.activeElement?.closest('.slot-popover') != null;
      clearSelection();
      setFocusPopover(false);
      if (hadFocusInside) {
        requestAnimationFrame(() =>
          beltElement?.querySelector<HTMLElement>(`[data-slot-index="${index}"]`)?.focus(),
        );
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedIndex, beltElement, clearSelection]);

  /** The target's belt as it is right now (not as of the last render). */
  const currentBelt = (): BeltEntry[] => entriesOf(useGameStore.getState().sim.species[target].belt);

  /**
   * Replaces the belt at once. If the store accepts it (it restarts the match), remember the old
   * belt for Undo and keep `keepSelected` selected in the new match. Returns whether it applied.
   */
  const applyBelt = (next: BeltEntry[], keepSelected: number | null, wobble: boolean): boolean => {
    const before = currentBelt();
    const matchBefore = useGameStore.getState().matchId;
    setSpeciesBelt(target, next);
    const matchAfter = useGameStore.getState().matchId;
    if (matchAfter === matchBefore) return false; // the store ignored it
    pushUndo(captureBelt(target, before, Date.now()), Date.now());
    if (keepSelected === null) clearSelection();
    else select({ index: keepSelected, matchId: matchAfter, species: target }, { wobble });
    return true;
  };

  const applyFacing = (facing: StartFacing): void => {
    const game = useGameStore.getState();
    const previous = game.facing[target];
    game.setFacing(target, facing);
    if (useGameStore.getState().matchId === game.matchId) return;
    pushUndo(captureFacing(target, previous, Date.now()), Date.now());
    clearSelection();
  };

  const applyPatience = (misses: number): void => {
    const game = useGameStore.getState();
    const previous = game.sim.species[target].maxPeekMisses;
    game.setPatience(target, misses);
    if (useGameStore.getState().matchId === game.matchId) return;
    pushUndo(capturePatience(target, previous, Date.now()), Date.now());
    clearSelection();
  };

  const selectSlot = (index: number, viaKeyboard: boolean): void => {
    if (selectedIndex === index) {
      closeSelection(null);
      return;
    }
    select({ index, matchId, species: target }, { wobble: true });
    setFocusPopover(viaKeyboard);
    const entry = types[index];
    if (entry !== undefined) setCaption(entry.type);
  };

  const addSticker = (type: StickerType): void => {
    setCaption(type);
    const current = currentBelt();
    if (!canAddSticker(current.length)) {
      showNotice(MESSAGE_FULL);
      getAudio().play('notAllowed');
      return;
    }
    // The new slot is selected and wobbles; a directional one opens its direction pad right away.
    // Sounds play after the edit: the edit restarts the match, which cancels pending sounds.
    if (applyBelt(appendSticker(current, defaultEntry(type)), current.length, true)) getAudio().play('stickerAdd');
  };

  const changeDirection = (direction: Direction): void => {
    if (selectedIndex === null) return;
    if (applyBelt(setDirectionAt(currentBelt(), selectedIndex, direction), selectedIndex, false)) getAudio().play('uiTap');
  };

  const moveSelected = (delta: -1 | 1): void => {
    if (selectedIndex === null) return;
    const to = selectedIndex + delta;
    if (applyBelt(moveSticker(currentBelt(), selectedIndex, to), to, false)) getAudio().play('uiTap');
  };

  const removeSelected = (): void => {
    if (selectedIndex === null) return;
    if (!canRemoveSticker(types.length)) {
      showNotice(MESSAGE_MIN);
      getAudio().play('notAllowed');
      return;
    }
    if (applyBelt(removeAt(currentBelt(), selectedIndex), null, false)) getAudio().play('stickerRemove');
  };

  // Drops from the drag layer come back here, so a drag edits the belt exactly like a tap does.
  useEffect(() => {
    registerDropHandlers({
      rules: () => {
        const length = currentBelt().length;
        return { canAdd: canAddSticker(length), canRemove: canRemoveSticker(length), filled: length };
      },
      onMove: (from, to) => {
        if (applyBelt(moveToIndex(currentBelt(), from, to), to, false)) getAudio().play('stickerDrop');
      },
      onInsert: (at, type) => {
        setCaption(type);
        if (applyBelt(insertAt(currentBelt(), at, defaultEntry(type)), at, true)) getAudio().play('stickerDrop');
      },
      onTrash: (index) => {
        if (applyBelt(removeAt(currentBelt(), index), null, false)) getAudio().play('stickerRemove');
      },
      onBlocked: (reason) => {
        showNotice(reason === 'FULL' ? MESSAGE_FULL : MESSAGE_MIN);
        getAudio().play('notAllowed');
      },
    });
    return () => registerDropHandlers(null);
  });

  const hint = hasHammer ? '' : target === 'PLAYER' ? `Add a ${HAMMER} to bonk bad guys!` : `${targetName} have no ${HAMMER} yet!`;
  // In the sandbox, before the first turn, an idle caption explains the tile tap.
  const idleCaption = isCustom && matchFresh ? `Tap a tile to set where ${targetName} start!` : '';

  return (
    <section className="sticker-dock" aria-label="Sticker belt and toybox">
      <Nudge hint={hint} idleCaption={idleCaption} captionType={captionType} />
      <Belt
        species={target}
        selectedIndex={selectedIndex}
        wobbleSlot={wobbleSlot}
        wobbleToken={wobbleToken}
        onSelect={selectSlot}
        onPreviewSlot={(index) => {
          const entry = types[index];
          if (entry !== undefined) setCaption(entry.type);
        }}
        showSize={!isCustom}
        listRef={setBeltElement}
      />
      {selectedIndex !== null && selectedEntry !== undefined && !dragging && (
        <SlotPopover
          type={selectedEntry.type}
          index={selectedIndex}
          beltElement={beltElement}
          direction={selectedDirection}
          canMoveLeft={selectedIndex > 0}
          canMoveRight={selectedIndex < types.length - 1}
          canRemove={canRemoveSticker(types.length)}
          takeFocus={focusPopover}
          onDirection={changeDirection}
          onMoveLeft={() => moveSelected(-1)}
          onMoveRight={() => moveSelected(1)}
          onRemove={removeSelected}
          onDone={() => closeSelection(selectedIndex)}
        />
      )}
      <Toybox full={!canAddSticker(types.length)} onAdd={addSticker} onPreview={setCaption} />
      {isCustom && (
        <SandboxPanel target={target} onTarget={setEditTarget} onFacing={applyFacing} onPatience={applyPatience} />
      )}
      <DragLayer />
    </section>
  );
}


