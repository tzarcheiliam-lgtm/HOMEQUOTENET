'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FunnelGallery } from '@/lib/estimator/funnel/types';

/*
 * A builder's photo gallery: filter chips (All + each category, with counts), a neat grid of 4:3
 * thumbnails and a full-screen viewer (the whole photo, its caption, "3 of 54", previous / next
 * buttons, arrow keys, swipe, Escape to close; focus returns to the thumbnail). Thumbnails are small
 * WebPs, lazy after the first row; the viewer loads one full photo at a time.
 */

const ALL = 'all';

export function GalleryGrid({ gallery }: { gallery: FunnelGallery }) {
  const [filter, setFilter] = useState(ALL);
  const [open, setOpen] = useState<number | null>(null);
  const photos = useMemo(() => (filter === ALL ? gallery.photos : gallery.photos.filter((p) => p.category === filter)), [filter, gallery.photos]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of gallery.photos) c.set(p.category, (c.get(p.category) ?? 0) + 1);
    return c;
  }, [gallery.photos]);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const lastOpened = useRef<number | null>(null);
  const touchX = useRef<number | null>(null);

  const close = useCallback(() => {
    setOpen(null);
    const i = lastOpened.current;
    if (i !== null) requestAnimationFrame(() => thumbs.current[i]?.focus());
  }, []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (open === null) return;
    lastOpened.current = open;
  }, [open]);

  useEffect(() => {
    if (open === null) return;
    closeBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
    // Only on open / close, not on every photo change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open === null]);

  const current = open === null ? null : photos[open];
  const chips = [{ id: ALL, label: 'All', count: gallery.photos.length }, ...gallery.categories.map((c) => ({ ...c, count: counts.get(c.id) ?? 0 })).filter((c) => c.count > 0)];

  return (
    <>
      <div role="group" aria-label="Filter photos" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => {
          const on = filter === c.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(c.id)}
              className={`h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fn-blue)] ${
                on ? 'bg-[var(--fn-blue)] text-white' : 'bg-black/[0.05] text-[#1c1b19] hover:bg-black/[0.09]'
              }`}
            >
              {c.label} <span className={on ? 'text-white/70' : 'text-[var(--fn-muted)]'}>{c.count}</span>
            </button>
          );
        })}
      </div>

      <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4">
        {photos.map((p, i) => (
          <li key={p.src}>
            <button
              ref={(el) => {
                thumbs.current[i] = el;
              }}
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`Open photo: ${p.caption}`}
              className="group relative block aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-[#e9e6e0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fn-blue)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small pre-cropped WebP thumbnails */}
              <img
                src={p.thumb}
                alt={p.alt}
                width={640}
                height={480}
                loading={i < 8 ? 'eager' : 'lazy'}
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[10px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]" />
            </button>
          </li>
        ))}
      </ul>

      {current && open !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${open + 1} of ${photos.length}: ${current.caption}`}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
          onTouchStart={(e) => {
            touchX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const x0 = touchX.current;
            const x1 = e.changedTouches[0]?.clientX;
            touchX.current = null;
            if (x0 != null && x1 != null && Math.abs(x1 - x0) > 50) step(x1 < x0 ? 1 : -1);
          }}
        >
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <p className="text-[15px] tabular-nums text-white/70">
              {open + 1} of {photos.length}
            </p>
            <button
              ref={closeBtn}
              type="button"
              onClick={close}
              aria-label="Close"
              className="-mr-2 grid size-11 place-items-center rounded-full text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16" onClick={(e) => e.target === e.currentTarget && close()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- one full WebP at a time */}
            <img key={current.src} src={current.src} alt={current.alt} width={current.width} height={current.height} className="max-h-full max-w-full rounded-[6px] object-contain" />
            {photos.length > 1 ? (
              <>
                <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white sm:grid">
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M12.5 4l-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <button type="button" onClick={() => step(1)} aria-label="Next photo" className="absolute right-2 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white sm:grid">
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M7.5 4l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-4 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
            <p className="text-pretty text-[15px] leading-[21px] text-white/90">{current.caption}</p>
            <div className="flex shrink-0 gap-2 sm:hidden">
              <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className="grid size-11 place-items-center rounded-full bg-white/10">
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M12.5 4l-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button type="button" onClick={() => step(1)} aria-label="Next photo" className="grid size-11 place-items-center rounded-full bg-white/10">
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M7.5 4l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
