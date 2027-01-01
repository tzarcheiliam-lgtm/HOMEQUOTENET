import Link from 'next/link';
import type {
  FunnelLandingClosing,
  FunnelLandingIntro,
  FunnelLandingModels,
  FunnelLandingPhoto,
  FunnelLandingStandards,
  FunnelLandingTestimonial,
  FunnelLandingTimeline,
} from '@/lib/estimator/funnel/types';

/*
 * The optional sections of a builder's landing (FunnelLanding.intro / models / standards /
 * timeline / closing), after Buildoly's homepage: a big statement beside a floor plan, one card
 * per model, "standard on every home" tiles, a month-by-month timeline and a full-bleed closing
 * photo. Server-rendered, below the fold (every photo lazy). Each renders only when the spec
 * sets it, so the other funnels are unchanged.
 */

const H2 = 'text-balance text-[28px] font-medium leading-[1.1] tracking-[-0.022em] text-[#0a0a0a] lg:text-[44px] lg:leading-[1.06]';
const LEAD = 'text-pretty text-[16px] leading-[23px] text-[var(--fn-muted)] lg:text-[18px] lg:leading-[26px]';

function Photo({ photo, sizes, className }: { photo: FunnelLandingPhoto; sizes: string; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP with its own 1200 / 1800 px srcset, lazy below the fold
    <img
      src={photo.src}
      srcSet={photo.srcSm ? `${photo.srcSm} 1200w, ${photo.src} 1800w` : undefined}
      sizes={sizes}
      alt={photo.alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={className}
    />
  );
}

export function LandingIntro({ intro }: { intro: FunnelLandingIntro }) {
  return (
    <section aria-label="About" className="mx-auto grid w-full max-w-[1120px] items-center gap-8 px-8 py-14 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:py-24">
      <div>
        <h2 className="text-balance text-[32px] font-medium leading-[1.08] tracking-[-0.024em] text-[#0a0a0a] lg:text-[48px] lg:leading-[1.05]">{intro.headline}</h2>
        {intro.chip ? (
          <p className="mt-6 inline-flex rounded-full bg-black/[0.05] px-3.5 py-1.5 text-[14px] leading-[20px] text-[#2b2a27]">{intro.chip}</p>
        ) : null}
      </div>
      <div className="relative overflow-hidden rounded-[16px] bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.06)]">
        <Photo photo={intro.photo} sizes="(min-width: 1024px) 560px, 100vw" className="aspect-[3/2] w-full object-contain" />
      </div>
    </section>
  );
}

export function LandingModels({ models, designHref, stepId }: { models: FunnelLandingModels; designHref: string; stepId: string }) {
  return (
    <section id="models" aria-labelledby="fn-models" className="scroll-mt-4 bg-white">
      <div className="mx-auto w-full max-w-[1120px] px-8 py-14 lg:py-24">
        <h2 id="fn-models" className={H2}>
          {models.heading}
        </h2>
        {models.subline ? <p className={`mt-2 max-w-[600px] ${LEAD}`}>{models.subline}</p> : null}
        <ul className="mt-8 grid gap-5 lg:grid-cols-2 lg:gap-6">
          {models.items.map((m) => (
            <li key={m.optionId} className="flex flex-col overflow-hidden rounded-[16px] bg-[var(--fn-bg)] shadow-[0_0_0_1px_rgb(0_0_0/0.05)]">
              <div className="relative aspect-[3/2] overflow-hidden bg-[#e9e6e0]">
                <Photo photo={m.photo} sizes="(min-width: 1024px) 540px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="flex flex-1 flex-col p-5 lg:p-6">
                <h3 className="text-[22px] font-medium leading-[1.15] tracking-[-0.015em] text-[#0a0a0a]">{m.title}</h3>
                <p className="mt-1 text-[15px] leading-[21px] tabular-nums text-[var(--fn-muted)]">{m.specs}</p>
                <p className="mt-3 flex-1 text-pretty text-[16px] leading-[23px] text-[#2b2a27]">{m.tagline}</p>
                <Link
                  href={`${designHref}?step=1&${encodeURIComponent(stepId)}=${encodeURIComponent(m.optionId)}`}
                  aria-label={`${models.cta}: ${m.title}`}
                  className="fn-btn mt-5 h-[48px] w-full text-[16px] lg:w-auto lg:self-start lg:px-6"
                >
                  {models.cta}
                </Link>
              </div>
            </li>
          ))}
        </ul>
        {models.note ? <p className="mt-6 text-pretty text-[15px] leading-[22px] text-[var(--fn-muted)]">{models.note}</p> : null}
      </div>
    </section>
  );
}

export function LandingStandards({ standards }: { standards: FunnelLandingStandards }) {
  return (
    <section aria-labelledby="fn-standards" className="mx-auto w-full max-w-[1120px] px-8 py-14 lg:py-24">
      <h2 id="fn-standards" className={H2}>
        {standards.heading}
      </h2>
      <ul className="mt-8 grid gap-8 lg:grid-cols-3 lg:gap-6">
        {standards.items.map((s) => (
          <li key={s.title}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-[#e9e6e0]">
              <Photo photo={s.photo} sizes="(min-width: 1024px) 360px, 100vw" className="absolute inset-0 h-full w-full object-cover" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[12px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]" />
            </div>
            <h3 className="mt-4 text-[19px] font-medium leading-[1.2] tracking-[-0.01em] text-[#0a0a0a]">{s.title}</h3>
            <p className="mt-1.5 text-pretty text-[16px] leading-[23px] text-[var(--fn-muted)]">{s.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LandingTimeline({ timeline, designHref, cta }: { timeline: FunnelLandingTimeline; designHref: string; cta: string }) {
  return (
    <section aria-labelledby="fn-timeline" className="bg-white">
      <div className="mx-auto w-full max-w-[1120px] px-8 py-14 lg:py-24">
        <h2 id="fn-timeline" className={H2}>
          {timeline.heading}
        </h2>
        <ol className="mt-8 grid gap-0 lg:mt-10 lg:grid-cols-4 lg:gap-6">
          {timeline.items.map((t, i) => (
            <li key={t.title} className="relative border-l border-[var(--fn-hair)] pb-8 pl-6 last:pb-0 lg:border-l-0 lg:border-t lg:pb-0 lg:pl-0 lg:pt-6">
              <span aria-hidden="true" className="absolute -left-[5px] top-1 size-[9px] rounded-full bg-[var(--fn-blue)] lg:-top-[5px] lg:left-0" />
              <p className="text-[13px] font-medium uppercase leading-4 tracking-[0.06em] text-[var(--fn-blue-ink)]">{t.when}</p>
              <h3 className="mt-2 text-[20px] font-medium leading-[1.2] tracking-[-0.01em] text-[#0a0a0a]">
                <span className="sr-only">Step {i + 1}: </span>
                {t.title}
              </h3>
              <p className="mt-1.5 text-pretty text-[16px] leading-[23px] text-[var(--fn-muted)]">{t.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {timeline.note ? <p className="text-pretty text-[14px] leading-[20px] text-[var(--fn-muted)]">{timeline.note}</p> : <span />}
          <Link href={designHref} className="fn-btn h-[52px] w-full text-[17px] lg:w-auto lg:px-6">
            {cta}
          </Link>
        </div>
      </div>
    </section>
  );
}

export function LandingClosing({ closing, designHref, cta }: { closing: FunnelLandingClosing; designHref: string; cta: string }) {
  return (
    <section aria-labelledby="fn-closing" className="relative isolate flex min-h-[520px] items-end overflow-hidden lg:min-h-[640px]">
      <Photo photo={closing.photo} sizes="100vw" className="absolute inset-0 -z-10 h-full w-full object-cover" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/65 via-black/25 to-transparent" />
      <div className="mx-auto w-full max-w-[1120px] px-8 pb-12 lg:pb-16">
        <h2 id="fn-closing" className="text-balance text-[36px] font-medium leading-[1.05] tracking-[-0.026em] text-white lg:text-[56px]">
          {closing.headline}
        </h2>
        {closing.subline ? <p className="mt-3 max-w-[560px] text-pretty text-[17px] leading-[24px] text-white/85 lg:text-[19px] lg:leading-[27px]">{closing.subline}</p> : null}
        <Link href={designHref} className="fn-btn mt-6 h-[52px] w-full max-w-[353px] bg-white text-[17px] text-[#0a0a0a] hover:bg-white/90 active:bg-white/80 lg:w-auto lg:px-6">
          {cta}
        </Link>
      </div>
    </section>
  );
}

export function LandingTestimonial({ testimonial }: { testimonial: FunnelLandingTestimonial }) {
  return (
    <section aria-label="What a client says" className="bg-white">
      <div className={`mx-auto grid w-full max-w-[1120px] items-center gap-8 px-8 py-14 lg:gap-14 lg:py-24 ${testimonial.photo ? 'lg:grid-cols-[1.15fr_1fr]' : ''}`}>
        <figure>
          <blockquote className="text-balance text-[24px] font-medium leading-[1.22] tracking-[-0.018em] text-[#0a0a0a] lg:text-[34px] lg:leading-[1.18]">
            <span aria-hidden="true">“</span>
            {testimonial.quote}
            <span aria-hidden="true">”</span>
          </blockquote>
          <figcaption className="mt-6 text-[16px] leading-[22px] text-[#2b2a27] lg:text-[17px]">
            <span className="font-medium text-[#0a0a0a]">{testimonial.name}</span>
            {testimonial.detail ? <span className="text-[var(--fn-muted)]"> · {testimonial.detail}</span> : null}
          </figcaption>
        </figure>
        {testimonial.photo ? (
          <div className="relative overflow-hidden rounded-[16px] bg-[#e9e6e0] shadow-[0_0_0_1px_rgb(0_0_0/0.06)]">
            <Photo photo={testimonial.photo} sizes="(min-width: 1024px) 500px, 100vw" className="aspect-[4/3] w-full object-cover" />
          </div>
        ) : null}
      </div>
    </section>
  );
}
