import { useEffect, useMemo, useState } from 'react';
import { getAudio } from '../audio';
import { MAX_BELT_LENGTH, entriesOf, getSticker } from '../core';
import type { BeltEntry, Direction, SpeciesId, StartFacing, StickerType } from '../core';
import {
  appendSticker,
  canAddSticker,
  canEditTries,
  canRemoveSticker,
  critterSizeText,
  defaultEntry,
  insertAt,
  moveSticker,
  moveToIndex,
  parseBeltKey,
  removeAt,
  setDirectionAt,
  setPatienceAt,
} from '../store/beltModel';
import { useEditorStore, validSelectionIndex } from '../store/editorStore';
import { selectBeltKeyOf, selectHasHammerOf, selectMatchId, selectOpponentId, selectPlayback } from '../store/selectors';
import { captureBelt, captureFacing } from '../store/undoModel';
import { useGameStore } from '../store/useGameStore';
import { Belt } from './Belt';
import { DragLayer } from './DragLayer';
import { registerDropHandlers } from './drag/dragController';
import { useDragStore } from './drag/dragStore';
import { Nudge } from './Nudge';
import { PickerPanel } from './PickerPanel';
import { SandboxPanel } from './SandboxPanel';
import { usePhoneLayout } from './phone/usePhoneLayout';
import { SHORT_TIPS } from './phone/shortTips';
import { SlotEditor, SlotMoves } from './SlotEditor';
import { SlotPopover } from './SlotPopover';
import { useSpeciesName } from './theme/useSpeciesName';
import { Toybox } from './Toybox';
import { useStickerAvailability } from './campaign/useStickerAvailability';
import { LOCKED_MESSAGE } from '../campaign/availability';
import { stickerName } from './stickerCopy';

const KEY_SELECTORS = { PLAYER: selectBeltKeyOf('PLAYER'), ENEMY: selectBeltKeyOf('ENEMY') } as const;
const HAMMER_SELECTORS = { PLAYER: selectHasHammerOf('PLAYER'), ENEMY: selectHasHammerOf('ENEMY') } as const;

const HAMMER = '\u{1F528}';
const MESSAGE_FULL = 'The belt is full! Remove a sticker first.';
const MESSAGE_NOT_TODAY = "Not in today's puzzle. Try the others!";
const MESSAGE_MIN = 'Keep at least 2 stickers on the belt.';

