import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import legacyFunnel from '@/content/funnels/clients/legacy-builders-la.json';
import { HOMEQUOTE_ADU_FUNNEL } from '@/content/estimators/homequote-adu-funnel';
import { LEGACY_BUILDERS_FUNNEL as SPEC } from '@/content/estimators/legacy-builders-funnel';
import { consentText, funnelSchema } from '@/lib/funnels/schema';

/**
 * Legacy Builders LA's own ADU estimator (/estimator/legacy-builders): HomeQuote's ADU funnel
 * (same steps, option ids, answers and prices) with the builder's brand, licence, phone and a
 * Buildoly-style landing (intro, models, standards, real projects, closing; no timeline), its own
 * photo set, and leads through the "legacy-builders" client funnel (database faked).
 */

const LEAD = '6c1a9e2f-4b7d-4e3a-8f21-0a9b8c7d6e51';
const SESSION_ID = '7d2b0f3a-5c8e-4f4b-9a32-1b0c9d8e7f62';
const funnelConfig = funnelSchema.parse(legacyFunnel);

const m = vi.hoisted(() => ({ funnel: null as unknown, rpc: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: () => {} }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: m.rpc,
    from: () => ({
      select: () => ({ eq: () => ({ gte: async () => ({ count: 0, error: null }) }) }),
      insert: (row: Record<string, unknown>) => {
        const saved = { data: { ...row, id: SESSION_ID, version: 0, created_at: '2026-12-07T10:00:00Z' }, error: null };
        return Object.assign(Promise.resolve({ error: null }), { select: () => ({ single: async () => saved }) });
      },
      update: () => ({ eq: () => ({ is: async () => ({ error: null }) }) }),
      upsert: async () => ({ error: null }),
    }),
  }),
}));
vi.mock('@/lib/funnels/server', () => ({
  hash: (s: string) => `h:${s}`, newToken: () => 'tok', readBody: async (r: Request) => r.json(), sameOrigin: () => true,
  getFunnel: async () => m.funnel,
}));
vi.mock('@/lib/funnels/delivery', () => ({ deliverPendingFunnels: vi.fn() }));
vi.mock('@/lib/leads/notify', () => ({ sendLeadEmailsSoon: vi.fn() }));
vi.mock('@/lib/notifications/outbox', () => ({ flushNotificationsSoon: vi.fn() }));
vi.mock('@/lib/ai-calling/run.server', () => ({ runAiCallQueue: vi.fn() }));
vi.mock('@/lib/sms/config', () => ({ smsConfigured: () => false }));
vi.mock('@/lib/sms/service', () => ({ startSmsForLead: vi.fn() }));
vi.mock('@/lib/meta/lead-ids', () => ({ rememberLeadMetaIds: vi.fn() }));
vi.mock('@/lib/meta/audit.server', () => ({ directSendAudit: () => ({ reserve: async () => 'ok', finish: async () => {} }) }));
vi.mock('@/lib/meta/capi', async (orig) => ({ ...(await orig<typeof import('@/lib/meta/capi')>()), sendMetaEvent: vi.fn() }));

import { POST } from '@/app/api/estimator/[slug]/lead/route';
import EstimatorPage, { generateMetadata as landingMetadata } from '@/app/(estimator)/estimator/[slug]/page';
import FunnelDesignPage from '@/app/(estimator)/estimator/[slug]/design/page';
import { FunnelBookingScreen } from '@/components/estimator/funnel/booking/funnel-booking';
import { priceRange } from '@/components/estimator/funnel/booking/state';
import { missingFunnelPhotos } from '@/components/estimator/funnel/photo-files';
import type { FunnelLeadResult } from '@/components/estimator/funnel/screens';
import { sharedDesignView } from '@/lib/estimator/share-view';
import { funnelThemeStyle } from '@/components/estimator/funnel/theme';
import { publicTemplate } from '@/lib/estimator/config';
import { activeSteps, allFunnelSelections, estimateFunnel, funnelAnswers, funnelPhoto, normalizeFunnelSelection } from '@/lib/estimator/funnel/engine';
import { estimatorConsentText } from '@/lib/estimator/lead-client';
import { ESTIMATOR_SLUGS, getEstimator } from '@/lib/estimator/registry';
import type { FunnelSelection } from '@/lib/estimator/funnel/types';

