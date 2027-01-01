/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fullSchema } from './helpers/full-migrations';
import { fakeSupabase } from './helpers/pglite-supabase';

vi.mock('server-only', () => ({}));
const push = vi.fn(async (...args: any[]) => (void args, { recipients: 0, notified: 0, devices: 0, sent: 0, failed: 0, removed: 0 }));
vi.mock('@/lib/notifications/service', () => ({ sendPushNotification: (i: any) => push(i) }));

import { clockBlock, systemPromptFor } from '@/lib/sms/agent';
import { bookedSystemPrompt, type BookedInput, type BookedResult } from '@/lib/sms/booked-agent';
import { handleInbound } from '@/lib/sms/service';
import type { VisitOption } from '@/lib/sms/scheduling.server';

const PT = 'America/Los_Angeles';

describe('one time zone for the assistant', () => {
  it('tells the assistant the homeowner\'s date and time, in Pacific, whatever the owner\'s own zone', () => {
    const b = clockBlock({ now: new Date('2026-12-22T18:30:00Z'), timeZone: PT });
    expect(b).toContain('Tuesday, December 22, 2026 at 10:30 AM, Pacific Standard Time (America/Los_Angeles)');
    expect(b).toMatch(/Never convert to, mention or guess any other time zone/);
    expect(clockBlock({ now: new Date('2026-07-01T18:30:00Z'), timeZone: 'Not/AZone' })).toContain('Pacific Daylight Time');
  });
  it('puts the clock in the booking prompt only when given', () => {
    expect(systemPromptFor(null, null, false, { now: new Date('2026-12-22T18:30:00Z'), timeZone: PT })).toContain('<now>\nRight now it is Tuesday, December 22, 2026');
    expect(systemPromptFor(null, null)).not.toContain('Right now it is');
  });
  it('the after-booking prompt carries the visit, the move times and the clock', () => {
    const p = bookedSystemPrompt({ clock: { now: new Date('2026-12-22T18:30:00Z'), timeZone: PT }, visit: { label: 'Wed, Dec 23 at 12:00 PM', with: 'Pool Masters LA', address: null, started: false }, moveTimes: [{ id: 'r1', label: 'Thu, Dec 24 at 9:00 AM' }] });
    expect(p).toContain('when: Wed, Dec 23 at 12:00 PM');
    expect(p).toContain('address on file: none yet');
    expect(p).toContain('r1: Thu, Dec 24 at 9:00 AM');
    expect(p).toContain('Tuesday, December 22, 2026 at 10:30 AM');
  });
});

// ---- database-backed -----------------------------------------------------------------------------------------------
let db: PGlite; let sb: any;
const q = async (sql: string, p?: unknown[]) => (await db.query<any>(sql, p)).rows;
const admin = randomUUID();
const NOW = new Date('2026-12-22T18:30:00Z'); // Tue 10:30 AM Pacific
let k = 0;

beforeAll(async () => {
  db = await fullSchema({ supabaseGrants: true }); sb = fakeSupabase(db);
  await q(`insert into auth.users(id, email) values ($1, 'boss@x.test')`, [admin]);
  await q(`update public.profiles set role='admin', is_active=true, account_status='active' where id=$1`, [admin]);
}, 180_000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await q(`update public.sms_settings set enabled=true, stopped_at=null, window_start_hour=8, window_end_hour=21, daily_cap=200, reminder_config='{}' where id`);
  push.mockClear();
});

