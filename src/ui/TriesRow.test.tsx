import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SlotEditor } from './SlotEditor';
import { TriesRow } from './TriesRow';

interface ButtonProps {
  'aria-label': string;
  'aria-disabled': boolean;
  onClick: () => void;
}

/** The buttons of the row, found in the element tree (no DOM in Vitest's node environment). */
const buttonsOf = (node: ReactNode): ButtonProps[] => {
  if (!isValidElement(node)) return [];
  const element = node as ReactElement<{ children?: ReactNode } & Partial<ButtonProps>>;
  const own = element.type === 'button' ? [element.props as ButtonProps] : [];
  const children = element.props.children;
  const list = Array.isArray(children) ? (children as ReactNode[]) : [children];
  return [...own, ...list.flatMap(buttonsOf)];
};

const setup = (tries: number) => {
  const onChange = vi.fn();
  const tree = TriesRow({ tries, name: 'Frog Peek', onChange });
  const [minus, plus] = buttonsOf(tree);
  if (minus === undefined || plus === undefined) throw new Error('expected two buttons');
  return { onChange, minus, plus, html: renderToStaticMarkup(tree) };
};

describe('TriesRow', () => {
  it('shows an icon first, the number, and names the buttons with "tries"', () => {
    const { html, minus, plus } = setup(8);
    expect(html.indexOf('<svg')).toBeLessThan(html.indexOf('<button'));
    expect(html).toContain('8 tries');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Frog Peek tries"');
    expect(minus['aria-label']).toBe('Frog Peek tries 8, give up sooner');
    expect(plus['aria-label']).toBe('Frog Peek tries 8, search longer');
  });

  it('uses real buttons, so touch, mouse and keyboard (Enter, Space) all work', () => {
    const { html } = setup(8);
    expect(html.match(/<button type="button"/g)).toHaveLength(2);
    expect(html).not.toContain('tabindex');
  });

  it('asks for one less or one more', () => {
    const { onChange, minus, plus } = setup(8);
    minus.onClick();
    expect(onChange).toHaveBeenLastCalledWith(7);
    plus.onClick();
    expect(onChange).toHaveBeenLastCalledWith(9);
  });

  it('is aria-disabled and silent at 1, and says "1 try"', () => {
    const { onChange, minus, plus, html } = setup(1);
    expect(minus['aria-disabled']).toBe(true);
    expect(plus['aria-disabled']).toBe(false);
    expect(html).toContain('1 try<');
    minus.onClick();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is aria-disabled and silent at 16', () => {
    const { onChange, minus, plus } = setup(16);
    expect(plus['aria-disabled']).toBe(true);
    expect(minus['aria-disabled']).toBe(false);
    plus.onClick();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('SlotEditor (phone) tries row', () => {
  const render = (type: Parameters<typeof SlotEditor>[0]['type'], tries: number | null) =>
    renderToStaticMarkup(
      createElement(SlotEditor, {
        type,
        direction: type === 'PEEK_SPIN' ? null : 'RIGHT',
        tries,
        takeFocus: false,
        onDirection: () => undefined,
        onTries: () => undefined,
        onSame: () => undefined,
      }),
    );

  it('shows the row for a peek, with the direction pad when it has a direction', () => {
    const html = render('PEEK_HOP', 5);
    expect(html).toContain('5 tries');
    expect(html).toContain('dpad');
    const dizzy = render('PEEK_SPIN', 8);
    expect(dizzy).toContain('8 tries');
    expect(dizzy).not.toContain('dpad');
  });

  it('shows no row without tries (Bonk, Egg, Shell, Hop, Chase)', () => {
    for (const type of ['CLONE_EGG', 'BOOT_SLIDE'] as const) expect(render(type, null)).not.toContain('tries');
  });
});
