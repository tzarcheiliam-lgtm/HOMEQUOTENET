#!/usr/bin/env node
/**
 * HomeQuote "Call via Mac" bridge (§7). Runs on the office Mac next to bridge.mjs, with the same
 * HQN_URL and SMS_BRIDGE_TOKEN.
 *
 * A caller on Windows clicks "Call via Mac" in the CRM. This script:
 *   1. picks the call up from /api/calls/mac-bridge,
 *   2. points the Mac's sound output and input at two BlackHole virtual audio devices,
 *   3. opens the "phone line" page (/meet/mac-line) in its own Chrome window, which joins the
 *      call's LiveKit room: FaceTime's sound goes to the caller, the caller's voice goes into FaceTime,
 *   4. opens facetime-audio://<number> and presses "Call" on macOS's confirmation,
 *   5. when the caller hangs up, ends the FaceTime call, closes the line window and puts the
 *      Mac's sound devices back.
 *
 * Needs (see README.md, "Call via Mac"):
 *   - BlackHole 2ch and BlackHole 16ch (brew install blackhole-2ch blackhole-16ch)
 *   - SwitchAudioSource (brew install switchaudio-osx)
 *   - Google Chrome
 *   - Accessibility permission for the app running this script (to press FaceTime's Call / End buttons)
 * Optional env:
 *   CALL_OUT_DEVICE  default "BlackHole 2ch"  (FaceTime plays here; the line page listens to it)
 *   CALL_IN_DEVICE   default "BlackHole 16ch" (the line page plays the caller here; FaceTime's mic)
 *   CHROME_APP       default "Google Chrome" (started with `open -n -a`, so macOS charges its mic use to Chrome, not node)
 *   BRIDGE_DRY_RUN=true  log what would happen, dial nothing
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile);
const BASE = (process.env.HQN_URL ?? '').replace(/\/+$/, '');
const TOKEN = process.env.SMS_BRIDGE_TOKEN ?? '';
const DRY = process.env.BRIDGE_DRY_RUN === 'true';
const OUT_DEVICE = process.env.CALL_OUT_DEVICE ?? 'BlackHole 2ch';
const IN_DEVICE = process.env.CALL_IN_DEVICE ?? 'BlackHole 16ch';
const CHROME_APP = process.env.CHROME_APP ?? 'Google Chrome';
const DEBUG_PORT = 9333; // the line window's DevTools port, local only: lets the bridge read its status
const CHROME_PROFILE = join(homedir(), '.homequote-sms-bridge', 'call-line-chrome');
const POLL_MS = 2000;

if (!BASE || TOKEN.length < 24) {
  console.error('Set HQN_URL and SMS_BRIDGE_TOKEN (24+ characters) first. See README.md.');
  process.exit(1);
}

const log = (...a) => console.log(new Date().toISOString(), '[call]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(body) {
  const res = await fetch(`${BASE}/api/calls/mac-bridge`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`mac-bridge -> HTTP ${res.status}`);
  return res.json();
}

// ---- sound devices ---------------------------------------------------------------------------------------------
async function currentDevice(type) {
  const { stdout } = await run('SwitchAudioSource', ['-c', '-t', type]);
  return stdout.trim();
}
async function setDevice(type, name) {
  await run('SwitchAudioSource', ['-t', type, '-s', name]);
}
async function outputVolume() {
  const { stdout } = await run('osascript', ['-e', 'output volume of (get volume settings)']);
  return Number(stdout.trim());
}
async function setOutputVolume(v) {
  await run('osascript', ['-e', `set volume output volume ${Math.max(0, Math.min(100, Math.round(v)))}`]);
}

// ---- FaceTime --------------------------------------------------------------------------------------------------
// Presses the first button whose description or name is one of these names, in any window of a process. The names
// are passed as arguments. On macOS 15 the "Click to Call" prompt is a NotificationCenter banner whose Call button sits
// ~12 levels deep, below what "entire contents" returns, so this walks UI elements itself and uses AXPress.
const PRESS_SCRIPT = `
on findButton(el, names, depth)
  if depth > 16 then return missing value
  tell application "System Events"
    set kids to {}
    try
      set kids to UI elements of el
    end try
    repeat with k in kids
      try
        if (role of k) is "AXButton" then
          set d to ""
          try
            set d to (description of k) as text
          end try
          set n to ""
          try
            set n to (name of k) as text
          end try
          if d is in names or n is in names then return k
        end if
      end try
      set hit to my findButton(k, names, depth + 1)
      if hit is not missing value then return hit
    end repeat
  end tell
  return missing value
end findButton

on run argv
  set procName to item 1 of argv
  set names to rest of argv
  tell application "System Events"
    if not (exists process procName) then return "no-process"
    repeat with w in windows of process procName
      set b to my findButton(w, names, 0)
      if b is not missing value then
        perform action "AXPress" of b
        return "pressed"
      end if
    end repeat
  end tell
  return "not-found"
end run`;

async function press(processName, names) {
  try {
    const { stdout } = await run('osascript', ['-e', PRESS_SCRIPT, processName, ...names], { timeout: 8000 });
    return stdout.trim() === 'pressed';
  } catch { return false; }
}

async function dial(number) {
  await run('open', [`facetime-audio://${number}`]);
  // macOS asks "Click to Call" in a NotificationCenter banner (or a FaceTime sheet). Press its Call button for up to ~30 s
  // (the banner can take a while when FaceTime was not running yet).
  const deadline = Date.now() + 30000;
  await sleep(700);
  while (Date.now() < deadline) {
    if (await press('NotificationCenter', ['Call'])) return 'confirmed';
    if (await press('FaceTime', ['Call', 'FaceTime Audio'])) return 'confirmed';
    await sleep(300);
  }
  return 'no-prompt'; // Already allowed, or the prompt looked different: the call may still be going out.
}

async function endFaceTimeCall() {
  if (await press('NotificationCenter', ['End', 'End Call', 'Leave'])) return;
  if (await press('FaceTime', ['End', 'End Call', 'Leave', 'Leave Call'])) return;
  if (await press('ControlCenter', ['End', 'End Call', 'Leave'])) return;
  // Last resort: quitting FaceTime ends its calls.
  await run('osascript', ['-e', 'tell application "FaceTime" to quit']).catch(() => null);
}

// ---- answered / hung up --------------------------------------------------------------------------------------
// While a FaceTime call is connected its banner (NotificationCenter) or window shows a running timer ("0:07").
// No timer = still ringing; the timer going away after it was seen = the other person hung up.
const TEXT_SCRIPT = `
on collectText(el, depth, acc)
  if depth > 16 then return acc
  tell application "System Events"
    set kids to {}
    try
      set kids to UI elements of el
    end try
    repeat with k in kids
      try
        set v to value of k
        if v is not missing value then set end of acc to (v as text)
      end try
      try
        set d to description of k
        if d is not missing value then set end of acc to (d as text)
      end try
      set acc to my collectText(k, depth + 1, acc)
    end repeat
  end tell
  return acc
end collectText

on run argv
  set out to {}
  tell application "System Events"
    repeat with procName in argv
      if exists process (procName as text) then
        repeat with w in windows of process (procName as text)
          set out to my collectText(w, 0, out)
          set end of out to "<<WIN>>"
        end repeat
        -- An active call may only show in the menu bar (FaceTime's own item or Control Center's).
        repeat with mb in menu bars of process (procName as text)
          set end of out to (procName as text)
          set out to my collectText(mb, 0, out)
          set end of out to "<<WIN>>"
        end repeat
      end if
    end repeat
  end tell
  set AppleScript's text item delimiters to linefeed
  return out as text
end run`;

async function callTimerShowing() {
  try {
    const { stdout } = await run('osascript', ['-e', TEXT_SCRIPT, 'NotificationCenter', 'FaceTime', 'ControlCenter'], { timeout: 8000 });
    // Only FaceTime's own banner/window (desktop widgets live in NotificationCenter too), and only a line that is
    // exactly a timer: "0:07" counts, a clock "11:34," or an event "10:00 AM" does not.
    return stdout.split('<<WIN>>').some((win) => /FaceTime|^\s*ControlCenter/.test(win) && /^\d{1,2}:\d{2}$/m.test(win));
  } catch { return false; }
}

// ---- the line window -----------------------------------------------------------------------------------------
async function openLineWindow(url) {
  await run('open', ['-n', '-a', CHROME_APP, '--args',
    `--user-data-dir=${CHROME_PROFILE}`,
    '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream', // grants the line page the mic without a prompt (this profile only)
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--app=${url}`,
  ]);
}

async function closeLineWindow() {
  // '--' first: macOS pkill reads a pattern starting with '--' as an option otherwise.
  await run('pkill', ['-f', '--', `--user-data-dir=${CHROME_PROFILE}`]).catch(() => null);
}

/** The line page's status text ("Phone line connected." ...), read over the local DevTools port. */
async function lineStatus() {
  try {
    const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
    const page = targets.find((t) => t.type === 'page' && String(t.url).includes('/meet/mac-line'));
    if (!page?.webSocketDebuggerUrl) return 'line page not found';
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    return await new Promise((resolve) => {
      const timer = setTimeout(() => { ws.close(); resolve('no answer from line page'); }, 3000);
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'document.body.innerText', returnByValue: true } }));
      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id !== 1) return;
        clearTimeout(timer); ws.close();
        resolve(String(msg.result?.result?.value ?? '').trim().slice(0, 200));
      };
      ws.onerror = () => { clearTimeout(timer); resolve('line page unreachable'); };
    });
  } catch { return 'line page unreachable'; }
}

