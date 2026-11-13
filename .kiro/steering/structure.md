---
inclusion: always
---
# Project Structure
- `src/core/`: Pure TypeScript puzzle engine, grid math, and validation rules. Must remain 100% framework-agnostic (no React or Three.js imports) for fast unit testing with Vitest.
- `src/store/`: Zustand store bridging `src/core/` logic with the 3D scene and 2D UI.
- `src/scene/`: React Three Fiber (`@react-three/fiber` & `@react-three/drei`) 3D scene and mesh components.
- `src/audio/`: Framework-agnostic sound layer. Synthesized sound effects and ambience built with the Web Audio API (recipes are pure data), an engine, and the wiring that listens to the stores. May import `src/core/`, `src/store/` and `src/scene/effects.ts`; `src/core/` never imports it. The mute/volume control component lives in `src/ui/`.
- `src/ui/`: Standard 2D React overlay components for HUD, menus, and controls.
