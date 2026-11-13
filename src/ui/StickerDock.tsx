import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { getSticker } from '../core';
import type { BeltEntry, Direction, SpeciesId, StartFacing, StickerType } from '../core';
import {
  appendSticker,
  canAddSticker,
  canRemoveSticker,
  defaultEntry,
  moveSticker,
  needsRestartWarning,
  parseBeltKey,
  removeAt,
  setDirectionAt,
} from '../store/beltModel';
import {
  selectBeltKeyOf,
  selectHasHammerOf,
  selectMatchId,
  selectOpponentId,
  selectPlayback,
} from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { Belt } from './Belt';
import { FacingSwitch } from './FacingSwitch';
import { PatienceStepper } from './PatienceStepper';
import { RestartWarning } from './RestartWarning';
import { SlotActions } from './SlotActions';
import { SpeciesSwitch } from './SpeciesSwitch';
import { Toybox } from './Toybox';

const KEY_SELECTORS = { PLAYER: selectBeltKeyOf('PLAYER'), ENEMY: selectBeltKeyOf('ENEMY') } as const;
const HAMMER_SELECTORS = { PLAYER: selectHasHammerOf('PLAYER'), ENEMY: selectHasHammerOf('ENEMY') } as const;

/** A full replacement belt (plus which slot to keep selected once it is applied), or a start-facing change. */
type PendingEdit =
  | { kind: 'BELT'; nextTypes: BeltEntry[]; keepSelected: number | null }
  | { kind: 'FACING'; facing: StartFacing }
  | { kind: 'PATIENCE'; misses: number };

interface Selection {
  index: number;
  /** The match the selection was made in; a new match drops it. */
  matchId: number;
  species: SpeciesId;
}

/**
 * Sticker Belt + Toybox. Tapping a slot selects it, then the action bar can move
 * or remove it. Every edit becomes a complete new belt, applied through the store.
 * Edits restart the match, so while a match is in progress they first ask for
 * confirmation (and the match pauses meanwhile).
 */
