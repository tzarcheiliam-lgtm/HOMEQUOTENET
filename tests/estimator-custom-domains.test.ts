import { describe, expect, it } from 'vitest';
import { customDomainRoute, customDomainSlug } from '@/lib/estimator/custom-domains';

describe('contractor custom domains', () => {
  it('maps the contractor host (any case, port or trailing dot) and nothing else', () => {
    expect(customDomainSlug('adu.legacy-builders-la.com')).toBe('legacy-builders');
    expect(customDomainSlug('ADU.Legacy-Builders-LA.com:443')).toBe('legacy-builders');
    expect(customDomainSlug('adu.legacy-builders-la.com.')).toBe('legacy-builders');
    expect(customDomainSlug('homequotenet.com')).toBeNull();
    expect(customDomainSlug('legacy-builders-la.com')).toBeNull();
    expect(customDomainSlug(null)).toBeNull();
  });

  it('serves the estimator pages at the root', () => {
    expect(customDomainRoute('legacy-builders', '/')).toEqual({ kind: 'rewrite', path: '/estimator/legacy-builders' });
    expect(customDomainRoute('legacy-builders', '/gallery')).toEqual({ kind: 'rewrite', path: '/estimator/legacy-builders/gallery' });
    expect(customDomainRoute('legacy-builders', '/gallery/')).toEqual({ kind: 'rewrite', path: '/estimator/legacy-builders/gallery' });
    expect(customDomainRoute('legacy-builders', '/design')).toEqual({ kind: 'rewrite', path: '/estimator/legacy-builders/design' });
  });

  it('passes assets, APIs and the estimator paths through', () => {
    for (const p of ['/_next/static/chunks/a.js', '/api/estimator/legacy-builders/lead', '/estimator/legacy-builders/design', '/estimator/legacy-builders/gallery/a.webp', '/robots.txt', '/fonts/x.woff2', '/estimate/legacy-builders'])
      expect(customDomainRoute('legacy-builders', p), p).toEqual({ kind: 'pass' });
  });

  it('never shows HomeQuote pages on the contractor domain', () => {
    for (const p of ['/app', '/app/leads', '/sign-in', '/pricing', '/industries/roofing']) expect(customDomainRoute('legacy-builders', p), p).toEqual({ kind: 'redirect', path: '/' });
  });
});
