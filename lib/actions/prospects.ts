'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isCallAssigneeRole } from '@/lib/calls/callers';
import { createClient } from '@/lib/supabase/server';
import { requireCallWorkspace, requireRole } from '@/lib/auth';
import {
  BULK_MAX,
  listCallers,
  nextProspectIdFor,
  nextProspectInContext,
  prospectIdsMatching,
  type ProspectFilters,
} from '@/lib/data/prospects';
import { CALL_VIEWS, type CallView } from '@/lib/calls/constants';
import { contextFrom, contextQuery, hasListContext, withContext } from '@/lib/calls/context';
import { flushNotificationsSoon } from '@/lib/notifications/outbox';
import { runTextRemindersSoon } from '@/lib/sms/reminders';
import { flushCalendarSyncSoon } from '@/lib/calendar/sync.server';
import {
  prospectPatchFor,
  validateOutcome,
  type OutcomeInput,
  type OutcomeValidation,
} from '@/lib/calls/rules';
import type { ProspectDisposition, SalesAppointmentStatus } from '@/lib/types';

/**
 * Server actions for the calling workspace.
 *
 * Every action re-checks the user and, for callers, that the prospect is
 * assigned to them — even though RLS would refuse the write anyway. Two
 * independent checks mean a bug in one is not a hole. Nothing here trusts a
 * payload field for authorization: assignment changes are admin-only actions
 * that read the target from the form, never from a caller's request.
 */

export type ProspectActionState =
  | {
      ok: true;
      message?: string;
      nextId?: string | null;
      /** Set by "save, then offer the follow-up email": what the email needs to know. */
      followUp?: { outcome: ProspectDisposition; at: string | null; timeZone: string; type: string | null; n: number };
    }
  | { ok: false; error: string; fieldErrors?: OutcomeValidation['errors'] }
  | undefined;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
const opt = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === '' ? null : v;
};

/**
 * Turns the form's separate date + time + zone inputs into an ISO instant.
 * The caller types a wall-clock time in the prospect's zone; we need the
 * absolute moment so callbacks sort correctly across zones.
 */
function toInstant(date: string | null, time: string | null, timeZone: string): string | null {
  if (!date) return null;
  const t = time && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : '09:00';
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  if (![y, m, d, hh, mm].every(Number.isFinite)) return null;
  // Interpret the wall time in the zone by finding the UTC instant whose
  // representation in that zone matches. Two-pass handles DST edges.
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (ms: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
        .formatToParts(new Date(ms))
        .map((p) => [p.type, p.value])
    ) as Record<string, string>;
    const hour = parts.hour === '24' ? 0 : Number(parts.hour);
    const wall = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      hour,
      Number(parts.minute)
    );
    return wall - ms;
  };
  let instant = guess - offsetAt(guess);
  instant = guess - offsetAt(instant);
  return new Date(instant).toISOString();
}

async function assertCallerOwns(prospectId: string, userId: string, isAdmin: boolean) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('contractor_prospects')
    .select('id, assigned_to, disposition, company_name, call_attempt_count')
    .eq('id', prospectId)
    .maybeSingle();
  if (!data) throw new Error('Prospect not found or not accessible');
  if (!isAdmin && data.assigned_to !== userId) {
    throw new Error('This prospect is not assigned to you');
  }
  return data as {
    id: string;
    assigned_to: string | null;
    disposition: ProspectDisposition;
    company_name: string;
    call_attempt_count: number;
  };
}

/* ---- One live sales meeting per prospect -------------------------------- */

const OPEN_MEETING: SalesAppointmentStatus[] = ['scheduled', 'confirmed', 'rescheduled'];
type OpenMeeting = { id: string; scheduled_at: string; ends_at?: string | null };
type MeetingDetails = { decision_maker_name: string | null; time_zone: string; appointment_type: string | null; contact_info: string | null; notes: string | null };

