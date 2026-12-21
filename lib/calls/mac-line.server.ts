import 'server-only';
import { AccessToken } from 'livekit-server-sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { livekitConfig } from '@/lib/video/livekit.server';
import { ACTIVE_STATUSES, ENDING_TIMEOUT_MS, MAX_CALL_MS, QUEUE_TIMEOUT_MS, canMove, macCallRoom, type MacCallStatus } from './mac-line';

export * from './mac-line';

/**
 * "Call via Mac" (§7, migration 0080): a caller on Windows asks the owner's Mac to place a
 * FaceTime Audio call. The Mac bridge claims the request, dials, and joins the call's LiveKit
 * room as the "phone line"; the caller talks in the same room from their browser. One call at
 * a time (unique index on active rows).
 */
export interface MacCall {
  id: string;
  to_number: string;
  prospect_id: string | null;
  requested_by: string | null;
  status: MacCallStatus;
  error: string | null;
  created_at: string;
  claimed_at: string | null;
  answered_at: string | null;
  ending_at: string | null;
  ended_at: string | null;
}

export interface MacCallPass {
  serverUrl: string;
  token: string;
  room: string;
}

/** Audio-only pass into one call's room. `line` is the Mac; anyone else is the caller. */
export async function macCallPass(id: string, who: { identity: string; name: string; line?: boolean }): Promise<MacCallPass | null> {
  const cfg = livekitConfig();
  if (!cfg) return null;
  const room = macCallRoom(id);
  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: who.identity,
    name: who.name,
    // The line page stays in the room for the whole call; LiveKit refreshes the token once joined.
    ttl: who.line ? '2h' : '10m',
    attributes: { role: who.line ? 'line' : 'caller' },
  });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  return { serverUrl: cfg.url, token: await at.toJwt(), room };
}

const COLUMNS = 'id,to_number,prospect_id,requested_by,status,error,created_at,claimed_at,answered_at,ending_at,ended_at';

/** Closes calls the Mac never picked up, or that ran past the limit, so the line frees itself. */
export async function expireStale(admin: SupabaseClient, now = Date.now()): Promise<void> {
  const ended = new Date(now).toISOString();
  await admin.from('mac_calls')
    .update({ status: 'failed', error: 'The Mac did not pick up the call. Is it awake and running the bridge?', ended_at: ended })
    .eq('status', 'queued').lt('created_at', new Date(now - QUEUE_TIMEOUT_MS).toISOString());
  await admin.from('mac_calls')
    .update({ status: 'ended', error: 'Call reached the time limit.', ended_at: ended })
    .in('status', ['dialing', 'live', 'ending']).lt('created_at', new Date(now - MAX_CALL_MS).toISOString());
  // The caller hung up but the Mac never confirmed (asleep / bridge off): free the line anyway.
  await admin.from('mac_calls')
    .update({ status: 'ended', ended_at: ended })
    .eq('status', 'ending').lt('ending_at', new Date(now - ENDING_TIMEOUT_MS).toISOString());
}

export async function activeCall(admin: SupabaseClient): Promise<MacCall | null> {
  await expireStale(admin);
  const { data } = await admin.from('mac_calls').select(COLUMNS).in('status', ACTIVE_STATUSES).maybeSingle();
  return (data as MacCall | null) ?? null;
}

export async function getCall(admin: SupabaseClient, id: string): Promise<MacCall | null> {
  const { data } = await admin.from('mac_calls').select(COLUMNS).eq('id', id).maybeSingle();
  return (data as MacCall | null) ?? null;
}

export type QueueResult = { ok: true; call: MacCall } | { ok: false; busy: MacCall | null };

export async function queueCall(admin: SupabaseClient, input: { to: string; prospectId: string | null; requestedBy: string }): Promise<QueueResult> {
  await expireStale(admin);
  const { data, error } = await admin.from('mac_calls')
    .insert({ to_number: input.to, prospect_id: input.prospectId, requested_by: input.requestedBy })
    .select(COLUMNS).single();
  if (error) {
    // 23505: the one-active-call index — someone else is on the line.
    if (error.code === '23505') return { ok: false, busy: await activeCall(admin) };
    throw error;
  }
  return { ok: true, call: data as MacCall };
}

/** The bridge takes the oldest queued call (there is at most one) and marks it dialing. */
export async function claimCall(admin: SupabaseClient): Promise<MacCall | null> {
  await expireStale(admin);
  const { data: queued } = await admin.from('mac_calls').select('id').eq('status', 'queued').maybeSingle();
  if (!queued) return null;
  const { data } = await admin.from('mac_calls')
    .update({ status: 'dialing', claimed_at: new Date().toISOString() })
    .eq('id', queued.id).eq('status', 'queued').select(COLUMNS).maybeSingle();
  return (data as MacCall | null) ?? null;
}

/** Calls the caller hung up on (status ending) that the Mac still has to end in FaceTime. */
export async function callsToHangUp(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin.from('mac_calls').select('id').eq('status', 'ending');
  return (data ?? []).map((r: { id: string }) => r.id);
}

/** Moves a call forward. Returns the updated call, or null when the move is not allowed. */
export async function moveCall(admin: SupabaseClient, id: string, to: MacCallStatus, error?: string | null): Promise<MacCall | null> {
  const call = await getCall(admin, id);
  if (!call || !canMove(call.status, to)) return null;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: to };
  if (to === 'live') patch.answered_at = now;
  if (to === 'ending') patch.ending_at = now;
  if (to === 'ended' || to === 'failed' || to === 'cancelled') patch.ended_at = now;
  if (error) patch.error = error.slice(0, 300);
  const { data } = await admin.from('mac_calls').update(patch).eq('id', id).eq('status', call.status).select(COLUMNS).maybeSingle();
  return (data as MacCall | null) ?? null;
}

/** What a caller does to hang up: a queued call is just cancelled; a placed one asks the Mac to end it. */
export async function hangUp(admin: SupabaseClient, id: string): Promise<MacCall | null> {
  const call = await getCall(admin, id);
  if (!call) return null;
  if (call.status === 'queued') return moveCall(admin, id, 'cancelled');
  if (call.status === 'dialing' || call.status === 'live') return moveCall(admin, id, 'ending');
  return call;
}