export function StickerDock() {
  const playback = useGameStore(selectPlayback);
  const opponentId = useGameStore(selectOpponentId);
  const matchId = useGameStore(selectMatchId);
  const setSpeciesBelt = useGameStore((s) => s.setSpeciesBelt);
  const setFacing = useGameStore((s) => s.setFacing);
  const setPatience = useGameStore((s) => s.setPatience);
  const pause = useGameStore((s) => s.pause);
  const play = useGameStore((s) => s.play);

  const editTarget = useGameStore((s) => s.editTarget);
  const setEditTarget = useGameStore((s) => s.setEditTarget);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [pending, setPending] = useState<PendingEdit | null>(null);
  const [wasPlaying, setWasPlaying] = useState(false);
  const [captionType, setCaptionType] = useState<StickerType | null>(null);

  const isCustom = opponentId === 'CUSTOM';
  // Presets can't be edited: the store keeps the edit target on the Player outside the sandbox.
  const target: SpeciesId = isCustom ? editTarget : 'PLAYER';

  const beltKey = useGameStore(KEY_SELECTORS[target]);
  const hasHammer = useGameStore(HAMMER_SELECTORS[target]);
  const types = useMemo(() => parseBeltKey(beltKey), [beltKey]);

  // A selection only lasts within one match, one species and a valid slot.
  const selectedIndex =
    selected !== null &&
    selected.matchId === matchId &&
    selected.species === target &&
    selected.index < types.length
      ? selected.index
      : null;
  if (selected !== null && selectedIndex === null) setSelected(null);

  const selectedEntry = selectedIndex === null ? undefined : types[selectedIndex];
  const selectedDirection: Direction | null =
    selectedEntry !== undefined && getSticker(selectedEntry.type).directional ? selectedEntry.direction : null;

  // Reset (or a finished match) resolves an open confirmation. Adjusting state
  // during render is React's recommended way to reset state when an input changes.
  if (pending !== null && !needsRestartWarning(playback)) setPending(null);

  const applyEdit = (edit: PendingEdit): void => {
    if (edit.kind === 'PATIENCE') {
      setPatience(target, edit.misses);
      setSelected(null);
      return;
    }
    if (edit.kind === 'FACING') {
      setFacing(target, edit.facing);
      setSelected(null);
      return;
    }
    setSpeciesBelt(target, edit.nextTypes);
    // A successful edit starts a new match; keep the moved sticker selected in it.
    const newMatchId = useGameStore.getState().matchId;
    if (edit.keepSelected !== null && newMatchId !== matchId) {
      setSelected({ index: edit.keepSelected, matchId: newMatchId, species: target });
    } else {
      setSelected(null);
    }
  };

  const requestEdit = (edit: PendingEdit): void => {
    if (!needsRestartWarning(playback)) {
      applyEdit(edit);
      return;
    }
    setWasPlaying(playback === 'playing');
    if (playback === 'playing') pause();
    setPending(edit);
  };

  const confirm = (): void => {
    if (pending) applyEdit(pending);
    setPending(null);
  };

  const cancel = (): void => {
    setPending(null);
    if (wasPlaying) play();
  };

  const selectSlot = (index: number): void => {
    if (selectedIndex === index) {
      setSelected(null);
      return;
    }
    setSelected({ index, matchId, species: target });
    const entry = types[index];
    if (entry !== undefined) setCaptionType(entry.type);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && pending === null && selectedIndex !== null) setSelected(null);
  };

  const confirming = pending !== null;
  const matchFresh = useGameStore((s) => s.sim.turnNumber === 0);
  // In the sandbox, before the first turn, an idle caption explains the tile tap.
  const startHint = isCustom && matchFresh ? `Tap a tile to set where ${target === 'PLAYER' ? 'Blue Blobs' : 'Orange Spikes'} start!` : '';
  const caption = captionType === null ? startHint : getSticker(captionType).tooltip;
  const targetName = target === 'PLAYER' ? 'Blue Blobs' : 'Orange Spikes';

  return (
    // The section handles Escape for keyboard users; the real controls inside are native buttons.
    <section className="sticker-dock" aria-label="Sticker belt and toybox" onKeyDown={onKeyDown}>
      <div className="dock__status">
        <p className="dock__hint" role="status">
          {hasHammer ? '' : target === 'PLAYER' ? 'Add a 🔨 to bonk bad guys!' : `${targetName} have no 🔨 yet!`}
        </p>
        <p className="dock__caption">{caption}</p>
      </div>
      <Belt
        species={target}
        selectedIndex={selectedIndex}
        onSelect={selectSlot}
        locked={confirming}
        showSize={!isCustom}
        trailing={
          <>
            {isCustom && <SpeciesSwitch target={target} onChange={setEditTarget} disabled={confirming} />}
            {isCustom && (
              <PatienceStepper
                species={target}
                disabled={confirming}
                onChange={(misses) => requestEdit({ kind: 'PATIENCE', misses })}
              />
            )}
            {isCustom && (
              <FacingSwitch
                species={target}
                disabled={confirming}
                onChange={(facing) => requestEdit({ kind: 'FACING', facing })}
              />
            )}
          </>
        }
      />
      {confirming ? (
        <RestartWarning onRestart={confirm} onKeepPlaying={cancel} />
      ) : selectedIndex !== null ? (
        <SlotActions
          canMoveLeft={selectedIndex > 0}
          canMoveRight={selectedIndex < types.length - 1}
          canRemove={canRemoveSticker(types.length)}
          direction={selectedDirection}
          onDirection={(direction: Direction) =>
            requestEdit({
              kind: 'BELT',
              nextTypes: setDirectionAt(types, selectedIndex, direction),
              keepSelected: selectedIndex,
            })
          }
          onMoveLeft={() =>
            requestEdit({ kind: 'BELT', nextTypes: moveSticker(types, selectedIndex, selectedIndex - 1), keepSelected: selectedIndex - 1 })
          }
          onMoveRight={() =>
            requestEdit({ kind: 'BELT', nextTypes: moveSticker(types, selectedIndex, selectedIndex + 1), keepSelected: selectedIndex + 1 })
          }
          onRemove={() => requestEdit({ kind: 'BELT', nextTypes: removeAt(types, selectedIndex), keepSelected: null })}
        />
      ) : (
        <Toybox
          disabled={!canAddSticker(types.length)}
          onAdd={(type) => {
            setCaptionType(type);
            requestEdit({ kind: 'BELT', nextTypes: appendSticker(types, defaultEntry(type)), keepSelected: null });
          }}
          onPreview={setCaptionType}
        />
      )}
    </section>
  );
}