const { template, contractor } = getEstimator('legacy-builders')!;
const PUBLIC = join(process.cwd(), 'public');
const file = (src: string) => existsSync(join(PUBLIC, src.replace(/^\//, '')));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const all = allFunnelSelections(SPEC);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('BOOKING_TICKET_SECRET', 'test-booking-secret');
  m.funnel = { id: 'f-lb', slug: 'legacy-builders', is_demo: false, contractor_id: '9eab25b9-f687-44fc-a121-657714dae64c', integration_id: null, config: funnelConfig };
  m.rpc.mockResolvedValue({ data: { id: SESSION_ID, lead_id: LEAD }, error: null });
});

describe('the Legacy Builders estimator', () => {
  it('is a registered ADU funnel under the builder’s own name, licence and phone, prices hidden until contact', () => {
    expect(ESTIMATOR_SLUGS).toContain('legacy-builders');
    expect(contractor).toMatchObject({
      trade: 'adu', experience: 'funnel', contractorName: 'Legacy Builders LA', licenseLabel: 'CSLB #1143149',
      phone: '(323) 600-4813', funnelSlug: 'legacy-builders', revealRange: 'after_contact', pricesConfirmed: true,
    });
    expect(contractor.network).toBeUndefined();
    expect(file(contractor.logoUrl!)).toBe(true);
    const pub = publicTemplate(template, contractor);
    expect(pub.questions.flatMap((q) => q.options).every((o) => o.price === undefined)).toBe(true);
  });

  it('asks exactly what HomeQuote’s ADU funnel asks (same steps, options and answers)', () => {
    const shape = (spec: typeof SPEC) => spec.steps.map((s) => ({ id: s.id, showWhen: s.showWhen, options: s.options.map((o) => ({ id: o.id, answers: o.answers })) }));
    expect(shape(SPEC)).toEqual(shape(HOMEQUOTE_ADU_FUNNEL));
    for (const sel of all) {
      const t = estimateFunnel(SPEC, template, sel).total;
      expect(t, JSON.stringify(sel)).not.toBeNull();
      expect(t!.low).toBeLessThan(t!.high);
    }
  });

  it('prices: base halfway between Marty’s sheet and Buildoly, Marty’s own flat upgrades, each a range from the figure to ~12% above', () => {
    const at = (sel: FunnelSelection) => estimateFunnel(SPEC, template, normalizeFunnelSelection(SPEC, sel)).total;
    const std = { finish: 'standard', kitchen: 'standard', bath: 'standard', storage: 'standard' };
    const top = { finish: 'luxe', kitchen: 'upgraded', bath: 'upgraded', storage: 'more' };
    expect(at({ model: 'studio', ...std })).toMatchObject({ low: 160_000, high: 180_000 });
    expect(at({ model: '1bed', ...std })).toMatchObject({ low: 191_000, high: 214_000 });
    expect(at({ model: '2bed', ...std })).toMatchObject({ low: 275_000, high: 308_000 });
    expect(at({ model: '3bed', ...std })).toMatchObject({ low: 362_000, high: 406_000 });
    // Studio: no storage step. 160 + 23.5 + 17.9 + 4.7 = 206.1k (rounded down to the thousand).
    expect(at({ model: 'studio', ...top })!.low).toBe(206_000);
    // 3 bed with every upgrade: 362 + 23.5 + 17.9 + 4.7 + 3.3 = 411.4k (rounded down to the thousand).
    expect(at({ model: '3bed', ...top })!.low).toBe(411_000);
    // Each upgrade on its own, on the two bedroom (a different size tier from the studio).
    expect(at({ model: '2bed', ...std, finish: 'luxe' })!.low).toBe(298_000);
    expect(at({ model: '2bed', ...std, kitchen: 'upgraded' })!.low).toBe(292_000);
    expect(at({ model: '2bed', ...std, bath: 'upgraded' })!.low).toBe(279_000);
    expect(at({ model: '2bed', ...std, storage: 'more' })!.low).toBe(278_000);
    // Owner 2026-12-17: his top finish is "Legacy" (option id stays 'luxe'); HomeQuote's own ADU page keeps "Luxe".
    expect(SPEC.steps.find((st) => st.id === 'finish')!.options.find((o) => o.id === 'luxe')!.title).toBe('Legacy');
    expect(template.questions.find((q) => q.id === 'finish')!.options.find((o) => o.id === 'luxe')!.label).toBe('Legacy');
    expect(template.questions.filter((q) => q.id.startsWith('finishUp_')).every((q) => q.label === 'Legacy finish')).toBe(true);
    expect(getEstimator('adu')!.template.questions.find((q) => q.id === 'finish')!.options.find((o) => o.id === 'luxe')!.label).toBe('Luxe');
    // HomeQuote's own ADU page keeps its own prices.
    const adu = getEstimator('adu')!.template;
    expect(estimateFunnel(SPEC, adu, normalizeFunnelSelection(SPEC, { model: 'studio', ...std })).total!.low).not.toBe(160_000);
  });

  it('shows "Starting from" Marty’s own figure, not a range (booking screen and shared design)', () => {
    expect(SPEC.bookingStep.priceDisplay).toBe('startingFrom');
    expect(priceRange({ low: 175_000, high: 196_000 }, 'startingFrom')).toBe('Starting from $175,000');
    // Other funnels keep the range.
    expect(priceRange({ low: 175_000, high: 196_000 })).toBe('$175,000 – $196,000');
    const sel = normalizeFunnelSelection(SPEC, { model: '3bed', finish: 'standard', kitchen: 'standard', bath: 'standard', storage: 'standard' });
    const estimate = estimateFunnel(SPEC, template, sel).estimate;
    const result: FunnelLeadResult = { estimate, qualified: true, bookingTicket: 'ticket', selection: sel, homeowner: 'yes', contact: { firstName: 'Sam', lastName: 'Lee', email: 'sam@example.test' } };
    const html = renderToStaticMarkup(
      <FunnelBookingScreen slug="legacy-builders" spec={SPEC} contractor={contractor} template={publicTemplate(template, contractor)} selection={sel} embedded={false} headingId="h" result={result} />,
    );
    const t = text(html);
    expect(t).toContain('Starting from $362,000');
    // Owner's call 2026-12-17: the monthly payment on a 12.5-year loan shows to everyone, with its fine print.
    expect(t).toMatch(/or about \$4,027\/mo ?\*/);
    expect(t).toContain('150 months (12.5 years)');
    expect(t).not.toContain('Demo');
    expect(t).toContain('Starting price, not a quote.');
    expect(t).not.toContain('$432,000');
    expect(t).not.toMatch(/ballpark/i);
    const shared = sharedDesignView(SPEC, template, sel, true);
    expect(shared.range).toBe('Starting from $362,000');
    expect(shared.priceLabel).toBe('Starting price');
  });

  it('black brand colour for every action', () => {
    expect(funnelThemeStyle(SPEC)).toMatchObject({ '--fn-blue': '#111111' });
    expect(funnelThemeStyle(HOMEQUOTE_ADU_FUNNEL)).toBeUndefined();
  });
});

describe('photos', () => {
  const DIR = '/estimator/legacy-builders/';
  const key = (src: string) => src.replace(/^.*\//, '').replace(/\.webp$/, '');

  it('every shown step on every path has its own photo file (full and small); the plans are Legacy’s own (front wall matches the exteriors)', () => {
    for (const sel of all) {
      for (const s of activeSteps(SPEC, sel)) {
        const p = funnelPhoto(SPEC, s.id, sel);
        expect(p.src.startsWith(s.id === 'model' ? `${DIR}plan-` : DIR), p.src).toBe(true);
        expect(file(p.src), p.src).toBe(true);
        expect(p.srcSm && file(p.srcSm), p.srcSm).toBe(true);
        expect(p.alt).toMatch(/AI-generated/);
      }
    }
    expect(missingFunnelPhotos(SPEC)).toEqual([]);
  });

  it('each model has its own exterior in each finish, in the same backyard', () => {
    const at = (step: string, sel: FunnelSelection) => key(funnelPhoto(SPEC, step, normalizeFunnelSelection(SPEC, sel)).src);
    expect(at('finish', { model: 'studio', finish: 'standard' })).toBe('ext-studio-standard');
    expect(at('finish', { model: '3bed', finish: 'luxe' })).toBe('ext-3bed-luxe');
    expect(new Set(all.map((s) => at('finish', s))).size).toBe(8);
    expect(at('kitchen', { model: '2bed', finish: 'luxe', kitchen: 'upgraded' })).toBe('kitchen-luxe-upgraded');
    expect(at('storage', { model: '1bed', finish: 'standard', storage: 'more' })).toBe('bedroom-standard-more');
  });

  it('every landing photo exists; the projects are real (not AI) photos', () => {
    const l = SPEC.landing;
    const photos = [l.heroPhoto, l.intro!.photo, ...l.models!.items.map((i) => i.photo), ...l.standards!.items.map((i) => i.photo), l.closing!.photo];
    for (const p of photos) {
      expect(file(p.src), p.src).toBe(true);
      if (p.srcSm) expect(file(p.srcSm), p.srcSm).toBe(true);
    }
    for (const p of l.projects!) {
      expect(file(p.src) && file(p.thumb!), p.src).toBe(true);
      expect(p.alt).not.toMatch(/AI-generated/);
    }
  });
});

describe('pages', () => {
  it('the landing: Legacy Builders logo and licence, the Buildoly-style sections, each model button opens step 1 with that model', async () => {
    const html = renderToStaticMarkup(await EstimatorPage({ params: Promise.resolve({ slug: 'legacy-builders' }) }));
    const t = text(html);
    expect(t).toContain('Backyard homes, built to last');
    expect(html).toContain('alt="Legacy Builders LA"');
    expect(html).toContain(encodeURIComponent('/estimator/legacy-builders/logo.png'));
    expect(html).toContain('--fn-blue:#111111');
    for (const heading of ['Pick your ADU', 'Standard in every Legacy Builders ADU', 'Recent Legacy Builders LA projects']) expect(t).toContain(heading);
    // No build timeline anywhere: it is discussed in the consultation (owner, 2026-12-12).
    expect(t).not.toContain('From first call to move-in');
    expect(html).not.toContain('id="fn-timeline"');
    expect(t).not.toMatch(/\b(weeks?|months?)\b/i);
    for (const id of ['studio', '1bed', '2bed', '3bed']) expect(html).toContain(`href="/estimator/legacy-builders/design?step=1&amp;model=${id}"`);
    expect(t).toContain('CSLB #1143149');
    expect(t).not.toContain('1126676');
    // No price on the landing (revealed only after the contact step).
    expect(t).not.toMatch(/\$\d/);
    const meta = await landingMetadata({ params: Promise.resolve({ slug: 'legacy-builders' }) });
    // Real prices (Marty's), so the page may be indexed.
    expect(meta.robots).toMatchObject({ index: true });
  });

  it('the other funnels’ landings are unchanged (no new sections, no theme)', async () => {
    const t = text(renderToStaticMarkup(await EstimatorPage({ params: Promise.resolve({ slug: 'adu' }) })));
    expect(t).not.toMatch(/Pick your ADU|From first call to move-in/);
  });

  it('/design?step=1&model=2bed opens with the two bedroom picked', async () => {
    const design = renderToStaticMarkup(
      await FunnelDesignPage({ params: Promise.resolve({ slug: 'legacy-builders' }), searchParams: Promise.resolve({ step: '1', model: '2bed' }) }),
    );
    expect(text(design)).toContain('Step 1 of 5');
    expect(design).toContain('/estimator/legacy-builders/plan-2bed');
    const finish = renderToStaticMarkup(
      await FunnelDesignPage({ params: Promise.resolve({ slug: 'legacy-builders' }), searchParams: Promise.resolve({ step: '2', model: '2bed', finish: 'luxe' }) }),
    );
    expect(finish).toContain('/estimator/legacy-builders/ext-2bed-luxe');
  });
});

describe('lead through the legacy-builders client funnel', () => {
  const contact = { firstName: 'Jordan', lastName: 'Rivera', email: 'jordan@example.test', phone: '3235550142', consent: true, website: '' };
  const post = (body: unknown) =>
    POST(
      new Request('https://homequote.example/api/estimator/legacy-builders/lead', {
        method: 'POST', headers: { origin: 'https://homequote.example' }, body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ slug: 'legacy-builders' }) },
    );
  const picks = { model: '1bed', finish: 'luxe', kitchen: 'upgraded', bath: 'standard', storage: 'standard' };
  const lead = (over: Record<string, unknown> = {}) => ({
    answers: funnelAnswers(SPEC, picks),
    funnel: picks,
    zip: '90042',
    address: '4855 Lincoln Ave, Los Angeles, CA 90042',
    homeowner: 'yes',
    contact,
    consentText: estimatorConsentText(contractor.contractorName),
    measurement: false,
    ...over,
  });

  it('the client funnel is valid: Los Angeles County, California only, a detached ADU qualifies', () => {
    expect(funnelConfig.clientName).toBe('Legacy Builders LA');
    expect(funnelConfig.serviceArea.zipPrefixes).toContain('900');
    expect(funnelConfig.serviceArea.strictStates).toEqual(['CA']);
    // The ad landing (/estimate/legacy-builders): four short qualifying questions, then contact and booking.
    expect(funnelConfig.questions.map((q) => q.id)).toEqual(['service', 'zip', 'homeowner', 'timeline']);
    expect(funnelConfig.logoIncludesName).toBe(true);
    expect(funnelConfig.primaryColor).toBe('#111111');
    expect(funnelConfig.trust.license).toContain('CSLB #1143149');
    expect(funnelConfig.calendarProvider).toBe('homequote');
    expect(JSON.stringify(funnelConfig)).not.toMatch(/ballpark/i);
  });

  it('re-prices the picks on the server, files a qualified lead under Legacy Builders and returns the booking ticket', async () => {
    const res = await post(lead());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, qualified: true });
    expect(body.estimate.low).toBe(estimateFunnel(SPEC, template, picks).total!.low);
    expect(typeof body.bookingTicket).toBe('string');
    expect(body.shareUrl).toMatch(/^\/estimator\/legacy-builders\/my-design\?model=1bed&finish=luxe/);
    const args = m.rpc.mock.calls[0]![1] as Record<string, unknown>;
    expect(args).toMatchObject({ p_qualified: true, p_consent: consentText(funnelConfig) });
    expect(args.p_answers).toMatchObject({ service: 'detached', homeowner: 'yes', zip: '90042' });
  });
});

describe('Legacy Builders landing testimonial', () => {
  it("quotes Zach's own words, with no timeline, cost or street address", async () => {
    const { LEGACY_BUILDERS_FUNNEL } = await import('@/content/estimators/legacy-builders-funnel');
    const t = LEGACY_BUILDERS_FUNNEL.landing.testimonial;
    expect(t?.name).toBe('Zach');
    expect(t?.quote).toContain('best experience with a contractor');
    expect(`${t?.quote} ${t?.detail}`).not.toMatch(/\b(week|month|day|\$|Lincoln)/i);
  });
});