/** A homeowner booked for a visit, in a conversation the assistant handed off after booking. */
async function booked(opts: { status?: string; at?: string } = {}) {
  k++;
  const leadId = randomUUID(); const coId = randomUUID(); const asg = randomUUID(); const appt = randomUUID(); const convo = randomUUID();
  const phone = `+1714555${String(1000 + k)}`;
  await q(`insert into public.leads(id, first_name, last_name, phone, state, zip, status) values ($1,'Vikki','Torrez',$2,'CA',null,'appointment_set')`, [leadId, phone]);
  await q(`insert into public.contractors(id, name) values ($1,'Pool Masters LA')`, [coId]);
  await q(`insert into public.lead_assignments(id, lead_id, contractor_id, status) values ($1,$2,$3,'appointment_set')`, [asg, leadId, coId]);
  await q(`insert into public.appointments(id, assignment_id, scheduled_at, created_at) values ($1,$2,$3,$4)`, [appt, asg, opts.at ?? '2026-12-23T20:00:00Z', '2026-12-22T05:46:41Z']);
  await q(`insert into public.sms_conversations(id, lead_id, contractor_id, sender_name, phone_e164, status, mode) values ($1,$2,$3,'Pool Masters',$4,$5,'text')`, [convo, leadId, coId, phone, opts.status ?? 'handoff']);
  await q(`insert into public.sms_messages(conversation_id, lead_id, direction, body, status, ai) values ($1,$2,'out','You''re all set Vikki! Free estimate visit with Pool Masters LA on Wed, Dec 23 at 12:00 PM.','sent',true)`, [convo, leadId]);
  return { leadId, coId, asg, appt, convo, phone };
}
const say = (phone: string, body: string, deps: any) => handleInbound(sb, { phone, body, guid: `g-${randomUUID()}` }, { now: () => NOW, aiConfigured: true, ...deps });
const reply = (r: Partial<BookedResult>): BookedResult => ({ message: '', handoff: false, summary: 'x', ...r });
const outTexts = (convo: string) => q(`select body, reminder_step from public.sms_messages where conversation_id=$1 and direction='out' order by created_at`, [convo]);
const noMoves = async () => null;

