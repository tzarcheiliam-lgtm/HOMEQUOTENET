'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  APPOINTMENT_STATUSES,
  ASSIGNMENT_STATUSES,
} from '@/lib/leads/constants';
import {
  assignLead,
  unassignLead,
  updateAssignmentStatus,
  scheduleAppointment,
  updateAppointmentStatus,
  assignLeadToCompanyUser,
  type LeadFormState,
} from '@/lib/actions/leads';
import { checkAppointmentSlot } from '@/lib/actions/availability';
import { OutcomesSection } from '@/components/leads/outcomes-section';
import type { AssignmentDetail } from '@/lib/data/leads';
import type { CompanyUserOption } from '@/lib/data/leads';
import type { ContractorOption } from '@/lib/data/contractors';

// Auto-submitting select for an assignment's status.
function AssignmentStatusSelect({
  leadId,
  assignmentId,
  status,
}: {
  leadId: string;
  assignmentId: string;
  status: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form action={updateAssignmentStatus} ref={ref}>
      <input type="hidden" name="lead_id" value={leadId} />
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <Select
        name="status"
        defaultValue={status}
        className="h-8 w-auto"
        onChange={() => ref.current?.requestSubmit()}
      >
        {ASSIGNMENT_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
    </form>
  );
}

function AppointmentStatusSelect({
  leadId,
  appointmentId,
  status,
}: {
  leadId: string;
  appointmentId: string;
  status: string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form action={updateAppointmentStatus} ref={ref}>
      <input type="hidden" name="lead_id" value={leadId} />
      <input type="hidden" name="appointment_id" value={appointmentId} />
      <Select
        name="status"
        defaultValue={status}
        className="h-8 w-auto"
        onChange={() => ref.current?.requestSubmit()}
      >
        {APPOINTMENT_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
    </form>
  );
}

function ScheduleAppointmentForm({
  leadId,
  assignmentId,
  isStaff,
}: {
  leadId: string;
  assignmentId: string;
  isStaff: boolean;
}) {
  const [state, formAction, pending] = useActionState<LeadFormState, FormData>(
    scheduleAppointment,
    undefined
  );
  const [when, setWhen] = useState('');
  const [location, setLocation] = useState('');
  const [conflict, setConflict] = useState<string | null>(null);

  // Staff see right away if the picked time clashes with the contractor's availability.
  useEffect(() => {
    if (!isStaff || !when) {
      setConflict(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await checkAppointmentSlot(assignmentId, when);
      if (!cancelled) setConflict(result.ok ? null : (result.message ?? 'Contractor is unavailable then.'));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [when, assignmentId, isStaff]);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="lead_id" value={leadId} />
      <input type="hidden" name="assignment_id" value={assignmentId} />
      <Input name="scheduled_at" type="datetime-local" className="w-auto" value={when} onChange={(e) => setWhen(e.target.value)} />
      <Input name="location" placeholder="Location" className="w-40" value={location} onChange={(e) => setLocation(e.target.value)} />
      <Select name="booked_via" aria-label="How was it booked?" defaultValue="" className="w-44">
        <option value="">How booked? (optional)</option>
        <option value="phone_call">By phone call</option>
        <option value="email">By email</option>
        <option value="chat">By text / chat</option>
        <option value="in_person">In person</option>
        <option value="other">Other</option>
      </Select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? 'Saving…' : 'Schedule appointment'}
      </Button>
      {isStaff && conflict && (
        <div className="w-full space-y-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900" role="alert">
          <p>{conflict}</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="override_availability" />
            Book anyway (recorded in the audit log)
          </label>
        </div>
      )}
      {state?.existingAppointment ? (
        <fieldset className="w-full space-y-1 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900" role="alert">
          <legend className="sr-only">An appointment already exists</legend>
          <p>This lead already has an appointment on {state.existingAppointment}.</p>
          <label className="flex items-center gap-2">
            <input type="radio" name="existing_appointment" value="replace" defaultChecked />
            Replace it (cancels {state.existingAppointment}, so the homeowner only gets reminders for the new time)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="existing_appointment" value="keep" />
            Keep both (a second, separate visit)
          </label>
          <p className="text-xs">Pick one, then click Schedule appointment again.</p>
        </fieldset>
      ) : (
        state?.error && <p className="w-full text-sm text-destructive">{state.error}</p>
      )}
    </form>
  );
}

function AssignForm({
  leadId,
  available,
}: {
  leadId: string;
  available: ContractorOption[];
}) {
  const [state, formAction, pending] = useActionState<LeadFormState, FormData>(
    assignLead,
    undefined
  );

  if (available.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        All contractors are already assigned to this lead.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="lead_id" value={leadId} />
      <div className="flex flex-wrap gap-2">
        {available.map((c) => (
          <label
            key={c.id}
            className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"
          >
            <input
              type="checkbox"
              name="contractor_ids"
              value={c.id}
              className="size-4 accent-primary"
            />
            {c.name}
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="is_exclusive"
          className="size-4 accent-primary"
        />
        Exclusive assignment
      </label>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? 'Assigning…' : 'Assign to selected'}
      </Button>
    </form>
  );
}

export function AssignmentManager({
  leadId,
  assignments,
  contractors,
  canManage,
  canUnassign,
  isAdmin,
  isStaff,
  companyUsers,
  canAssignUsers,
}: {
  leadId: string;
  assignments: AssignmentDetail[];
  contractors: ContractorOption[];
  canManage: boolean; // staff: can assign new contractors
  canUnassign: boolean; // admin: can remove assignments
  isAdmin: boolean; // admin: can override commission, see commission amounts
  isStaff: boolean; // admin/setter: sees contractor availability warnings and may override them
  companyUsers: CompanyUserOption[];
  canAssignUsers: boolean;
}) {
  const assignedIds = new Set(assignments.map((a) => a.contractor_id));
  const available = contractors.filter((c) => !assignedIds.has(c.id));

  return (
    <div className="space-y-5">
      {assignments.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Not assigned to any contractor yet.
        </p>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => (
            <div key={a.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium">
                    {a.contractor?.name ?? 'Contractor'}
                  </span>
                  {a.is_exclusive && (
                    <Badge variant="secondary">Exclusive</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <AssignmentStatusSelect
                    leadId={leadId}
                    assignmentId={a.id}
                    status={a.status}
                  />
                  {canUnassign && (
                    <form action={unassignLead}>
                      <input type="hidden" name="assignment_id" value={a.id} />
                      <input type="hidden" name="lead_id" value={leadId} />
                      <Button type="submit" variant="ghost" size="sm">
                        <Trash2 className="size-4" />
                      </Button>
                    </form>
                  )}
                </div>
              </div>

              {/* Appointments for this assignment */}
              {a.appointments && a.appointments.length > 0 && (
                <ul className="mt-3 space-y-2 border-t pt-3">
                  {a.appointments.map((ap: any) => (
                    <li
                      key={ap.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span className="text-muted-foreground">
                        {ap.scheduled_at
                          ? new Date(ap.scheduled_at).toLocaleString()
                          : 'No time set'}
                        {ap.location ? ` · ${ap.location}` : ''}
                        {ap.scheduled_at && (
                          <>
                            {' · '}
                            <a href={`/api/calendar/appointment/${ap.id}`} className="underline" download>
                              Add to calendar
                            </a>
                          </>
                        )}
                      </span>
                      <AppointmentStatusSelect
                        leadId={leadId}
                        appointmentId={ap.id}
                        status={ap.status}
                      />
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3">
                <ScheduleAppointmentForm leadId={leadId} assignmentId={a.id} isStaff={isStaff} />
              </div>

              {canAssignUsers && (
                <form action={assignLeadToCompanyUser} className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
                  <input type="hidden" name="assignment_id" value={a.id} />
                  <label className="space-y-1 text-xs text-muted-foreground">
                    Assigned company user
                    <Select name="assigned_user_id" defaultValue={a.assigned_user_id ?? ''} className="h-8 min-w-52 text-sm text-foreground">
                      <option value="">Company queue</option>
                      {companyUsers.filter((u) => u.contractor_id === a.contractor_id).map((u) => (
                        <option key={u.id} value={u.id}>{u.full_name || u.email || 'Contractor user'}</option>
                      ))}
                    </Select>
                  </label>
                  <Button type="submit" size="sm" variant="outline">Assign user</Button>
                </form>
              )}

              {/* Estimate -> Sale -> Commission for this assignment */}
              <OutcomesSection
                assignmentId={a.id}
                estimates={a.estimates ?? []}
                sales={a.sales ?? []}
                isAdmin={isAdmin}
              />
            </div>
          ))}
        </div>
      )}

      {canManage && (
        <div className="rounded-lg border border-dashed p-4">
          <p className="text-sm font-medium">Assign without emailing</p>
          <p className="mb-3 text-xs text-muted-foreground">
            Records the assignment only. To email the lead, use Send lead above.
          </p>
          <AssignForm leadId={leadId} available={available} />
        </div>
      )}
    </div>
  );
}