/** The update for an existing meeting: new details, and if the time moved, a reschedule (confirmation and reminder stamps reset). */
function meetingPatch(m: OpenMeeting, at: string, d: MeetingDetails) {
  const moved = new Date(m.scheduled_at).getTime() !== new Date(at).getTime();
  const base = { decision_maker_name: d.decision_maker_name, time_zone: d.time_zone, appointment_type: d.appointment_type, contact_info: d.contact_info, notes: d.notes };
  if (!moved) return base;
  const duration = m.ends_at ? new Date(m.ends_at).getTime() - new Date(m.scheduled_at).getTime() : null;
  return {
    ...base, scheduled_at: at, status: 'rescheduled' as const, confirmed_at: null,
    ...(duration !== null ? { ends_at: new Date(new Date(at).getTime() + duration).toISOString() } : {}),
  };
}

/* ---- Log a call outcome --------------------------------------------------- */

export async function logCallOutcome(
  _prev: ProspectActionState,
  fd: FormData
): Promise<ProspectActionState> {
  const me = await requireCallWorkspace();
  const isAdmin = me.role === 'admin';
  const prospectId = str(fd, 'prospect_id');
  if (!prospectId) return { ok: false, error: 'Missing prospect' };

  let owned;
  try {
    owned = await assertCallerOwns(prospectId, me.id, isAdmin);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  const timeZone = opt(fd, 'time_zone') ?? 'America/Los_Angeles';
  const input: OutcomeInput = {
    outcome: str(fd, 'outcome'),
    notes: opt(fd, 'notes'),
    callback_at: toInstant(opt(fd, 'callback_date'), opt(fd, 'callback_time'), timeZone),
    decision_maker_name: opt(fd, 'decision_maker_name'),
    best_contact_method: opt(fd, 'best_contact_method'),
    follow_up_at: toInstant(opt(fd, 'follow_up_date'), opt(fd, 'follow_up_time'), timeZone),
    appointment_at: toInstant(opt(fd, 'appointment_date'), opt(fd, 'appointment_time'), timeZone),
    appointment_type: opt(fd, 'appointment_type'),
    time_zone: timeZone,
    contact_info: opt(fd, 'contact_info'),
    decision_maker_email: opt(fd, 'decision_maker_email'),
  };

  const v = validateOutcome(input);
  if (!v.ok || !v.outcome) {
    return { ok: false, error: 'Check the highlighted fields', fieldErrors: v.errors };
  }
  const outcome = v.outcome;

  // The interface never offers a call on a DNC prospect; refuse here too so a
  // stale tab cannot log one. (The DB trigger is the third line.)
  if (owned.disposition === 'do_not_call' && outcome !== 'do_not_call') {
    return { ok: false, error: 'This contractor is on the do-not-call list' };
  }

  const supabase = await createClient();

  // 1. The permanent record. Insert first: if this fails nothing else changes.
  const { data: attempt, error: aErr } = await supabase
    .from('prospect_call_attempts')
    .insert({
      prospect_id: prospectId,
      caller_id: me.id,
      caller_name: me.full_name || me.email,
      outcome,
      notes: input.notes,
      attempt_number: 0, // overwritten by the trigger from the prospect's counter
      previous_disposition: owned.disposition,
      new_disposition: outcome,
      callback_at: input.callback_at,
      appointment_at: input.appointment_at,
      created_by: me.id,
      updated_by: me.id,
    })
    .select('id')
    .single();
  if (aErr) return { ok: false, error: aErr.message };

  // 2. The prospect's current state, derived from the same input.
  const patch = prospectPatchFor(outcome, input);
  const { error: pErr } = await supabase
    .from('contractor_prospects')
    .update({ ...patch, updated_by: me.id })
    .eq('id', prospectId);
  if (pErr) return { ok: false, error: pErr.message };

  // 3. A booked sales call gets its own record so it can be tracked to completion. A prospect has ONE live meeting:
  // booking again (to reschedule or fix details) updates the open one instead of adding a duplicate.
  if (outcome === 'appointment_booked' && input.appointment_at) {
    const { data: openMeeting } = await supabase.from('prospect_sales_appointments').select('id,scheduled_at,ends_at')
      .eq('prospect_id', prospectId).in('status', OPEN_MEETING).order('scheduled_at', { ascending: false }).limit(1).maybeSingle();
    const details: MeetingDetails = {
      decision_maker_name: input.decision_maker_name ?? null, time_zone: timeZone, appointment_type: input.appointment_type ?? null,
      contact_info: input.contact_info ?? null, notes: input.notes ?? null,
    };
    const { error: sErr } = openMeeting
      ? await supabase.from('prospect_sales_appointments')
        .update({ ...meetingPatch(openMeeting as OpenMeeting, input.appointment_at, details), call_attempt_id: attempt.id, updated_by: me.id })
        .eq('id', (openMeeting as OpenMeeting).id)
      : await supabase.from('prospect_sales_appointments').insert({
        ...details, prospect_id: prospectId, partner_id: me.id, call_attempt_id: attempt.id, scheduled_at: input.appointment_at,
        status: 'scheduled', created_by: me.id, updated_by: me.id,
      });
    if (sErr) return { ok: false, error: sErr.message };
    flushNotificationsSoon();
    flushCalendarSyncSoon();
    runTextRemindersSoon();
  }

  revalidatePath('/app/calls');
  revalidatePath(`/app/calls/${prospectId}`);
  revalidatePath('/app/calls/logs');
  revalidatePath('/app/calls/appointments');

  const intent = fd.get('intent');
  // "Save, then email": the follow-up sheet opens over this prospect and moves on after Send or Skip.
  const thenEmail = intent === 'save_then_email';
  const wantsNext = intent === 'save_and_next' || thenEmail;
  // Stay inside the list the caller is working (niche, city, view …), if they opened it from one.
  const rawCtx = new URLSearchParams(String(fd.get('list_context') ?? ''));
  const ctx = contextFrom((k) => (k === 'caller' && me.role !== 'admin' ? undefined : (rawCtx.get(k) ?? undefined)));
  const ctxQs = contextQuery(ctx);
  const nextId = wantsNext
    ? hasListContext(ctx)
      ? await nextProspectInContext(me, prospectId, ctx as unknown as ProspectFilters, await listCallers())
      : await nextProspectIdFor(me, prospectId)
    : null;
  if (thenEmail) {
    return {
      ok: true,
      message: 'Outcome saved',
      nextId,
      followUp: {
        outcome,
        at: outcome === 'appointment_booked' ? input.appointment_at ?? null : outcome === 'callback_requested' ? input.callback_at ?? null : null,
        timeZone,
        type: input.appointment_type ?? null,
        n: Date.now(),
      },
    };
  }
  if (wantsNext) {
    redirect(nextId ? withContext(`/app/calls/${nextId}`, ctxQs) : withContext('/app/calls', `${ctxQs || 'view=mine'}&done=1`));
  }
  return { ok: true, message: 'Outcome saved', nextId };
}

/* ---- Assignment (admin only) ---------------------------------------------- */

const assignSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, 'Select at least one prospect'),
  assignee: z.union([z.string().uuid(), z.literal('unassigned')]),
});

