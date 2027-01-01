import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MissingResultsBanner } from '@/components/calls/missing-results-banner';

describe('MissingResultsBanner', () => {
  it('renders nothing when every past meeting has a result', () => {
    expect(renderToStaticMarkup(<MissingResultsBanner count={0} viewer="admin" />)).toBe('');
  });

  it('tells an admin how many meetings need a result and links to that list', () => {
    const h = renderToStaticMarkup(<MissingResultsBanner count={23} viewer="admin" />);
    expect(h).toContain('role="status"');
    expect(h).toContain('23 past sales meetings have no result');
    expect(h).toContain('Sold, Not sold');
    expect(h).toContain('href="/app/calls/appointments?when=decide"');
    expect(h).toContain('Log results');
  });

  it('asks a caller to mark their own meeting held or no-show', () => {
    const h = renderToStaticMarkup(<MissingResultsBanner count={1} viewer="partner" />);
    expect(h).toContain('1 past sales meeting has no result');
    expect(h).toContain('Completed or No-show');
    expect(h).toContain('Mark them');
  });
});