/** Elements that keep the selection when tapped; a tap anywhere else closes it. */
const KEEP_SELECTION = '.slot, .slot-popover, .sticker-card, .undo-toast';
/** The same on the phone layout: the picker panel replaces the popover, and the belt, the sandbox tabs and the remove badge are part of editing. */
const KEEP_PHONE = '.slot, .slot-remove, .slot-moves, .picker-panel, .sandbox__tabs, .undo-toast';
/** Where focus can sit while a slot's options are open (the popover on wide screens, the editor on phones). */
const OPTIONS = '.slot-popover, .picker-panel, .slot-moves';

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
  const pickerOpen = useEditorStore((s) => s.pickerOpen);
  const pickerSeen = useEditorStore((s) => s.pickerSeen);
  const directionOpen = useEditorStore((s) => s.directionOpen);
  const openPicker = useEditorStore((s) => s.openPicker);
  const closePicker = useEditorStore((s) => s.closePicker);
  const setCaption = useEditorStore((s) => s.setCaption);
  const showNotice = useEditorStore((s) => s.showNotice);
  // A campaign level limits the stickers (D91): locked cards say why when tapped.
  const availability = useStickerAvailability();
  const dailyOnBoard = useGameStore((s) => s.opponentId === 'DAILY');
  const beltLimit = useGameStore((s) => s.beltLimit ?? MAX_BELT_LENGTH);
  const explainLocked = (_type: StickerType, state: 'locked' | 'undiscovered'): void =>
    showNotice(dailyOnBoard ? MESSAGE_NOT_TODAY : LOCKED_MESSAGE[state]);
  const pushUndo = useEditorStore((s) => s.pushUndo);

  const dragging = useDragStore((s) => s.active !== null);
  const phone = usePhoneLayout();
  const playing = useGameStore((s) => selectPlayback(s) === 'playing');
  const [beltElement, setBeltElement] = useState<HTMLOListElement | null>(null);
  const [focusPopover, setFocusPopover] = useState(false);

  const isCustom = opponentId === 'CUSTOM';
  // Presets can't be edited: the store keeps the edit target on the Player outside the sandbox.
  const target: SpeciesId = isCustom ? editTarget : 'PLAYER';
  const targetName = useSpeciesName(target);

  const beltKey = useGameStore(KEY_SELECTORS[target]);
  const hasHammer = useGameStore(HAMMER_SELECTORS[target]);
  const types = useMemo(() => parseBeltKey(beltKey), [beltKey]);

  // The species default tries (the level's, or 8): what a peek slot without its own number uses.
  const defaultTries = useGameStore((s) => s.sim.species[target].maxPeekMisses);

  const selectedIndex = validSelectionIndex(selection, matchId, target, types.length);
  const selectedEntry = selectedIndex === null ? undefined : types[selectedIndex];
  const selectedDirection: Direction | null =
    selectedEntry !== undefined && getSticker(selectedEntry.type).directional ? selectedEntry.direction : null;

  // The tries row: a peek sticker outside a tutorial lesson, showing the slot's own number or the default.
  const selectedTries = selectedEntry !== undefined && canEditTries(selectedEntry.type, opponentId) ? (selectedEntry.patience ?? defaultTries) : null;

  // A selection from another match, species or a slot that no longer exists is dropped.
  useEffect(() => {
    if (selection !== null && selectedIndex === null) clearSelection();
  }, [selection, selectedIndex, clearSelection]);

  /** Closes the selection; when focus was inside the popover, hands it back to the slot. */
  const closeSelection = (restoreFocusTo: number | null): void => {
    const hadFocusInside = document.activeElement?.closest(OPTIONS) != null;
    clearSelection();
    setFocusPopover(false);
    if (restoreFocusTo !== null && hadFocusInside) {
      requestAnimationFrame(() =>
        beltElement?.querySelector<HTMLElement>(`[data-slot-index="${restoreFocusTo}"]`)?.focus(),
      );
    }
  };

  /** Phone layout: closes the panel (cards and cross) and the selection; focus goes back to the belt if it was inside. */
  const closePanel = (): void => {
    const hadFocusInside = document.activeElement?.closest(OPTIONS) != null;
    const index = selectedIndex;
    clearSelection();
    closePicker();
    setFocusPopover(false);
    if (hadFocusInside) {
      requestAnimationFrame(() =>
        (index === null
          ? beltElement?.querySelector<HTMLElement>('.slot--empty-button')
          : beltElement?.querySelector<HTMLElement>(`[data-slot-index="${index}"]`)
        )?.focus(),
      );
    }
  };

  // While a slot is selected or the phone panel is open: a tap elsewhere or Escape closes it.
  const panelOpen = phone && pickerOpen;
  useEffect(() => {
    if (selectedIndex === null && !panelOpen) return;
    const index = selectedIndex;
    const keep = phone ? KEEP_PHONE : KEEP_SELECTION;
    const onPointerDown = (event: PointerEvent): void => {
      const element = event.target;
      if (element instanceof Element && element.closest(keep) !== null) return;
      clearSelection();
      setFocusPopover(false);
      if (phone) closePicker();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const hadFocusInside = document.activeElement?.closest(OPTIONS) != null;
      clearSelection();
      setFocusPopover(false);
      if (phone) closePicker();
      if (hadFocusInside) {
        requestAnimationFrame(() =>
          (index === null
            ? beltElement?.querySelector<HTMLElement>('.slot--empty-button')
            : beltElement?.querySelector<HTMLElement>(`[data-slot-index="${index}"]`)
          )?.focus(),
        );
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedIndex, panelOpen, phone, beltElement, clearSelection, closePicker]);

  // Pressing Play (even from the keyboard) closes the panel so the whole board shows.
  useEffect(() => {
    if (!playing || !phone) return;
    clearSelection();
    closePicker();
  }, [playing, phone, clearSelection, closePicker]);
  /** The target's belt as it is right now (not as of the last render). */
  const currentBelt = (): BeltEntry[] => entriesOf(useGameStore.getState().sim.species[target].belt);

  /**
   * Replaces the belt at once. If the store accepts it (it restarts the match), remember the old
   * belt for Undo and keep `keepSelected` selected in the new match (`keepEditor`: and the phone editor open).
   * Returns whether it applied.
   */
  const applyBelt = (next: BeltEntry[], keepSelected: number | null, wobble: boolean, keepEditor = false): boolean => {
    const before = currentBelt();
    const matchBefore = useGameStore.getState().matchId;
    setSpeciesBelt(target, next);
    const matchAfter = useGameStore.getState().matchId;
    if (matchAfter === matchBefore) return false; // the store ignored it
    pushUndo(captureBelt(target, before, Date.now()), Date.now());
    if (keepSelected === null) clearSelection();
    else select({ index: keepSelected, matchId: matchAfter, species: target }, { wobble, direction: keepEditor });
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

  const selectSlot = (index: number, viaKeyboard: boolean): void => {
    const entry = types[index];
    // On a phone, tapping a directional slot shows its direction cross in the panel; adding a sticker does not.
    const opensCross = phone && entry !== undefined && (getSticker(entry.type).directional || canEditTries(entry.type, opponentId));
    if (selectedIndex === index) {
      if (opensCross && !directionOpen) {
        select({ index, matchId, species: target }, { direction: true });
        setFocusPopover(viaKeyboard);
        return;
      }
      closeSelection(null);
      return;
    }
    select({ index, matchId, species: target }, { wobble: true, direction: opensCross });
    setFocusPopover(viaKeyboard);
    if (entry !== undefined) setCaption(entry.type);
  };

  /** Phone layout: an empty slot opens the sticker picker. */
  const openPickerFromSlot = (viaKeyboard: boolean): void => {
    openPicker();
    setFocusPopover(viaKeyboard);
  };

  const addSticker = (type: StickerType): void => {
    setCaption(type);
    const current = currentBelt();
    if (!canAddSticker(current.length, beltLimit)) {
      showNotice(MESSAGE_FULL);
      getAudio().play('notAllowed');
      return;
    }
    // The new slot is selected and wobbles; a directional one opens its direction pad right away.
    // Sounds play after the edit: the edit restarts the match, which cancels pending sounds.
    if (applyBelt(appendSticker(current, defaultEntry(type)), current.length, true)) {
      getAudio().play('stickerAdd');
      if (phone && !canAddSticker(current.length + 1, beltLimit)) closePicker(); // the belt is full: nothing more to pick
    }
  };

  const changeDirection = (direction: Direction): void => {
    if (selectedIndex === null) return;
    if (applyBelt(setDirectionAt(currentBelt(), selectedIndex, direction), selectedIndex, false)) {
      getAudio().play('uiTap');
      // On a phone one tap on the cross is the whole job: the editor closes and the sticker cards come back (D38).
      if (phone) closeSelection(selectedIndex);
    }
  };

  const changeTries = (tries: number): void => {
    if (selectedIndex === null) return;
    // One tap on the phone is not the whole job (unlike a direction), so the editor stays open for more.
    if (applyBelt(setPatienceAt(currentBelt(), selectedIndex, tries, defaultTries), selectedIndex, false, true)) getAudio().play('uiTap');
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
        return { canAdd: canAddSticker(length, beltLimit), canRemove: canRemoveSticker(length), filled: length };
      },
      onMove: (from, to) => {
        if (applyBelt(moveToIndex(currentBelt(), from, to), to, false)) getAudio().play('stickerDrop');
      },
      onInsert: (at, type) => {
        setCaption(type);
        if (applyBelt(insertAt(currentBelt(), at, defaultEntry(type)), at, true)) {
          getAudio().play('stickerDrop');
          if (phone && !canAddSticker(currentBelt().length, beltLimit)) closePicker();
        }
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

  // The Mega Bonk tip is not shown when a daily puzzle does not allow Mega Bonk (D101): it would point at a locked card.
  const hammerLocked = dailyOnBoard && availability.BONK_HAMMER !== 'usable';
  const hint = hasHammer || hammerLocked ? '' : target === 'PLAYER' ? `Add a ${HAMMER} to bonk bad guys!` : `${targetName} have no ${HAMMER} yet!`;
  // In the sandbox, before the first turn, an idle caption explains the tile tap.
  const idleCaption = isCustom && matchFresh ? `Tap a tile to set where ${targetName} start!` : '';

  // Phone layout: the cross shows after a tap on a directional slot; otherwise the cards, while the picker is open.
  const showCross = phone && selectedEntry !== undefined && (selectedDirection !== null || selectedTries !== null) && directionOpen && !dragging;
  const showCards = phone && pickerOpen && !showCross;
  const panelText = showCross
    ? `${stickerName(selectedEntry.type)}: ${selectedDirection === null ? 'how many tries?' : 'which way?'}`
    : captionType !== null
      ? SHORT_TIPS[captionType]
      : hint !== ''
        ? hint
        : 'Tap a sticker to add it!';

  const nudge = (
    <Nudge
      hint={phone ? '' : hint}
      idleCaption={phone && (showCross || showCards) ? '' : idleCaption}
      captionType={phone ? null : captionType}
    />
  );

  return (
    <section className="sticker-dock" aria-label="Sticker belt and toybox">
      {phone ? (
        <div className="overlay-stack">
          {nudge}
          {(showCross || showCards) && (
            <PickerPanel
              label={showCross ? 'Slot options' : 'Sticker picker'}
              text={panelText}
              sizeText={`Size ${types.length}`}
              sizeLabel={critterSizeText(types.length)}
              takeFocus={focusPopover && showCards}
              onClose={closePanel}
            >
              {showCross ? (
                <SlotEditor
                  type={selectedEntry.type}
                  direction={selectedDirection}
                  tries={selectedTries}
                  takeFocus={focusPopover}
                  onDirection={changeDirection}
                  onTries={changeTries}
                  onSame={() => closeSelection(selectedIndex)}
                />
              ) : (
                <Toybox full={!canAddSticker(types.length, beltLimit)} availability={availability} onAdd={addSticker} onPreview={setCaption} onLocked={explainLocked} />
              )}
            </PickerPanel>
          )}
        </div>
      ) : (
        nudge
      )}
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
        onRemoveSelected={phone ? removeSelected : undefined}
        canRemove={canRemoveSticker(types.length)}
        onOpenPicker={phone ? openPickerFromSlot : undefined}
        pulseEmpty={phone && !pickerSeen && !pickerOpen}
      />
      {phone && selectedIndex !== null && (
        <SlotMoves
          canMoveLeft={selectedIndex > 0}
          canMoveRight={selectedIndex < types.length - 1}
          onMoveLeft={() => moveSelected(-1)}
          onMoveRight={() => moveSelected(1)}
        />
      )}
      {!phone && selectedIndex !== null && selectedEntry !== undefined && !dragging && (
        <SlotPopover
          type={selectedEntry.type}
          index={selectedIndex}
          beltElement={beltElement}
          direction={selectedDirection}
          tries={selectedTries}
          canMoveLeft={selectedIndex > 0}
          canMoveRight={selectedIndex < types.length - 1}
          canRemove={canRemoveSticker(types.length)}
          takeFocus={focusPopover}
          onDirection={changeDirection}
          onTries={changeTries}
          onMoveLeft={() => moveSelected(-1)}
          onMoveRight={() => moveSelected(1)}
          onRemove={removeSelected}
          onDone={() => closeSelection(selectedIndex)}
        />
      )}
      {!phone && <Toybox full={!canAddSticker(types.length, beltLimit)} availability={availability} onAdd={addSticker} onPreview={setCaption} onLocked={explainLocked} />}
      {isCustom && (
        <SandboxPanel target={target} onTarget={setEditTarget} onFacing={applyFacing} />
      )}
      <DragLayer />
    </section>
  );
}


