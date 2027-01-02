'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FunnelGalleryProject } from '@/lib/estimator/funnel/types';

/*
 * One project of a builder's gallery: a neat grid whose first photo is a large cover tile, with a
 * small "Before" / "During" badge on construction shots, and a full-screen viewer for that project
 * (the whole photo, "3 of 13", the project's name and the caption, previous / next buttons, arrow
 * keys, swipe, Escape to close; focus returns to the thumbnail). Thumbnails are small WebPs, lazy
 * below the first project; the viewer loads one full photo at a time.
 */

const STAGE_LABEL = { before: 'Before', during: 'During' } as const;

export function GalleryProject({ project, eager = false }: { project: FunnelGalleryProject; eager?: boolean }) {
  const { photos } = project;
  const [open, setOpen] = useState<number | null>(null);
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
    if (open !== null) lastOpened.current = open;
  }, [open]);

  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, close, step]);

  const current = open === null ? null : photos[open];

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {photos.map((p, i) => {
          const cover = i === 0;
          return (
            <li key={p.src} className={cover ? 'col-span-2 row-span-2' : undefined}>
              <button
                ref={(el) => {
                  thumbs.current[i] = el;
                }}
                type="button"
                onClick={() => setOpen(i)}
                aria-label={`Open photo: ${p.caption}`}
                className="group relative block aspect-[4/3] h-full w-full overflow-hidden rounded-[10px] bg-[#e9e6e0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fn-blue)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebPs: the cover uses the full photo, the rest 640px thumbnails */}
                <img
                  src={cover ? p.src : p.thumb}
                  alt={p.alt}
                  width={cover ? p.width : 640}
                  height={cover ? p.height : 480}
                  loading={eager && i < 5 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                />
                {p.stage ? (
                  <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2.5 py-1 text-[12px] font-medium leading-none text-white backdrop-blur-sm">
                    {STAGE_LABEL[p.stage]}
                  </span>
                ) : null}
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[10px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]" />
              </button>
            </li>
          );
        })}
      </ul>

      {current && open !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title}, photo ${open + 1} of ${photos.length}: ${current.caption}`}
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
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <p className="min-w-0 truncate text-[15px] text-white/70">
              <span className="tabular-nums">
                {open + 1} of {photos.length}
              </span>
              <span className="text-white/40"> · </span>
              {project.title}, {project.place}
            </p>
            <button
              ref={closeBtn}
              type="button"
              onClick={close}
              aria-label="Close"
              className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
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
                <Arrow dir={-1} onClick={() => step(-1)} className="absolute left-2 top-1/2 hidden size-12 -translate-y-1/2 sm:grid" />
                <Arrow dir={1} onClick={() => step(1)} className="absolute right-2 top-1/2 hidden size-12 -translate-y-1/2 sm:grid" />
              </>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-4 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
            <p className="text-pretty text-[15px] leading-[21px] text-white/90">
              {current.stage ? <span className="text-white/60">{STAGE_LABEL[current.stage]}: </span> : null}
              {current.caption}
            </p>
            {photos.length > 1 ? (
              <div className="flex shrink-0 gap-2 sm:hidden">
                <Arrow dir={-1} onClick={() => step(-1)} className="grid size-11" />
                <Arrow dir={1} onClick={() => step(1)} className="grid size-11" />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function Arrow({ dir, onClick, className }: { dir: 1 | -1; onClick: () => void; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir < 0 ? 'Previous photo' : 'Next photo'}
      className={`${className} place-items-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white`}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d={dir < 0 ? 'M12.5 4l-6 6 6 6' : 'M7.5 4l6 6-6 6'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
