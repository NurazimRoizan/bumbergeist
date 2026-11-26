import { isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PatienceStepper } from './PatienceControl';

interface ButtonProps {
  'aria-label': string;
  'aria-disabled': boolean;
  onClick: () => void;
}

/** The two buttons of the stepper, found in the element tree (no DOM in Vitest's node environment). */
const buttonsOf = (node: ReactNode): ButtonProps[] => {
  if (!isValidElement(node)) return [];
  const element = node as ReactElement<{ children?: ReactNode } & Partial<ButtonProps>>;
  const own = element.type === 'button' ? [element.props as ButtonProps] : [];
  const children = element.props.children;
  const list = Array.isArray(children) ? (children as ReactNode[]) : [children];
  return [...own, ...list.flatMap(buttonsOf)];
};

const setup = (misses: number) => {
  const onChange = vi.fn();
  const tree = PatienceStepper({ misses, name: 'Ghost', onChange });
  const [minus, plus] = buttonsOf(tree);
  if (minus === undefined || plus === undefined) throw new Error('expected two buttons');
  return { onChange, minus, plus, html: renderToStaticMarkup(tree) };
};

describe('PatienceStepper', () => {
  it('shows the misses/patience number and names the buttons without text on screen', () => {
    const { html, minus, plus } = setup(8);
    expect(html).toContain('0/8');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Ghost patience"');
    expect(minus['aria-label']).toBe('Ghost give up sooner. Now 8 misses');
    expect(plus['aria-label']).toBe('Ghost search longer. Now 8 misses');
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

  it('is aria-disabled and silent at 1', () => {
    const { onChange, minus, plus } = setup(1);
    expect(minus['aria-disabled']).toBe(true);
    expect(plus['aria-disabled']).toBe(false);
    minus.onClick();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is aria-disabled and silent at 16', () => {
    const { onChange, minus, plus, html } = setup(16);
    expect(plus['aria-disabled']).toBe(true);
    expect(minus['aria-disabled']).toBe(false);
    expect(html).toContain('0/16');
    plus.onClick();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says "1 miss" in the singular', () => {
    expect(setup(1).html).toContain('Gives up after 1 miss"');
  });
});
