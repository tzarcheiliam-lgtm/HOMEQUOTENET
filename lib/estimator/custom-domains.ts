/*
 * A contractor's own domain for its estimator (e.g. adu.legacy-builders-la.com). The domain is added
 * to the Vercel project and pointed at it by a CNAME in the contractor's DNS; middleware.ts then
 * serves the contractor's pages at the domain's root:
 *   /          -> /estimator/<slug>
 *   /gallery   -> /estimator/<slug>/gallery   (likewise /design, /my-design)
 * Assets, APIs and the estimator's own absolute links (/estimator/<slug>/..., /_next, /api/...) pass
 * through unchanged. Any other path (HomeQuote's own site, the CRM) is sent back to the root, so the
 * contractor's domain never shows HomeQuote pages.
 */

export const CUSTOM_DOMAINS: Record<string, string> = {
  'adu.legacy-builders-la.com': 'legacy-builders',
};

const PAGES = new Set(['/gallery', '/design', '/my-design']);
const PASS = ['/_next/', '/api/', '/estimator/', '/estimate/', '/embed/', '/booking/', '/book/', '/lp/', '/.well-known/'];

export type CustomDomainRoute = { kind: 'rewrite'; path: string } | { kind: 'redirect'; path: string } | { kind: 'pass' };

/** The contractor slug for a request host ("Adu.Example.com:443" -> slug), or null for HomeQuote's own hosts. */
export function customDomainSlug(host: string | null | undefined): string | null {
  if (!host) return null;
  const name = host.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  return CUSTOM_DOMAINS[name] ?? null;
}

/** What to do with a path on a contractor's domain. */
export function customDomainRoute(slug: string, pathname: string): CustomDomainRoute {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/') return { kind: 'rewrite', path: `/estimator/${slug}` };
  if (PAGES.has(path)) return { kind: 'rewrite', path: `/estimator/${slug}${path}` };
  if (PASS.some((p) => path.startsWith(p)) || /\/[^/]+\.[a-z0-9]{2,5}$/i.test(path)) return { kind: 'pass' };
  return { kind: 'redirect', path: '/' };
}
