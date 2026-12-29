'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendQualifiedLeadEvent } from '@/lib/meta/qualified';
import { runMetaConversionTick } from '@/lib/meta/queue.server';
import { reasonAllowed } from '@/lib/leads/constants';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth';
import {
  leadIdForChildRecord,
  requireAssignmentAccess,
  requireCompanyAssignmentManager,
  requireLeadAccess,
} from '@/lib/contractor-access';
import { resolvePricingAgreementId } from '@/lib/data/contractors';
import { nextLeadToCall } from '@/lib/data/leads';
import { leadFormToObject, leadInputSchema } from '@/lib/validation/leads';
import { enqueueNotificationEvent, flushNotificationsSoon } from '@/lib/notifications/outbox';
import { flushCalendarSyncSoon } from '@/lib/calendar/sync.server';
import { runTextRemindersSoon } from '@/lib/sms/reminders';
import { checkContractorSlot } from '@/lib/availability/enforce.server';
import { parseWallTime } from '@/lib/availability/time';
import { DEFAULT_TZ } from '@/components/calls/format';
import type { ActivityType, LeadStatus } from '@/lib/types';

export type LeadFormState =
  | { error?: string; success?: boolean; existingAppointment?: string }
  | undefined;

// --- internal helpers -------------------------------------------------------

async function currentUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function recordActivity(
  leadId: string,
  type: ActivityType,
  body: string | null,
  metadata: Record<string, unknown> = {},
  visibility: 'internal' | 'contractor' = 'internal'
) {
  const supabase = await createClient();
  const actorId = await currentUserId();
  await supabase.from('lead_activities').insert({
    lead_id: leadId,
    actor_id: actorId,
    type,
    body,
    metadata,
    visibility,
  });
}

function str(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  const s = v === null ? '' : String(v).trim();
  return s === '' ? null : s;
}

function revalidateLead(id: string) {
  revalidatePath('/app/leads');
  revalidatePath(`/app/leads/${id}`);
}

// --- create / update --------------------------------------------------------

