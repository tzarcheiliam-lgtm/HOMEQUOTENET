import 'server-only';
export { DEFAULT_SETTINGS, loadSettings, type SmsSettings } from './core';
import { normalizeUsPhone } from '@/lib/ai-calling/phone';
import { nextEligible, resolveZones } from '@/lib/ai-calling/timezone';
import { BUSINESS_TZ, runSmsAgent, type AgentInput, type AgentResult, type OpenTimesForAgent, type SmsTurn } from './agent';
import { AWAIT_BOOKING_STEP, callBookedText, slotLabel, takenText, threeSpread, visitBookedText, visitMovedText, type OpenTime } from './scheduling';
import { bookCall, bookVisit, loadBookingOptions, loadRescheduleTimes, NO_OPTIONS, noteBooked, type BookingOptions, type CallOption, type VisitOption } from './scheduling.server';
import { runBookedAgent, type BookedInput, type BookedResult } from './booked-agent';
import { supersededAppointments } from './reminders';
import type { Alert } from './health';
import { notifyAdmins } from './health-notify';
import { DEFAULT_ZONES, MAX_AI_TURNS } from './config';
import { handleLeadReminderReply, handleProspectReply } from './reminder-replies';
import { isAcknowledgment } from './reminder-config';
import { alertTeam, loadReminderConfig } from './reminders';
import { DEFAULT_TEXTER } from './reminder-config';

/** The person homeowner texts are signed by ("it's Liam with Pool Masters"); blank: the company name alone. */
async function texterName(db: Db): Promise<string | null> {
  const cfg = await loadReminderConfig(db).catch(() => null);
  return (cfg ? cfg.texter : DEFAULT_TEXTER) || null;
}
import { DEFAULT_REPLY_DELAY_SECONDS, firstTextDelayMs, isLive, loadSettings, note, phoneInUse, queue, sentToday, voiceSourceFor, withReplyDelay, type Db, type VoiceSource } from './core';
import { isClearYes, VOICE_NOTE_BUCKET, VOICE_NOTE_HISTORY, voiceLinkLine, voiceOfferMessage } from './voice-note';
import { signVisitGrant, visitUrl } from './visit-link';
import { finalizeOutbound, helpReply, isHelp, isOptOut, isStart, metaProject, openingMessage, optOutConfirmation, projectLabel, SENDER_HOUSE } from './rules';

export interface ContractorTexting { enabled: boolean; senderName: string | null; openingTemplate: string | null; extraInstructions: string | null }
/** A contractor's texting switch and wording. Tolerates migration 0059 not being applied yet. */
export async function loadContractorTexting(db: Db, contractorId: string): Promise<ContractorTexting> {
  const full = await db.from('contractors').select('texting_enabled,texting_sender_name,texting_opening_template,texting_extra_instructions').eq('id', contractorId).maybeSingle();
  if (!full.error) {
    const r = full.data as Record<string, unknown> | null;
    return { enabled: !!r?.texting_enabled, senderName: (r?.texting_sender_name as string) || null, openingTemplate: (r?.texting_opening_template as string) || null, extraInstructions: (r?.texting_extra_instructions as string) || null };
  }
  const { data } = await db.from('contractors').select('texting_enabled').eq('id', contractorId).maybeSingle();
  return { enabled: !!(data as { texting_enabled?: boolean } | null)?.texting_enabled, senderName: null, openingTemplate: null, extraInstructions: null };
}

async function aiRepliesToday(db: Db): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await db.from('sms_messages').select('id', { count: 'exact', head: true }).eq('direction', 'out').eq('ai', true).gte('created_at', since);
  return count ?? 0;
}
const normalizeBody = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

/** Plain-language reasons a new lead was not texted, written onto the lead so nobody has to ask why. */
const SKIP_NOTES: Record<string, string> = {
  off: 'Not texted: automatic texting is turned off.',
  contractor_funnel_off: 'Not texted: automatic texting is off for this contractor (it needs the contractor-funnels switch on the Texting page and the switch on the contractor’s page).',
  daily_cap: 'Not texted: the daily text limit was reached.',
  bad_phone: 'Not texted: the phone number is not a valid US number.',
  opted_out: 'Not texted: this number opted out of texts.',
  phone_in_use: 'Not texted: this number is already in a text conversation (started in the last 14 days).',
  test_lead: 'Not texted: this is a Meta test lead.',
  error: 'Not texted: something went wrong. Check the Texting page.',
};
async function withSkipNote(db: Db, leadId: string, run: Promise<StartResult>): Promise<StartResult> {
  const r = await run;
  if (!r.started && SKIP_NOTES[r.reason]) { try { await note(db, leadId, SKIP_NOTES[r.reason], { sms_skipped: r.reason }); } catch { /* the note is a courtesy */ } }
  return r;
}

interface Snapshot { clientName?: string; industry?: string; questions?: { id: string; headline?: string; options?: { value?: string; label?: string }[] }[] }
function readAnswers(answers: Record<string, unknown>, snap: Snapshot): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of snap.questions ?? []) {
    const v = answers[q.id];
    if (v === undefined || v === null || v === '') continue;
    const label = q.options?.find((o) => o.value === String(v))?.label;
    out[q.headline ?? q.id] = label ?? String(v);
  }
  return out;
}

