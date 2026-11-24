import type { GameEvent, GameEventKind, PopulationPoint } from '../../core/darwin';

/** Pure helpers for the event log, the population graph and the keyboard shortcut (darwin-1961 task 5). */

export const LOG_KINDS: readonly GameEventKind[] = ['kill', 'claim', 'control', 'exterminated', 'probe', 'end'];
export const LOG_KIND_LABELS: Readonly<Record<GameEventKind, string>> = {
  kill: 'Kills',
  claim: 'Claims',
  control: 'Control changes',
  exterminated: 'Removals',
  probe: 'Probes',
  end: 'End',
};
export const PAUSE_KINDS: readonly GameEventKind[] = ['kill', 'claim', 'control', 'exterminated'];
export const PAUSE_LABELS: Readonly<Record<string, string>> = {
  kill: 'the first kill',
  claim: 'the first claim',
  control: 'the first change of control',
  exterminated: 'the first removal',
};

/** The species an event belongs to (who acted), or null for the end. */
export const eventSpecies = (event: GameEvent, speciesOf: (id: number) => number | null): number | null => {
  switch (event.kind) {
    case 'probe':
    case 'kill':
    case 'claim':
      return event.species;
    case 'control':
      return speciesOf(event.to);
    case 'exterminated':
      return event.species;
    case 'end':
      return null;
  }
};

/** The cell an event is about, to select it when the player clicks the log line. */
export const eventCell = (event: GameEvent): number | null => {
  switch (event.kind) {
    case 'probe':
    case 'kill':
      return event.loc;
    case 'claim':
      return event.origin;
    case 'control':
      return event.loc;
    case 'exterminated':
      return event.violation.address ?? event.violation.pc;
    case 'end':
      return null;
  }
};

export interface LogFilter {
  /** Species number, or null for all. */
  readonly species: number | null;
  readonly kinds: ReadonlySet<GameEventKind>;
}

/** The newest `limit` events that pass the filter, newest first, and how many passed in all. */
export const filterEvents = (
  events: readonly GameEvent[],
  filter: LogFilter,
  speciesOf: (id: number) => number | null,
  limit = 200,
): { readonly shown: readonly GameEvent[]; readonly matching: number } => {
  const shown: GameEvent[] = [];
  let matching = 0;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (!filter.kinds.has(event.kind)) continue;
    if (filter.species !== null && event.kind !== 'end' && eventSpecies(event, speciesOf) !== filter.species) continue;
    matching += 1;
    if (shown.length < limit) shown.push(event);
  }
  return { shown, matching };
};

export interface GraphLine {
  readonly species: number;
  /** SVG polyline points in a box of `width` by `height`. */
  readonly points: string;
}

/** One polyline per species: x is the instruction count over `tMax`, y the share of the arena held. */
export const graphLines = (points: readonly PopulationPoint[], arenaSize: number, tMax: number, width: number, height: number): GraphLine[] => {
  if (points.length === 0) return [];
  const species = points[0].cells.length;
  const span = Math.max(1, tMax);
  const lines: GraphLine[] = [];
  for (let s = 0; s < species; s += 1) {
    const parts: string[] = [];
    for (const point of points) {
      if (point.t > span) break;
      const x = (point.t / span) * width;
      const y = height - (point.cells[s] / arenaSize) * height;
      parts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    lines.push({ species: s + 1, points: parts.join(' ') });
  }
  return lines;
};

/** About `rows` evenly spaced points for the table alternative of the graph, always with the first and the last. */
export const tableRows = (points: readonly PopulationPoint[], rows = 12): PopulationPoint[] => {
  if (points.length <= rows) return [...points];
  const picked: PopulationPoint[] = [];
  for (let i = 0; i < rows; i += 1) picked.push(points[Math.round((i * (points.length - 1)) / (rows - 1))]);
  return picked;
};

/** True when Space should play or pause: not while typing or on a control that uses Space itself. */
export const spaceTogglesPlay = (target: EventTarget | null): boolean => {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return true;
  if (target.isContentEditable) return false;
  return !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'SUMMARY', 'A', 'OPTION'].includes(target.tagName);
};
