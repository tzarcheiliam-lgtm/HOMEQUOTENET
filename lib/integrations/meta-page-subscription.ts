/**
 * Is a Facebook Page sending its Instant Form leads to our webhook, and if not, subscribe it.
 *
 * Meta only delivers a Page's `leadgen` webhooks when OUR app is subscribed to that Page
 * (`/{page-id}/subscribed_apps`). This runs server-side with the token already in the Vercel env
 * (the Page's own `META_PAGE_ACCESS_TOKEN_<page id>`, else the shared token), so nobody has to copy
 * a token onto a laptop to run `scripts/meta-subscribe-page.mjs`.
 *
 * Tokens travel only in the Authorization header and are never returned, logged or put in an error.
 * Graph error text is kept short and passed through as-is (it does not contain the token).
 */

export type SubscriptionCheck =
  | { ok: true; subscribed: boolean; fields: string[]; otherApps: number }
  | { ok: false; reason: SubscriptionFailure; message: string };

export type SubscribeResult =
  | { ok: true; fields: string[] }
  | { ok: false; reason: SubscriptionFailure; message: string };

export type SubscriptionFailure = 'missing_token' | 'auth' | 'permission' | 'not_found' | 'rate_limited' | 'http' | 'network';

type Fetch = typeof fetch;

const graphBase = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || 'v26.0'}`;

type GraphError = { message?: string; code?: number; error_subcode?: number; type?: string };

/** Plain-English reason for a Graph failure, with who has to fix it. */
export function explainGraphError(status: number, err: GraphError | null): { reason: SubscriptionFailure; message: string } {
  const code = err?.code ?? null;
  const raw = (err?.message ?? '').replace(/\s+/g, ' ').slice(0, 160);
  const detail = raw ? ` Meta said: "${raw}"` : '';
  if (code === 190 || status === 401) {
    return { reason: 'auth', message: `The Page token in Vercel is invalid or expired. Generate a new System User token and replace the env var.${detail}` };
  }
  if (code === 10 || code === 200 || (code !== null && code >= 200 && code < 300) || status === 403) {
    return {
      reason: 'permission',
      message: `The token can't manage this Page. Check the HomeQuote system user is assigned the Page (Full control) and the token has pages_manage_metadata, pages_show_list, pages_read_engagement and leads_retrieval.${detail}`,
    };
  }
  if (code === 100 || status === 404) {
    return { reason: 'not_found', message: `Meta can't find this Page with this token: check the Page ID and that the Page is shared with the HomeQuote business.${detail}` };
  }
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) {
    return { reason: 'rate_limited', message: `Meta is rate-limiting requests. Try again in a few minutes.${detail}` };
  }
  return { reason: 'http', message: `Meta returned an error (HTTP ${status}).${detail}` };
}

async function graph(
  doFetch: Fetch,
  path: string,
  token: string,
  init: { method?: 'GET' | 'POST'; body?: URLSearchParams } = {}
): Promise<{ ok: true; data: any } | { ok: false; reason: SubscriptionFailure; message: string }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const res = await doFetch(`${graphBase()}/${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      body: init.body,
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && !json?.error) return { ok: true, data: json };
    return { ok: false, ...explainGraphError(res.status, (json?.error as GraphError) ?? null) };
  } catch {
    return { ok: false, reason: 'network', message: "Couldn't reach Meta. Try again." };
  }
}

/**
 * `subscribed_apps` needs a PAGE token. A System User token can be exchanged for one
 * (`GET /{page-id}?fields=access_token`); a token that is already a Page token returns none, so it is used as-is.
 */
async function pageToken(doFetch: Fetch, pageId: string, token: string): Promise<string> {
  const r = await graph(doFetch, `${encodeURIComponent(pageId)}?fields=access_token`, token);
  const t = r.ok && typeof r.data?.access_token === 'string' ? r.data.access_token : null;
  return t || token;
}

type AppRow = { id?: string; subscribed_fields?: string[] };

function ourApp(rows: AppRow[], appId: string | null): AppRow | null {
  if (appId) return rows.find((a) => String(a.id) === appId) ?? null;
  // Without META_APP_ID we can't tell apps apart; only a lone subscribed app counts as ours.
  return rows.length === 1 ? rows[0] : null;
}

export async function checkPageLeadgen(
  pageId: string,
  token: string | null,
  opts: { appId?: string | null; fetch?: Fetch } = {}
): Promise<SubscriptionCheck> {
  if (!token) return { ok: false, reason: 'missing_token', message: 'No token for this Page: add its META_PAGE_ACCESS_TOKEN_<page id> in Vercel and redeploy.' };
  const doFetch = opts.fetch ?? fetch;
  const pt = await pageToken(doFetch, pageId, token);
  const r = await graph(doFetch, `${encodeURIComponent(pageId)}/subscribed_apps`, pt);
  if (!r.ok) return r;
  const rows: AppRow[] = Array.isArray(r.data?.data) ? r.data.data : [];
  const mine = ourApp(rows, opts.appId ?? process.env.META_APP_ID ?? null);
  const fields = (mine?.subscribed_fields ?? []).map(String);
  return { ok: true, subscribed: fields.includes('leadgen'), fields, otherApps: rows.length - (mine ? 1 : 0) };
}

/** Subscribe our app to the Page's `leadgen` field, keeping any fields it already had. */
export async function subscribePageLeadgen(
  pageId: string,
  token: string | null,
  opts: { appId?: string | null; fetch?: Fetch } = {}
): Promise<SubscribeResult> {
  if (!token) return { ok: false, reason: 'missing_token', message: 'No token for this Page: add its META_PAGE_ACCESS_TOKEN_<page id> in Vercel and redeploy.' };
  const doFetch = opts.fetch ?? fetch;
  const pt = await pageToken(doFetch, pageId, token);
  const current = await graph(doFetch, `${encodeURIComponent(pageId)}/subscribed_apps`, pt);
  const rows: AppRow[] = current.ok && Array.isArray(current.data?.data) ? current.data.data : [];
  const existing = (ourApp(rows, opts.appId ?? process.env.META_APP_ID ?? null)?.subscribed_fields ?? []).map(String);
  const fields = [...new Set([...existing, 'leadgen'])];
  const r = await graph(doFetch, `${encodeURIComponent(pageId)}/subscribed_apps`, pt, {
    method: 'POST',
    body: new URLSearchParams({ subscribed_fields: fields.join(',') }),
  });
  if (!r.ok) return r;
  if (r.data?.success !== true) return { ok: false, reason: 'http', message: 'Meta did not confirm the subscription. Check again in a minute.' };
  return { ok: true, fields };
}
