import { useGameStore } from '../store/useGameStore';

export function HudOverlay() {
  const status = useGameStore((state) => state.status);
  const reset = useGameStore((state) => state.reset);

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '24px',
        boxSizing: 'border-box',
        color: '#ffffff',
        fontFamily: 'sans-serif',
      }}
    >
      <div>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>
          3D Puzzle Baseline
        </h1>
        <p style={{ margin: '4px 0 0 0', opacity: 0.7, fontSize: '0.9rem' }}>
          Status: {status}
        </p>
      </div>

      <div>
        <button
          type="button"
          onClick={reset}
          style={{
            pointerEvents: 'auto',
            padding: '10px 18px',
            backgroundColor: '#1f2937',
            color: '#f9fafb',
            border: '1px solid #374151',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '0.875rem',
            fontWeight: 500,
          }}
        >
          Reset Game
        </button>
      </div>
    </div>
  );
}
