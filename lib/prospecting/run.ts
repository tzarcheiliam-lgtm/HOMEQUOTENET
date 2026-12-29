import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '@/lib/types';
import { CALL_ASSIGNEE_ROLES, type CallerOption } from '@/lib/calls/callers';
import {
  distribute,
  isDuplicate,
  keyNameCity,
  countiesForMarkets,
  planQueries,
  qualify,
  resolveNiche,
  type Disqualification,
  type ExistingKeys,
  type Niche,
  type PlannedQuery,
  type QualifiedProspect,
  type SourcedBusiness,
} from './catalog';
import * as places from './google-places';
import * as yelp from './yelp';
import { PROSPECT_SOURCES, type SourceId } from './sources';

/**
 * Orchestrates one "Find New Prospects" run end to end, reporting progress as
 * it goes. Everything durable is written through the caller's own Supabase
 * client (admin RLS), and the run itself is recorded in prospect_refresh_runs
 * whatever the outcome.
 */

export interface RefreshRequest {
  nicheSlug: string;
  customNiche?: string | null;
  callerIds: string[];
  perCaller: number;
  /** Which sources to search; omitted = every source that has a key. */
  sources?: string[];
  /** Market slugs (MARKETS in catalog.ts), searched in that order; omitted = DEFAULT_MARKETS. */
  markets?: string[];
  /** Stop searching after this long and save what was found (tests shorten it). */
  budgetMs?: number;
}

/**
 * The route may run 300 s. Searching stops at this mark so the inserts and the
 * final event always fit; before this, a long run was cut off mid-search and
 * saved nothing.
 */
export const SEARCH_BUDGET_MS = 230_000;

/**
 * Searches in one county that may add nothing new before the rest of that
 * county is skipped. A called-through market (LA) is passed in seconds instead
 * of burning the whole run on duplicates.
 */
export const DRY_LIMIT = 4;

export type ProgressEvent =
  | { type: 'progress'; message: string }
  | { type: 'done'; added: number; duplicates: number; unqualified: number; runId: string; /** Why a source stopped early; what it had found was still added. */ stopped?: string }
  | { type: 'not_configured'; envVar: string; provider: string; runId: string }
  | { type: 'error'; message: string; runId?: string };

export const MAX_PER_CALLER = 250;

const SOURCE_CONFIGURED: Record<SourceId, () => boolean> = {
  google_places: places.isConfigured,
  yelp: yelp.isConfigured,
};

/**
 * Runs one planned query on one source, handing each page of listings to
 * `onPage`. Google takes the whole text query; Yelp takes the term and place.
 */
async function searchSource(
  id: SourceId,
  q: PlannedQuery,
  onPage: (page: SourcedBusiness[]) => Promise<boolean | void>
): Promise<void> {
  if (id === 'yelp') await yelp.searchBusinesses(q, onPage);
  else await places.searchText(q.text, onPage);
}

/** Active accounts that can hold prospects: callers, and the admins who run them. */
export async function listAssignees(supabase: SupabaseClient): Promise<CallerOption[]> {
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, account_status, deleted_at')
    .in('role', [...CALL_ASSIGNEE_ROLES])
    .eq('account_status', 'active')
    .is('deleted_at', null);
  return ((data ?? []) as { id: string; full_name: string | null; email: string | null }[]).map(
    (p) => ({ id: p.id, name: p.full_name || p.email || 'Caller', email: p.email })
  );
}

/** The whole history: every prospect ever, archived or not, any status. */
export async function loadExistingKeys(supabase: SupabaseClient): Promise<ExistingKeys> {
  const keys: ExistingKeys = {
    phones: new Set(),
    domains: new Set(),
    nameCity: new Set(),
    external: new Set(),
  };
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('contractor_prospects')
      .select('company_name, city, phone_e164, website_domain, external_source, external_id')
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      if (r.phone_e164) keys.phones.add(r.phone_e164);
      if (r.website_domain) keys.domains.add(r.website_domain);
      if (r.city) keys.nameCity.add(keyNameCity(r.company_name, r.city));
      if (r.external_id) keys.external.add(`${r.external_source}:${r.external_id}`);
    }
    if (!data || data.length < pageSize) break;
  }
  return keys;
}

