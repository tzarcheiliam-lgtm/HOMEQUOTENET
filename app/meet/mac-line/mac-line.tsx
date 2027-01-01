'use client';

import { useEffect, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteTrack } from 'livekit-client';

/** Fragment: base64url JSON { serverUrl, token, in?, out? }. in/out are parts of audio device names. */
interface LineConfig { serverUrl: string; token: string; in?: string; out?: string; gain?: number }

/** How much to boost FaceTime's sound before the caller hears it. */
const LINE_GAIN = 4;

function readConfig(): LineConfig | null {
  try {
    const raw = window.location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/');
    const cfg = JSON.parse(atob(raw)) as LineConfig;
    return cfg.serverUrl && cfg.token ? cfg : null;
  } catch {
    return null;
  }
}

async function findDevice(kind: MediaDeviceKind, name: string): Promise<MediaDeviceInfo | undefined> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.find((d) => d.kind === kind && d.label.toLowerCase().includes(name.toLowerCase()));
}

export function MacLine() {
  const [status, setStatus] = useState('Starting…');

  useEffect(() => {
    const cfg = readConfig();
    if (!cfg) { setStatus('Missing call details.'); return; }
    // Keep the pass out of history once read.
    history.replaceState(null, '', window.location.pathname);
    const room = new Room({ adaptiveStream: false, dynacast: false });
    let closed = false;
    let cleanup = () => {};
    (async () => {
      // Device names only show after mic permission (granted once for this site in Chrome).
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      probe.getTracks().forEach((t) => t.stop());
      const input = await findDevice('audioinput', cfg.in ?? 'BlackHole 2ch');
      const output = await findDevice('audiooutput', cfg.out ?? 'BlackHole 16ch');
      if (!input || !output) { setStatus('Virtual audio devices not found.'); return; }
      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach() as HTMLAudioElement;
        void (el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId?.(output.deviceId);
        document.body.appendChild(el);
      });
      room.on(RoomEvent.Disconnected, () => { if (!closed) setStatus('Left the call.'); });
      await room.connect(cfg.serverUrl, cfg.token);
      // A cable, not a person: no echo cancelling or level riding on the phone side. FaceTime plays the far end
      // quietly, so boost it (gain, then a compressor so loud voices don't clip) before sending it to the caller.
      const raw = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: input.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.value = cfg.gain ?? LINE_GAIN;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.ratio.value = 12;
      const out = ctx.createMediaStreamDestination();
      ctx.createMediaStreamSource(raw).connect(gain).connect(limiter).connect(out);
      await room.localParticipant.publishTrack(out.stream.getAudioTracks()[0], { source: Track.Source.Microphone, name: 'phone-line' });
      cleanup = () => { raw.getTracks().forEach((t) => t.stop()); void ctx.close(); };
      setStatus('Phone line connected.');
    })().catch((e: unknown) => setStatus(`Could not connect: ${e instanceof Error ? e.message : 'error'}`));
    return () => { closed = true; void room.disconnect(); cleanup(); };
  }, []);

  return <main className="p-8 font-sans text-sm" aria-live="polite">{status}</main>;
}
