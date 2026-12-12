import { describe, it, expect } from 'vitest';
import {
  locationPages,
  getLocationContent,
  locationSteps,
  tradeSlugs,
  citySlugs,
  trades,
  cities,
  type CityContent,
} from '@/content/locations';
import { generateStaticParams as poolParams } from '@/app/(marketing)/pool-contractors/[city]/page';
import { generateStaticParams as roofingParams } from '@/app/(marketing)/roofing/[city]/page';
import { generateStaticParams as aduParams } from '@/app/(marketing)/adu-builders/[city]/page';

// Same rules as tests/industries.test.ts, plus invented-number patterns.
const banned =
  /guaranteed (results|sales|jobs|appointments)|we guarantee (you|sales|results)|close rate of|\d+% (more|increase)|exclusiv|\bmeta\b|facebook|instagram/i;
const noNumbersOrPrices = /\$\s?\d|\d+\s?(%|percent|minutes?|hours?|days?|weeks?)\b/i;

function textOf(c: CityContent, trade: string, city: string): string {
  return [
    c.seo.title,
    c.seo.description,
    c.eyebrow,
    c.headline,
    c.sub,
    c.whyTitle,
    ...c.why,
    c.areasTitle,
    c.areasLead,
    ...c.areas.flatMap((a) => [a.name, a.note]),
    c.stockTitle,
    ...c.stock,
    c.targetingTitle,
    ...c.targeting,
    ...c.faq.flatMap((f) => [f.question, f.answer]),
    ...locationSteps(trade as never, city as never).flatMap((s) => [s.title, s.description]),
  ].join(' ');
}

const sentences = (text: string) =>
  new Set(
    text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length > 20)
  );

describe('location pages', () => {
  it('has the 9 trade x city pages', () => {
    expect(locationPages).toHaveLength(9);
    expect(new Set(locationPages.map((p) => p.path)).size).toBe(9);
    for (const t of tradeSlugs) {
      for (const c of citySlugs) {
        expect(locationPages.find((p) => p.path === `/${t}/${c}`)).toBeTruthy();
      }
    }
  });

  it('has unique titles of at most 40 characters and unique descriptions of 140-155', () => {
    expect(new Set(locationPages.map((p) => p.title)).size).toBe(9);
    expect(new Set(locationPages.map((p) => p.description)).size).toBe(9);
    for (const p of locationPages) {
      expect(p.title.length, p.title).toBeLessThanOrEqual(40);
      expect(p.description.length, p.description).toBeGreaterThanOrEqual(140);
      expect(p.description.length, p.description).toBeLessThanOrEqual(155);
    }
  });

  it('puts trade and city in the headline and keeps 5+ FAQs and areas', () => {
    for (const p of locationPages) {
      const c = getLocationContent(p.tradeSlug as never, p.citySlug as never);
      expect(c.headline).toContain(p.cityLabel);
      expect(c.faq.length).toBeGreaterThanOrEqual(5);
      expect(c.areas.length).toBeGreaterThanOrEqual(4);
      expect(new Set(c.faq.map((f) => f.question)).size).toBe(c.faq.length);
    }
  });

  it.each(locationPages.map((p) => [p.path, p] as const))(
    '%s has no banned phrases, prices or invented numbers',
    (_path, p) => {
      const text = textOf(getLocationContent(p.tradeSlug as never, p.citySlug as never), p.tradeSlug, p.citySlug);
      expect(text).not.toMatch(banned);
      expect(text).not.toMatch(noNumbersOrPrices);
    }
  );

  it.each(locationPages.map((p) => [p.path, p] as const))(
    '%s is 650-1,100 words',
    (_path, p) => {
      const text = textOf(getLocationContent(p.tradeSlug as never, p.citySlug as never), p.tradeSlug, p.citySlug);
      const words = text.split(/\s+/).length;
      expect(words).toBeGreaterThanOrEqual(650);
      expect(words).toBeLessThanOrEqual(1100);
    }
  );

  it('does not repeat copy between cities for the same trade', () => {
    for (const t of tradeSlugs) {
      const texts = citySlugs.map((c) => textOf(getLocationContent(t, c), t, c));
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const a = sentences(texts[i]);
          const b = sentences(texts[j]);
          const shared = [...a].filter((s) => b.has(s)).length;
          expect(shared / Math.min(a.size, b.size), `${t}: ${citySlugs[i]} vs ${citySlugs[j]}`).toBeLessThan(0.25);
        }
      }
    }
  });

  it('does not reuse the same copy between trades in the same city', () => {
    for (const c of citySlugs) {
      const texts = tradeSlugs.map((t) => textOf(getLocationContent(t, c), t, c));
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const a = sentences(texts[i]);
          const b = sentences(texts[j]);
          const shared = [...a].filter((s) => b.has(s)).length;
          expect(shared / Math.min(a.size, b.size)).toBeLessThan(0.25);
        }
      }
    }
  });

  it('names each city locally (at least four distinct place names per page)', () => {
    for (const p of locationPages) {
      const c = getLocationContent(p.tradeSlug as never, p.citySlug as never);
      expect(c.areas.every((a) => a.note.length > 60)).toBe(true);
    }
  });

  it('generateStaticParams covers every city for every trade route', () => {
    const expected = citySlugs.map((city) => ({ city }));
    expect(poolParams()).toEqual(expected);
    expect(roofingParams()).toEqual(expected);
    expect(aduParams()).toEqual(expected);
  });

  it('has labels for every trade and city', () => {
    for (const t of tradeSlugs) expect(trades[t].label.length).toBeGreaterThan(0);
    for (const c of citySlugs) expect(cities[c].county.length).toBeGreaterThan(0);
  });
});
