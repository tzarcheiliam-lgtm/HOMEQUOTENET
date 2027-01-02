import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEGACY_BUILDERS_FUNNEL } from '@/content/estimators/legacy-builders-funnel';

const gallery = LEGACY_BUILDERS_FUNNEL.gallery!;
const photos = gallery.projects.flatMap((p) => p.photos);
const file = (src: string) => path.join(process.cwd(), 'public', src);

describe('Legacy Builders gallery', () => {
  it('is organized by project, each with a name, a neighbourhood and photos', () => {
    expect(gallery.projects.length).toBeGreaterThanOrEqual(5);
    expect(new Set(gallery.projects.map((p) => p.id)).size).toBe(gallery.projects.length);
    for (const p of gallery.projects) {
      expect(p.title && p.short && p.place).toBeTruthy();
      expect(p.photos.length).toBeGreaterThan(0);
      // The cover tile is a finished photo whenever the project has one (a job still in progress has none).
      if (p.photos.some((x) => !x.stage)) expect(p.photos[0].stage, p.id).toBeUndefined();
    }
    expect(photos.length).toBeGreaterThanOrEqual(40);
  });

  it('ships every full photo and thumbnail, with no duplicates', () => {
    const srcs = photos.map((p) => p.src);
    expect(new Set(srcs).size).toBe(srcs.length);
    for (const p of photos) {
      expect(existsSync(file(p.src)), p.src).toBe(true);
      expect(existsSync(file(p.thumb)), p.thumb).toBe(true);
    }
  });

  it('names neighbourhoods only: no street addresses, house numbers, prices or timelines', () => {
    const texts = [...gallery.projects.map((p) => `${p.title} ${p.short} ${p.place} ${p.scope ?? ''}`), ...photos.map((p) => `${p.caption} ${p.alt}`)];
    for (const text of texts) expect(text).not.toMatch(/\d{3,}|\b(Ave|Rd|Way|Blvd|St)\b|Lincoln|Burwood|Valleybrink|Philips|Benton|\$|week|month/i);
  });
});
