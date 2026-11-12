import { useEffect } from 'react';
import { GameCanvas } from '../scene/GameCanvas';
import { attachPlaybackLifecycle } from '../store/lifecycle';
import { useGameStore } from '../store/useGameStore';
import { Confetti } from './Confetti';
import { Controls } from './Controls';
import { Header } from './Header';
import { StickerDock } from './StickerDock';
import { WinnerBanner } from './WinnerBanner';

/** Full-viewport layout: header 10% / arena 55% / bottom dock 35%. */
export function AppLayout() {
  // Auto-pause when the tab is hidden; stop all ticking on unmount.
  useEffect(() => attachPlaybackLifecycle(useGameStore, document), []);

  return (
    <div className="app-layout">
      <Header />
      <main className="arena">
        <GameCanvas />
        <Confetti />
        <WinnerBanner />
      </main>
      <footer className="dock">
        <StickerDock />
        <Controls />
      </footer>
    </div>
  );
}