/** Assigns or reassigns prospects. Void action for the list's bulk bar. */
export async function assignProspects(fd: FormData): Promise<void> {
  const me = await requireRole(['admin']);
  const ids = fd.getAll('ids').map(String).filter(Boolean);
  const parsed = assignSchema.safeParse({ ids, assignee: str(fd, 'assignee') });
  if (!parsed.success) throw new Error(parsed.error.errors[0].message);

  const assignee = parsed.data.assignee === 'unassigned' ? null : parsed.data.assignee;
  const supabase = await createClient();

  if (assignee) {
    // Only an active call-capable account may hold prospects; a stale id is refused here
    // rather than silently creating a list nobody can see.
    const { data: target } = await supabase
      .from('profiles')
      .select('id, role, account_status, deleted_at')
      .eq('id', assignee)
      .maybeSingle();
    if (
      !target ||
      !isCallAssigneeRole(target.role) ||
      target.account_status !== 'active' ||
      target.deleted_at
    ) {
      throw new Error('Assignee must be an active admin, caller or setter');
    }
  }

  const { data: before } = await supabase
    .from('contractor_prospects')
    .select('id, assigned_to')
    .in('id', parsed.data.ids);

  const { error } = await supabase
    .from('contractor_prospects')
    .update({
      assigned_to: assignee,
      assigned_at: assignee ? new Date().toISOString() : null,
      assigned_by: assignee ? me.id : null,
      updated_by: me.id,
    })
    .in('id', parsed.data.ids);
  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    actor_id: me.id,
    action: 'prospect.assign',
    target_user_id: assignee,
    metadata: {
      prospect_ids: parsed.data.ids,
      from: Object.fromEntries(
        ((before ?? []) as { id: string; assigned_to: string | null }[]).map((b) => [
          b.id,
          b.assigned_to,
        ])
      ),
      to: assignee,
    },
  });

  revalidatePath('/app/calls');
  for (const id of parsed.data.ids) revalidatePath(`/app/calls/${id}`);
}

