import { describe, expect, it, vi } from 'vitest';
import { checkPageLeadgen, explainGraphError, subscribePageLeadgen } from '@/lib/integrations/meta-page-subscription';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** A fake Graph API: a System User token that exchanges for a Page token, and a subscribed_apps edge. */
function graph(opts: { apps?: { id: string; subscribed_fields: string[] }[]; postResult?: unknown; error?: { status: number; body: unknown } } = {}) {
  const calls: { url: string; method: string; auth: string; body: string | null }[] = [];
  const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
    const auth = String((init.headers as Record<string, string>).Authorization);
    calls.push({ url, method: init.method ?? 'GET', auth, body: init.body ? String(init.body) : null });
    if (url.includes('fields=access_token')) return json({ id: '362916334406119', access_token: 'PAGE_TOKEN' });
    if (opts.error) return json(opts.error.body, opts.error.status);
    if (init.method === 'POST') return json(opts.postResult ?? { success: true });
    return json({ data: opts.apps ?? [] });
  });
  return { fetchFn: fetchFn as unknown as typeof fetch, calls };
}

describe('Page leadgen subscription', () => {
  it('reads the subscription with a Page token, never putting a token in the URL', async () => {
    const { fetchFn, calls } = graph({ apps: [{ id: 'APP1', subscribed_fields: ['leadgen'] }] });
    const r = await checkPageLeadgen('362916334406119', 'SYSTEM_USER_TOKEN', { appId: 'APP1', fetch: fetchFn });
    expect(r).toEqual({ ok: true, subscribed: true, fields: ['leadgen'], otherApps: 0 });
    expect(calls.every((c) => !c.url.includes('TOKEN'))).toBe(true);
    expect(calls[0].auth).toBe('Bearer SYSTEM_USER_TOKEN');
    expect(calls[1]).toMatchObject({ url: expect.stringContaining('/362916334406119/subscribed_apps'), auth: 'Bearer PAGE_TOKEN' });
  });

  it('reports "not subscribed" when only another app is subscribed', async () => {
    const { fetchFn } = graph({ apps: [{ id: 'OTHER', subscribed_fields: ['leadgen'] }] });
    expect(await checkPageLeadgen('362916334406119', 'T', { appId: 'APP1', fetch: fetchFn }))
      .toEqual({ ok: true, subscribed: false, fields: [], otherApps: 1 });
  });

  it('subscribes to leadgen and keeps the fields our app already had', async () => {
    const { fetchFn, calls } = graph({ apps: [{ id: 'APP1', subscribed_fields: ['feed'] }] });
    const r = await subscribePageLeadgen('362916334406119', 'T', { appId: 'APP1', fetch: fetchFn });
    expect(r).toEqual({ ok: true, fields: ['feed', 'leadgen'] });
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.auth).toBe('Bearer PAGE_TOKEN');
    expect(new URLSearchParams(post.body!).get('subscribed_fields')).toBe('feed,leadgen');
    expect(post.body).not.toContain('TOKEN');
  });

  it('does not claim success unless Meta confirms it', async () => {
    const { fetchFn } = graph({ postResult: { success: false } });
    expect(await subscribePageLeadgen('1234567', 'T', { appId: 'APP1', fetch: fetchFn })).toMatchObject({ ok: false, reason: 'http' });
  });

  it('explains a missing token, a bad token and a missing permission without echoing the token', async () => {
    expect(await checkPageLeadgen('1234567', null)).toMatchObject({ ok: false, reason: 'missing_token' });
    const bad = graph({ error: { status: 400, body: { error: { code: 190, message: 'Error validating access token' } } } });
    const r = await subscribePageLeadgen('1234567', 'SECRET_TOKEN', { appId: 'APP1', fetch: bad.fetchFn });
    expect(r).toMatchObject({ ok: false, reason: 'auth' });
    expect(JSON.stringify(r)).not.toContain('SECRET_TOKEN');
    expect(explainGraphError(403, { code: 200, message: 'Requires pages_manage_metadata' })).toMatchObject({ reason: 'permission' });
    expect(explainGraphError(400, { code: 100, message: 'Unsupported get request' })).toMatchObject({ reason: 'not_found' });
    expect(explainGraphError(400, { code: 4 })).toMatchObject({ reason: 'rate_limited' });
  });

  it('reports a network failure instead of throwing', async () => {
    const down = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    expect(await checkPageLeadgen('1234567', 'T', { appId: 'APP1', fetch: down })).toMatchObject({ ok: false, reason: 'network' });
  });
});
