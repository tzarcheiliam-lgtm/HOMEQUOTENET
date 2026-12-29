'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireRole } from '@/lib/auth';
import { ingestLead } from '@/lib/integrations/intake';
import { normalizeMetaValue, META_PAGE_ID_RE, resolveMetaPages, resolveMetaPageToken, resolveMetaSecrets } from '@/lib/integrations/meta';
import { checkPageLeadgen, subscribePageLeadgen } from '@/lib/integrations/meta-page-subscription';

export type IntegrationState = { error?: string; success?: string } | undefined;

function str(fd: FormData, k: string): string | null {
  const v = fd.get(k);
  const s = v === null ? '' : String(v).trim();
  return s === '' ? null : s;
}

// Save Meta connection settings (verify token, page id, page access token).
export async function updateMetaIntegration(
  _prev: IntegrationState,
  fd: FormData
): Promise<IntegrationState> {
  await requireRole(['admin']);
  const id = str(fd, 'id');
  if (!id) return { error: 'Missing integration' };

  const verifyToken = str(fd, 'verify_token');
  const pageId = str(fd, 'page_id');
  const pageAccessToken = str(fd, 'page_access_token');
  const enabled = fd.get('is_enabled') === 'on';

  const supabase = await createClient();

  // Read existing config so we don't clobber other keys.
  const { data: current } = await supabase
    .from('integrations')
    .select('config')
    .eq('id', id)
    .single();
  const appSecret = str(fd, 'app_secret');
  const config = {
    ...((current?.config as Record<string, unknown>) ?? {}),
    page_id: pageId,
    // Keep existing token / app secret if the field is left blank.
    page_access_token:
      pageAccessToken ??
      ((current?.config as any)?.page_access_token ?? null),
    app_secret: appSecret ?? ((current?.config as any)?.app_secret ?? null),
    category: 'ads',
    platforms: ['facebook', 'instagram'],
  };

  const { error } = await supabase
    .from('integrations')
    .update({
      secret: verifyToken,
      config,
      is_enabled: enabled,
      status: enabled ? 'connected' : 'disconnected',
    })
    .eq('id', id);
  if (error) return { error: error.message };

  revalidatePath('/app/integrations/meta');
  revalidatePath('/app/integrations');
  return { success: 'Meta settings saved.' };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Save the list of Facebook Pages whose leads this integration imports (admin only). Page tokens are never stored
// here: each Page reads its own Vercel env var, META_PAGE_ACCESS_TOKEN_<page id>.
export async function saveMetaPages(
  _prev: IntegrationState,
  fd: FormData
): Promise<IntegrationState> {
  await requireRole(['admin']);
  const id = str(fd, 'id');
  if (!id) return { error: 'Missing integration' };

  const ids = fd.getAll('page_id').map((v) => String(v).trim());
  const labels = fd.getAll('label').map((v) => String(v).trim());
  const contractors = fd.getAll('contractor_id').map((v) => String(v).trim());
  const senders = fd.getAll('sender_name').map((v) => String(v).trim());

  const pages: { page_id: string; label: string | null; contractor_id: string | null; sender_name: string | null }[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i] && !labels[i] && !contractors[i] && !senders[i]) continue; // an empty row
    if (!META_PAGE_ID_RE.test(ids[i])) return { error: `Page ${i + 1}: enter the numeric Facebook Page ID.` };
    if (seen.has(ids[i])) return { error: `Page ${ids[i]} is listed twice.` };
    if (contractors[i] && !UUID.test(contractors[i])) return { error: `Page ${ids[i]}: pick a contractor from the list.` };
    if (senders[i].length > 40) return { error: `Page ${ids[i]}: the sender name is limited to 40 characters.` };
    seen.add(ids[i]);
    pages.push({ page_id: ids[i], label: labels[i] || null, contractor_id: contractors[i] || null, sender_name: senders[i] || null });
  }

  const supabase = await createClient();
  const { data: current } = await supabase.from('integrations').select('config').eq('id', id).single();
  const config = { ...((current?.config as Record<string, unknown>) ?? {}), pages };
  const { error } = await supabase.from('integrations').update({ config }).eq('id', id);
  if (error) return { error: error.message };

  revalidatePath('/app/integrations/meta');
  return { success: 'Pages saved.' };
}

export type MetaPageSubscription =
  | { status: 'subscribed' | 'not_subscribed'; fields: string[]; message: string }
  | { status: 'error'; message: string };

/** A Page saved on the Meta integration, and the token it reads from the env. Never returns the token to the browser. */
async function savedMetaPage(pageId: string) {
  if (!META_PAGE_ID_RE.test(pageId)) return { error: 'Enter the numeric Facebook Page ID.' } as const;
  const supabase = await createClient();
  const { data: integration } = await supabase
    .from('integrations')
    .select('id, secret, config')
    .eq('provider', 'meta')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!integration) return { error: 'The Meta integration is missing.' } as const;
  const page = resolveMetaPages(integration.config as Record<string, unknown>).find((p) => p.page_id === pageId);
  if (!page) return { error: 'Save this Page first, then subscribe it.' } as const;
  const token = resolveMetaPageToken(pageId, resolveMetaSecrets(integration as { secret: string | null; config: Record<string, unknown> | null }).accessToken);
  return { page, token } as const;
}

