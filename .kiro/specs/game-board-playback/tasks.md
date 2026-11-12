# Implementation Plan: Game Store, Board View & Playback Controls

Order is chosen so each step is testable on its own; tasks 1-3 are pure TypeScript with Vitest. The first visually testable milestone is the end of task 6 (`npm run dev`).

- [x] 1. Clock and store
  - [x] 1.1 Create `src/store/clock.ts` (`createClock` with injectable timer; `start` always stops first) with `clock.test.ts` using fake timers
    - _Requirements: 2.6, 2.7, 10.1_
  - [x] 1.2 Rewrite `src/store/useGameStore.ts` (replace template `GameStatus`): state, `play/pause/togglePlay/step/cycleSpeed/reset`, internal `tick`, `published {seq, effect, state}`, `subscribeWithSelector` middleware
    - Default match: Player `PEEK_HOP, BONK_HAMMER, CLONE_EGG` vs Level 1
    - _Requirements: 1, 2, 3, 5.1_
  - [x] 1.3 Add `selectOpponent`, `addSticker`, `removeStickerAt`, `setPlayerBelt` (all via core `setBelt`, reset to `idle`, invalid belts ignored)
    - _Requirements: 4_
  - [x] 1.4 Write `useGameStore.test.ts`: transitions table incl. ignored cases, single interval after rapid toggling, speed intervals 600/300/120 and mid-play change, finish stops clock, reset/opponent/belt changes stop clock, no stale ticks, `seq` monotonic and reset, long-run lock holder is never both
    - _Requirements: 10.2_

- [x] 2. Selectors and view model
  - [x] 2.1 Create `src/store/selectors.ts` (primitive selectors: round, maxRounds, tiles per species, lock holder, winner, playback, speed)
    - _Requirements: 8.1, 8.3_
  - [x] 2.2 Create `src/store/viewModel.ts` (`buildCellViews`, `areGridAdjacent`, badge priority LOCKED > SHIELDED > SLEEPING, dead critters not drawn) with `viewModel.test.ts` covering row-end and ring-seam wraps
    - _Requirements: 6.1-6.5, 10.3_

- [x] 3. Tokens, layout shell and controls (DOM)
  - [x] 3.1 Add `src/ui/tokens.ts` and CSS variables/neobrutalist button styles in `src/index.css` (cream background, `3px solid #111`, hard shadows, pressed translate)
    - _Requirements: 9.5_
  - [x] 3.2 Create `AppLayout.tsx` (`100dvh` grid 10/55/35), `Controls.tsx` (▶/⏸, ⏭, ⚡ 1x/2x/4x, ↺; 64px targets; aria-labels; disabled states), `Header.tsx` (opponent select, `Round X / 60`, territory bar, lock indicator), `WinnerBanner.tsx`
    - _Requirements: 8, 9_
  - [x] 3.3 Wire lifecycle: stop clock on unmount, auto-pause on `visibilitychange` hidden
    - _Requirements: 10.5_
  - [x] 3.4 Delete template `HudOverlay.tsx`; update `App.tsx`
    - _Requirements: 9.6_

- [x] 4. Board scene (static render)
  - [x] 4.1 Create `boardLayout.ts` (`cellToWorld`) and replace `GameCanvas.tsx`: fixed tilted camera that frames the board for any aspect, lights, no OrbitControls
    - _Requirements: 6.1, 6.7_
  - [x] 4.2 Create `TileGrid.tsx` (64 `RoundedBox` tiles, static positions, reactive color only)
    - _Requirements: 6.2, 6.6_
  - [x] 4.3 Create `CritterLayer.tsx`: segment meshes with refs per cell, joints from `viewModel`, eyes and status badges via drei `<Html>`; `(!)` pulse
    - _Requirements: 6.3-6.5_
  - [x] 4.4 Delete template `SampleTile.tsx`
    - _Requirements: 9.6_

- [x] 5. Effect animations
  - [x] 5.1 Create `effects.ts` (pure effect → animation plan; durations capped to 80% of tick) with a small test
    - _Requirements: 7.9_
  - [x] 5.2 Create `EffectPlayer.tsx`: `useGameStore.subscribe` on `published`, play each `seq` once, `settleAll()` before each effect and on reset; animate only refs via `animejs`
    - _Requirements: 5.2-5.4, 7.10_
  - [x] 5.3 Implement the effect visuals: peek ring and `?`, stolen-lock flash, `BONK!` and pop-out, fizzle wobble, hatch pop-in, cramped shake, shell pop, slide tween/bump, `Zzz`
    - _Requirements: 7.1-7.8_

- [x] 6. Integration and verification
  - [x] 6.1 Run `npx tsc -b`, `npm test`, `npm run lint`, `npm run build`
    - _Requirements: 10.4_
  - [x] 6.2 Manual check with `npm run dev`: each level plays to a winner; Step spam at 4x leaves no stuck transforms; speed change mid-play; reset mid-play; portrait and landscape iPad sizes show no scroll
    - _Requirements: 7.10, 9.4_

- [ ] 7. Out of scope (next spec: Sticker Belt & Toybox UI)
  - Sticker palette, belt slots, tap-to-add/remove UI, "Critter Size: X Tiles", no-hammer hint
  - Audio, confetti, campaign progression
