import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '@/lib/types';
import { parseCsv } from '@/lib/calls/csv';
import { buildReport, type RawProspectRow } from '@/lib/calls/import';
import { distribute, isDuplicateKeys } from './catalog';
import { listAssignees, loadExistingKeys, MAX_PER_CALLER } from './run';

/**
 * "Import list": an admin uploads a prospect CSV in the browser. Rows are
 * normalized and de-duplicated within the file (lib/calls/import), checked
 * against the WHOLE prospect history (same keys as Refresh Prospects), dealt
 * round-robin to the chosen callers up to N each, and written through the
 * admin's own RLS client. Rows beyond the cap are not imported; importing the
 * same file again later skips whatever is already in.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** An error whose message is safe and plain enough to show the admin as is. */
export class ImportUploadError extends Error {}

export interface UploadImportRequest {
  csvText: string;
  fileName: string;
  callerIds: string[];
  perCaller: number;
}

export interface UploadImportResult {
  /** Rows added, per caller id. */
  perCaller: { callerId: string; added: number }[];
  added: number;
  duplicatesInFile: number;
  duplicatesInHistory: number;
  noPhone: number;
  /** Eligible rows that did not fit under the per-caller cap. */
  leftOver: number;
  sourceRows: number;
  batch: string;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export async function runUploadImport(
  supabase: SupabaseClient,
  me: Pick<Profile, 'id' | 'role'>,
  req: UploadImportRequest
): Promise<UploadImportResult> {
  if (me.role !== 'admin') throw new ImportUploadError('Admin only');
  if (Buffer.byteLength(req.csvText, 'utf8') > MAX_UPLOAD_BYTES) {
    throw new ImportUploadError('That file is over 4 MB. Split it into smaller files and import them one at a time.');
  }
  const perCaller = Math.max(1, Math.min(MAX_PER_CALLER, Math.floor(req.perCaller || 100)));

  const callerIds = [...new Set(req.callerIds)];
  const active = new Set((await listAssignees(supabase)).map((a) => a.id));
  if (callerIds.length === 0 || callerIds.some((id) => !active.has(id))) {
    throw new ImportUploadError('A selected caller is no longer active. Refresh the page and choose again.');
  }

  const rows = parseCsv(req.csvText.replace(/^﻿/, ''));
  if (rows.length === 0) {
    throw new ImportUploadError('That file has no rows. It needs a header line and at least one company.');
  }
  if (!('company_name' in rows[0])) {
    throw new ImportUploadError(
      `That file has no "company_name" column, so there is nothing to import. Columns found: ${Object.keys(rows[0]).join(', ') || 'none'}.`
    );
  }

  const { report, kept } = buildReport(rows as RawProspectRow[]);

  const callable = kept.filter((k) => k.phone_e164);
  const noPhone = kept.length - callable.length;

  const existing = await loadExistingKeys(supabase);
  let duplicatesInHistory = 0;
  const fresh = callable.filter((k) => {
    if (isDuplicateKeys(k, existing)) {
      duplicatesInHistory += 1;
      return false;
    }
    return true;
  });

  const buckets = distribute(fresh, callerIds, perCaller);
  const importedCount = [...buckets.values()].reduce((n, b) => n + b.length, 0);

  // Batch name: the file's niche if it has exactly one, otherwise the file name.
  const niches = new Set(kept.map((k) => k.niche).filter((n): n is string => !!n));
  const label = (niches.size === 1 ? slug([...niches][0]) : '') || slug(req.fileName) || 'list';
  const batch = `upload-${label}-${new Date().toISOString().slice(0, 10)}`;

  let duplicatesLate = 0;
  const perCallerAdded: { callerId: string; added: number }[] = [];
  let added = 0;
  for (const [callerId, items] of buckets) {
    let callerAdded = 0;
    for (let i = 0; i < items.length; i += 100) {
      const chunk = items.slice(i, i + 100).map((k) => ({
        company_name: k.company_name,
        phone: k.phone,
        website: k.website,
        email: k.email,
        city: k.city,
        county: k.county,
        state: k.state,
        service_area: k.service_area,
        primary_services: k.primary_services,
        category: k.category,
        rating: k.rating,
        review_count: k.review_count,
        is_pool_cleaning_only: k.is_pool_cleaning_only,
        flags: k.flags,
        notes: k.notes,
        niche: k.niche,
        assigned_to: callerId,
        assigned_at: new Date().toISOString(),
        assigned_by: me.id,
        source: 'import',
        import_batch: batch,
        created_by: me.id,
        updated_by: me.id,
      }));
      // One at a time only if the batch trips a unique index, so one late duplicate cannot sink the other 99.
      const { error } = await supabase.from('contractor_prospects').insert(chunk);
      if (!error) {
        callerAdded += chunk.length;
        continue;
      }
      for (const row of chunk) {
        const { error: one } = await supabase.from('contractor_prospects').insert(row);
        if (one) duplicatesLate += 1;
        else callerAdded += 1;
      }
    }
    perCallerAdded.push({ callerId, added: callerAdded });
    added += callerAdded;
  }
  duplicatesInHistory += duplicatesLate;

  const result: UploadImportResult = {
    perCaller: perCallerAdded,
    added,
    duplicatesInFile: report.duplicates,
    duplicatesInHistory,
    noPhone,
    leftOver: fresh.length - importedCount,
    sourceRows: report.sourceRows,
    batch,
  };

  await supabase.from('audit_logs').insert({
    actor_id: me.id,
    action: 'prospect.import_upload',
    target_user_id: null,
    metadata: { file: req.fileName.slice(0, 200), callers: callerIds, per_caller: perCaller, ...result },
  });
  return result;
}