export async function createLead(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  await requireRole(['admin', 'setter']);

  const parsed = leadInputSchema.safeParse(leadFormToObject(formData));
  if (!parsed.success) return { error: parsed.error.errors[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  const actorId = await currentUserId();

  const { data, error } = await supabase
    .from('leads')
    .insert({
      ...d,
      qualification_status: d.qualified ? 'qualified' : 'needs_qualification',
      qualified_at: d.qualified ? new Date().toISOString() : null,
      qualified_by: d.qualified ? actorId : null,
      created_by: actorId,
    })
    .select('id')
    .single();

  if (error) return { error: error.message };

  await recordActivity(data!.id, 'system', 'Lead created');
  flushNotificationsSoon();

  revalidatePath('/app/leads');
  redirect(`/app/leads/${data!.id}`);
}

export async function updateLead(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  await requireRole(['admin', 'setter']);
  const id = str(formData, 'id');
  if (!id) return { error: 'Missing lead id' };

  const parsed = leadInputSchema.safeParse(leadFormToObject(formData));
  if (!parsed.success) return { error: parsed.error.errors[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  // Keep the review status in step with the form's "Mark as qualified" box.
  const { data: before } = await supabase
    .from('leads')
    .select('qualification_status')
    .eq('id', id)
    .single();
  const review: Record<string, unknown> = {};
  if (d.qualified && before?.qualification_status !== 'qualified') {
    Object.assign(review, {
      qualification_status: 'qualified',
      qualified_at: new Date().toISOString(),
      qualified_by: await currentUserId(),
    });
  } else if (!d.qualified && before?.qualification_status === 'qualified') {
    Object.assign(review, { qualification_status: 'needs_qualification', qualified_at: null, qualified_by: null });
  }
  const { error } = await supabase.from('leads').update({ ...d, ...review }).eq('id', id);
  if (error) return { error: error.message };

  await recordActivity(id, 'field_change', 'Lead details updated');
  revalidateLead(id);
  return { success: true };
}

// --- archive / delete -------------------------------------------------------

export async function archiveLead(formData: FormData): Promise<void> {
  await requireRole(['admin', 'setter']);
  const id = str(formData, 'id');
  if (!id) return;
  const supabase = await createClient();
  await supabase
    .from('leads')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id);
  await recordActivity(id, 'system', 'Lead archived');
  revalidatePath('/app/leads');
  redirect('/app/leads');
}

export async function unarchiveLead(formData: FormData): Promise<void> {
  await requireRole(['admin', 'setter']);
  const id = str(formData, 'id');
  if (!id) return;
  const supabase = await createClient();
  await supabase.from('leads').update({ archived_at: null }).eq('id', id);
  await recordActivity(id, 'system', 'Lead restored');
  revalidateLead(id);
}

export async function deleteLead(formData: FormData): Promise<void> {
  await requireRole(['admin']);
  const id = str(formData, 'id');
  if (!id) return;
  const supabase = await createClient();
  await supabase.from('leads').delete().eq('id', id);
  revalidatePath('/app/leads');
  redirect('/app/leads');
}

// --- bulk actions -----------------------------------------------------------

export async function bulkLeadAction(formData: FormData): Promise<void> {
  const profile = await requireRole(['admin', 'setter']);
  const ids = formData.getAll('ids').map(String).filter(Boolean);
  const action = String(formData.get('bulk_action') ?? '');
  if (ids.length === 0 || !action) return;

  const supabase = await createClient();

  if (action === 'archive') {
    await supabase
      .from('leads')
      .update({ archived_at: new Date().toISOString() })
      .in('id', ids);
  } else if (action === 'delete') {
    if (profile.role === 'admin') {
      await supabase.from('leads').delete().in('id', ids);
    }
  } else if (action.startsWith('status:')) {
    const status = action.slice('status:'.length) as LeadStatus;
    await supabase.from('leads').update({ status }).in('id', ids);
  } else if (action.startsWith('assign:')) {
    if (profile.role !== 'admin') return;
    const contractorId = action.slice('assign:'.length);
    const actorId = await currentUserId();
    // Resolve the contractor's active agreement per lead vertical (H1).
    const { data: leadRows } = await supabase
      .from('leads')
      .select('id, vertical_id')
      .in('id', ids);
    const rows = await Promise.all(
      (leadRows ?? []).map(async (l: any) => ({
        lead_id: l.id,
        contractor_id: contractorId,
        assigned_by: actorId,
        pricing_agreement_id: await resolvePricingAgreementId(
          contractorId,
          l.vertical_id ?? null
        ),
      }))
    );
    await supabase.from('lead_assignments').upsert(rows, {
      onConflict: 'lead_id,contractor_id',
      ignoreDuplicates: true,
    });
    await supabase
      .from('leads')
      .update({ status: 'assigned' })
      .in('id', ids)
      .in('status', ['new', 'contact_attempted', 'qualified']);
    flushNotificationsSoon();
  }

  revalidatePath('/app/leads');
}

// --- notes / contact / qualification / status -------------------------------

export async function addNote(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const id = str(formData, 'lead_id');
  const body = str(formData, 'body');
  if (!id || !body) return { error: 'Write a note first' };

  let profile;
  try {
    profile = await requireLeadAccess(id);
  } catch {
    return { error: 'Lead not found or access denied' };
  }
  const visibility = profile.role === 'contractor'
    ? 'contractor'
    : formData.get('visibility') === 'contractor' ? 'contractor' : 'internal';

  const supabase = await createClient();
  const { error } = await supabase.from('lead_activities').insert({
    lead_id: id,
    actor_id: await currentUserId(),
    type: 'note',
    body,
    visibility,
    metadata: profile.role === 'contractor'
      ? { contractor_id: profile.contractor_id }
      : {},
  });
  if (error) return { error: error.message };

  revalidateLead(id);
  return { success: true };
}

export async function logContactAttempt(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const id = str(formData, 'lead_id');
  if (!id) return { error: 'Missing lead id' };
  const outcome = str(formData, 'outcome') ?? 'Attempted contact';

  let profile;
  try {
    profile = await requireLeadAccess(id);
  } catch {
    return { error: 'Lead not found or access denied' };
  }

  const supabase = await createClient();
  const now = new Date().toISOString();

  await supabase.from('lead_activities').insert({
    lead_id: id,
    actor_id: await currentUserId(),
    type: 'contact_attempt',
    body: outcome,
    visibility: profile.role === 'contractor' ? 'contractor' : 'internal',
    metadata: profile.role === 'contractor'
      ? { contractor_id: profile.contractor_id }
      : {},
  });

  if (profile.role === 'contractor' && profile.contractor_id) {
    const { data: assignment } = await supabase
      .from('lead_assignments')
      .select('id')
      .eq('lead_id', id)
      .eq('contractor_id', profile.contractor_id)
      .maybeSingle();
    if (assignment) {
      await supabase.from('lead_assignments').update({
        status: /no answer|voicemail/i.test(outcome) ? 'no_answer' : 'contacted',
      }).eq('id', assignment.id);
    }
  }

  // Advance a brand-new lead to "contact attempted" and stamp last contact.
  await supabase
    .from('leads')
    .update({ last_contact_date: now })
    .eq('id', id);
  await supabase
    .from('leads')
    .update({ status: 'contact_attempted' })
    .eq('id', id)
    .eq('status', 'new');

  revalidateLead(id);
  // "Log & next lead": the setter's calling loop moves straight on.
  if (formData.get('intent') === 'save_and_next' && profile.role !== 'contractor') {
    const next = await nextLeadToCall(id);
    redirect(next ? `/app/leads/${next}` : '/app/leads?done=1');
  }
  return { success: true };
}

export async function updateQualification(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  await requireRole(['admin', 'setter']);
  const id = str(formData, 'lead_id');
  if (!id) return { error: 'Missing lead id' };

  // Review decision: needs_qualification | qualified | not_qualified. The
  // legacy `qualified` checkbox is still accepted for older forms.
  const rawStatus = str(formData, 'qualification_status');
  const reviewStatus =
    rawStatus === 'qualified' || rawStatus === 'not_qualified' || rawStatus === 'needs_qualification'
      ? rawStatus
      : formData.get('qualified') === 'on'
        ? 'qualified'
        : 'needs_qualification';
  const qualified = reviewStatus === 'qualified';
  const reason = str(formData, 'qualification_reason');
  if (reason && !reasonAllowed(reviewStatus, reason)) return { error: 'Choose a reason from the list' };
  // A decline must say why; "qualified" may carry a reason but doesn't need one.
  if (reviewStatus === 'not_qualified' && !reason) return { error: 'Choose a reason for not qualifying this lead' };
  const supabase = await createClient();

  const { data: before } = await supabase
    .from('leads')
    .select('qualification_status, qualified_at, qualified_by')
    .eq('id', id)
    .single();
  // Keep who/when from the first time it was qualified; re-saving doesn't change it.
  const alreadyQualified = before?.qualification_status === 'qualified';

  const update: Record<string, unknown> = {
    qualified,
    qualification_status: reviewStatus,
    qualification_notes: str(formData, 'qualification_notes'),
    qualification_reason: reviewStatus === 'needs_qualification' ? null : reason,
    // A person made this decision from this form. (AI/funnel-rule sources set their own value + evidence.)
    qualification_source: 'human',
    qualification_evidence: null,
    budget_range: str(formData, 'budget_range'),
    timeline: str(formData, 'timeline'),
    urgency: str(formData, 'urgency'),
    qualified_at: qualified ? (alreadyQualified ? before?.qualified_at : new Date().toISOString()) : null,
    qualified_by: qualified ? (alreadyQualified ? before?.qualified_by : await currentUserId()) : null,
  };

  const { error } = await supabase.from('leads').update(update).eq('id', id);
  if (error) return { error: error.message };

  // Move into the qualified stage if still early in the pipeline.
  if (qualified) {
    await supabase
      .from('leads')
      .update({ status: 'qualified' })
      .eq('id', id)
      .in('status', ['new', 'contact_attempted']);
  }

  const changed = before?.qualification_status !== reviewStatus;
  // Meta feedback. The DB ledger trigger records this transition. Two mutually exclusive senders, so there is no
  // reporting gap and no double send: while the conversion queue is OFF (default) the original direct QualifiedLead send
  // keeps running; once an admin switches the queue to test/live the direct send turns itself off and the queue takes over.
  // Best-effort and non-blocking; a re-save of an unchanged status records nothing.
  if (changed && reviewStatus === 'qualified') {
    after(async () => {
      await sendQualifiedLeadEvent(createAdminClient(), id);
      await runMetaConversionTick().then(() => undefined, () => undefined);
    });
  }
  await recordActivity(
    id,
    'qualification',
    changed && reviewStatus === 'qualified'
      ? 'Lead marked qualified'
      : changed && reviewStatus === 'not_qualified'
        ? 'Lead marked not qualified'
        : changed
          ? 'Lead moved back to needs qualification'
          : 'Qualification updated'
  );
  revalidateLead(id);
  return { success: true };
}

export async function changeLeadStatus(formData: FormData): Promise<void> {
  await requireRole(['admin', 'setter']);
  const id = str(formData, 'lead_id');
  const status = str(formData, 'status') as LeadStatus | null;
  if (!id || !status) return;

  const supabase = await createClient();
  await supabase.from('leads').update({ status }).eq('id', id);
  await recordActivity(id, 'status_change', `Status changed to ${status}`);
  revalidateLead(id);
}

// --- assignment / distribution ---------------------------------------------

export async function assignLead(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  await requireRole(['admin']);
  const id = str(formData, 'lead_id');
  if (!id) return { error: 'Missing lead id' };

  const contractorIds = formData.getAll('contractor_ids').map(String).filter(Boolean);
  if (contractorIds.length === 0)
    return { error: 'Select at least one contractor' };

  const isExclusive = formData.get('is_exclusive') === 'on';
  const supabase = await createClient();
  const actorId = await currentUserId();

  // Look up the lead's vertical so we can link the right pricing agreement (H1).
  const { data: leadRow } = await supabase
    .from('leads')
    .select('vertical_id')
    .eq('id', id)
    .single();
  const verticalId = (leadRow as { vertical_id: string | null } | null)
    ?.vertical_id ?? null;

  // Resolve each contractor's active agreement so commission isn't $0 later.
  const rows = await Promise.all(
    contractorIds.map(async (contractor_id) => ({
      lead_id: id,
      contractor_id,
      is_exclusive: isExclusive,
      assigned_by: actorId,
      pricing_agreement_id: await resolvePricingAgreementId(
        contractor_id,
        verticalId
      ),
    }))
  );

  const { error } = await supabase
    .from('lead_assignments')
    .upsert(rows, { onConflict: 'lead_id,contractor_id', ignoreDuplicates: true });
  if (error) return { error: error.message };

  await supabase
    .from('leads')
    .update({ status: 'assigned' })
    .eq('id', id)
    .in('status', ['new', 'contact_attempted', 'qualified']);

  await recordActivity(
    id,
    'assignment',
    `Assigned to ${contractorIds.length} contractor(s)`,
    { contractor_ids: contractorIds, exclusive: isExclusive }
  );
  flushNotificationsSoon();
  revalidateLead(id);
  return { success: true };
}

export async function unassignLead(formData: FormData): Promise<void> {
  await requireRole(['admin']);
  const assignmentId = str(formData, 'assignment_id');
  const leadId = str(formData, 'lead_id');
  if (!assignmentId) return;
  const supabase = await createClient();
  await supabase.from('lead_assignments').delete().eq('id', assignmentId);
  if (leadId) {
    await recordActivity(leadId, 'assignment', 'Assignment removed');
    revalidateLead(leadId);
  }
}

// Update an assignment's status. Allowed for staff or the owning contractor
// (RLS enforces the contractor scope). Optionally advances the lead pipeline.
export async function updateAssignmentStatus(formData: FormData): Promise<void> {
  const assignmentId = str(formData, 'assignment_id');
  const status = str(formData, 'status');
  if (!assignmentId || !status) return;

  const allowed = new Set([
    'assigned', 'accepted', 'contacted', 'no_answer', 'qualified',
    'not_qualified', 'appointment_set', 'appointment_held',
    'estimate_given', 'sold', 'lost', 'returned',
  ]);
  if (!allowed.has(status)) return;
  let access;
  try {
    access = await requireAssignmentAccess(assignmentId);
  } catch {
    return;
  }
  const { profile, assignment } = access;
  const leadId = assignment.lead_id;

  const supabase = await createClient();
  await supabase
    .from('lead_assignments')
    .update({ status })
    .eq('id', assignmentId);

  // Mirror key milestones onto the lead's overall pipeline status.
  const mirror: Record<string, LeadStatus> = {
    appointment_set: 'appointment_set',
    appointment_held: 'appointment_completed',
    estimate_given: 'estimate_sent',
    sold: 'sold',
    lost: 'lost',
  };
  if (mirror[status]) {
    await supabase
      .from('leads')
      .update({ status: mirror[status] })
      .eq('id', leadId);
  }

  await recordActivity(
    leadId,
    'status_change',
    `Assignment status set to ${status}`,
    profile.role === 'contractor' ? { contractor_id: profile.contractor_id } : {},
    profile.role === 'contractor' ? 'contractor' : 'internal'
  );
  revalidateLead(leadId);
}

export async function assignLeadToCompanyUser(formData: FormData): Promise<void> {
  const assignmentId = str(formData, 'assignment_id');
  const requestedUserId = str(formData, 'assigned_user_id');
  if (!assignmentId) return;
  let access;
  try {
    access = await requireCompanyAssignmentManager(assignmentId);
  } catch {
    return;
  }
  const { profile, assignment } = access;
  const supabase = await createClient();
  let assignedUserId: string | null = null;
  if (requestedUserId) {
    const { data: target } = await supabase
      .from('profiles')
      .select('id, contractor_id, role, is_active')
      .eq('id', requestedUserId)
      .maybeSingle();
    if (!target || target.role !== 'contractor' || !target.is_active ||
        target.contractor_id !== assignment.contractor_id) return;
    assignedUserId = target.id;
  }
  await supabase.from('lead_assignments')
    .update({ assigned_user_id: assignedUserId })
    .eq('id', assignment.id);
  if (assignedUserId) {
    // Reassigning to a company user is an UPDATE (no DB event), so queue the alert here.
    await enqueueNotificationEvent({
      type: 'lead_assigned',
      entityType: 'lead_assignment',
      entityId: assignment.id,
      leadId: assignment.lead_id,
      contractorId: assignment.contractor_id,
      dedupeKey: `lead-assigned-user:${assignment.id}:${assignedUserId}:${Date.now()}`,
      payload: { assignedUserId, actorId: profile.id },
    });
    flushNotificationsSoon();
  }
  await recordActivity(
    assignment.lead_id,
    'assignment',
    assignedUserId ? 'Lead assigned to a company team member' : 'Company user assignment cleared',
    profile.role === 'contractor' ? { contractor_id: profile.contractor_id } : {},
    profile.role === 'contractor' ? 'contractor' : 'internal'
  );
  revalidateLead(assignment.lead_id);
}

// --- attachments ------------------------------------------------------------

export async function addAttachment(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const id = str(formData, 'lead_id');
  const name = str(formData, 'name');
  const url = str(formData, 'url');
  if (!id || !name || !url) return { error: 'Name and URL are required' };
  try {
    await requireLeadAccess(id);
  } catch {
    return { error: 'Lead not found or access denied' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('lead_attachments').insert({
    lead_id: id,
    uploaded_by: await currentUserId(),
    name,
    url,
  });
  if (error) return { error: error.message };

  revalidateLead(id);
  return { success: true };
}

export async function deleteAttachment(formData: FormData): Promise<void> {
  const attachmentId = str(formData, 'attachment_id');
  if (!attachmentId) return;
  const supabase = await createClient();
  const { data: attachment } = await supabase
    .from('lead_attachments').select('lead_id').eq('id', attachmentId).maybeSingle();
  const leadId = attachment?.lead_id;
  if (!leadId) return;
  try { await requireLeadAccess(leadId); } catch { return; }
  await supabase.from('lead_attachments').delete().eq('id', attachmentId);
  revalidateLead(leadId);
}

// --- appointments (basic) ---------------------------------------------------

export async function scheduleAppointment(
  _prev: LeadFormState,
  formData: FormData
): Promise<LeadFormState> {
  const assignmentId = str(formData, 'assignment_id');
  const scheduledAt = str(formData, 'scheduled_at');
  if (!assignmentId || !scheduledAt)
    return { error: 'Pick a date and time' };

  let access;
  try { access = await requireAssignmentAccess(assignmentId); }
  catch { return { error: 'Assignment not found or access denied' }; }
  const leadId = access.assignment.lead_id;

  // The form sends a zone-less datetime-local value. Read it as workspace wall time (the zone every appointment
  // list displays in) instead of the server's own zone, so what staff type is what gets stored and checked.
  const startMs = parseWallTime(scheduledAt, DEFAULT_TZ);
  if (startMs === null) return { error: 'Pick a valid date and time' };

  // Contractor availability: HomeQuote staff cannot book a contractor into a time they marked unavailable unless
  // they explicitly override (audited). Contractors scheduling their own work are not blocked by their own settings.
  const isStaff = access.profile.role === 'admin' || access.profile.role === 'setter';
  let overridden: string | null = null;
  if (isStaff) {
    try {
      const check = await checkContractorSlot(access.assignment.contractor_id, scheduledAt);
      if (!check.ok) {
        if (formData.get('override_availability') !== 'on') {
          return { error: `${check.message} Tick “Book anyway” to schedule it regardless.` };
        }
        overridden = check.reason ?? 'unavailable';
      }
    } catch {
      /* availability data unreachable: never block booking on a lookup failure */
    }
  }

  const supabase = await createClient();

  // The lead already has a live visit (often one the texting assistant booked): booking another silently left both on
  // the calendar and the homeowner got reminders for two times. Ask first: replace it, or keep both on purpose.
  const existingChoice = str(formData, 'existing_appointment');
  // Staff see the whole lead; a contractor only its own assignment (never another company's booking).
  const existing = await liveAppointments(isStaff && leadId ? { leadId } : { assignmentId });
  if (existing.length && existingChoice !== 'replace' && existingChoice !== 'keep') {
    return {
      error: `This lead already has ${existing.length === 1 ? 'an appointment' : 'appointments'} on ${existing.map((a) => formatWhen(a.scheduled_at)).join(' and ')}. Choose whether the new time replaces it.`,
      existingAppointment: existing.map((a) => formatWhen(a.scheduled_at)).join(' and '),
    };
  }

  const { data: created, error } = await supabase.from('appointments').insert({
    assignment_id: assignmentId,
    scheduled_at: new Date(startMs).toISOString(),
    location: str(formData, 'location'),
    notes: str(formData, 'notes'),
    // Where the booking happened, as the recorder states it (used only to label the Meta event source truthfully).
    // Only sent when chosen, so an appointment can still be saved if this optional column were ever missing.
    ...(['phone_call', 'email', 'chat', 'in_person', 'other'].includes(str(formData, 'booked_via') ?? '') ? { booked_via: str(formData, 'booked_via') } : {}),
    created_by: await currentUserId(),
  }).select('id').single();
  if (error) return { error: error.message };

  if (existing.length && existingChoice === 'replace' && created?.id) {
    // Service role: the earlier appointment may sit on another assignment of the same lead.
    await createAdminClient().from('appointments')
      .update({ status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: 'Replaced by a new appointment' })
      .in('id', existing.map((a) => a.id));
    if (leadId) await recordActivity(leadId, 'appointment', `Replaced the appointment on ${existing.map((a) => formatWhen(a.scheduled_at)).join(' and ')} with ${formatWhen(new Date(startMs).toISOString())}`);
  }

  if (overridden) {
    // Service role: audit_logs is insert-restricted to admins by RLS, but setters may override too.
    await createAdminClient().from('audit_logs').insert({
      actor_id: await currentUserId(),
      action: 'appointment.availability_override',
      target_user_id: null,
      metadata: { appointment_id: created?.id, contractor_id: access.assignment.contractor_id, reason: overridden, scheduled_at: new Date(startMs).toISOString() },
    });
  }

  await supabase
    .from('lead_assignments')
    .update({ status: 'appointment_set' })
    .eq('id', assignmentId);

  if (leadId) {
    await supabase
      .from('leads')
      .update({ status: 'appointment_set' })
      .eq('id', leadId)
      .in('status', [
        'new',
        'contact_attempted',
        'qualified',
        'assigned',
      ]);
    await recordActivity(leadId, 'appointment', 'Appointment scheduled');
    revalidateLead(leadId);
  }
  flushNotificationsSoon();
  flushCalendarSyncSoon();
  runTextRemindersSoon();
  return { success: true };
}

/** Open appointments (scheduled / rescheduled, not yet more than 2 hours past) on one assignment or any of a lead's. */
async function liveAppointments(scope: { leadId: string } | { assignmentId: string }): Promise<{ id: string; scheduled_at: string }[]> {
  const db = createAdminClient();
  let ids: string[] = [];
  if ('assignmentId' in scope) ids = [scope.assignmentId];
  else {
    const { data: asg } = await db.from('lead_assignments').select('id').eq('lead_id', scope.leadId);
    ids = ((asg ?? []) as { id: string }[]).map((a) => a.id);
  }
  if (!ids.length) return [];
  const { data } = await db.from('appointments').select('id,scheduled_at')
    .in('assignment_id', ids).in('status', ['scheduled', 'rescheduled'])
    .gte('scheduled_at', new Date(Date.now() - 2 * 3_600_000).toISOString())
    .order('scheduled_at', { ascending: true });
  return ((data ?? []) as { id: string; scheduled_at: string | null }[]).filter((a): a is { id: string; scheduled_at: string } => !!a.scheduled_at);
}

/** "Mon, Dec 21 at 9:00 AM" in the workspace zone. */
function formatWhen(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat('en-US', { timeZone: DEFAULT_TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat('en-US', { timeZone: DEFAULT_TZ, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${day} at ${time}`;
}

export async function updateAppointmentStatus(
  formData: FormData
): Promise<void> {
  const appointmentId = str(formData, 'appointment_id');
  const status = str(formData, 'status');
  if (!appointmentId || !status) return;

  let access;
  try { access = await leadIdForChildRecord('appointments', appointmentId); }
  catch { return; }
  const leadId = access.assignment.lead_id;

  const supabase = await createClient();
  await supabase
    .from('appointments')
    .update({ status })
    .eq('id', appointmentId);

  if (leadId && status === 'held') {
    await supabase
      .from('leads')
      .update({ status: 'appointment_completed' })
      .eq('id', leadId);
    await recordActivity(leadId, 'appointment', 'Appointment completed');
  }
  flushNotificationsSoon();
  flushCalendarSyncSoon();
  runTextRemindersSoon();
  if (leadId) revalidateLead(leadId);
}
