import { GameCanvas } from './scene/GameCanvas';
import { HudOverlay } from './ui/HudOverlay';

export function App() {
  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <GameCanvas />
      <HudOverlay />
    </div>
  );
}

export default App;