/* ---- Sales appointment status --------------------------------------------- */

const STATUSES: SalesAppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'rescheduled',
  'completed',
  'no_show',
  'cancelled',
];

export async function setSalesAppointmentStatus(fd: FormData): Promise<void> {
  const me = await requireCallWorkspace();
  const id = str(fd, 'id');
  const status = str(fd, 'status') as SalesAppointmentStatus;
  if (!id || !STATUSES.includes(status)) throw new Error('Invalid appointment update');

  const supabase = await createClient();
  const { data: appt } = await supabase
    .from('prospect_sales_appointments')
    .select('id, prospect_id, partner_id')
    .eq('id', id)
    .maybeSingle();
  if (!appt) throw new Error('Appointment not found or not accessible');
  if (me.role !== 'admin' && appt.partner_id !== me.id) {
    throw new Error('Only the partner who booked this appointment can update it');
  }

  const { error } = await supabase
    .from('prospect_sales_appointments')
    .update({
      status,
      confirmed_at: status === 'confirmed' ? new Date().toISOString() : undefined,
      updated_by: me.id,
    })
    .eq('id', id);
  if (error) throw new Error(error.message);

  flushNotificationsSoon();
  flushCalendarSyncSoon();
  runTextRemindersSoon();
  revalidatePath('/app/calls/appointments');
  revalidatePath(`/app/calls/${appt.prospect_id}`);
}

/* ---- Manual add (admin only) ---------------------------------------------- */

const prospectSchema = z.object({
  company_name: z.string().min(2, 'Company name is required'),
  phone: z.string().optional(),
  website: z.string().optional(),
  email: z.string().email('Enter a valid email').optional().or(z.literal('')),
  city: z.string().optional(),
  county: z.string().optional(),
  service_area: z.string().optional(),
  primary_services: z.string().optional(),
  category: z.string().optional(),
  assigned_to: z.string().uuid().optional().or(z.literal('')),
  notes: z.string().optional(),
});

