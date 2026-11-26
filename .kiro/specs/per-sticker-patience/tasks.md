# Implementation Plan: Patience per sticker

- [x] 1. Data model and engine
  - [x] 1.1 `patience` on `BeltEntry` / `Sticker`, `PEEK_TYPES`, `makeBelt`, `entriesOf`, `validateBelt`, `BELT_BAD_PATIENCE`; tests
  - [x] 1.2 `probe` uses the slot's tries; tests (two slots with different tries, unchanged behaviour without it, replay of existing level solutions)
- [x] 2. Store and persistence
  - [x] 2.1 `beltModel`: `SlotModel.patience`, `setPatienceAt`, belt key `~N`; tests
  - [x] 2.2 Remove the saved preference and the Critter-wide control's store wiring; saved belts keep a valid `patience`; tests
- [x] 3. UI
  - [x] 3.1 Tries stepper in `SlotPopover` and `SlotEditor` for peek stickers; slot badge uses the slot's tries
  - [x] 3.2 Remove `PatienceControl` and the sandbox panel's patience stepper; reword the copy; tests
- [x] 4. Final check: whole suite, `tsc -b`, `oxlint`; amend `peek-from-head` requirement 3 with a pointer
