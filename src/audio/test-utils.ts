/**
 * A fake `AudioContext` for tests in the node environment (themed-audio design section 8). It records every
 * node, every connect/disconnect and every parameter automation call, and plays nothing. Time only moves when
 * the test calls `advance`, which fires `onended` for sources whose stop time has passed (like a real context).
 */
import type {
  AudioContextLike,
  BufferLike,
  BufferSourceLike,
  CompressorLike,
  FilterLike,
  GainLike,
  NodeLike,
  OscillatorLike,
  ParamLike,
  SourceLike,
  VisibilitySource,
} from './engineTypes';

export type AutomationKind = 'set' | 'linear' | 'exp' | 'cancel';

export interface Automation {
  readonly kind: AutomationKind;
  readonly value: number;
  readonly time: number;
}

export class FakeParam implements ParamLike {
  value: number;
  readonly events: Automation[] = [];

  constructor(value: number) {
    this.value = value;
  }

  setValueAtTime(value: number, time: number): void {
    this.events.push({ kind: 'set', value, time });
    this.value = value;
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.events.push({ kind: 'linear', value, time });
    this.value = value;
  }

  exponentialRampToValueAtTime(value: number, time: number): void {
    if (value <= 0) throw new RangeError('exponential ramp to a value <= 0');
    this.events.push({ kind: 'exp', value, time });
    this.value = value;
  }

  cancelScheduledValues(time: number): void {
    this.events.push({ kind: 'cancel', value: this.value, time });
  }
}

export type FakeNodeKind = 'gain' | 'oscillator' | 'bufferSource' | 'filter' | 'compressor' | 'destination';

export class FakeNode implements NodeLike {
  readonly kind: FakeNodeKind;
  readonly outputs: NodeLike[] = [];
  disconnected = false;
  connectCount = 0;
  disconnectCount = 0;

  constructor(kind: FakeNodeKind) {
    this.kind = kind;
  }

  connect(destination: NodeLike): NodeLike {
    this.outputs.push(destination);
    this.connectCount += 1;
    this.disconnected = false;
    return destination;
  }

  disconnect(): void {
    this.outputs.length = 0;
    this.disconnected = true;
    this.disconnectCount += 1;
  }
}

export class FakeGain extends FakeNode implements GainLike {
  readonly gain = new FakeParam(1);
  constructor() {
    super('gain');
  }
}

export class FakeFilter extends FakeNode implements FilterLike {
  type: BiquadFilterType = 'lowpass';
  readonly frequency = new FakeParam(350);
  readonly Q = new FakeParam(1);
  constructor() {
    super('filter');
  }
}

export class FakeCompressor extends FakeNode implements CompressorLike {
  readonly threshold = new FakeParam(-24);
  readonly knee = new FakeParam(30);
  readonly ratio = new FakeParam(12);
  readonly attack = new FakeParam(0.003);
  readonly release = new FakeParam(0.25);
  constructor() {
    super('compressor');
  }
}

abstract class FakeSource extends FakeNode implements SourceLike {
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  ended = false;
  onended: ((event: Event) => unknown) | null = null;
  readonly owner: FakeAudioContext;

  constructor(kind: FakeNodeKind, owner: FakeAudioContext) {
    super(kind);
    this.owner = owner;
  }

  start(when = 0): void {
    if (this.startedAt !== null) throw new Error('start called twice');
    this.startedAt = when;
  }

  stop(when = 0): void {
    if (this.startedAt === null) throw new Error('stop before start');
    // A later stop() replaces the earlier one, as in Web Audio.
    this.stoppedAt = when;
  }

  /** Called by the context's clock. */
  tick(now: number): void {
    if (this.ended || this.stoppedAt === null || now < this.stoppedAt) return;
    this.ended = true;
    this.onended?.(new Event('ended'));
  }
}

export class FakeOscillator extends FakeSource implements OscillatorLike {
  type: OscillatorType = 'sine';
  readonly frequency = new FakeParam(440);
  readonly detune = new FakeParam(0);
  constructor(owner: FakeAudioContext) {
    super('oscillator', owner);
  }
}

export class FakeBuffer implements BufferLike {
  private readonly data: Float32Array;
  constructor(length: number) {
    this.data = new Float32Array(length);
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

export class FakeBufferSource extends FakeSource implements BufferSourceLike {
  buffer: BufferLike | null = null;
  loop = false;
  constructor(owner: FakeAudioContext) {
    super('bufferSource', owner);
  }
}

export class FakeAudioContext implements AudioContextLike {
  currentTime = 0;
  readonly sampleRate = 8000;
  state: AudioContextState = 'suspended';
  readonly destination = new FakeNode('destination');
  /** Every node created, in order (not the destination). */
  readonly nodes: FakeNode[] = [];
  resumeCalls = 0;
  suspendCalls = 0;
  closeCalls = 0;

  private track<T extends FakeNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  createGain(): FakeGain {
    return this.track(new FakeGain());
  }
  createOscillator(): FakeOscillator {
    return this.track(new FakeOscillator(this));
  }
  createBufferSource(): FakeBufferSource {
    return this.track(new FakeBufferSource(this));
  }
  createBiquadFilter(): FakeFilter {
    return this.track(new FakeFilter());
  }
  createDynamicsCompressor(): FakeCompressor {
    return this.track(new FakeCompressor());
  }
  createBuffer(_channels: number, length: number): FakeBuffer {
    return new FakeBuffer(length);
  }

  resume(): Promise<void> {
    this.resumeCalls += 1;
    if (this.state !== 'closed') this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.suspendCalls += 1;
    if (this.state !== 'closed') this.state = 'suspended';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closeCalls += 1;
    this.state = 'closed';
    return Promise.resolve();
  }

  /** Moves the clock forward and ends every source whose stop time has passed. */
  advance(seconds: number): void {
    this.currentTime += seconds;
    for (const node of [...this.nodes]) {
      if (node instanceof FakeSource) node.tick(this.currentTime);
    }
  }

  sources(): (FakeOscillator | FakeBufferSource)[] {
    return this.nodes.filter((n): n is FakeOscillator | FakeBufferSource => n instanceof FakeOscillator || n instanceof FakeBufferSource);
  }

  /** Nodes that are still connected somewhere. */
  connectedNodes(): FakeNode[] {
    return this.nodes.filter((n) => n.outputs.length > 0);
  }
}

/** A controllable page visibility. */
export const fakeVisibility = (): VisibilitySource & { setHidden(hidden: boolean): void; listeners(): number } => {
  let hidden = false;
  const listeners = new Set<() => void>();
  return {
    isHidden: () => hidden,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setHidden(next) {
      hidden = next;
      for (const listener of [...listeners]) listener();
    },
    listeners: () => listeners.size,
  };
};

/** A fake audio setup: the context, a factory that hands it out, and how often the factory ran. */
export const fakeAudio = () => {
  const ctx = new FakeAudioContext();
  let created = 0;
  return {
    ctx,
    createContext: (): FakeAudioContext => {
      created += 1;
      return ctx;
    },
    created: () => created,
  };
};

/** A seeded, deterministic random generator for pitch variation and noise in tests (the backdrop's mulberry32). */
export { seededRandom as seeded } from '../ui/backdrop/backdropConfig';