// ---- one call --------------------------------------------------------------------------------------------------
let current = null; // { id, saved: { output, input }, answered, misses, watching }

function lineUrl(pass) {
  const frag = Buffer.from(JSON.stringify({ serverUrl: pass.serverUrl, token: pass.token, in: OUT_DEVICE, out: IN_DEVICE }))
    .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${BASE}/meet/mac-line#${frag}`;
}

async function startCall(call) {
  log('call', call.id.slice(0, 8), 'to', call.to.slice(-4));
  if (DRY) { await api({ op: 'status', id: call.id, status: 'failed', error: 'Bridge is in dry-run mode.' }); return; }
  const saved = { output: await currentDevice('output'), input: await currentDevice('input'), volume: null };
  current = { id: call.id, saved, answered: false, misses: 0, watching: false };
  try {
    await setDevice('output', OUT_DEVICE);
    await setDevice('input', IN_DEVICE);
    // FaceTime plays into the cable at the output volume of that device: full, so the caller hears the far end.
    saved.volume = await outputVolume().catch(() => null);
    await setOutputVolume(100).catch(() => null);
    await closeLineWindow(); // a window left over from a crash
    await openLineWindow(lineUrl(call.pass));
    await sleep(3000); // let the line join the room before the far end can pick up
    const how = await dial(call.to);
    log('dialed', `(${how})`, '- line:', await lineStatus()); // stays "dialing" (Ringing… for the caller) until FaceTime shows the call timer
    current.watching = true;
  } catch (e) {
    log('could not place the call:', String(e.message ?? e).split('\n')[0]);
    await finishCall('failed', 'The Mac could not place the call.');
  }
}

