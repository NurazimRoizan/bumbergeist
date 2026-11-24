import { describe, expect, it } from 'vitest';
import { DARWIN_SUBTITLE, DARWIN_TITLE, HOME_SLOTS, notReadyMessage, visibleHomeSlots } from './homeSlots';

describe('home slots', () => {
  it('lists How to play and the daily puzzle, both visible; How to play is real, the daily puzzle is real since the daily-puzzle spec (D52, D96)', () => {
    expect(HOME_SLOTS.map((s) => s.label)).toEqual(['How to play', "Today's puzzle"]);
    expect(HOME_SLOTS.every((s) => s.visible)).toBe(true);
    expect(HOME_SLOTS.filter((s) => s.ready).map((s) => s.id)).toEqual(['tutorial', 'daily']);
    expect(visibleHomeSlots()).toHaveLength(2);
  });

  it('skips a slot that is not visible', () => {
    const slots = HOME_SLOTS.map((s, i) => ({ ...s, visible: i !== 1 }));
    expect(visibleHomeSlots(slots).map((s) => s.id)).toEqual(['tutorial']);
  });

  it('the message names the button', () => {
    expect(notReadyMessage({ label: 'Adventure' })).toBe('Adventure is not ready yet. Coming soon!');
  });
});

describe('the Darwin 1961 button', () => {
  it("reads as the owner's tagline: the name as the title, the rest under it (D117)", () => {
    expect(`${DARWIN_TITLE} - ${DARWIN_SUBTITLE.charAt(0).toLowerCase()}${DARWIN_SUBTITLE.slice(1)}`).toBe('Darwin 1961 - the original rules, nearly as the Bell Labs engineers played it');
  });
});
