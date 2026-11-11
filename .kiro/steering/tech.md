---
inclusion: always
---
# Tech Stack & Critical Rules
- **Stack**: TypeScript (strict), Vite, React, Three.js, `@react-three/fiber` (R3F), `@react-three/drei`, Zustand, `animejs`, Vitest.
- **R3F + Anime.js Rule (CRITICAL)**: Never bind reactive React/Zustand state directly to `<mesh position={...} rotation={...}>` JSX props if that mesh is also animated imperatively via `animejs`. Mutate `meshRef.current.position` / `rotation` via `animejs` and only use initial/reset positions in JSX props to prevent React re-renders from snapping or overwriting active tweens.
- **No State Updates in Render Loop**: Never call React `setState` or trigger Zustand re-renders inside R3F's `useFrame` hook.
- **Strict Type Safety**: No `any` types.