/** Called every loop: marks the call live when it is answered, and ends it when the other side hangs up. */
async function watchCall() {
  if (!current?.watching) return;
  const showing = await callTimerShowing();
  if (!current) return;
  if (showing) {
    current.misses = 0;
    if (!current.answered) {
      current.answered = true;
      log('answered');
      await api({ op: 'status', id: current.id, status: 'live' }).catch(() => null);
    }
  } else if (current.answered && ++current.misses >= 3) {
    log('other side hung up');
    await finishCall('ended');
  }
}

async function finishCall(status = 'ended', error = null) {
  if (!current) return;
  const { id, saved } = current;
  current = null;
  log('line at end:', await lineStatus());
  await endFaceTimeCall().catch(() => null);
  await closeLineWindow();
  if (saved.volume != null) await setOutputVolume(saved.volume).catch(() => null);
  await setDevice('output', saved.output).catch(() => null);
  await setDevice('input', saved.input).catch(() => null);
  await api({ op: 'status', id, status, error }).catch(() => null);
  log('call', id.slice(0, 8), status);
}

// ---- loop ------------------------------------------------------------------------------------------------------
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => { await finishCall('ended', 'The Mac bridge stopped.'); process.exit(0); });
}

log('HomeQuote call bridge started', DRY ? '(dry run)' : '');
// Keep FaceTime running in the background so its "Click to Call" prompt comes up quickly.
await run('open', ['-g', '-a', 'FaceTime']).catch(() => null);
for (;;) {
  try {
    const { call, hangups } = await api({ op: 'pull' });
    if (current && hangups.includes(current.id)) await finishCall('ended');
    await watchCall();
    if (call) {
      if (current) await api({ op: 'status', id: call.id, status: 'failed', error: 'The Mac is already on a call.' });
      else await startCall(call);
    }
  } catch (e) { log('error:', String(e.message ?? e).split('\n')[0]); }
  await sleep(POLL_MS);
}
