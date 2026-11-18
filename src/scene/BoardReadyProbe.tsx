import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { notifyBoardLost, notifyBoardReady, watchFirstFrame } from './boardReady';

/**
 * Inside the canvas, renders nothing. Tells the shell when the first frame of the board has been drawn (so the
 * loading screen can leave) and when the WebGL context is lost (so the friendly message can show). Plain
 * `requestAnimationFrame` and a DOM event: no React state and nothing in `useFrame`.
 */
export function BoardReadyProbe() {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const stopWatching = watchFirstFrame(
      gl,
      notifyBoardReady,
      { request: (callback) => window.requestAnimationFrame(callback), cancel: (id) => window.cancelAnimationFrame(id) },
    );
    const canvas = gl.domElement;
    const onLost = (event: Event): void => {
      event.preventDefault(); // lets the browser try to restore it; the message stays up either way
      notifyBoardLost();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    return () => {
      stopWatching();
      canvas.removeEventListener('webglcontextlost', onLost);
    };
  }, [gl]);

  return null;
}
