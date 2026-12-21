'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteTrack } from 'livekit-client';
import { Laptop, Loader2, Mic, MicOff, PhoneOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { MacCallStatus } from '@/lib/calls/mac-line';

/**
 * "Call via Mac" (§7): asks the office Mac to place a FaceTime Audio call, then carries the
 * call's audio to and from this browser through a LiveKit room. For callers on Windows.
 * While a call is open it shows a floating call panel (status, timer, mute, hang up).
 */
interface Pass { serverUrl: string; token: string; room: string }
interface Call { id: string; status: MacCallStatus; error: string | null; answered_at?: string | null; claimed_at?: string | null }

const DONE: MacCallStatus[] = ['ended', 'failed', 'cancelled'];

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function MacCallButton({
  prospectId, phone, label, phoneLabel, className,
}: { prospectId?: string | null; phone?: string | null; label?: string; phoneLabel?: string; className?: string }) {
  const [call, setCall] = useState<Call | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [lineJoined, setLineJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [level, setLevel] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLDivElement | null>(null);

  const leaveRoom = useCallback(() => {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setLineJoined(false);
    setLevel(0);
    if (audioRef.current) audioRef.current.replaceChildren();
  }, []);

  useEffect(() => leaveRoom, [leaveRoom]);

  const open = Boolean(call && !DONE.includes(call.status));

  // Follow the call's status every second while it is open, and tick the timer.
  useEffect(() => {
    if (!call || !open) return;
    const t = setInterval(async () => {
      setNow(Date.now());
      const res = await fetch(`/api/calls/mac/${call.id}`, { cache: 'no-store' }).catch(() => null);
      const body = res?.ok ? ((await res.json()) as { call: Call }) : null;
      if (body?.call && body.call.status !== call.status) setCall(body.call);
    }, 1000);
    return () => clearInterval(t);
  }, [call, open]);

  useEffect(() => {
    if (call && DONE.includes(call.status)) leaveRoom();
  }, [call, leaveRoom]);

  // Leaving the page hangs up, so the Mac never stays on a call nobody is listening to.
  useEffect(() => {
    if (!call || !open) return;
    const bye = () => { void fetch(`/api/calls/mac/${call.id}`, { method: 'DELETE', keepalive: true }); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [call, open]);

  async function start() {
    setError(null);
    setStarting(true);
    setMuted(false);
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
      setStartedAt(Date.now());
      setNow(Date.now());
      const room = new Room({ adaptiveStream: false, dynacast: false });
      roomRef.current = room;
      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        audioRef.current?.appendChild(track.attach());
      });
      room.on(RoomEvent.ParticipantConnected, () => setLineJoined(true));
      room.on(RoomEvent.ParticipantDisconnected, () => setLineJoined(room.remoteParticipants.size > 0));
      // Light up the level bar while the other side talks.
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        const far = speakers.find((p) => p.identity !== room.localParticipant.identity);
        setLevel(far ? Math.min(1, far.audioLevel * 4) : 0);
      });
      await room.connect(body.pass.serverUrl, body.pass.token);
      setLineJoined(room.remoteParticipants.size > 0);
      await room.startAudio().catch(() => null);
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
    setCall(body?.call ?? { ...call, status: 'ended' });
    leaveRoom();
  }

  async function toggleMute() {
    const room = roomRef.current;
    if (!room) return;
    await room.localParticipant.setMicrophoneEnabled(muted);
    setMuted(!muted);
  }

  const status = call?.status;
  const answeredAt = call?.answered_at ? Date.parse(call.answered_at) : null;
  const headline =
    status === 'queued' ? 'Waking the Mac…'
    : status === 'dialing' ? 'Ringing…'
    : status === 'live' ? 'Connected'
    : status === 'ending' ? 'Hanging up…'
    : '';
  const timer =
    status === 'live' ? clock(now - (answeredAt ?? now))
    : status === 'dialing' && startedAt ? clock(now - startedAt)
    : '';
  const tone = status === 'live' ? 'bg-emerald-500' : status === 'ending' ? 'bg-muted-foreground' : 'bg-amber-500';

  return (
    <div className={className}>
      <div ref={audioRef} hidden />
      <Button size="lg" variant="outline" onClick={start} disabled={starting || open} title="Calls go out as FaceTime Audio from the office Mac. You talk here, in the browser.">
        {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Laptop aria-hidden />}
        Call via Mac
      </Button>
      {error && <p className="mt-1 max-w-xs text-xs text-destructive">{error}</p>}
      {!open && call && call.status === 'failed' && <p className="mt-1 max-w-xs text-xs text-destructive">{call.error ?? 'Call failed.'}</p>}

      {open && call && (
        <div
          role="dialog"
          aria-label="Call in progress"
          className="fixed right-6 bottom-6 z-50 w-80 rounded-2xl border bg-card p-4 shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{label ?? 'Call'}</p>
              {phoneLabel && <p className="text-xs text-muted-foreground tabular-nums">{phoneLabel}</p>}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium" aria-live="polite">
              <span className={cn('size-2 rounded-full', tone, status !== 'live' && 'animate-pulse')} aria-hidden />
              {headline}
            </span>
          </div>

          <div className="mt-4 flex items-end justify-between">
            <p className="text-3xl font-semibold tabular-nums tracking-tight">{timer || '0:00'}</p>
            <div className="flex h-6 items-end gap-0.5" aria-hidden>
              {[0.15, 0.35, 0.55, 0.75, 0.95].map((step) => (
                <span key={step} className={cn('w-1.5 rounded-sm transition-colors', level >= step ? 'bg-emerald-500' : 'bg-muted')} style={{ height: `${8 + step * 16}px` }} />
              ))}
            </div>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {status === 'queued' && 'Sending the call to the office Mac.'}
            {status === 'dialing' && (lineJoined ? 'Ringing on FaceTime Audio.' : 'Connecting the Mac’s audio…')}
            {status === 'live' && (muted ? 'You’re muted.' : 'You’re live. Talk normally.')}
            {status === 'ending' && 'Ending the call on the Mac.'}
          </p>

          <div className="mt-4 flex gap-2">
            <Button variant="outline" className="flex-1" onClick={toggleMute} disabled={!roomRef.current} aria-pressed={muted}>
              {muted ? <MicOff aria-hidden /> : <Mic aria-hidden />}
              {muted ? 'Unmute' : 'Mute'}
            </Button>
            <Button variant="destructive" className="flex-1" onClick={hangUp} disabled={status === 'ending'}>
              <PhoneOff aria-hidden /> Hang up
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