export async function createProspect(
  _prev: ProspectActionState,
  fd: FormData
): Promise<ProspectActionState> {
  const me = await requireRole(['admin']);
  const parsed = prospectSchema.safeParse({
    company_name: str(fd, 'company_name'),
    phone: str(fd, 'phone'),
    website: str(fd, 'website'),
    email: str(fd, 'email'),
    city: str(fd, 'city'),
    county: str(fd, 'county'),
    service_area: str(fd, 'service_area'),
    primary_services: str(fd, 'primary_services'),
    category: str(fd, 'category'),
    assigned_to: str(fd, 'assigned_to'),
    notes: str(fd, 'notes'),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.errors[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('contractor_prospects')
    .insert({
      company_name: d.company_name,
      phone: d.phone || null,
      website: d.website || null,
      email: d.email || null,
      city: d.city || null,
      county: d.county || null,
      service_area: d.service_area || null,
      primary_services: (d.primary_services ?? '')
        .split(/[;,|]/)
        .map((s) => s.trim())
        .filter(Boolean),
      category: d.category || null,
      assigned_to: d.assigned_to || null,
      assigned_at: d.assigned_to ? new Date().toISOString() : null,
      assigned_by: d.assigned_to ? me.id : null,
      source: 'manual',
      notes: d.notes || null,
      created_by: me.id,
      updated_by: me.id,
    })
    .select('id')
    .single();
  if (error) {
    return {
      ok: false,
      error: /uq_prospects_phone_e164/.test(error.message)
        ? 'A prospect with this phone number already exists'
        : error.message,
    };
  }
  revalidatePath('/app/calls');
  redirect(`/app/calls/${data.id}`);
}

/* ---- Lift do-not-call (admin only, audited) -------------------------------- */

export async function clearDoNotCall(fd: FormData): Promise<void> {
  const me = await requireRole(['admin']);
  const id = str(fd, 'prospect_id');
  if (!id) throw new Error('Missing prospect');
  const supabase = await createClient();
  const { error } = await supabase
    .from('contractor_prospects')
    .update({ disposition: 'new', do_not_call_at: null, updated_by: me.id })
    .eq('id', id);
  if (error) throw new Error(error.message);
  await supabase.from('audit_logs').insert({
    actor_id: me.id,
    action: 'prospect.clear_do_not_call',
    target_user_id: null,
    metadata: { prospect_id: id },
  });
  revalidatePath(`/app/calls/${id}`);
  revalidatePath('/app/calls');
}

/* ---- Email opt-out (migration 0063) ---------------------------------------- */

/**
 * "Asked to stop emails": whoever holds the prospect records it; only an
 * administrator lifts it (the 0063 trigger enforces that too). While set,
 * every prospect email path refuses.
 */
export async function setEmailOptOut(fd: FormData): Promise<void> {
  const me = await requireCallWorkspace();
  const id = str(fd, 'prospect_id');
  const lift = str(fd, 'lift') === '1';
  if (!id) throw new Error('Missing prospect');
  if (lift && me.role !== 'admin') throw new Error('Only an administrator can lift an email opt-out');
  await assertCallerOwns(id, me.id, me.role === 'admin');
  const supabase = await createClient();
  const { error } = await supabase
    .from('contractor_prospects')
    .update({ email_opt_out_at: lift ? null : new Date().toISOString(), updated_by: me.id })
    .eq('id', id);
  if (error) {
    throw new Error(/email_opt_out_at/.test(error.message) ? 'Email opt-outs need database migration 0063 — apply it, then try again.' : error.message);
  }
  await supabase.from('audit_logs').insert({
    actor_id: me.id,
    action: lift ? 'prospect.email_opt_out_lifted' : 'prospect.email_opt_out',
    target_user_id: null,
    metadata: { prospect_id: id },
  });
  revalidatePath(`/app/calls/${id}`);
  revalidatePath('/app/calls/emails');
}

export type EditMeetingState = { ok: true; message: string } | { ok: false; error: string; fieldErrors?: Record<string, string> } | undefined;

/**
 * The Edit button on a sales meeting: change the time, call type, contact info, decision maker and notes of the SAME
 * meeting (never a new one). Moving the time marks it rescheduled, keeps the prospect's appointment time in sync and
 * re-arms the reminder texts. Allowed for admins and the partner who booked it.
 */
export async function updateSalesAppointment(_prev: EditMeetingState, fd: FormData): Promise<EditMeetingState> {
  const me = await requireCallWorkspace();
  const id = str(fd, 'id');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Missing meeting' };
  const timeZone = opt(fd, 'time_zone') ?? 'America/Los_Angeles';
  const at = toInstant(opt(fd, 'appointment_date'), opt(fd, 'appointment_time'), timeZone);
  const fieldErrors: Record<string, string> = {};
  if (!at) fieldErrors.appointment_date = 'Pick the date and time.';
  const type = opt(fd, 'appointment_type');
  if (!type || !['phone', 'video', 'in_person'].includes(type)) fieldErrors.appointment_type = 'Pick how you will meet.';
  const decisionMaker = opt(fd, 'decision_maker_name');
  if (!decisionMaker) fieldErrors.decision_maker_name = 'Who are you meeting with?';
  const contact = opt(fd, 'contact_info');
  if (!contact) fieldErrors.contact_info = 'Add a phone, email or meeting link.';
  if (Object.keys(fieldErrors).length) return { ok: false, error: 'Check the highlighted fields', fieldErrors };

  const supabase = await createClient();
  const { data: m } = await supabase.from('prospect_sales_appointments').select('id,prospect_id,partner_id,status,scheduled_at,ends_at').eq('id', id).maybeSingle();
  if (!m) return { ok: false, error: 'Meeting not found or not accessible' };
  if (me.role !== 'admin' && m.partner_id !== me.id) return { ok: false, error: 'Only the person who booked this meeting can change it' };
  if (!OPEN_MEETING.includes(m.status as SalesAppointmentStatus)) return { ok: false, error: 'This meeting is already finished or cancelled. Book a new one from the contractor.' };

  const patch = meetingPatch(m as OpenMeeting, at!, { decision_maker_name: decisionMaker, time_zone: timeZone, appointment_type: type, contact_info: contact, notes: opt(fd, 'notes') });
  const moved = 'scheduled_at' in patch;
  const { error } = await supabase.from('prospect_sales_appointments').update({ ...patch, updated_by: me.id }).eq('id', id);
  if (error) return { ok: false, error: error.message };
  if (moved) {
    await supabase.from('contractor_prospects').update({ appointment_at: at, updated_by: me.id }).eq('id', m.prospect_id);
  }
  flushNotificationsSoon();
  flushCalendarSyncSoon();
  runTextRemindersSoon();
  revalidatePath('/app/calls/appointments');
  revalidatePath(`/app/calls/${m.prospect_id}`);
  revalidatePath('/app/calendar');
  return { ok: true, message: moved ? 'Meeting moved' : 'Meeting updated' };
}


/* ---- Bulk actions ------------------------------------------------------- */

export type BulkAction = 'assign' | 'unassign' | 'archive' | 'restore' | 'delete';

export interface BulkState {
  ok?: boolean;
  message?: string;
}

/**
 * The list's bulk bar: assign, unassign, archive, restore or delete the
 * selected prospects, or every prospect the current view + filters match
 * ("Select all N matching", up to BULK_MAX). Admin only.
 *
 * Archive hides prospects from every list but keeps them on record, so Find
 * New Prospects and imports never add them back; it is undone from the
 * Archived view. Delete is only for prospects nobody has called yet: anything
 * with a logged call, a booked meeting or a do-not-call stays (the call log and
 * the do-not-call record must survive) and is reported as skipped.
 */
export async function bulkProspects(_prev: BulkState | undefined, fd: FormData): Promise<BulkState> {
  const me = await requireRole(['admin']);
  const action = str(fd, 'bulk_action') as BulkAction | null;
  if (!action || !['assign', 'unassign', 'archive', 'restore', 'delete'].includes(action)) {
    return { ok: false, message: 'Choose what to do with the selected prospects.' };
  }

  let ids: string[];
  if (fd.get('scope') === 'matching') {
    const view = str(fd, 'view') as CallView | null;
    const filters: ProspectFilters = {
      view: view && CALL_VIEWS.some((v) => v.value === view) ? view : 'all',
      q: opt(fd, 'q') ?? undefined,
      caller: opt(fd, 'caller') ?? undefined,
      disposition: (opt(fd, 'disposition') ?? undefined) as ProspectFilters['disposition'],
      city: opt(fd, 'city') ?? undefined,
      county: opt(fd, 'county') ?? undefined,
      service: opt(fd, 'service') ?? undefined,
      niche: opt(fd, 'niche') ?? undefined,
      callback: (opt(fd, 'callback') ?? undefined) as ProspectFilters['callback'],
    };
    ids = await prospectIdsMatching(filters, me, await listCallers());
  } else {
    ids = fd.getAll('ids').map(String).filter((id) => z.string().uuid().safeParse(id).success);
  }
  ids = [...new Set(ids)].slice(0, BULK_MAX);
  if (ids.length === 0) return { ok: false, message: 'Nothing selected.' };

  const supabase = await createClient();
  const now = new Date().toISOString();
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200));
  const plural = (n: number) => `${n} prospect${n === 1 ? '' : 's'}`;
  let message = '';

  if (action === 'assign' || action === 'unassign') {
    const assignee = action === 'assign' ? str(fd, 'assignee') : null;
    if (action === 'assign') {
      if (!assignee || !z.string().uuid().safeParse(assignee).success) return { ok: false, message: 'Choose who to assign them to.' };
      const { data: target } = await supabase
        .from('profiles')
        .select('id, role, account_status, deleted_at, full_name')
        .eq('id', assignee)
        .maybeSingle();
      if (!target || !isCallAssigneeRole(target.role) || target.account_status !== 'active' || target.deleted_at) {
        return { ok: false, message: 'That person is not an active caller, setter or admin.' };
      }
      message = `${plural(ids.length)} assigned to ${(target.full_name ?? 'them').split(' ')[0]}.`;
    } else message = `${plural(ids.length)} unassigned.`;
    for (const chunk of chunks) {
      const { error } = await supabase
        .from('contractor_prospects')
        .update({
          assigned_to: assignee,
          assigned_at: assignee ? now : null,
          assigned_by: assignee ? me.id : null,
          updated_by: me.id,
        })
        .in('id', chunk);
      if (error) return { ok: false, message: error.message };
    }
  } else if (action === 'archive') {
    for (const chunk of chunks) {
      const { error } = await supabase
        .from('contractor_prospects')
        .update({ archived_at: now, updated_by: me.id })
        .in('id', chunk)
        .is('archived_at', null);
      if (error) return { ok: false, message: error.message };
    }
    message = `${plural(ids.length)} archived. Find them under Archived to restore.`;
  } else if (action === 'restore') {
    // One phone can be live only once (uq_prospects_phone_e164), so a prospect
    // whose number came back as a new record stays archived.
    let restored = 0;
    let clashes = 0;
    for (const chunk of chunks) {
      const { data, error } = await supabase
        .from('contractor_prospects')
        .update({ archived_at: null, updated_by: me.id })
        .in('id', chunk)
        .not('archived_at', 'is', null)
        .select('id');
      if (!error) {
        restored += (data ?? []).length;
        continue;
      }
      for (const id of chunk) {
        const one = await supabase
          .from('contractor_prospects')
          .update({ archived_at: null, updated_by: me.id })
          .eq('id', id)
          .not('archived_at', 'is', null)
          .select('id');
        if (one.error) clashes += 1;
        else restored += (one.data ?? []).length;
      }
    }
    message = `${plural(restored)} restored.${clashes ? ` ${clashes} kept archived: the same phone number is already on a live prospect.` : ''}`;
  } else {
    let deleted = 0;
    for (const all of chunks) {
      // Emailed prospects keep their email log, so they are archived, not deleted.
      const { data: emailed } = await supabase.from('prospect_email_logs').select('prospect_id').in('prospect_id', all);
      const skip = new Set(((emailed ?? []) as { prospect_id: string }[]).map((e) => e.prospect_id));
      const chunk = all.filter((id) => !skip.has(id));
      if (chunk.length === 0) continue;
      const { data, error } = await supabase
        .from('contractor_prospects')
        .delete()
        .in('id', chunk)
        .eq('call_attempt_count', 0)
        .not('disposition', 'in', '("do_not_call","appointment_booked")')
        .select('id');
      if (error) return { ok: false, message: error.message };
      deleted += (data ?? []).length;
    }
    const kept = ids.length - deleted;
    message = `${plural(deleted)} deleted.${
      kept ? ` ${plural(kept)} kept because they have calls or emails logged, a booked meeting or a do-not-call; archive those instead.` : ''
    }`;
  }

  await supabase.from('audit_logs').insert({
    actor_id: me.id,
    action: `prospect.bulk_${action}`,
    target_user_id: action === 'assign' ? str(fd, 'assignee') : null,
    metadata: { count: ids.length, scope: fd.get('scope') === 'matching' ? 'matching' : 'selected', prospect_ids: ids.slice(0, 500) },
  });
  revalidatePath('/app/calls');
  return { ok: true, message };
}
