/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import main from '../src/main.ts?raw';
import { DEFAULT_KOI } from '../src/controls';

/** Every id that main.ts looks up with byId('…'). */
function idsUsedByMain(): string[] {
  return [...main.matchAll(/byId<[^>]+>\('([^']+)'\)/g)].map((m) => m[1]);
}

describe('index.html', () => {
  it('has every element main.ts looks up', () => {
    const ids = idsUsedByMain();
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(html).toContain(`id="${id}"`);
  });

  it('has the pond canvas', () => {
    expect(html).toContain('<canvas id="pond"');
  });

  it('shows the same starting koi count as the code uses', () => {
    expect(html).toMatch(new RegExp(`<output id="koi-count"[^>]*>${DEFAULT_KOI}</output>`));
  });

  it('writes every aria-keyshortcuts value so each key is named', () => {
    // "+" joins keys (Control+F), so the plus key itself must be spelled "Plus".
    const values = [...html.matchAll(/aria-keyshortcuts="([^"]*)"/g)].map((m) => m[1]);
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) {
      for (const shortcut of value.split(' ')) {
        for (const key of shortcut.split('+')) expect(key.length).toBeGreaterThan(0);
      }
    }
  });

  it('gives every toolbar button a type, so none of them submits anything', () => {
    const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button).toContain('type="button"');
  });

  it('points only to icons that exist in public/', () => {
    const files = Object.keys(import.meta.glob('../public/*'));
    const active = html.replace(/<!--[\s\S]*?-->/g, '');
    const links = [...active.matchAll(/<link\b[^>]*>/g)].map(([tag]) => ({
      rel: /\srel="([^"]*)"/.exec(tag)?.[1],
      href: /\shref="([^"]*)"/.exec(tag)?.[1],
    }));
    for (const rel of ['icon', 'apple-touch-icon']) {
      const icons = links.filter((link) => link.rel === rel);
      expect(icons).toHaveLength(1);
      expect(files).toContain(`../public${icons[0].href}`);
    }
  });
});
