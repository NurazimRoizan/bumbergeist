import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Controls } from './Controls';
import { speedButtonView } from './speedButtonView';

describe('speedButtonView', () => {
  it('shows a padlock and the level to win while only 1x is open', () => {
    const view = speedButtonView(1, 1);
    expect(view.locked).toBe(true);
    expect(view.label).toBe('Win level 6');
    expect(view.ariaLabel).toContain('Speed 2 times is locked');
    expect(view.ariaLabel).toContain('Win level 6');
  });

  it('cycles 1 <-> 2 with 2x open, and shows the 4x lock only at the top of that range', () => {
    expect(speedButtonView(1, 2)).toMatchObject({ locked: false, label: '1\u00d7' });
    const top = speedButtonView(2, 2);
    expect(top.locked).toBe(false); // the current speed stays visible
    expect(top.label).toBe('2\u00d7');
    expect(top.ariaLabel).toContain('currently 2 times');
    expect(top.ariaLabel).toContain('Speed 4 times is locked');
  });

  it('is the plain speed button with 4x open', () => {
    for (const speed of [1, 2, 4] as const) {
      expect(speedButtonView(speed, 4)).toEqual({ locked: false, label: `${speed}\u00d7`, ariaLabel: `Change speed, currently ${speed} times` });
    }
  });
});

describe('Controls', () => {
  it('renders the locked speed button for a new player (the store starts at maxSpeed 1)', () => {
    const html = renderToStaticMarkup(<Controls />);
    expect(html).toContain('Win level 6');
    expect(html).toContain('aria-label="Speed 2 times is locked. Win level 6, Look up, to unlock it"');
  });
});