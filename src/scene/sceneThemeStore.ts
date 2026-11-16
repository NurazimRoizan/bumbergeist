import { create } from 'zustand';
import { useThemeStore } from '../store/themeStore';
import type { ThemeId } from '../ui/theme/themes';

/**
 * The theme the 3D scene is showing. It follows `themeStore.themeId` with a delay: on a switch the old
 * models shrink away first, then this changes, then the new ones grow (themed-critters design section 6).
 * Everything in the scene that picks a model, texture or style by theme reads THIS, never `themeId`.
 * Setting it from an animation callback is a normal React update, outside `useFrame`.
 */
export interface SceneThemeState {
  sceneThemeId: ThemeId;
  setSceneThemeId(id: ThemeId): void;
}

export const useSceneThemeStore = create<SceneThemeState>()((set) => ({
  sceneThemeId: useThemeStore.getState().themeId,
  setSceneThemeId: (id) => set({ sceneThemeId: id }),
}));
// TEMPORARY (until themed-critters task 6.1): follow the theme at once. The swap animation replaces this with the lagging update.
useThemeStore.subscribe((state) => {
  if (state.themeId !== useSceneThemeStore.getState().sceneThemeId) useSceneThemeStore.getState().setSceneThemeId(state.themeId);
});
