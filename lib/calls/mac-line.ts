/** Pure rules for "Call via Mac" (see mac-line.server.ts). Safe to import in the browser and tests. */
export type MacCallStatus = 'queued' | 'dialing' | 'live' | 'ending' | 'ended' | 'failed' | 'cancelled';
export const ACTIVE_STATUSES: MacCallStatus[] = ['queued', 'dialing', 'live', 'ending'];

/** A queued call the Mac has not picked up in this long is given up (the Mac is off or asleep). */
export const QUEUE_TIMEOUT_MS = 45_000;
/** A call cannot stay open longer than this (a forgotten tab or a stuck Mac). */
export const MAX_CALL_MS = 60 * 60_000;
/** After the caller hangs up, the Mac has this long to confirm before the line frees itself. */
export const ENDING_TIMEOUT_MS = 30_000;

/** +1XXXXXXXXXX for a US/Canada number, +<digits> otherwise; null when unusable. */
export function e164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  if (d.length === 10) return `+1${d}`;
  if (d.length >= 11 && d.length <= 15) return `+${d}`;
  return null;
}

/**
 * Who may place calls through the Mac. Liam only for now (Liam, 2026-12-22): his profile id.
 * Widen this list (or swap it for a role check) when the team starts using it.
 */
export const MAC_CALL_USER_IDS: readonly string[] = ['c409c303-0cac-4ffd-8891-38e6bcc2fc5e'];

export function canUseMacCalling(me: { id: string; is_active?: boolean } | null | undefined): boolean {
  return !!me && me.is_active !== false && MAC_CALL_USER_IDS.includes(me.id);
}

export function macCallRoom(id: string): string {
  return `maccall-${id}`;
}

const NEXT: Record<MacCallStatus, MacCallStatus[]> = {
  queued: ['dialing', 'cancelled', 'failed'],
  dialing: ['live', 'ending', 'ended', 'failed'],
  live: ['ending', 'ended', 'failed'],
  ending: ['ended', 'failed'],
  ended: [], failed: [], cancelled: [],
};

export function canMove(from: MacCallStatus, to: MacCallStatus): boolean {
  return NEXT[from].includes(to);
}