/** What we know about a lead's project for texts and the visit page: their first name, a project label, form answers. */
export async function leadContext(db: Db, leadId: string): Promise<{ firstName: string | null; project: string | null; known: Record<string, string> }> {
  const [{ data: lead }, { data: session }] = await Promise.all([
    db.from('leads').select('first_name,source,answers').eq('id', leadId).maybeSingle(),
    db.from('funnel_sessions').select('answers,config_snapshot').eq('lead_id', leadId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const firstName = ((lead as { first_name?: string | null } | null)?.first_name as string | null) ?? null;
  if (session) {
    const snap = (session.config_snapshot ?? {}) as Snapshot;
    return { firstName, project: projectLabel(snap.industry), known: readAnswers((session.answers ?? {}) as Record<string, unknown>, snap) };
  }
  const answers = ((lead as { answers?: unknown } | null)?.answers ?? {}) as Record<string, string>;
  return { firstName, project: metaProject(answers), known: Object.fromEntries(Object.entries(answers).filter(([, v]) => typeof v === 'string')) };
}

/** A conversation that opens with the voice memo question remembers whose voice note it offered. */
const voiceColumns = (v: VoiceSource | null) => (v ? { voice_note_state: 'offered', voice_note_contractor_id: v.contractorId } : {});

export type StartResult = { started: true; conversationId: string } | { started: false; reason: string };

/** Called right after a real funnel lead is saved. Idempotent (one conversation per lead) and never throws. */
export const startSmsForLead = (db: Db, leadId: string, now = new Date()): Promise<StartResult> => withSkipNote(db, leadId, startSmsForLeadInner(db, leadId, now));
async function startSmsForLeadInner(db: Db, leadId: string, now: Date): Promise<StartResult> {
  try {
    const settings = await loadSettings(db);
    if (!isLive(settings)) return { started: false, reason: 'off' };
    const { data: existing } = await db.from('sms_conversations').select('id').eq('lead_id', leadId).maybeSingle();
    if (existing) return { started: false, reason: 'exists' };
    const { data: lead } = await db.from('leads').select('id,first_name,phone,state,zip').eq('id', leadId).maybeSingle();
    if (!lead) return { started: false, reason: 'no_lead' };
    const phone = normalizeUsPhone(lead.phone as string | null);
    if (!phone) return { started: false, reason: 'bad_phone' };
    const { data: optOut } = await db.from('sms_opt_outs').select('phone_e164').eq('phone_e164', phone).maybeSingle();
    if (optOut) return { started: false, reason: 'opted_out' };
    if (await phoneInUse(db, phone, now)) return { started: false, reason: 'phone_in_use' };
    const { data: session } = await db.from('funnel_sessions').select('funnel_id,answers,config_snapshot,qualified').eq('lead_id', leadId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const { data: funnel } = session?.funnel_id ? await db.from('funnels').select('contractor_id,is_demo').eq('id', session.funnel_id).maybeSingle() : { data: null };
    if (!session || !funnel || funnel.is_demo) return { started: false, reason: 'not_a_funnel_lead' };
    const snap = (session.config_snapshot ?? {}) as Snapshot;
    const house = !funnel.contractor_id || snap.clientName === 'HomeQuote Network';
    if (!house && !settings.contractor_funnels_enabled) return { started: false, reason: 'contractor_funnel_off' };
    const co = house ? null : await loadContractorTexting(db, funnel.contractor_id as string);
    if (co && !co.enabled) return { started: false, reason: 'contractor_funnel_off' };
    if ((await sentToday(db)) >= settings.daily_cap) return { started: false, reason: 'daily_cap' };

    const houseName = settings.house_sender_name?.trim().slice(0, 40) || SENDER_HOUSE;
    const sender = house ? houseName : (co?.senderName?.trim() || snap.clientName || houseName).slice(0, 80);
    // HomeQuote's voice note for house funnels, the contractor's own for its branded funnel (none set: the usual first text).
    const voice = await voiceSourceFor(db, settings, house ? null : (funnel.contractor_id as string)).catch(() => null);
    const { data: convo, error } = await db.from('sms_conversations').insert({
      lead_id: leadId, contractor_id: funnel.contractor_id ?? null, sender_name: sender, phone_e164: phone, ...voiceColumns(voice),
    }).select('id,lead_id').single();
    if (error || !convo) return { started: false, reason: 'exists' };
    const zones = resolveZones({ state: lead.state as string | null, zip: lead.zip as string | null }) ?? DEFAULT_ZONES;
    // Optional pause before the first text, then wait for the texting window if that lands outside it.
    const ready = new Date(now.getTime() + firstTextDelayMs(settings));
    const when = nextEligible(ready, zones, { startHour: settings.window_start_hour, endHour: settings.window_end_hour }) ?? ready;
    const template = (co?.openingTemplate?.trim() || settings.opening_template?.trim()) || null;
    const opening = voice
      ? voiceOfferMessage({ template: voice.offerTemplate, firstName: lead.first_name as string | null, senderName: sender, project: projectLabel(snap.industry) })
      : openingMessage({ firstName: lead.first_name as string | null, senderName: sender, project: projectLabel(snap.industry), template, texterName: await texterName(db) });
    await queue(db, convo as { id: string; lead_id: string }, opening, { ai: false, sendAfter: when });
    await note(db, leadId, `Automatic text queued${when > now ? ` for ${when.toISOString()} (outside texting hours)` : ''}.`);
    return { started: true, conversationId: convo.id as string };
  } catch {
    return { started: false, reason: 'error' };
  }
}

export { metaProject } from './rules';

/**
 * Called right after a Meta Instant Form lead is created. Same queue, texting hours, opt-out, daily cap and AI agent as
 * funnel leads. Sent as the house sender, or as the Page's sender name when the Page belongs to a contractor (which then
 * also needs the same switches as a contractor funnel: contractor_funnels_enabled and the contractor's texting_enabled). Idempotent (one conversation per lead) and never throws.
 */
export const startSmsForMetaLead = (db: Db, leadId: string, now = new Date(), source: { contractorId?: string | null; senderName?: string | null } = {}): Promise<StartResult> => withSkipNote(db, leadId, startSmsForMetaLeadInner(db, leadId, now, source));
/**
 * Any other connected lead source (webhooks, other ad platforms): the same opening text, assistant and follow-ups, but
 * only when the lead arrived with text consent (consent_granted), so nothing is sent without it.
 */
export const startSmsForConsentedLead = (db: Db, leadId: string, now = new Date(), source: { contractorId?: string | null; senderName?: string | null } = {}): Promise<StartResult> =>
  withSkipNote(db, leadId, startSmsForMetaLeadInner(db, leadId, now, source, 'consented'));
async function startSmsForMetaLeadInner(db: Db, leadId: string, now: Date, source: { contractorId?: string | null; senderName?: string | null }, kind: 'meta' | 'consented' = 'meta'): Promise<StartResult> {
  try {
    const settings = await loadSettings(db);
    if (!isLive(settings)) return { started: false, reason: 'off' };
    const { data: existing } = await db.from('sms_conversations').select('id').eq('lead_id', leadId).maybeSingle();
    if (existing) return { started: false, reason: 'exists' };
    const { data: lead } = await db.from('leads').select('id,first_name,phone,state,zip,source,answers,consent_granted').eq('id', leadId).maybeSingle();
    if (!lead || (kind === 'meta' ? lead.source !== 'meta' : lead.consent_granted !== true)) return { started: false, reason: kind === 'meta' ? 'no_lead' : 'no_consent' };
    const contractorId = source.contractorId ?? null;
    if (contractorId) {
      if (!settings.contractor_funnels_enabled) return { started: false, reason: 'contractor_funnel_off' };
      const { data: co } = await db.from('contractors').select('texting_enabled').eq('id', contractorId).maybeSingle();
      if (!co?.texting_enabled) return { started: false, reason: 'contractor_funnel_off' };
    }
    const answers = (lead.answers ?? {}) as Record<string, string>;
    // Meta's Lead Ads Testing Tool fills every answer with "<test lead: dummy data ...>": never text those.
    if (Object.values(answers).some((v) => String(v).startsWith('<test lead'))) return { started: false, reason: 'test_lead' };
    const phone = normalizeUsPhone(lead.phone as string | null);
    if (!phone) return { started: false, reason: 'bad_phone' };
    const { data: optOut } = await db.from('sms_opt_outs').select('phone_e164').eq('phone_e164', phone).maybeSingle();
    if (optOut) return { started: false, reason: 'opted_out' };
    if (await phoneInUse(db, phone, now)) return { started: false, reason: 'phone_in_use' };
    if ((await sentToday(db)) >= settings.daily_cap) return { started: false, reason: 'daily_cap' };

    const houseName = settings.house_sender_name?.trim().slice(0, 40) || SENDER_HOUSE;
    const sender = source.senderName?.trim().slice(0, 40) || houseName;
    const voice = await voiceSourceFor(db, settings, contractorId).catch(() => null);
    const { data: convo, error } = await db.from('sms_conversations').insert({
      lead_id: leadId, contractor_id: contractorId, sender_name: sender, phone_e164: phone, ...voiceColumns(voice),
    }).select('id,lead_id').single();
    if (error || !convo) return { started: false, reason: 'exists' };
    const zones = resolveZones({ state: lead.state as string | null, zip: lead.zip as string | null }) ?? DEFAULT_ZONES;
    // The same pause before the first text as funnel leads, then the texting window.
    const ready = new Date(now.getTime() + firstTextDelayMs(settings));
    const when = nextEligible(ready, zones, { startHour: settings.window_start_hour, endHour: settings.window_end_hour }) ?? ready;
    const opening = voice
      ? voiceOfferMessage({ template: voice.offerTemplate, firstName: lead.first_name as string | null, senderName: sender, project: metaProject(answers) })
      : openingMessage({ firstName: lead.first_name as string | null, senderName: sender, project: metaProject(answers), texterName: await texterName(db) });
    await queue(db, convo as { id: string; lead_id: string }, opening, { ai: false, sendAfter: when });
    await note(db, leadId, `Automatic text queued${when > now ? ` for ${when.toISOString()} (outside texting hours)` : ''}.`);
    return { started: true, conversationId: convo.id as string };
  } catch {
    return { started: false, reason: 'error' };
  }
}

export interface InboundInput { phone: string; body: string; guid: string; receivedAt?: string }
export type InboundResult = { handled: boolean; reason?: string; replied?: boolean };
export interface InboundDeps {
  agent?: (input: AgentInput) => Promise<AgentResult>; now?: () => Date; aiConfigured?: boolean; notify?: (alert: Alert) => Promise<void>;
  /** Open times to offer (default: the contractor's visit availability and the lead's booking calendar). */
  booking?: (c: { id: string; lead_id: string; sender_name: string; contractor_id?: string | null }, now: Date) => Promise<BookingOptions>;
  /** The assistant after a visit is booked (default: runBookedAgent). */
  bookedAgent?: (input: BookedInput) => Promise<BookedResult>;
  /** New times for moving a booked visit (default: loadRescheduleTimes). */
  moveTimes?: (appt: { assignmentId: string; scheduledAt: string }, senderName: string, now: Date) => Promise<VisitOption | null>;
}

/**
 * Marks a conversation handed to a person to book a time (not for upset / off-topic handoffs), so the reminder runner
 * can re-offer real times if it is still not booked a day later (lib/sms/reminders.ts, "re-offer times").
 */
async function markAwaitingBooking(db: Db, conversationId: string, now: Date) {
  await db.from('sms_reminders').insert({ kind: 'no_reply', ref_id: conversationId, step: AWAIT_BOOKING_STEP, anchor_at: now.toISOString(), status: 'skipped', detail: 'Handed to a person to book a time.' });
}

/** The open times as the assistant sees them. */
function forAgent(o: BookingOptions): OpenTimesForAgent {
  const brief = (t: OpenTime[]) => t.map(({ id, label }) => ({ id, label }));
  return {
    alreadyBooked: o.alreadyBooked,
    visit: o.visit ? { with: o.visit.who, times: brief(o.visit.times) } : null,
    call: o.call ? { with: o.call.who, minutes: o.call.minutes, times: brief(o.call.times) } : null,
  };
}

/** A text from a lead arrived on the Mac. Stores it, honors STOP, and (while the AI owns the conversation) queues a reply. */
export async function handleInbound(db: Db, input: InboundInput, deps: InboundDeps = {}): Promise<InboundResult> {
  // Replies go out no sooner than the reply delay after their text arrived (the AI's own time counts toward it).
  const settings = await loadSettings(db);
  const arrived = input.receivedAt && !Number.isNaN(Date.parse(input.receivedAt)) ? Date.parse(input.receivedAt) : (deps.now ?? (() => new Date()))().getTime();
  const delay = Math.max(0, settings.reply_delay_seconds ?? DEFAULT_REPLY_DELAY_SECONDS) * 1000;
  return withReplyDelay(new Date(arrived + delay), () => handleInboundInner(db, input, deps));
}

async function handleInboundInner(db: Db, input: InboundInput, deps: InboundDeps = {}): Promise<InboundResult> {
  const phone = normalizeUsPhone(input.phone);
  const body = input.body.replace(/\u0000/g, '').trim().slice(0, 1500);
  if (!phone || !body || !input.guid) return { handled: false, reason: 'invalid' };
  const { data: dup } = await db.from('sms_messages').select('id').eq('external_guid', input.guid).maybeSingle();
  if (dup) return { handled: true, reason: 'duplicate' };
  const { data: convo } = await db.from('sms_conversations').select('*').eq('phone_e164', phone).order('created_at', { ascending: false }).limit(1).maybeSingle();
  // Texts from numbers we never contacted are not ours to handle (and are never stored or answered).
  if (!convo) return { handled: false, reason: 'unknown_number' };
  const now = (deps.now ?? (() => new Date()))();
  // Echo guard: a text identical to one we just sent is our own message coming back (texting the Mac's own number, a
  // forwarded copy), not a reply. Answering it would loop. Short messages are exempt so a real "Sounds good" still counts.
  if (body.length >= 20) {
    const { data: recentOut } = await db.from('sms_messages').select('body').eq('conversation_id', (convo as { id: string }).id).eq('direction', 'out')
      .in('status', ['sent', 'sending', 'queued']).gte('created_at', new Date(now.getTime() - 30 * 60_000).toISOString()).order('created_at', { ascending: false }).limit(20);
    if ((recentOut ?? []).some((m: { body: string }) => normalizeBody(m.body) === normalizeBody(body))) return { handled: true, reason: 'echo' };
  }
  const c = convo as { id: string; lead_id: string | null; prospect_id?: string | null; sender_name: string; status: string; ai_turns: number; mode?: string | null; call_time_preference?: string | null; workflow_owned?: boolean; contractor_id?: string | null; voice_note_state?: string | null; voice_note_contractor_id?: string | null };
  const { data: inRow } = await db.from('sms_messages').insert({ conversation_id: c.id, lead_id: c.lead_id, ...(c.prospect_id ? { prospect_id: c.prospect_id } : {}), direction: 'in', body, status: 'received', external_guid: input.guid, sent_at: input.receivedAt ?? now.toISOString() }).select('id').single();
  await db.from('sms_conversations').update({ last_inbound_at: now.toISOString(), updated_at: now.toISOString() }).eq('id', c.id);

  if (isOptOut(body)) {
    await db.from('sms_opt_outs').upsert({ phone_e164: phone, source: 'stop_reply' }, { onConflict: 'phone_e164' });
    await db.from('sms_messages').update({ status: 'failed', error: 'Cancelled: recipient opted out' }).eq('conversation_id', c.id).eq('status', 'queued');
    await db.from('sms_conversations').update({ status: 'opted_out', updated_at: now.toISOString() }).eq('id', c.id);
    await queue(db, c, optOutConfirmation(c.sender_name), { ai: false });
    await note(db, c.lead_id, 'Lead replied STOP. No more texts will be sent to this number.');
    return { handled: true, reason: 'opted_out', replied: true };
  }
  if (isStart(body)) {
    await db.from('sms_opt_outs').delete().eq('phone_e164', phone);
    await db.from('sms_conversations').update({ status: 'handoff', updated_at: now.toISOString() }).eq('id', c.id);
    await note(db, c.lead_id, 'Lead replied START and can be texted again. A person should follow up.');
    return { handled: true, reason: 'resubscribed' };
  }
  if (c.status === 'opted_out') return { handled: true, reason: 'opted_out' };
  // A contractor we texted about a sales meeting: never the homeowner assistant or workflows.
  if (c.prospect_id || !c.lead_id) {
    if (isHelp(body)) { await queue(db, c, helpReply(c.sender_name), { ai: false }); return { handled: true, replied: true }; }
    return handleProspectReply(db, c, body, now);
  }
  const lead = { ...c, lead_id: c.lead_id };
  // A real reply: let workflows see it (a "wait for a reply" step, or a workflow that starts on replies). Never throws.
  await emitReplyEvent(db, lead, (inRow as { id: string } | null)?.id ?? null, now);
  if (isHelp(body)) { await queue(db, c, helpReply(c.sender_name), { ai: false }); return { handled: true, replied: true }; }
  // "YES" / "R" to an appointment reminder.
  const inboundId = (inRow as { id: string } | null)?.id ?? null;
  const reminderReply = await handleLeadReminderReply(db, c, body, now, inboundId);
  if (reminderReply) return reminderReply;
  // A person owns this conversation now: store the message, flag it, no AI reply.
  // A workflow started this conversation and is handling replies itself (the assistant was not asked to take over).
  if (c.workflow_owned) return { handled: true, reason: 'workflow_owned' };
  // Closed by the no-reply follow-ups: they replied after all, so the assistant picks the conversation back up.
  if (c.status === 'closed' && (await closedByFollowUps(db, c.id))) {
    await db.from('sms_conversations').update({ status: 'active', updated_at: now.toISOString() }).eq('id', c.id);
    c.status = lead.status = 'active';
  }
  // Booked by text (or by staff) and handed off: the assistant keeps answering about the visit. A conversation a
  // person took over ("paused") never comes here.
  if (c.status === 'handoff') {
    const booked = await replyAfterBooking(db, lead, body, deps, now);
    if (booked) return booked;
  }
  if (c.status !== 'active') {
    await note(db, c.lead_id, `New text from the lead: “${body.slice(0, 300)}”`, { needs_attention: true });
    // Nobody automatic answers here, so a person has to know: before this, the text only landed on the lead's timeline
    // and things like "nobody showed up" or a new address went unseen.
    await alertUnanswered(db, c, body, inboundId);
    return { handled: true, reason: `status_${c.status}` };
  }
  return replyWithAgent(db, lead, deps, now);
}

/** Statuses where a text you send yourself stops the automatic texts (the assistant, follow-ups, workflow texts). */
const AUTOMATED_STATUSES = ['active', 'handoff', 'closed'];
/** How long after the bridge sent a text its copy can still show up in Messages as "from me". */
const OWN_ECHO_MS = 2 * 3_600_000;

/**
 * A text sent from the Mac's Messages (or the iPhone on the same Apple ID) that the bridge didn't send: someone on the
 * team texting a homeowner by hand. It goes into the conversation history, and the conversation is handed to a person
 * so nothing automatic talks over them (same as "a person takes over" on the thread). Appointment reminders still go.
 * Numbers HomeQuote never texted are ignored and never stored (the Mac's personal texts). Safe to repeat (guid).
 */
export async function recordOwnText(db: Db, input: InboundInput, now = new Date()): Promise<InboundResult> {
  const phone = normalizeUsPhone(input.phone);
  const raw = input.body.replace(/\u0000/g, '').trim();
  const body = (ATTACHMENT_ONLY.test(raw) ? '[sent a photo or file]' : raw).slice(0, 1500);
  if (!phone || !body || !input.guid) return { handled: false, reason: 'invalid' };
  const { data: dup } = await db.from('sms_messages').select('id').eq('external_guid', input.guid).maybeSingle();
  if (dup) return { handled: true, reason: 'duplicate' };
  const { data: convo } = await db.from('sms_conversations').select('id,lead_id,prospect_id,status').eq('phone_e164', phone).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!convo) return { handled: false, reason: 'unknown_number' };
  const c = convo as { id: string; lead_id: string | null; prospect_id?: string | null; status: string };
  const sentAt = input.receivedAt && !Number.isNaN(Date.parse(input.receivedAt)) ? new Date(input.receivedAt) : now;

  // The bridge's own sends show up in Messages as "from me" too: match them to what it sent and just keep the guid.
  const { data: recent } = await db.from('sms_messages').select('id,body,attachment_path,external_guid').eq('conversation_id', c.id).eq('direction', 'out')
    .in('status', ['sending', 'sent']).is('external_guid', null).gte('created_at', new Date(sentAt.getTime() - OWN_ECHO_MS).toISOString())
    .order('created_at', { ascending: false }).limit(30);
  const rows = (recent ?? []) as { id: string; body: string | null; attachment_path: string | null }[];
  // Exact match, or (for a long text Messages split or trimmed) one part of what the bridge sent.
  const typed = normalizeBody(raw);
  const sameText = (sent: string) => {
    const t = normalizeBody(sent);
    return t === typed || (typed.length >= 20 && t.length >= 20 && (t.includes(typed) || typed.includes(t)));
  };
  const ours = ATTACHMENT_ONLY.test(raw) ? rows.find((m) => m.attachment_path) : rows.find((m) => sameText(m.body ?? ''));
  if (ours) {
    await db.from('sms_messages').update({ external_guid: input.guid }).eq('id', ours.id);
    return { handled: true, reason: 'bridge_sent' };
  }

  await db.from('sms_messages').insert({
    conversation_id: c.id, lead_id: c.lead_id, ...(c.prospect_id ? { prospect_id: c.prospect_id } : {}),
    direction: 'out', body, status: 'sent', ai: false, external_guid: input.guid, sent_at: sentAt.toISOString(), send_after: sentAt.toISOString(),
  });
  await db.from('sms_conversations').update({ last_outbound_at: sentAt.toISOString(), updated_at: now.toISOString() }).eq('id', c.id);
  const said = `You texted them: “${body.slice(0, 300)}”`;
  if (!AUTOMATED_STATUSES.includes(c.status)) {
    await note(db, c.lead_id, said, { own_text: true });
    return { handled: true, reason: 'recorded' };
  }

  await db.from('sms_conversations').update({ status: 'paused', updated_at: now.toISOString() }).eq('id', c.id);
  // Anything automatic still waiting to go out: the assistant's texts, no-reply follow-ups, workflow texts.
  await db.from('sms_messages').update({ status: 'failed', error: 'Cancelled: you texted them yourself' }).eq('conversation_id', c.id).eq('status', 'queued')
    .or('ai.eq.true,reminder_kind.eq.no_reply,workflow_step_run_id.not.is.null');
  await note(db, c.lead_id, `${said} The automatic texts (assistant replies, follow-ups, workflow texts) stopped for this conversation because you're texting them yourself. Appointment reminders still go out. To turn them back on, hand the conversation back to the assistant on the Texting thread.`, { own_text: true });
  return { handled: true, reason: 'paused' };
}

/** "￼" is how a photo or file arrives through the Mac bridge. */
const ATTACHMENT_ONLY = /^[\s\uFFFC]+$/;
/** One alert per burst: they often send three texts in a row. */
export const UNANSWERED_ALERT_QUIET_MS = 15 * 60_000;

/**
 * Push to the admins when a homeowner texts and no automatic reply will go out (a person owns the conversation).
 * Skips plain "ok" / "thanks" / reactions, and texts that follow one they were already alerted about in the last
 * 15 minutes. Best effort: never affects the conversation.
 */
export async function alertUnanswered(db: Db, c: { id: string; lead_id: string | null }, body: string, inboundId: string | null) {
  try {
    if (!c.lead_id || isAcknowledgment(body)) return;
    const since = new Date(Date.now() - UNANSWERED_ALERT_QUIET_MS).toISOString();
    const { data: recent } = await db.from('sms_messages').select('id,body').eq('conversation_id', c.id).eq('direction', 'in')
      .gte('created_at', since).order('created_at', { ascending: false }).limit(10);
    if (((recent ?? []) as { id: string; body: string }[]).some((m) => m.id !== inboundId && !isAcknowledgment(m.body))) return;
    const { data: lead } = await db.from('leads').select('first_name,last_name').eq('id', c.lead_id).maybeSingle();
    const name = [(lead as { first_name?: string | null } | null)?.first_name, (lead as { last_name?: string | null } | null)?.last_name].filter(Boolean).join(' ') || 'A homeowner';
    const text = ATTACHMENT_ONLY.test(body) ? '(sent a photo or file)' : `“${body.replace(/\uFFFC/g, '').replace(/\s+/g, ' ').trim().slice(0, 140)}”`;
    await alertTeam(db, [], { title: `Text from ${name}`.slice(0, 80), body: `${text} Reply from the Mac or the lead page.`, url: `/app/leads/${c.lead_id}` });
  } catch { /* the alert is a courtesy */ }
}

type LiveVisit = { id: string; assignment_id: string; scheduled_at: string; location: string | null; contractor_id: string };
/** How long after the start a visit still counts as "the visit" (so "I'm here waiting" reaches the assistant). */
const VISIT_GRACE_MS = 3 * 3_600_000;

/** The open on-site visit this lead's texts are about (the newest booking wins over a double booking), or null. */
export async function liveVisitFor(db: Db, leadId: string, now: Date): Promise<LiveVisit | null> {
  const { data: asg } = await db.from('lead_assignments').select('id,contractor_id').eq('lead_id', leadId);
  const byId = new Map(((asg ?? []) as { id: string; contractor_id: string }[]).map((a) => [a.id, a]));
  if (!byId.size) return null;
  const { data } = await db.from('appointments').select('id,assignment_id,scheduled_at,location,status,created_at')
    .in('assignment_id', [...byId.keys()]).in('status', ['scheduled', 'rescheduled'])
    .gte('scheduled_at', new Date(now.getTime() - VISIT_GRACE_MS).toISOString()).order('scheduled_at', { ascending: true }).limit(10);
  const rows = ((data ?? []) as { id: string; assignment_id: string; scheduled_at: string | null; location: string | null; status: string; created_at: string }[]).filter((a) => a.scheduled_at);
  const gone = supersededAppointments(rows.map((a) => ({ id: a.id, status: a.status, scheduledAt: a.scheduled_at!, createdAt: a.created_at, leadId })));
  const a = rows.find((r) => !gone.has(r.id));
  return a ? { id: a.id, assignment_id: a.assignment_id, scheduled_at: a.scheduled_at!, location: a.location, contractor_id: byId.get(a.assignment_id)!.contractor_id } : null;
}

/**
 * After a visit is booked: the assistant answers (lib/sms/booked-agent.ts). It saves a texted address to the lead and
 * the visit, moves the visit to another real open time they accept, and hands anything else to a person (status
 * "paused", a needs-attention note and a push; "urgent" for no-shows and complaints). Returns null when it doesn't
 * apply or can't run (no live visit, texting off, limits, no AI key, the model failed): the caller then stores the text
 * and alerts a person, as before.
 */
async function replyAfterBooking(db: Db, c: { id: string; lead_id: string; sender_name: string; ai_turns: number }, body: string, deps: InboundDeps, now: Date): Promise<InboundResult | null> {
  const settings = await loadSettings(db);
  if (!isLive(settings)) return null;
  const aiOn = deps.aiConfigured ?? !!process.env.ANTHROPIC_API_KEY?.trim();
  if (!aiOn && !deps.bookedAgent) return null;
  const visit = await liveVisitFor(db, c.lead_id, now).catch(() => null);
  if (!visit) return null;
  if (isAcknowledgment(body)) return { handled: true, reason: 'booked_ack' };
  if (c.ai_turns >= (settings.max_ai_turns ?? MAX_AI_TURNS) + 10) return null; // a long back-and-forth after booking: a person
  if ((await sentToday(db)) >= settings.daily_cap) return null;
  if ((await aiRepliesToday(db)) >= (settings.max_ai_replies_per_day ?? 150)) return null;

  const [{ data: msgs }, { data: leadRow }, { data: co }] = await Promise.all([
    db.from('sms_messages').select('direction,body,status').eq('conversation_id', c.id).order('created_at', { ascending: true }).limit(60),
    db.from('leads').select('first_name,last_name,address,city,zip,state,source,answers').eq('id', c.lead_id).maybeSingle(),
    db.from('contractors').select('name,texting_sender_name').eq('id', visit.contractor_id).maybeSingle(),
  ]);
  const lead = (leadRow ?? {}) as { first_name?: string | null; last_name?: string | null; address?: string | null; city?: string | null; zip?: string | null; state?: string | null; source?: string | null; answers?: Record<string, string> | null };
  const name = [lead.first_name, lead.last_name].filter(Boolean).join(' ') || 'A homeowner';
  const who = ((co as { texting_sender_name?: string | null; name?: string } | null)?.texting_sender_name?.trim() || (co as { name?: string } | null)?.name || c.sender_name).slice(0, 60);
  const move = await (deps.moveTimes ?? ((a, s, n) => loadRescheduleTimes(db, a, s, n)))({ assignmentId: visit.assignment_id, scheduledAt: visit.scheduled_at }, c.sender_name, now).catch(() => null);
  const tz = move?.timeZone ?? resolveZones({ state: lead.state ?? null, zip: lead.zip ?? null })?.[0] ?? BUSINESS_TZ;
  // Ids the assistant sees for moving (r1…), mapped back to the real open times.
  const moveTimes = (move?.times ?? []).map((t, i) => ({ id: `r${i + 1}`, time: t }));
  const startMs = Date.parse(visit.scheduled_at);
  const address = visit.location?.trim() || [lead.address, lead.city, lead.zip].filter((x) => x && String(x).trim()).join(', ') || null;
  const history: SmsTurn[] = ((msgs ?? []) as { direction: string; body: string; status: string }[])
    .filter((m) => m.direction === 'in' || ['sent', 'queued', 'sending'].includes(m.status))
    .map((m) => ({ role: m.direction === 'in' ? 'lead' : 'us', text: m.body }));
  const project = lead.source === 'meta' && lead.answers ? metaProject(lead.answers) : null;

  let result: BookedResult;
  try {
    result = await (deps.bookedAgent ?? runBookedAgent)({
      senderName: c.sender_name, firstName: lead.first_name ?? null, project,
      visit: { label: slotLabel(startMs, tz), with: who, address: address && /\d/.test(address) ? address : null, started: now.getTime() >= startMs },
      moveTimes: moveTimes.map((m) => ({ id: m.id, label: m.time.label })),
      history, clock: { now, timeZone: tz }, extraInstructions: settings.bot_extra_instructions ?? null,
    });
  } catch {
    return null;
  }
  const pause = () => new Date(now.getTime() + 4000 + Math.floor(Math.random() * 6000));
  const turns = { ai_turns: c.ai_turns + 1, summary: result.summary, updated_at: now.toISOString() };
  const url = `/app/leads/${c.lead_id}`;

  if (result.address?.trim()) await saveTextedAddress(db, c.lead_id, visit, lead, result.address.trim(), name);

  const picked = result.move_to ? moveTimes.find((m) => m.id === result.move_to)?.time : undefined;
  if (picked && move) {
    const outcome = await bookVisit(db, move, picked, c.lead_id, now, 'Moved by the homeowner over text with the texting assistant.');
    if (outcome.ok) {
      await db.from('appointments').update({ status: 'cancelled', cancelled_at: now.toISOString(), cancel_reason: 'Moved by the homeowner over text' }).eq('id', visit.id);
      await db.from('appointments').update({ rescheduled_from_id: visit.id, ...(visit.location ? { location: visit.location } : {}) }).eq('id', outcome.appointmentId);
      const msgId = await queue(db, c, finalizeOutbound(visitMovedText({ firstName: lead.first_name ?? null, label: picked.label, who })), { ai: true, sendAfter: pause(), reminder: { kind: 'home_appointment', ref: outcome.appointmentId, step: 'booked' } });
      await db.from('sms_reminders').insert({ kind: 'home_appointment', ref_id: outcome.appointmentId, step: 'booked', anchor_at: outcome.startsAt, status: 'queued', message_id: msgId ?? null, detail: 'Moved by text: confirmation sent by the texting assistant.' });
      await db.from('sms_conversations').update(turns).eq('id', c.id);
      const was = slotLabel(startMs, tz);
      await note(db, c.lead_id, `Moved the free estimate visit by text: ${was} → ${picked.label} with ${who}.`, { booked_by_text: true });
      await alertTeam(db, [], { title: `Visit moved: ${name}`.slice(0, 80), body: `${name} moved their visit with ${who} from ${was} to ${picked.label} by text. Let ${who} know.`, url });
      return { handled: true, replied: true, reason: 'visit_moved' };
    }
    if (outcome.reason === 'taken') {
      const fresh = await (deps.moveTimes ?? ((a, s, n) => loadRescheduleTimes(db, a, s, n)))({ assignmentId: visit.assignment_id, scheduledAt: visit.scheduled_at }, c.sender_name, now).catch(() => null);
      const times = fresh ? threeSpread(fresh.times.filter((t) => t.startMs !== picked.startMs), fresh.timeZone) : [];
      if (times.length) {
        await queue(db, c, finalizeOutbound(takenText(times)), { ai: true, sendAfter: pause() });
        await db.from('sms_conversations').update(turns).eq('id', c.id);
        return { handled: true, replied: true, reason: 'move_taken' };
      }
    }
    result = { ...result, message: "Got it! Someone from the team will text you shortly to lock in the new time.", handoff: true, handoff_reason: `They want to move the visit to ${picked.label} and it could not be done automatically.` };
  }

  if (result.message) await queue(db, c, result.message, { ai: true, sendAfter: pause() });
  if (result.handoff) {
    await db.from('sms_conversations').update({ ...turns, status: 'paused' }).eq('id', c.id);
    const why = result.handoff_reason?.trim() || result.summary;
    await note(db, c.lead_id, `${result.urgent ? 'URGENT: ' : ''}Text conversation needs a person (after booking): ${why} Their text: “${body.slice(0, 200)}”`, { needs_attention: true });
    await alertTeam(db, [], {
      title: `${result.urgent ? 'Urgent' : 'Needs you'}: ${name}`.slice(0, 80),
      body: `“${body.replace(/\s+/g, ' ').slice(0, 120)}” ${why.slice(0, 120)}`.trim(),
      url,
    });
    return { handled: true, replied: !!result.message, reason: result.urgent ? 'booked_urgent' : 'booked_handoff' };
  }
  await db.from('sms_conversations').update(turns).eq('id', c.id);
  return { handled: true, replied: !!result.message, reason: result.message ? 'booked_reply' : 'booked_ack' };
}

/** A street address texted in: onto the visit (always) and the lead (when it has none), with a note and a push. */
async function saveTextedAddress(db: Db, leadId: string, visit: LiveVisit, lead: { address?: string | null; zip?: string | null }, address: string, name: string) {
  const clean = address.replace(/\s+/g, ' ').slice(0, 200);
  await db.from('appointments').update({ location: clean }).eq('id', visit.id);
  const zip = clean.match(/\b(\d{5})(?:-\d{4})?\s*$/)?.[1];
  const leadUpdate: Record<string, string> = {};
  if (!lead.address?.trim()) leadUpdate.address = clean;
  if (!lead.zip?.trim() && zip) leadUpdate.zip = zip;
  if (Object.keys(leadUpdate).length) await db.from('leads').update(leadUpdate).eq('id', leadId);
  visit.location = clean;
  await note(db, leadId, `Address texted in for the visit: ${clean}`);
  await alertTeam(db, [], { title: `Address from ${name}`.slice(0, 80), body: clean, url: `/app/leads/${leadId}` });
}

async function closedByFollowUps(db: Db, conversationId: string) {
  const { data } = await db.from('sms_reminders').select('id').eq('kind', 'no_reply').eq('ref_id', conversationId).eq('step', 'final').eq('status', 'queued').limit(1);
  return (data ?? []).length > 0;
}

/** Tell the workflow engine a lead replied by text (message.received). Best effort: a failure never affects texting. */
async function emitReplyEvent(db: Db, c: { id: string; lead_id: string; contractor_id?: string | null }, messageId: string | null, now: Date) {
  if (!messageId) return;
  try {
    await db.rpc('emit_workflow_event', {
      p_type: 'message.received', p_idempotency_key: `message.received|sms:${messageId}`, p_entity_type: 'message', p_entity_id: messageId,
      p_source: 'sms:bridge', p_occurred_at: now.toISOString(), p_contractor_id: c.contractor_id ?? null, p_lead_id: c.lead_id,
      p_actor_type: 'contact', p_actor_id: null,
      p_payload: { messageId, channel: 'sms', leadId: c.lead_id, conversationId: c.id, hasBody: true }, p_metadata: {},
    });
  } catch { /* the event is a courtesy to workflows */ }
}

export type WorkflowTextResult = { ok: true; queued: boolean; conversationId: string } | { ok: false; reason: string };
export const WORKFLOW_TEXT_SKIP_REASONS: Record<string, string> = {
  texting_off: 'Automatic texting is turned off.',
  contractor_texting_off: 'Texting is off for this contractor.',
  bad_phone: 'The lead has no valid US phone number.',
  opted_out: 'This number opted out of texts.',
  person_took_over: 'A person has taken over this text conversation.',
  phone_in_use: 'This number is already in a text conversation with another lead.',
  daily_cap: 'The daily text limit was reached.',
  empty: 'The message was empty.',
  already_texting: 'This lead is already in a text conversation (for example the automatic first text), and the step is set to skip in that case.',
  no_lead: 'The lead could not be found.',
};

/**
 * A workflow "send text" step: queues one text for the Mac bridge, through the same rules as the texting assistant
 * (switches, opt-outs, texting hours, daily cap, one conversation per number). Idempotent per step run.
 * `assistant` = let the texting assistant answer replies; otherwise the workflow handles replies itself.
 */
export async function queueWorkflowText(db: Db, input: { leadId: string; body: string; contractorId: string | null; stepRunId: string; assistant: boolean; onlyIfNotTexted?: boolean; now?: Date; label?: string }): Promise<WorkflowTextResult> {
  const now = input.now ?? new Date();
  try {
    const { data: already } = await db.from('sms_messages').select('id,conversation_id').eq('workflow_step_run_id', input.stepRunId).maybeSingle();
    if (already) return { ok: true, queued: false, conversationId: (already as { conversation_id: string }).conversation_id };
    const settings = await loadSettings(db);
    if (!isLive(settings)) return { ok: false, reason: 'texting_off' };
    const { data: lead } = await db.from('leads').select('id,phone,state,zip').eq('id', input.leadId).maybeSingle();
    if (!lead) return { ok: false, reason: 'no_lead' };
    const phone = normalizeUsPhone(lead.phone as string | null);
    if (!phone) return { ok: false, reason: 'bad_phone' };
    const { data: optOut } = await db.from('sms_opt_outs').select('phone_e164').eq('phone_e164', phone).maybeSingle();
    if (optOut) return { ok: false, reason: 'opted_out' };
    const houseName = settings.house_sender_name?.trim().slice(0, 40) || SENDER_HOUSE;
    let sender = houseName;
    if (input.contractorId) {
      const co = await loadContractorTexting(db, input.contractorId);
      if (!settings.contractor_funnels_enabled || !co.enabled) return { ok: false, reason: 'contractor_texting_off' };
      const { data: row } = await db.from('contractors').select('name').eq('id', input.contractorId).maybeSingle();
      sender = (co.senderName?.trim() || (row as { name?: string } | null)?.name || houseName).slice(0, 80);
    }
    const body = finalizeOutbound(input.body);
    if (!body) return { ok: false, reason: 'empty' };

    const { data: existing } = await db.from('sms_conversations').select('id,lead_id,status,workflow_owned').eq('lead_id', input.leadId).maybeSingle();
    let convo = existing as { id: string; lead_id: string; status: string; workflow_owned?: boolean } | null;
    if (convo) {
      if (convo.status === 'opted_out') return { ok: false, reason: 'opted_out' };
      if (input.onlyIfNotTexted) return { ok: false, reason: 'already_texting' };
      if (convo.status !== 'active') return { ok: false, reason: 'person_took_over' };
      if (input.assistant && convo.workflow_owned) await db.from('sms_conversations').update({ workflow_owned: false }).eq('id', convo.id);
    } else {
      if (await phoneInUse(db, phone, now)) return { ok: false, reason: 'phone_in_use' };
      const { data: created, error } = await db.from('sms_conversations').insert({
        lead_id: input.leadId, contractor_id: input.contractorId, sender_name: sender, phone_e164: phone, workflow_owned: !input.assistant,
      }).select('id,lead_id,status').single();
      if (error || !created) return { ok: false, reason: 'phone_in_use' };
      convo = created as { id: string; lead_id: string; status: string };
    }
    if ((await sentToday(db)) >= settings.daily_cap) return { ok: false, reason: 'daily_cap' };
    const zones = resolveZones({ state: lead.state as string | null, zip: lead.zip as string | null }) ?? DEFAULT_ZONES;
    const when = nextEligible(now, zones, { startHour: settings.window_start_hour, endHour: settings.window_end_hour }) ?? now;
    await queue(db, convo, body, { ai: false, sendAfter: when, workflowStepRunId: input.stepRunId });
    await note(db, input.leadId, `${input.label ?? 'Workflow text'} queued${when > now ? ` for ${when.toISOString()} (outside texting hours)` : ''}.`, { workflow: true });
    return { ok: true, queued: true, conversationId: convo.id };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/**
 * Books the time the lead picked and sends the confirmation (the assistant's own line is not sent). The confirmation is
 * filed as the appointment's "booked" reminder text, so the reminder runner doesn't send a second one and YES / R replies
 * work right away; the conversation then belongs to a person, which also keeps the booking system's own confirmation
 * text from going out twice. A time taken in the meantime gets three fresh ones; any other failure goes to a person.
 */
async function bookPicked(
  db: Db,
  c: { id: string; lead_id: string; sender_name: string; ai_turns: number; contractor_id?: string | null },
  picked: OpenTime,
  options: BookingOptions,
  result: AgentResult,
  deps: InboundDeps,
  now: Date,
): Promise<InboundResult> {
  const pause = () => new Date(now.getTime() + 3000 + Math.floor(Math.random() * 4000));
  const { data: lead } = await db.from('leads').select('id,first_name,last_name,phone,email').eq('id', c.lead_id).maybeSingle();
  const l = (lead ?? { id: c.lead_id, first_name: null, last_name: null, phone: null, email: null }) as { id: string; first_name: string | null; last_name: string | null; phone: string | null; email: string | null };
  const visit = picked.kind === 'visit' ? options.visit : null;
  const call = picked.kind === 'call' ? options.call : null;
  const outcome = visit ? await bookVisit(db, visit, picked, c.lead_id, now) : call ? await bookCall(db, call, picked, l) : { ok: false as const, reason: 'error' as const };
  const base = { ai_turns: c.ai_turns + 1, qualification: result.qualification, summary: result.summary, updated_at: now.toISOString() };

  if (!outcome.ok && outcome.reason === 'taken') {
    const fresh = await (deps.booking ?? ((x, n) => loadBookingOptions(db, x, n)))(c, now).catch(() => NO_OPTIONS);
    const pool = picked.kind === 'visit' ? fresh.visit : fresh.call;
    const times = pool ? threeSpread(pool.times.filter((t) => t.startMs !== picked.startMs), pool.timeZone) : [];
    await queue(db, c, finalizeOutbound(takenText(times)), { ai: true, sendAfter: pause() });
    await db.from('sms_conversations').update({ ...base, status: times.length ? 'active' : 'handoff', mode: picked.kind === 'call' ? 'call' : 'text' }).eq('id', c.id);
    if (!times.length) {
      await note(db, c.lead_id, `Text conversation needs a person: the time they picked (${picked.label}) was taken and no other open times were found.`, { needs_attention: true });
      await markAwaitingBooking(db, c.id, now);
    }
    return { handled: true, replied: true, reason: 'slot_taken' };
  }
  if (!outcome.ok) {
    await queue(db, c, "Got it! Someone from the team will text you shortly to lock that in.", { ai: true, sendAfter: pause() });
    await db.from('sms_conversations').update({ ...base, status: 'handoff' }).eq('id', c.id);
    await note(db, c.lead_id, `Text conversation needs a person: they picked ${picked.label} but it could not be booked automatically. Please book it by hand.`, { needs_attention: true });
    await markAwaitingBooking(db, c.id, now);
    return { handled: true, replied: true, reason: 'booking_failed' };
  }

  await confirmBooked(db, c, picked, (visit ?? call)!, l, outcome, { ...base, status: 'handoff', mode: visit ? 'text' : 'call' }, deps.notify, now);
  return { handled: true, replied: true, reason: visit ? 'booked_visit' : 'booked_call' };
}

/**
 * After a booking made by text or from the visit booking link: the confirmation text with the exact time (filed as the
 * appointment's "booked" reminder, so the reminder runner doesn't send a second one and YES / R replies work), the
 * conversation handed to a person, a timeline note, and a push + email to the owner (with the project brief, if any).
 */
export async function confirmBooked(
  db: Db,
  c: { id: string; lead_id: string },
  picked: OpenTime,
  opt: VisitOption | CallOption,
  l: { first_name: string | null },
  outcome: { appointmentId: string; startsAt: string },
  convoUpdate: Record<string, unknown>,
  notify: InboundDeps['notify'],
  now: Date,
  extra: { via?: 'text' | 'link'; brief?: string | null } = {},
) {
  const pause = new Date(now.getTime() + 3000 + Math.floor(Math.random() * 4000));
  const visit = opt.kind === 'visit' ? opt : null;
  const call = opt.kind === 'call' ? opt : null;
  const body = finalizeOutbound(visit
    ? visitBookedText({ firstName: l.first_name, label: picked.label, who: visit.who })
    : callBookedText({ firstName: l.first_name, label: picked.label, who: call!.who, minutes: call!.minutes, fromPhone: call!.fromPhone, callerFirstName: call!.callerFirstName }));
  const msgId = await queue(db, c, body, { ai: extra.via !== 'link', sendAfter: pause, reminder: { kind: 'home_appointment', ref: outcome.appointmentId, step: 'booked' } });
  await db.from('sms_reminders').insert({ kind: 'home_appointment', ref_id: outcome.appointmentId, step: 'booked', anchor_at: outcome.startsAt, status: 'queued', message_id: msgId ?? null, detail: extra.via === 'link' ? 'Confirmation sent after booking from the text link.' : 'Confirmation sent by the texting assistant.' });
  await db.from('sms_conversations').update(convoUpdate).eq('id', c.id);
  await noteBooked(db, c.lead_id, picked.kind, picked.label, visit ? visit.who : call!.who, extra.via);
  const how = visit ? 'free estimate visit' : `${call!.minutes}-minute call`;
  const brief = extra.brief?.trim() ? ` Project: ${extra.brief.trim().slice(0, 300)}` : '';
  await (notify ?? notifyAdmins)({
    title: visit ? 'A lead booked a visit' : 'A lead booked a call',
    body: `Booked ${extra.via === 'link' ? 'from the text link' : 'by text'}: ${how} ${picked.label}.${brief}`,
    url: `/app/leads/${c.lead_id}`,
    linkLabel: 'Open the lead',
  }).catch(() => undefined);
}

/**
 * They said yes to the voice memo: the voice note, then a short line, then the visit booking link on its own (iMessage
 * shows a link alone as a preview card). The bridge sends them in this order a few seconds apart; a voice note that
 * fails to send never holds up the link. Without a link secret only the voice note goes out.
 */
async function sendVoiceNoteAndLink(db: Db, c: { id: string; lead_id: string; sender_name: string }, voice: VoiceSource, lead: { firstName: string | null; project: string | null }, now: Date): Promise<boolean> {
  const at = (ms: number) => new Date(now.getTime() + ms);
  await queue(db, c, '', { ai: false, sendAfter: at(4000 + Math.floor(Math.random() * 4000)), attachment: { path: voice.path, mime: voice.mime } });
  const grant = signVisitGrant(c.id, now.getTime());
  if (grant) {
    await queue(db, c, voiceLinkLine({ template: voice.linkTemplate, firstName: lead.firstName, senderName: c.sender_name, project: lead.project }), { ai: false, sendAfter: at(9000) });
    await queue(db, c, visitUrl(grant), { ai: false, sendAfter: at(10_000) });
  }
  await db.from('sms_conversations').update({ voice_note_state: 'sent', updated_at: now.toISOString() }).eq('id', c.id);
  await note(db, c.lead_id, grant ? 'Lead said yes to the voice memo: sent the voice note and the link to book the free in-home estimate.' : 'Lead said yes to the voice memo: sent the voice note (no booking link: neither BOOKING_TICKET_SECRET nor the service role key is set).');
  return true;
}

async function replyWithAgent(db: Db, c: { id: string; lead_id: string; sender_name: string; ai_turns: number; mode?: string | null; call_time_preference?: string | null; voice_note_state?: string | null; voice_note_contractor_id?: string | null }, deps: InboundDeps, now: Date): Promise<InboundResult> {
  const settings = await loadSettings(db);
  const handoff = async (reason: string) => {
    await db.from('sms_conversations').update({ status: 'handoff', updated_at: now.toISOString() }).eq('id', c.id);
    await note(db, c.lead_id, `Text conversation needs a person: ${reason}`, { needs_attention: true });
    return { handled: true, reason } as InboundResult;
  };
  if (!isLive(settings)) return handoff('automatic texting is turned off');
  if (c.ai_turns >= (settings.max_ai_turns ?? MAX_AI_TURNS)) return handoff('the assistant reached its message limit');
  if ((await sentToday(db)) >= settings.daily_cap) return handoff('the daily text limit was reached');
  if ((await aiRepliesToday(db)) >= (settings.max_ai_replies_per_day ?? 150)) return handoff('the daily assistant reply limit was reached');

  const [{ data: msgs }, { data: lead }, { data: session }] = await Promise.all([
    db.from('sms_messages').select('direction,body,status,created_at,attachment_path').eq('conversation_id', c.id).order('created_at', { ascending: true }).limit(60),
    db.from('leads').select('first_name,source,answers,state,zip').eq('id', c.lead_id).maybeSingle(),
    db.from('funnel_sessions').select('answers,config_snapshot,qualified').eq('lead_id', c.lead_id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const snap = (session?.config_snapshot ?? {}) as Snapshot;
  const metaAnswers = !session && lead?.source === 'meta' ? ((lead.answers ?? {}) as Record<string, string>) : null;
  const project = metaAnswers ? metaProject(metaAnswers) : projectLabel(snap.industry);
  const firstName = (lead?.first_name as string | null) ?? null;
  // Asked "can I send you a quick voice memo?" and they plainly said yes: no AI needed.
  // The voice note offered (HomeQuote's or that contractor's), as it is now: switched off or deleted since = no voice note.
  const voice = c.voice_note_state === 'offered' ? await voiceSourceFor(db, settings, c.voice_note_contractor_id ?? null).catch(() => null) : null;
  const voiceOffer = !!voice;
  if (c.voice_note_state === 'offered' && !voice) await db.from('sms_conversations').update({ voice_note_state: 'declined' }).eq('id', c.id);
  const lastIn = [...((msgs ?? []) as { direction: string; body: string }[])].reverse().find((m) => m.direction === 'in')?.body ?? '';
  if (voice && isClearYes(lastIn) && (await sendVoiceNoteAndLink(db, c, voice, { firstName, project }, now))) return { handled: true, replied: true, reason: 'voice_note' };
  const aiOn = deps.aiConfigured ?? !!process.env.ANTHROPIC_API_KEY?.trim();
  if (!aiOn && !deps.agent) return handoff('the AI assistant is not configured');
  const history: SmsTurn[] = ((msgs ?? []) as { direction: string; body: string; status: string; attachment_path?: string | null }[])
    .filter((m) => m.direction === 'in' || m.status === 'sent' || m.status === 'queued' || m.status === 'sending')
    .map((m) => ({ role: m.direction === 'in' ? 'lead' : 'us', text: m.attachment_path && !m.body.trim() ? VOICE_NOTE_HISTORY : m.body }));
  // Instructions for the whole assistant, plus any specific to the contractor this conversation is for.
  const { data: convoRow } = await db.from('sms_conversations').select('contractor_id').eq('id', c.id).maybeSingle();
  const coExtra = (convoRow as { contractor_id?: string | null } | null)?.contractor_id
    ? (await loadContractorTexting(db, (convoRow as { contractor_id: string }).contractor_id)).extraInstructions
    : null;
  const extraInstructions = [settings.bot_extra_instructions?.trim(), coExtra?.trim() ? `For ${c.sender_name} specifically: ${coExtra.trim()}` : null].filter(Boolean).join('\n\n') || null;
  // Real open times, so the assistant can offer a few and book one (never fails the reply).
  const target = { ...c, contractor_id: (convoRow as { contractor_id?: string | null } | null)?.contractor_id ?? null };
  const options = await (deps.booking ?? ((x, n) => loadBookingOptions(db, x, n)))(target, now).catch(() => NO_OPTIONS);
  let result: AgentResult;
  try {
    result = await (deps.agent ?? runSmsAgent)({
      senderName: c.sender_name, texter: await texterName(db), firstName, project,
      extraInstructions, openTimes: forAgent(options), voiceOffer,
      // One zone for the whole conversation: the one the offered times are written in, else the homeowner's.
      clock: { now, timeZone: options.visit?.timeZone ?? options.call?.timeZone ?? resolveZones({ state: lead?.state as string | null, zip: lead?.zip as string | null })?.[0] ?? BUSINESS_TZ },
      known: metaAnswers ?? readAnswers((session?.answers ?? {}) as Record<string, unknown>, snap), formQualified: (session?.qualified as boolean | null) ?? null, history,
    });
  } catch {
    return handoff('the assistant could not reply');
  }
  // The voice memo question: a yes (in any words) sends it; still asking keeps the question open; anything else moves on.
  if (voiceOffer && !result.close && !result.handoff) {
    if (result.voice_note === 'yes' && voice && (await sendVoiceNoteAndLink(db, c, voice, { firstName, project }, now))) {
      await db.from('sms_conversations').update({ ai_turns: c.ai_turns + 1, qualification: result.qualification, summary: result.summary, updated_at: now.toISOString() }).eq('id', c.id);
      return { handled: true, replied: true, reason: 'voice_note' };
    }
  }
  if (voiceOffer && result.voice_note !== 'pending') await db.from('sms_conversations').update({ voice_note_state: 'declined' }).eq('id', c.id);
  // They accepted one of the offered times: book it and confirm with the exact time.
  const picked = result.book_slot && !result.close ? [...(options.visit?.times ?? []), ...(options.call?.times ?? [])].find((t) => t.id === result.book_slot) : undefined;
  if (picked) return bookPicked(db, target, picked, options, result, deps, now);
  // They picked a day for the visit: that is the goal, so the conversation goes to a person to confirm the time.
  const visitRequest = result.appointment_time && !result.close ? result.appointment_time : null;
  if (visitRequest) result = { ...result, handoff: true };
  const message = finalizeOutbound(result.message);
  // Small natural pause so a reply never lands the instant the lead's text does.
  await queue(db, c, message, { ai: true, sendAfter: new Date(now.getTime() + 4000 + Math.floor(Math.random() * 8000)) });
  const done = result.handoff || result.close;
  await db.from('sms_conversations').update({
    ai_turns: c.ai_turns + 1, mode: result.mode ?? undefined, qualification: result.qualification, call_time_preference: result.call_time ?? undefined,
    summary: result.summary, status: result.close ? 'closed' : result.handoff ? 'handoff' : 'active', updated_at: now.toISOString(),
  }).eq('id', c.id);
  // The lead asked for a visit time: tell the owner so they can confirm it (this replaces the generic call alert).
  if (visitRequest) {
    await (deps.notify ?? notifyAdmins)({
      title: 'A lead wants a visit',
      body: `A lead asked for a free estimate visit: ${visitRequest.slice(0, 80)}. Tap to confirm the time.`,
      url: `/app/leads/${c.lead_id}`,
      linkLabel: 'Confirm the visit',
    }).catch(() => undefined);
  }
  // The lead wants a call: tell the owner right away (push in the HomeQuote app + email), and again if they then give a
  // time, so they know who to call and when. The bot's own behaviour is unchanged.
  if (result.mode === 'call' && !result.close && !visitRequest) {
    const first = c.mode !== 'call';
    const learnedTime = !!result.call_time && !c.call_time_preference;
    if (first || learnedTime) {
      const when = result.call_time ? ` Best time: ${result.call_time.slice(0, 80)}.` : '';
      await (deps.notify ?? notifyAdmins)({
        title: first ? 'A lead wants a call' : 'Lead gave a call time',
        body: `A lead asked for a call.${when} Tap to see their details.`,
        url: `/app/leads/${c.lead_id}`,
        linkLabel: 'Open the lead',
      }).catch(() => undefined);
    }
  }
  // Handed off to get a time booked (not because they're upset or off-topic): re-offer times later if nobody books it.
  if (result.handoff && !result.close && result.qualification !== 'unqualified' && (visitRequest || result.mode === 'call')) await markAwaitingBooking(db, c.id, now);
  if (done) {
    const label = result.close ? 'closed' : visitRequest ? 'wants a visit' : result.mode === 'call' ? 'wants a call' : 'ready for a person';
    await note(db, c.lead_id, `Text conversation ${label} (${result.qualification}). ${result.summary}${visitRequest ? ` Requested visit time: ${visitRequest} (not confirmed yet).` : ''}${result.call_time ? ` Best time: ${result.call_time}.` : ''}${result.handoff_reason ? ` Reason: ${result.handoff_reason}` : ''}`, { needs_attention: !result.close });
  }
  return { handled: true, replied: true };
}

export interface ClaimedMessage {
  id: string; phone_e164: string; body: string;
  /** The voice note: a short-lived private download link, and its type. */
  attachment_url?: string; attachment_mime?: string;
}
interface ClaimedRow { id: string; phone_e164: string; body: string; attachment_path?: string | null; attachment_mime?: string | null; send_after?: string | null }
/** Download links for the bridge last 15 minutes: long enough for a slow Mac, short enough to be useless if leaked. */
const ATTACHMENT_LINK_SECONDS = 900;
export async function claimOutbound(db: Db, limit = 5, opts: { attachments?: boolean } = { attachments: true }): Promise<ClaimedMessage[]> {
  const settings = await loadSettings(db);
  await db.from('sms_settings').update({ bridge_last_seen_at: new Date().toISOString() }).eq('id', true);
  if (settings.stopped_at) return [];
  const { data, error } = await db.rpc('claim_sms_outbound', { p_limit: limit });
  if (error) throw new Error('claim failed');
  // Oldest first, so a voice note goes out before the line and link queued after it.
  const rows = ((data ?? []) as ClaimedRow[]).sort((a, b) => Date.parse(a.send_after ?? '') - Date.parse(b.send_after ?? '') || 0);
  const out: ClaimedMessage[] = [];
  for (const r of rows) {
    const base = { id: r.id, phone_e164: r.phone_e164, body: r.body };
    if (!r.attachment_path) { out.push(base); continue; }
    if (!opts.attachments) {
      await ackOutbound(db, r.id, false, 'The Mac bridge is out of date and cannot send voice notes. Update it (scripts/mac-sms-bridge).');
      continue;
    }
    const { data: link } = await db.storage.from(VOICE_NOTE_BUCKET).createSignedUrl(r.attachment_path, ATTACHMENT_LINK_SECONDS).catch(() => ({ data: null }));
    if (!link?.signedUrl) {
      // Never send an empty text in its place: the voice note fails, the messages around it still go out.
      await ackOutbound(db, r.id, false, 'The voice note file could not be read from storage');
      continue;
    }
    out.push({ ...base, attachment_url: link.signedUrl, attachment_mime: r.attachment_mime ?? 'audio/mp4' });
  }
  return out;
}

export async function ackOutbound(db: Db, id: string, ok: boolean, error?: string) {
  const now = new Date().toISOString();
  await db.from('sms_messages').update(ok ? { status: 'sent', sent_at: now, error: null } : { status: 'failed', error: (error ?? 'Send failed').slice(0, 300) }).eq('id', id).eq('status', 'sending');
}
