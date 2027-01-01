'use client';

import { useEffect } from 'react';

/**
 * Carries the ad's query string (UTMs, fbclid) onto every link into the
 * Legacy estimator, so the lead keeps its attribution and Meta click id.
 */
export function forwardHref(href: string, search: string): string {
  const incoming = new URLSearchParams(search);
  const url = new URL(href, 'https://x.invalid');
  incoming.forEach((value, key) => {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  });
  return url.pathname + url.search;
}

export function ForwardParams() {
  useEffect(() => {
    if (!window.location.search) return;
    document.querySelectorAll<HTMLAnchorElement>('a[data-fwd]').forEach((a) => {
      a.href = forwardHref(a.getAttribute('href') ?? a.href, window.location.search);
    });
  }, []);
  return null;
}
