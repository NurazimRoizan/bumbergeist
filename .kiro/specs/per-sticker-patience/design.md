# Design: Patience per sticker

## D1. Data model

- `core/types.ts`: `BeltEntry.patience?: number`, `Sticker.patience?: number` (readonly). `EngineError` gains `{ code: 'BELT_BAD_PATIENCE'; index: number }`.
- `core/stickers.ts`: `PEEK_TYPES = ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN']` and `isPeekType`. `makeBelt` copies `patience` for a peek entry only (same pattern as `direction`: a spread when present, so catalog objects are reused when there is nothing to add). `entriesOf` emits `{ type, direction, patience }` only when `patience !== undefined`. `validateBelt` checks it with `MIN_PEEK_PATIENCE` and `MAX_PEEK_PATIENCE`.
- Why optional and absent by default: every existing belt keeps its exact shape (`toEqual` tests, saved data, level solutions), and "default" stays one rule in one place (the species' `maxPeekMisses`).

## D2. Engine

`rules/peek.ts`: `probe` receives the slot (`Sticker`) and uses `slot.patience ?? state.species[critter.species].maxPeekMisses` where it compared `missStreak` with `maxPeekMisses`. Nothing else changes.

## D3. Store and belt model

- `store/beltModel.ts`: `SlotModel.patience: number | null` (own value or null), `setPatienceAt(entries, index, misses, defaultTries)` returns a new belt (a value equal to `defaultTries`, or null, removes the own value; non-peek slots and out-of-range indexes return the belt unchanged), `toBeltKey`/`parseBeltKey` carry `~N`.
- `useGameStore`: remove the saved player preference (`patiencePreference.ts` and its tests, `withSavedPatience`, the save inside `setPatience`); `setPatience(species, n)` stays sandbox-only for the species default if anything still needs it (check usages; remove it if nothing does, together with its undo kind). Campaign and daily matches use the level's or puzzle's `playerPatience` as the default again.
- A selector for a slot's effective tries: own value, else the species patience (`selectPatienceOf`).
- Saved belts: `parseBelt` in `campaign/progress.ts` and the daily storage keep a valid `patience` and drop an invalid one.

## D4. UI

- `SlotPopover` (desktop) and `SlotEditor` (phone panel) get a "tries" row for peek stickers, between the direction pad and the actions, using the same stepper look as `PatienceStepper` (icon first, `🔎`, minus/plus, `aria-disabled` at the ends). It is a presentational component in its own file; the Dock owns the handler and goes through `applyBelt` (so undo, match restart, wobble and focus behave like any belt edit).
- `Slot.tsx`: the `misses/tries` badge reads the slot's effective tries.
- Remove `PatienceControl` from the Dock and delete the component; remove the patience stepper from `SandboxPanel` (its copy in `SandboxSheet` about "the patience back to how they began" is reworded).

## D5. Risks

- Belt keys appear in several selectors and in tutorial matching (`FIXED_KEY`): the `~N` suffix only appears when set, so lesson keys are unchanged.
- Sandbox users who relied on the Critter-wide stepper now set each peek separately: that is the request.
