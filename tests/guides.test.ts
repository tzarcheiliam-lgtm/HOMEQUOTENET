import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { guides, guideArticles } from '@/content/guides';
import type { GuideBlock } from '@/content/guides/types';

const banned =
  /guaranteed (results|sales|jobs|appointments)|we guarantee|close rate of|\d+% (more|increase)|\d+%|exclusiv|\bmeta\b|facebook|instagram|ads manager/i;

function blockText(b: GuideBlock): string {
  switch (b.type) {
    case 'heading':
    case 'paragraph':
      return b.text;
    case 'list':
      return [b.title ?? '', ...b.items].join(' ');
    case 'table':
      return [b.caption ?? '', ...b.headers, ...b.rows.flat()].join(' ');
    case 'callout':
      return `${b.title} ${b.text}`;
  }
}
const bodyText = (g: (typeof guideArticles)[number]) => g.body.map(blockText).join('\n');
const words = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').split(/\s+/).filter(Boolean).length;
const slugs = guideArticles.map((g) => g.slug);

const staticRoutes = new Set([
  '/pool-contractors', '/roofing', '/adu-builders', '/general-contractors',
  '/kitchen-bath-remodelers', '/hvac', '/fencing', '/apply', '/lead-standards',
  '/adu-estimator', '/guides',
  ...slugs.map((s) => `/guides/${s}`),
]);

describe('guides content', () => {
  it('has four guides with unique slugs and titles', () => {
    expect(guides).toHaveLength(4);
    expect(new Set(slugs).size).toBe(4);
    expect(new Set(guides.map((g) => g.title)).size).toBe(4);
    expect(guides.map((g) => g.slug)).toEqual(slugs);
  });

  it.each(guideArticles.map((g) => [g.slug, g] as const))('%s metadata is within limits', (_s, g) => {
    expect(g.title.length).toBeLessThanOrEqual(40);
    expect(g.description.length).toBeGreaterThanOrEqual(140);
    expect(g.description.length).toBeLessThanOrEqual(155);
    expect(g.publishedAt).toBe('2026-12-12');
    expect(g.updatedAt >= g.publishedAt).toBe(true);
    expect(g.readingMinutes).toBeGreaterThan(0);
  });

  it.each(guideArticles.map((g) => [g.slug, g] as const))('%s has a substantial body', (_s, g) => {
    expect(words(bodyText(g))).toBeGreaterThanOrEqual(1000);
    expect(g.body.filter((b) => b.type === 'heading' && b.level === 2).length).toBeGreaterThanOrEqual(4);
  });

  it.each(guideArticles.map((g) => [g.slug, g] as const))('%s has no banned phrases', (_s, g) => {
    const all = JSON.stringify(g);
    expect(all).not.toMatch(banned);
    expect(all).not.toMatch(/\bMeta\b|Facebook|Instagram|Ads Manager/);
  });

  it.each(guideArticles.map((g) => [g.slug, g] as const))('%s internal links point to real routes', (_s, g) => {
    const links = [...bodyText(g).matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThanOrEqual(3);
    expect(links.length).toBeLessThanOrEqual(8);
    for (const href of links) {
      expect(href.startsWith('/')).toBe(true);
      expect(staticRoutes.has(href), href).toBe(true);
    }
  });

  it('linked trade routes exist as pages once built (or are known pending)', () => {
    const dir = path.join(process.cwd(), 'app/(marketing)');
    const existing = new Set(readdirSync(dir));
    for (const r of ['pool-contractors', 'roofing', 'general-contractors', 'apply', 'lead-standards', 'adu-estimator', 'adu-builders']) {
      expect(existsSync(path.join(dir, r)), r).toBe(true);
      expect(existing.has(r)).toBe(true);
    }
  });
});
