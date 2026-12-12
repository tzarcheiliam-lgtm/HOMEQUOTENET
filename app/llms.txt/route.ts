import { site } from '@/content/site';
import { industries } from '@/content/industries';
import { locationPages } from '@/content/locations';
import { guides } from '@/content/guides';

/**
 * /llms.txt (llmstxt.org): a plain-Markdown map of the public site for AI
 * assistants and answer engines, so they describe HomeQuote Network from our
 * own pages. Built from the same lists as the sitemap, so new trade, city and
 * guide pages appear here automatically. Facts only, no claims.
 */
export const dynamic = 'force-static';

export function GET() {
  const url = (path: string) => `${site.url}${path}`;
  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.name} runs the marketing for home-service contractors in Southern California: paid social and search ads, landing pages, fast follow-up and qualification of every inquiry, and qualified homeowners booked onto the contractor's calendar. Flat monthly management fee; ad spend is paid separately, directly to the ad platforms; pricing is confirmed before launch. No pay-per-lead and no shared leads.`,
    '',
    `Markets: Los Angeles, Orange, Ventura, Riverside, San Bernardino and San Diego counties, assigned market by market. Contact: ${site.contact.email}, ${site.contact.phone}.`,
    '',
    '## Trades',
    '',
    ...industries.map((i) => `- [${i.navLabel} marketing](${url(`/${i.slug}`)}): ${i.seo.description}`),
    '',
    '## Markets',
    '',
    ...locationPages.map((l) => `- [${l.title}](${url(l.path)}): ${l.description}`),
    '',
    '## Guides',
    '',
    ...guides.map((g) => `- [${g.title}](${url(`/guides/${g.slug}`)}): ${g.description}`),
    '',
    '## Company',
    '',
    `- [Home](${url('/')}): what we run, how it works, who it is for, pricing model and FAQ.`,
    `- [Qualified appointment standards](${url('/lead-standards')}): what counts as a qualified booked appointment and what we do not promise.`,
    `- [Apply](${url('/apply')}): check whether a market is open.`,
    '',
    '## Homeowners',
    '',
    `- [Book a free in-home visit](${url('/book')}): bathroom, kitchen, ADU or pool projects.`,
    `- [ADU cost estimator](${url('/adu-estimator')}): an instant starting price for an ADU or garage conversion.`,
    '',
    '## Optional',
    '',
    `- [Privacy policy](${url('/privacy')})`,
    `- [Terms](${url('/terms')})`,
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
