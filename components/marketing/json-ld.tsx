import { site } from '@/content/site';

/**
 * Structured data for marketing pages. Facts only: nothing here may state a
 * rating, review count, price or result that the business has not confirmed.
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      // JSON.stringify output is safe here except for "</script>"; escape "<" so content can never close the tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

/** Home › … › page. `trail` excludes Home; the last item is the current page. */
export function breadcrumbList(trail: { name: string; path: string }[]) {
  const items = [{ name: 'Home', path: '/' }, ...trail];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: `${site.url}${it.path === '/' ? '/' : it.path}`,
    })),
  };
}

/** A plain WebPage tied to the site's Organization (declared on the homepage). */
export function webPage(opts: { path: string; name: string; description: string; type?: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': opts.type ?? 'WebPage',
    '@id': `${site.url}${opts.path}#webpage`,
    url: `${site.url}${opts.path}`,
    name: opts.name,
    description: opts.description,
    inLanguage: 'en-US',
    isPartOf: { '@type': 'WebSite', '@id': `${site.url}/#website`, url: site.url, name: site.name },
    publisher: { '@type': 'Organization', '@id': `${site.url}/#organization`, name: site.name, url: site.url },
  };
}
