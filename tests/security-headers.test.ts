/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import vercel from '../vercel.json?raw';

interface Rule {
  source: string;
  headers: { key: string; value: string }[];
}

const rules = (JSON.parse(vercel) as { headers: Rule[] }).headers;
const headers = new Map(rules[0].headers.map(({ key, value }) => [key, value]));

/** The whole policy. Anything added to vercel.json must be added here too, on purpose. */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  // The visit counter is one image request.
  "img-src 'self' https://nathani.goatcounter.com",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
];

/** Everything in some HTML that the policy would block for being inline. */
function inlineCode(markup: string): string[] {
  const found: string[] = [];
  const withoutComments = markup.replace(/<!--[\s\S]*?-->/g, '');
  for (const [, tag, rest] of withoutComments.matchAll(/<([a-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi)) {
    const attributes = [...rest.matchAll(/([^\s"'/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"']+))?/g)].map(([, name]) =>
      name.toLowerCase(),
    );
    const name = tag.toLowerCase();
    if (name === 'style') found.push('<style>');
    if (name === 'script' && !attributes.includes('src')) found.push('<script>');
    for (const attribute of attributes) {
      if (attribute === 'style' || attribute.startsWith('on')) found.push(attribute);
    }
  }
  return found;
}

describe('security headers', () => {
  it('cover every page and file with one rule', () => {
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe('/(.*)');
  });

  it('allow only what the pond needs, with nothing added', () => {
    const directives = (headers.get('Content-Security-Policy') ?? '').split(';').map((directive) => directive.trim());
    expect(directives).toEqual(POLICY);
  });

  it('set the other protections', () => {
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    for (const feature of ['camera', 'microphone', 'geolocation', 'payment', 'usb']) {
      expect(headers.get('Permissions-Policy')).toContain(`${feature}=()`);
    }
  });

  it('leave fullscreen allowed, because Ambient mode needs it', () => {
    expect(headers.get('Permissions-Policy')).not.toContain('fullscreen');
  });
});

describe('index.html under the policy', () => {
  it('has no inline scripts, styles or event handlers, which would be blocked', () => {
    expect(inlineCode(html)).toEqual([]);
  });

  it('would notice inline code however it is written', () => {
    expect(inlineCode('<script>go()</script>')).toEqual(['<script>']);
    expect(inlineCode('<script data-src="example">go()</script>')).toEqual(['<script>']);
    expect(inlineCode('<div style = "color:red">text</div>')).toEqual(['style']);
    expect(inlineCode('<button onClick="go()">test</button>')).toEqual(['onclick']);
    expect(inlineCode("<IMG alt='a > b' ONERROR=go()>")).toEqual(['onerror']);
    expect(inlineCode('<STYLE>p {}</STYLE>')).toEqual(['<style>']);
  });

  it('does not mistake ordinary markup for inline code', () => {
    expect(inlineCode('<script type="module" src="/main.ts"></script>')).toEqual([]);
    expect(inlineCode('<p title="style=x onclick=y" data-style="1">on = off</p>')).toEqual([]);
    expect(inlineCode('<!-- <script>old()</script> --><br/>')).toEqual([]);
  });
});
