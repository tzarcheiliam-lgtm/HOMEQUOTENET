import { describe, expect, it } from 'vitest';
import { dialHref, parseDialMode } from '@/lib/calls/dial-mode';
import { telHref } from '@/components/calls/format';

describe('dial mode', () => {
  it('keeps tel: links in phone mode', () => {
    expect(dialHref(telHref('(805) 555-0147'), 'phone')).toBe('tel:+18055550147');
  });
  it('rewrites to facetime-audio:// in FaceTime mode', () => {
    expect(dialHref(telHref('(805) 555-0147'), 'facetime')).toBe('facetime-audio://+18055550147');
  });
  it('passes null through and leaves odd hrefs alone', () => {
    expect(dialHref(null, 'facetime')).toBeNull();
    expect(dialHref('tel:+1;ext=9', 'facetime')).toBe('tel:+1;ext=9');
  });
  it('defaults unknown stored values to phone', () => {
    expect(parseDialMode(null)).toBe('phone');
    expect(parseDialMode('garbage')).toBe('phone');
    expect(parseDialMode('facetime')).toBe('facetime');
  });
});