describe('after a visit is booked, the assistant keeps listening', () => {
  it('a texted address goes onto the visit and the lead, with a thanks and a push', async () => {
    const v = await booked();
    const agent = vi.fn(async (input: BookedInput) => (void input, reply({ message: 'got it, thanks! see you wed at 12', address: '13332 Sunflower ct Moreno Valley Ca 92553' })));
    const r = await say(v.phone, '13332 Sunflower ct Moreno Valley Ca 92553', { bookedAgent: agent, moveTimes: noMoves });
    expect(r.reason).toBe('booked_reply');
    expect(agent.mock.calls[0][0].visit).toMatchObject({ label: 'Wed, Dec 23 at 12:00 PM', with: 'Pool Masters LA', address: null, started: false });
    expect(agent.mock.calls[0][0].clock.timeZone).toBe(PT);
    const [a] = await q(`select location from public.appointments where id=$1`, [v.appt]);
    expect(a.location).toBe('13332 Sunflower ct Moreno Valley Ca 92553');
    const [l] = await q(`select address, zip from public.leads where id=$1`, [v.leadId]);
    expect(l).toMatchObject({ address: '13332 Sunflower ct Moreno Valley Ca 92553', zip: '92553' });
    expect((await outTexts(v.convo)).at(-1)!.body).toBe('got it, thanks! see you wed at 12');
    expect(push.mock.calls.map((c) => c[0].title)).toContain('Address from Vikki Torrez');
    const [c] = await q(`select status from public.sms_conversations where id=$1`, [v.convo]);
    expect(c.status).toBe('handoff');
  });

  it('"thanks" and reactions get nothing: no model call, no text, no push', async () => {
    const v = await booked();
    const agent = vi.fn();
    expect((await say(v.phone, 'Thanks!', { bookedAgent: agent, moveTimes: noMoves })).reason).toBe('booked_ack');
    expect(agent).not.toHaveBeenCalled();
    expect(await outTexts(v.convo)).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('moves the visit to an open time they accept: new visit, old one cancelled, one confirmation, the team told', async () => {
    const v = await booked();
    const start = Date.parse('2026-12-24T17:00:00Z'); // Thu 9 AM
    const opt: VisitOption = { kind: 'visit', contractorId: v.coId, assignmentId: v.asg, who: 'Pool Masters LA', timeZone: PT, times: [{ id: 'v1', kind: 'visit', startMs: start, endMs: start + 3_600_000, label: 'Thu, Dec 24 at 9:00 AM' }] } as any;
    const agent = vi.fn(async (i: BookedInput) => (expect(i.moveTimes).toEqual([{ id: 'r1', label: 'Thu, Dec 24 at 9:00 AM' }]), reply({ message: 'done, moving it now', move_to: 'r1' })));
    const r = await say(v.phone, 'thursday 9am works better', { bookedAgent: agent, moveTimes: async () => opt });
    expect(r.reason).toBe('visit_moved');
    const appts = await q(`select id, status, scheduled_at, rescheduled_from_id, cancel_reason from public.appointments where assignment_id=$1 order by created_at`, [v.asg]);
    expect(appts).toHaveLength(2);
    expect(appts[0]).toMatchObject({ id: v.appt, status: 'cancelled', cancel_reason: 'Moved by the homeowner over text' });
    expect(new Date(appts[1].scheduled_at).toISOString()).toBe('2026-12-24T17:00:00.000Z');
    expect(appts[1].rescheduled_from_id).toBe(v.appt);
    const out = await outTexts(v.convo);
    expect(out.at(-1)).toMatchObject({ reminder_step: 'booked', body: "Done Vikki, I moved it. Your free estimate with Pool Masters LA is now Thu, Dec 24 at 9:00 AM. I'll text you the day before. If anything else comes up, just text me here." });
    expect(out.some((m) => m.body === 'done, moving it now')).toBe(false);
    expect(push.mock.calls.map((c) => c[0].title)).toContain('Visit moved: Vikki Torrez');
  });

  it('"nobody showed up" is urgent: a short apology, a person takes over, an urgent push', async () => {
    const v = await booked({ at: '2026-12-22T18:00:00Z' }); // 10 AM today, 30 minutes ago
    const agent = vi.fn(async (i: BookedInput) => (expect(i.visit.started).toBe(true), reply({ message: "so sorry about that, getting someone on it right now", handoff: true, urgent: true, handoff_reason: 'No-show: homeowner waiting.' })));
    const r = await say(v.phone, "I'm here waiting and nobody has shown up", { bookedAgent: agent, moveTimes: noMoves });
    expect(r.reason).toBe('booked_urgent');
    const [c] = await q(`select status from public.sms_conversations where id=$1`, [v.convo]);
    expect(c.status).toBe('paused');
    const urgent = push.mock.calls.find((x) => x[0].title === 'Urgent: Vikki Torrez');
    expect(urgent?.[0].body).toContain('nobody has shown up');
    const notes = await q(`select body from public.lead_activities where lead_id=$1`, [v.leadId]);
    expect(notes.some((n) => n.body.startsWith('URGENT: '))).toBe(true);
  });

  it('a conversation a person took over is never answered by the assistant; the person is paged', async () => {
    const v = await booked({ status: 'paused' });
    const agent = vi.fn();
    const r = await say(v.phone, 'can you come earlier?', { bookedAgent: agent, moveTimes: noMoves });
    expect(r.reason).toBe('status_paused');
    expect(agent).not.toHaveBeenCalled();
    expect(push.mock.calls.map((c) => c[0].title)).toContain('Text from Vikki Torrez');
  });

  it('no live visit, or the model fails: falls back to storing the text and paging a person', async () => {
    const v = await booked({ at: '2026-12-20T18:00:00Z' }); // two days ago
    const agent = vi.fn();
    expect((await say(v.phone, 'hello?', { bookedAgent: agent, moveTimes: noMoves })).reason).toBe('status_handoff');
    expect(agent).not.toHaveBeenCalled();
    const w = await booked();
    const r = await say(w.phone, 'is it still on?', { bookedAgent: async () => { throw new Error('down'); }, moveTimes: noMoves });
    expect(r.reason).toBe('status_handoff');
    expect(push.mock.calls.map((c) => c[0].title)).toContain('Text from Vikki Torrez');
  });
});
