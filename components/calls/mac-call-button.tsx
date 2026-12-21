'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteTrack } from 'livekit-client';
import { Laptop, Loader2, PhoneOff } from 'lucide-react';
import type { MacCallStatus } from '@/lib/calls/mac-line';

/**
 * "Call via Mac" (§7): asks the owner's Mac to place a FaceTime Audio call, then carries the
 * call's audio to and from this browser through a LiveKit room. For callers on Windows.
 */
interface Pass { serverUrl: string; token: string; room: string }
interface Call { id: string; status: MacCallStatus; error: string | null }

const LABEL: Record<MacCallStatus, string> = {
  queued: 'Waiting for the Mac…',
  dialing: 'Ringing on FaceTime…',
  live: 'Connected',
  ending: 'Hanging up…',
  ended: 'Call ended',
  failed: 'Call failed',
  cancelled: 'Cancelled',
};
const DONE: MacCallStatus[] = ['ended', 'failed', 'cancelled'];

export function MacCallButton({ prospectId, phone, className }: { prospectId?: string | null; phone?: string | null; className?: string }) {
  const [call, setCall] = useState<Call | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [lineJoined, setLineJoined] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLDivElement | null>(null);

  const leaveRoom = useCallback(() => {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setLineJoined(false);
    if (audioRef.current) audioRef.current.replaceChildren();
  }, []);

  useEffect(() => leaveRoom, [leaveRoom]);

  // Follow the call's status while it is open.
  useEffect(() => {
    if (!call || DONE.includes(call.status)) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/calls/mac/${call.id}`, { cache: 'no-store' }).catch(() => null);
      const body = res?.ok ? ((await res.json()) as { call: Call }) : null;
      if (body?.call) setCall(body.call);
    }, 2000);
    return () => clearInterval(t);
  }, [call]);

  useEffect(() => {
    if (call && DONE.includes(call.status)) leaveRoom();
  }, [call, leaveRoom]);

  // Leaving the page hangs up, so the Mac never stays on a call nobody is listening to.
  useEffect(() => {
    if (!call || DONE.includes(call.status)) return;
    const bye = () => { void fetch(`/api/calls/mac/${call.id}`, { method: 'DELETE', keepalive: true }); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [call]);

  async function start() {
    setError(null);
    setStarting(true);
    try {
      const res = await fetch('/api/calls/mac', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prospectId: prospectId ?? null, phone: phone ?? null }),
      });
      const body = (await res.json().catch(() => ({}))) as { call?: Call; pass?: Pass | null; error?: string };
      if (!res.ok || !body.call || !body.pass) {
        setError(body.error ?? 'Could not start the call.');
        return;
      }
      setCall(body.call);
      const room = new Room({ adaptiveStream: false, dynacast: false });
      roomRef.current = room;
      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach();
        audioRef.current?.appendChild(el);
      });
      room.on(RoomEvent.ParticipantConnected, () => setLineJoined(true));
      room.on(RoomEvent.ParticipantDisconnected, () => setLineJoined(room.remoteParticipants.size > 0));
      await room.connect(body.pass.serverUrl, body.pass.token);
      setLineJoined(room.remoteParticipants.size > 0);
      await room.localParticipant.setMicrophoneEnabled(true, { echoCancellation: true, noiseSuppression: true, autoGainControl: true });
    } catch {
      setError('Could not connect your microphone. Allow mic access and try again.');
    } finally {
      setStarting(false);
    }
  }

  async function hangUp() {
    if (!call) return;
    const res = await fetch(`/api/calls/mac/${call.id}`, { method: 'DELETE' }).catch(() => null);
    const body = res?.ok ? ((await res.json()) as { call: Call | null }) : null;
    if (body?.call) setCall(body.call);
    leaveRoom();
  }

  const open = call && !DONE.includes(call.status);
  return (
    <div className={className}>
      <div ref={audioRef} hidden />
      {open ? (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" aria-live="polite">
            {call.status !== 'live' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {LABEL[call.status]}
            {call.status !== 'queued' && !lineJoined && ' (audio connecting)'}
          </span>
          <button type="button" onClick={hangUp} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700">
            <PhoneOff className="h-4 w-4" aria-hidden /> Hang up
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          disabled={starting}
          className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-60"
          title="Calls go out as FaceTime Audio from the office Mac. You talk here, in the browser."
        >
          {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Laptop className="h-4 w-4" aria-hidden />}
          Call via Mac
        </button>
      )}
      {(error || (call && DONE.includes(call.status) && call.status !== 'cancelled')) && (
        <p className="mt-1 text-xs text-muted-foreground">{error ?? call?.error ?? LABEL[call!.status]}</p>
      )}
    </div>
  );
}
