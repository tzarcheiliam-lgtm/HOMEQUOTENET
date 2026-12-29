'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ASSET, DALLAS, STAGES } from './content';

/** Fades sections in as they arrive. Without JavaScript everything is simply visible. */
export function Motion() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = [...document.querySelectorAll<HTMLElement>('.fpp [data-in]')].filter(
      (el) => el.getBoundingClientRect().top > innerHeight * 0.9,
    );
    els.forEach((el) => el.classList.add('wait'));
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.remove('wait');
          io.unobserve(e.target);
        }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      els.forEach((el) => el.classList.remove('wait'));
    };
  }, []);
  return null;
}

/** Phone call bar. Steps aside while the hero or form button is already on screen. */
export function CallBar({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      setHidden(seen.size > 0);
    });
    document.querySelectorAll('.fpp .hero-act, .fpp .form-end').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div className={hidden ? 'callbar away' : 'callbar'} inert={hidden}>
      {children}
    </div>
  );
}

/** One real pool, from drained to full. Plays through once, then belongs to the visitor. */
export function PoolStages() {
  const [stage, setStage] = useState(0);
  const touched = useRef(false);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timers = [1, 2, 3].map((n) =>
      setTimeout(() => {
        if (!touched.current) setStage(n);
      }, n * 1900),
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <figure className="stages">
      <div className="stages-pics">
        {STAGES.map((s, i) => (
          <img
            key={s.name}
            src={`${ASSET}/${s.photo.src}.webp`}
            width={s.photo.w}
            height={s.photo.h}
            alt={s.photo.alt}
            aria-hidden={i !== stage}
            className={i <= stage ? 'on' : undefined}
            style={{ objectPosition: s.pos }}
          />
        ))}
      </div>
      <div className="stages-tabs" role="group" aria-label="See this pool at each stage">
        {STAGES.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={i === stage}
            onClick={() => {
              touched.current = true;
              setStage(i);
            }}
          >
            {s.name}
          </button>
        ))}
      </div>
      <figcaption>
        {STAGES[stage].text} Priscilla Cepeda’s pool, finished within a week.
      </figcaption>
    </figure>
  );
}

const PROBLEMS = ['Faded or rough surface', 'Cracks or bulges', 'A leak', 'Tile, coping or deck', 'Pump or filter', 'Not sure'];

/** Preview only: checks the fields and says plainly that nothing was sent. */
export function EstimateForm() {
  const [done, setDone] = useState(false);
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setDone(true);
  }

  if (done)
    return (
      <div className="form-done" ref={doneRef} tabIndex={-1} role="status">
        <p className="lead">This is a design preview, so nothing was sent.</p>
        <p>On the live site this request would go straight to Gabriel.</p>
        <button type="button" className="btn dark" onClick={() => setDone(false)}>
          Back to the form
        </button>
      </div>
    );

  return (
    <form className="form" onSubmit={submit}>
      <fieldset>
        <legend>What is going on with the pool?</legend>
        <div className="chips">
          {PROBLEMS.map((p, i) => (
            <label key={p}>
              <input type="radio" name="problem" value={p} defaultChecked={i === 0} />
              <span>{p}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="fields">
        <label>
          Name
          <input name="name" autoComplete="name" required />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" autoComplete="tel" required />
        </label>
        <label>
          City or ZIP
          <input name="place" autoComplete="postal-code" required />
        </label>
      </div>
      <div className="form-end">
        <button className="btn dark">Request my estimate</button>
        <p>
          Rather talk? <a href={DALLAS.href}>Call {DALLAS.label}</a>
        </p>
      </div>
    </form>
  );
}
