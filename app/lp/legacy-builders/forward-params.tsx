'use client';

import { useEffect } from 'react';

/**
 * Carries the ad's query string (UTMs, fbclid) onto every link into the
 * Legacy estimator, so the lead keeps its attribution and Meta click id.
 */
export function ForwardParams() {
  useEffect(() => {
    const incoming = new URLSearchParams(window.location.search);
    if ([...incoming.keys()].length === 0) return;
    document.querySelectorAll<HTMLAnchorElement>('a[data-fwd]').forEach((a) => {
      const url = new URL(a.href, window.location.origin);
      incoming.forEach((value, key) => {
        if (!url.searchParams.has(key)) url.searchParams.set(key, value);
      });
      a.href = url.pathname + url.search;
    });
  }, []);
  return null;
}
