import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEGACY_BUILDERS_FUNNEL } from '@/content/estimators/legacy-builders-funnel';

const gallery = LEGACY_BUILDERS_FUNNEL.gallery!;
const file = (src: string) => path.join(process.cwd(), 'public', src);

describe('Legacy Builders gallery', () => {
  it('is on the funnel, with real photos in known categories', () => {
    expect(gallery).toBeTruthy();
    expect(gallery.photos.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(gallery.categories.map((c) => c.id));
    for (const p of gallery.photos) expect(ids.has(p.category)).toBe(true);
    for (const c of gallery.categories) expect(gallery.photos.some((p) => p.category === c.id)).toBe(true);
  });

  it('ships every full photo and thumbnail, with no duplicates', () => {
    const srcs = gallery.photos.map((p) => p.src);
    expect(new Set(srcs).size).toBe(srcs.length);
    for (const p of gallery.photos) {
      expect(existsSync(file(p.src)), p.src).toBe(true);
      expect(existsSync(file(p.thumb)), p.thumb).toBe(true);
    }
  });

  it('names neighbourhoods only: no street addresses, house numbers, prices or timelines', () => {
    for (const p of gallery.photos) {
      const text = `${p.caption} ${p.alt}`;
      expect(text).not.toMatch(/\d{3,}|\b(Ave|Rd|Way|Blvd|St)\b|Lincoln|Burwood|Valleybrink|Philips|\$|week|month/i);
    }
  });
});
