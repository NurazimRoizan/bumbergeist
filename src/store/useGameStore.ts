import { create } from 'zustand';

export type GameStatus = 'idle' | 'playing' | 'won';

export interface GameState {
  status: GameStatus;
  setStatus: (status: GameStatus) => void;
  reset: () => void;
}

export const useGameStore = create<GameState>((set) => ({
  status: 'idle',
  setStatus: (status) => set({ status }),
  reset: () => set({ status: 'idle' }),
}));
