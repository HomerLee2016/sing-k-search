import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('public/robots.txt', () => {
  const text = readFileSync('public/robots.txt', 'utf8');
  it('keeps the app page crawlable but asks bots to skip the data files', () => {
    expect(text).toMatch(/User-agent: \*\nDisallow: \/assets\/\nDisallow: \/data\//);
    expect(text).not.toMatch(/User-agent: \*\nDisallow: \/\n/);
  });
  it('names the common AI scrapers', () => {
    for (const bot of ['GPTBot', 'CCBot', 'ClaudeBot', 'Google-Extended']) expect(text).toContain(`User-agent: ${bot}`);
  });
});
