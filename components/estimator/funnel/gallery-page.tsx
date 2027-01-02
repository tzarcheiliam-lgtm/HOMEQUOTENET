import './funnel.css';
import Link from 'next/link';
import { telHref } from '@/components/estimator/shell/facts';
import type { FunnelSpec } from '@/lib/estimator/funnel/types';
import type { ContractorEstimatorConfig } from '@/lib/estimator/types';
import { FunnelFooter, FunnelLogo } from './chrome';
import { GalleryProject } from './gallery';
import { funnelThemeStyle } from './theme';

/** The builder's gallery page: its header (logo home, phone, the main button), the heading, the filterable grid, a closing button. */
export function FunnelGalleryPage({ spec, contractor, designHref }: { spec: FunnelSpec & { gallery: NonNullable<FunnelSpec['gallery']> }; contractor: ContractorEstimatorConfig; designHref: string }) {
  const { landing, gallery } = spec;
  const tel = telHref(contractor.phone);
  const home = `/estimator/${contractor.slug}`;
  return (
    <div className="es-fn flex min-h-[100dvh] flex-1 flex-col bg-[var(--fn-bg)]" style={funnelThemeStyle(spec)}>
      <div className="sticky top-0 z-30 px-3 pt-[11px] lg:pt-3">
        <header className="mx-auto flex h-[50px] max-w-[1416px] items-center justify-between rounded-[12px] border border-black/[0.06] bg-white pl-6 pr-3 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_4px_14px_rgb(0_0_0/0.06)] lg:h-[56px]">
          <Link href={home} aria-label={`${contractor.contractorName} home`} className="-mx-1 rounded-[4px] px-1 py-1 focus-visible:outline-2 focus-visible:outline-[var(--fn-blue)]">
            <FunnelLogo contractor={contractor} logo={landing.logo} height={30} priority />
          </Link>
          <div className="flex items-center gap-5">
            {tel ? (
              <a href={tel} className="hidden whitespace-nowrap text-[16px] tabular-nums text-[#0a0a0a] underline-offset-4 hover:underline sm:inline">
                {contractor.phone}
              </a>
            ) : null}
            <Link href={designHref} className="fn-btn h-10 whitespace-nowrap rounded-full px-4 text-[15px] shadow-none sm:px-5">
              {landing.cta}
            </Link>
          </div>
        </header>
      </div>
      <main id="main" className="mx-auto w-full max-w-[1240px] flex-1 px-5 pb-16 pt-10 sm:px-8 lg:pt-14">
        <Link href={home} className="text-[15px] text-[var(--fn-muted)] underline-offset-4 hover:underline">
          ← {contractor.contractorName}
        </Link>
        <h1 className="mt-3 text-balance text-[34px] font-medium leading-[1.06] tracking-[-0.024em] text-[#0a0a0a] lg:text-[52px]">{gallery.heading}</h1>
        {gallery.subline ? <p className="mt-3 max-w-[620px] text-pretty text-[16px] leading-[23px] text-[var(--fn-muted)] lg:text-[18px] lg:leading-[26px]">{gallery.subline}</p> : null}
        {/* Jump to a project */}
        <nav aria-label="Projects" className="mt-7">
          <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
            {gallery.projects.map((p) => (
              <li key={p.id} className="shrink-0">
                <a href={`#${p.id}`} className="flex h-10 items-center whitespace-nowrap rounded-full bg-black/[0.05] px-4 text-[15px] text-[#1c1b19] transition-colors hover:bg-black/[0.09] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fn-blue)]">
                  {p.place}
                  <span className="ml-1.5 text-[var(--fn-muted)]">· {p.short}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-6 divide-y divide-[var(--fn-hair)]">
          {gallery.projects.map((p, i) => (
            <section key={p.id} id={p.id} aria-labelledby={`${p.id}-title`} className="scroll-mt-24 py-10 first:pt-6 lg:py-14">
              <div className="mb-5 flex flex-col gap-1 lg:mb-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
                <div className="max-w-[640px]">
                  <p className="text-[13px] font-medium uppercase tracking-[0.08em] text-[var(--fn-muted)]">
                    {p.place} · {p.photos.length} photos
                  </p>
                  <h2 id={`${p.id}-title`} className="mt-1.5 text-balance text-[24px] font-medium leading-[1.15] tracking-[-0.016em] text-[#0a0a0a] lg:text-[30px]">
                    {p.title}
                  </h2>
                  {p.scope ? <p className="mt-2 text-pretty text-[16px] leading-[23px] text-[var(--fn-muted)]">{p.scope}</p> : null}
                </div>
              </div>
              <GalleryProject project={p} eager={i === 0} />
            </section>
          ))}
        </div>
        <div className="mt-2 flex flex-col items-start gap-4 border-t border-[var(--fn-hair)] pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-pretty text-[17px] leading-[24px] text-[#1c1b19]">Like what you see? Design your own and see its starting price.</p>
          <Link href={designHref} className="fn-btn h-[52px] w-full px-6 text-[17px] sm:w-auto">
            {landing.cta}
          </Link>
        </div>
      </main>
      <FunnelFooter contractor={contractor} note={`All photos are real ${contractor.contractorName} projects.`} />
    </div>
  );
}