export async function runRefresh(
  supabase: SupabaseClient,
  me: Profile,
  req: RefreshRequest,
  emit: (e: ProgressEvent) => Promise<void> | void
): Promise<void> {
  const niche = resolveNiche(req.nicheSlug, req.customNiche);
  if (!niche) {
    await emit({ type: 'error', message: 'Choose a niche, or type a custom one (3+ characters).' });
    return;
  }
  const perCaller = Math.max(1, Math.min(MAX_PER_CALLER, Math.floor(req.perCaller || 100)));

  // Revalidate the exact ids selected in the dialog against active assignees.
  const assignees = await listAssignees(supabase);
  const activeIds = new Set(assignees.map((assignee) => assignee.id));
  const callerIds = [...new Set(req.callerIds)];
  for (const callerId of callerIds) {
    if (!activeIds.has(callerId)) {
      await emit({
        type: 'error',
        message: 'A selected caller is no longer active. Refresh the page and choose again.',
      });
      return;
    }
  }

  const counties = countiesForMarkets(req.markets);
  if (counties.length === 0) {
    await emit({ type: 'error', message: 'Choose at least one market.' });
    return;
  }

  // Sources: the ones asked for (or all), then only those with a key.
  const asked = req.sources?.length ? req.sources : PROSPECT_SOURCES.map((x) => x.id);
  const selected = PROSPECT_SOURCES.filter((x) => asked.includes(x.id) && SOURCE_CONFIGURED[x.id]());
  const wanted = PROSPECT_SOURCES.filter((x) => asked.includes(x.id));

  // The run row exists from the first moment so a crash still leaves a record.
  const { data: run, error: runErr } = await supabase
    .from('prospect_refresh_runs')
    .insert({
      requested_by: me.id,
      niche: niche.label,
      callers: callerIds,
      requested_per_caller: perCaller,
      counties: counties.map((c) => `${c.name}, ${c.state}`),
      provider: selected.map((x) => x.id).join(',') || places.PROVIDER_ID,
      status: 'running',
    })
    .select('id')
    .single();
  if (runErr || !run) {
    await emit({ type: 'error', message: runErr?.message ?? 'Could not start the run' });
    return;
  }
  const runId = run.id as string;
  const log: { at: string; message: string }[] = [];
  const progress = async (message: string) => {
    log.push({ at: new Date().toISOString(), message });
    await emit({ type: 'progress', message });
  };
  const finish = async (patch: Record<string, unknown>) => {
    await supabase
      .from('prospect_refresh_runs')
      .update({ ...patch, log, finished_at: new Date().toISOString() })
      .eq('id', runId);
  };

  if (selected.length === 0) {
    await progress(`Searching for ${niche.label}...`);
    const envVars = (wanted.length ? wanted : PROSPECT_SOURCES).map((x) => x.envVar);
    await progress(`No business-data source is connected (${envVars.join(' or ')} is not set).`);
    await finish({ status: 'not_configured', error: `${envVars.join(' / ')} not set` });
    await emit({
      type: 'not_configured',
      envVar: envVars.join(' or '),
      provider: (wanted.length ? wanted : PROSPECT_SOURCES).map((x) => x.label).join(' or '),
      runId,
    });
    return;
  }

  try {
    await progress(`Searching for ${niche.label}...`);
    const target = perCaller * callerIds.length;
    const existing = await loadExistingKeys(supabase);

    const accepted: QualifiedProspect[] = [];
    const seenThisRun = new Set<string>();
    let fetched = 0;
    let duplicates = 0;
    let unqualified = 0;
    const reasons: Record<Disqualification, number> = {
      closed: 0, no_phone: 0, invalid_phone: 0, outside_target_counties: 0, niche_mismatch: 0,
    };

    const bySource: Record<string, number> = {};
    const skipped: string[] = [];
    const details: string[] = []; // the providers' own words, for the run row
    const deadline = Date.now() + (req.budgetMs ?? SEARCH_BUDGET_MS);
    let outOfTime = false;
    for (const source of selected) {
      if (accepted.length >= target || outOfTime) break;
      await progress(`Searching ${source.label}...`);
      const before = accepted.length;
      let lastCounty = '';
      const dry = new Map<string, number>(); // county → searches in a row with nothing new
      const skippedCounties = new Set<string>();
      for (const q of planQueries(niche, counties)) {
        if (accepted.length >= target) break;
        if (Date.now() >= deadline) {
          outOfTime = true;
          await progress('Time limit reached: saving what was found. Run it again to keep going.');
          break;
        }
        const countyKey = q.text.slice(-2) + ':' + q.county;
        if (skippedCounties.has(countyKey)) continue;
        if (q.county !== lastCounty) {
          lastCounty = q.county;
          await progress(`${source.label}: ${q.county} County, ${q.text.slice(-2)}...`);
        }
        const beforeQuery = accepted.length;
        try {
          await searchSource(source.id, q, async (page) => {
            for (const b of page) {
              const uid = `${b.externalSource}:${b.externalId}`;
              if (seenThisRun.has(uid)) continue; // same listing from an overlapping query
              seenThisRun.add(uid);
              fetched += 1;
              const judged = qualify(b, niche, counties);
              if (!judged.ok) {
                unqualified += 1;
                reasons[judged.reason] += 1;
                continue;
              }
              // isDuplicate also catches the same business found on another source (phone, domain, name + city).
              if (isDuplicate(judged.prospect, existing)) {
                duplicates += 1;
                continue;
              }
              accepted.push(judged.prospect);
            }
            return accepted.length >= target; // stop paging once we have enough
          });
        } catch (e) {
          // One source failing (bad key, quota) must not sink the others.
          // Neither may it throw away listings already found (and paid for).
          if (selected.length === 1 && accepted.length === 0) throw e;
          const why = (e as Error).message;
          skipped.push(selected.length === 1 ? why : `${source.label}: ${why}`);
          details.push((e as { detail?: string }).detail ?? why);
          const last = source === selected[selected.length - 1];
          await progress(`${source.label} stopped early. ${last ? 'Keeping what was found.' : 'Carrying on with the others.'}`);
          break;
        }
        const n = accepted.length > beforeQuery ? 0 : (dry.get(countyKey) ?? 0) + 1;
        dry.set(countyKey, n);
        if (n >= DRY_LIMIT) {
          skippedCounties.add(countyKey);
          await progress(`${q.county} County is mostly in your list already; moving on.`);
        }
      }
      bySource[source.id] = accepted.length - before;
    }
    if (accepted.length === 0 && skipped.length === selected.length) {
      throw Object.assign(new Error(skipped.join(' · ')), { detail: details.join(' · ') });
    }
    for (const source of selected) {
      if (bySource[source.id] !== undefined) await progress(`${source.label}: ${bySource[source.id]} new`);
    }

    await progress('Checking business information...');
    await progress(
      `Removing duplicates... (${duplicates} already in your prospect history, ${unqualified} unqualified)`
    );
    await progress('Adding new prospects...');

    const buckets = distribute(accepted, callerIds, perCaller);
    let added = 0;
    const batch = `refresh-${niche.slug}-${new Date().toISOString().slice(0, 10)}`;
    for (const [callerId, items] of buckets) {
      for (let i = 0; i < items.length; i += 100) {
        const chunk = items.slice(i, i + 100).map((p) => ({
          ...p,
          assigned_to: callerId,
          assigned_at: new Date().toISOString(),
          assigned_by: me.id,
          source: 'refresh',
          import_batch: batch,
          created_by: me.id,
          updated_by: me.id,
        }));
        // Insert one at a time only if the batch trips a unique index, so a
        // single late duplicate cannot sink the other 99.
        const { error } = await supabase.from('contractor_prospects').insert(chunk);
        if (!error) {
          added += chunk.length;
          continue;
        }
        for (const row of chunk) {
          const { error: one } = await supabase.from('contractor_prospects').insert(row);
          if (one) duplicates += 1;
          else added += 1;
        }
      }
    }

    await finish({
      status: 'completed',
      added_count: added,
      duplicate_count: duplicates,
      unqualified_count: unqualified,
      fetched_count: fetched,
      ...(details.length ? { error: `Stopped early: ${details.join(' · ')}` } : {}),
    });
    await supabase.from('audit_logs').insert({
      actor_id: me.id,
      action: 'prospect.refresh',
      target_user_id: null,
      metadata: { run_id: runId, niche: niche.label, callers: callerIds, markets: req.markets ?? null, sources: selected.map((x) => x.id), by_source: bySource, added, duplicates, unqualified, reasons },
    });
    await emit({ type: 'done', added, duplicates, unqualified, runId, ...(skipped.length ? { stopped: skipped.join(' · ') } : {}) });
  } catch (e) {
    const message = (e as Error).message;
    // The run row keeps the provider's own words; the person sees plain ones.
    const detail = (e as { detail?: string }).detail;
    await finish({ status: 'failed', error: detail ?? message });
    await emit({ type: 'error', message, runId });
  }
}

export type { Niche };
