import { describe, expect, it, vi } from 'vitest';
import { notifyBoardLost, notifyBoardReady, setBoardReadyHandlers, watchFirstFrame } from './boardReady';

/** A frame scheduler the test steps by hand. */
function manualFrames() {
  let nextId = 1;
  const queue = new Map<number, () => void>();
  return {
    scheduler: {
      request(callback: () => void) {
        const id = nextId++;
        queue.set(id, callback);
        return id;
      },
      cancel(id: number) {
        queue.delete(id);
      },
    },
    step() {
      const callbacks = [...queue.values()];
      queue.clear();
      for (const cb of callbacks) cb();
    },
    get waiting() {
      return queue.size;
    },
  };
}

describe('watchFirstFrame', () => {
  it('waits for the renderer to draw, then one more frame, then reports once', () => {
    const frames = manualFrames();
    const gl = { info: { render: { frame: 0 } } };
    const onReady = vi.fn();
    watchFirstFrame(gl, onReady, frames.scheduler);
    frames.step();
    frames.step();
    expect(onReady).not.toHaveBeenCalled();
    gl.info.render.frame = 1;
    frames.step(); // sees the frame
    expect(onReady).not.toHaveBeenCalled();
    frames.step(); // the extra animation frame
    expect(onReady).toHaveBeenCalledTimes(1);
    frames.step();
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(frames.waiting).toBe(0);
  });

  it('stops when told to, and then never reports', () => {
    const frames = manualFrames();
    const gl = { info: { render: { frame: 0 } } };
    const onReady = vi.fn();
    const stop = watchFirstFrame(gl, onReady, frames.scheduler);
    stop();
    gl.info.render.frame = 5;
    frames.step();
    frames.step();
    expect(onReady).not.toHaveBeenCalled();
    expect(frames.waiting).toBe(0);
  });

  it('stopping between the sighting and the extra frame also cancels', () => {
    const frames = manualFrames();
    const gl = { info: { render: { frame: 1 } } };
    const onReady = vi.fn();
    const stop = watchFirstFrame(gl, onReady, frames.scheduler);
    frames.step();
    stop();
    frames.step();
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe('board ready handlers', () => {
  it('calls the registered handlers and does nothing without them', () => {
    const ready = vi.fn();
    const lost = vi.fn();
    expect(() => notifyBoardReady()).not.toThrow();
    setBoardReadyHandlers({ ready, lost });
    notifyBoardReady();
    notifyBoardLost();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(lost).toHaveBeenCalledTimes(1);
    setBoardReadyHandlers(null);
    notifyBoardReady();
    expect(ready).toHaveBeenCalledTimes(1);
  });
});
