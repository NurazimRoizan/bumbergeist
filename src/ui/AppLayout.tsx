import { useEffect } from 'react';
import { GameCanvas } from '../scene/GameCanvas';
import { attachPlaybackLifecycle } from '../store/lifecycle';
import { useGameStore } from '../store/useGameStore';
import { ArenaAtmosphere, ArenaBackdrop } from './backdrop/ArenaBackdrop';
import { Confetti } from './Confetti';
import { Controls } from './Controls';
import { Header } from './Header';
import { UndoToast } from './UndoToast';
import { Dock } from './Dock';
import { WinnerBanner } from './WinnerBanner';

/** Full-viewport layout: header on top, arena, and the dock (a bottom panel in portrait, a side panel in landscape). */
export function AppLayout() {
  // Auto-pause when the tab is hidden; stop all ticking on unmount.
  useEffect(() => attachPlaybackLifecycle(useGameStore, document), []);

  return (
    <div className="app-layout">
      <Header />
      <main className="arena" data-tour="arena">
        <ArenaBackdrop />
        <GameCanvas />
        <ArenaAtmosphere />
        <Confetti />
        <WinnerBanner />
        <UndoToast />
      </main>
      <footer className="dock">
        <div className="dock__scroll">
          <Dock />
        </div>
        <Controls />
      </footer>
    </div>
  );
}

