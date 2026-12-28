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

/** The policy as a list of allowed sources for each kind of content. */
const policy = new Map(
  (headers.get('Content-Security-Policy') ?? '').split(';').map((directive) => {
    const [name, ...sources] = directive.trim().split(/\s+/);
    return [name, sources] as const;
  }),
);

describe('security headers', () => {
  it('cover every page and file with one rule', () => {
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe('/(.*)');
  });

  it('block everything by default, and framing, forms and base tags outright', () => {
    for (const name of ['default-src', 'base-uri', 'form-action', 'frame-ancestors']) {
      expect(policy.get(name)).toEqual(["'none'"]);
    }
  });

  it('only load scripts, styles and images from this site', () => {
    for (const name of ['script-src', 'style-src', 'img-src']) expect(policy.get(name)).toEqual(["'self'"]);
    expect(headers.get('Content-Security-Policy')).not.toMatch(/unsafe|\*|data:|http:/);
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
    for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) expect(tag).toContain('src="');
    expect(html).not.toContain('<style');
    expect(html).not.toMatch(/<[^>]*\s(style|on[a-z]+)=/);
  });
});
