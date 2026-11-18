import { describe, expect, it } from 'vitest';
import { HOME_SLOTS, notReadyMessage, visibleHomeSlots } from './homeSlots';

describe('home slots', () => {
  it('lists How to play, Adventure and Today\'s puzzle, all visible and not ready yet (D52)', () => {
    expect(HOME_SLOTS.map((s) => s.label)).toEqual(['How to play', 'Adventure', "Today's puzzle"]);
    expect(HOME_SLOTS.every((s) => s.visible && !s.ready)).toBe(true);
    expect(visibleHomeSlots()).toHaveLength(3);
  });

  it('skips a slot that is not visible', () => {
    const slots = HOME_SLOTS.map((s, i) => ({ ...s, visible: i !== 1 }));
    expect(visibleHomeSlots(slots).map((s) => s.id)).toEqual(['tutorial', 'daily']);
  });

  it('the message names the button', () => {
    expect(notReadyMessage({ label: 'Adventure' })).toBe('Adventure is not ready yet. Coming soon!');
  });
});