// Is this saved Page sending its Instant Form leads to our webhook? (admin only, read-only)
export async function checkMetaPageSubscription(pageId: string): Promise<MetaPageSubscription> {
  await requireRole(['admin']);
  const ctx = await savedMetaPage(String(pageId).trim());
  if ('error' in ctx) return { status: 'error', message: ctx.error! };
  const r = await checkPageLeadgen(ctx.page.page_id, ctx.token);
  if (!r.ok) return { status: 'error', message: r.message };
  return r.subscribed
    ? { status: 'subscribed', fields: r.fields, message: 'Subscribed: new Instant Form leads from this Page reach HomeQuote.' }
    : { status: 'not_subscribed', fields: r.fields, message: 'Not subscribed: Meta is not sending this Page’s leads to HomeQuote yet.' };
}

// Subscribe the HomeQuote app to a saved Page's `leadgen` webhook, with the token already in Vercel (admin only).
export async function subscribeMetaPage(pageId: string): Promise<MetaPageSubscription> {
  const me = await requireRole(['admin']);
  const ctx = await savedMetaPage(String(pageId).trim());
  if ('error' in ctx) return { status: 'error', message: ctx.error! };
  const r = await subscribePageLeadgen(ctx.page.page_id, ctx.token);
  if (!r.ok) return { status: 'error', message: r.message };
  // Audit row (append-only table; written with the service client, which RLS requires for inserts).
  await createAdminClient().from('meta_setup_log').insert({
    actor_user_id: me.id,
    contractor_id: ctx.page.contractor_id,
    action: 'page_leadgen_subscribe',
    via: 'app',
    metadata: { page_id: ctx.page.page_id, fields: r.fields },
  });
  revalidatePath('/app/integrations/meta');
  return { status: 'subscribed', fields: r.fields, message: 'Subscribed: new Instant Form leads from this Page now reach HomeQuote.' };
}

// Generate (or rotate) the API key for a generic provider (website/zapier/api).
// Required so the generic intake endpoint can authenticate callers (C3).
export async function regenerateIntegrationSecret(fd: FormData): Promise<void> {
  await requireRole(['admin']);
  const id = str(fd, 'id');
  if (!id) return;
  const { randomBytes } = await import('node:crypto');
  const secret = randomBytes(24).toString('hex');
  const supabase = await createClient();
  await supabase.from('integrations').update({ secret }).eq('id', id);
  revalidatePath('/app/integrations');
}

export async function toggleIntegration(fd: FormData): Promise<void> {
  await requireRole(['admin']);
  const id = str(fd, 'id');
  const enable = fd.get('enable') === 'true';
  if (!id) return;
  const supabase = await createClient();
  await supabase
    .from('integrations')
    .update({
      is_enabled: enable,
      status: enable ? 'connected' : 'disabled',
    })
    .eq('id', id);
  revalidatePath('/app/integrations');
}

// Run a simulated Meta lead through the real intake pipeline (no ad spend).
export async function simulateMetaLead(
  _prev: IntegrationState,
  fd: FormData
): Promise<IntegrationState> {
  await requireRole(['admin']);
  const integrationId = str(fd, 'integration_id');

  const value = {
    leadgen_id: `test_${Date.now()}`,
    created_time: new Date().toISOString(),
    platform: str(fd, 'platform') ?? 'facebook',
    campaign_name: str(fd, 'campaign'),
    campaign_id: str(fd, 'campaign_id'),
    adset_name: str(fd, 'ad_set'),
    ad_name: str(fd, 'ad'),
    form_name: str(fd, 'form') ?? 'Test Form',
    form_id: str(fd, 'form_id') ?? 'test_form',
    field_data: [
      { name: 'full_name', values: [str(fd, 'full_name') ?? 'Test Lead'] },
      { name: 'email', values: [str(fd, 'email') ?? ''] },
      { name: 'phone_number', values: [str(fd, 'phone') ?? ''] },
      { name: 'city', values: [str(fd, 'city') ?? ''] },
      { name: 'state', values: [str(fd, 'state') ?? ''] },
      { name: 'zip_code', values: [str(fd, 'zip') ?? ''] },
    ],
  };

  const result = await ingestLead(normalizeMetaValue(value), {
    integrationId,
    provider: 'meta',
    platform: value.platform,
    rawPayload: { simulated: true, value },
  });

  revalidatePath('/app/integrations/meta');
  revalidatePath('/app/lead-intake');

  if (result.status === 'created')
    return { success: 'Test lead created and pushed through the pipeline.' };
  if (result.status === 'duplicate')
    return { success: 'Detected as a duplicate — no new lead created (logged).' };
  return { error: result.error ?? 'Simulation failed.' };
}
