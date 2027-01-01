# HomeQuote Mac text bridge

Sends the automatic texts to new leads from your Mac's Messages app (blue iMessage bubbles), including your intro voice note, and passes their replies to the app's AI assistant.

## Requirements
- A Mac that stays **on, awake and online** (System Settings → Lock Screen / Energy: prevent sleep when plugged in).
- Messages signed in to iMessage with a **dedicated Apple ID / number** for HomeQuote (not your personal one).
- Node 18+ (`node -v`). `osascript`, `sqlite3` and `afconvert` already ship with macOS.

## 1. Set the secret (once)
Make a long random secret (`openssl rand -hex 32`) and add it in Vercel as `SMS_BRIDGE_TOKEN`, then redeploy.
(`ANTHROPIC_API_KEY` must already be set — the AI replies use it. Optional `SMS_MODEL`, default `claude-haiku-5-5`.)

## 2. Give the Mac permissions (once)
1. System Settings → Privacy & Security → **Full Disk Access** → add **Terminal** (or whatever runs the bridge). This lets it read incoming texts.
2. The first send asks to let Terminal control **Messages** → Allow. (Privacy & Security → Automation.)

## 3. Test without sending anything
```
export HQN_URL=https://YOUR-SITE (the same as NEXT_PUBLIC_SITE_URL)
export SMS_BRIDGE_TOKEN=<the same secret>
BRIDGE_DRY_RUN=true node scripts/mac-sms-bridge/bridge.mjs
```
It should print "started". Leave it a minute; no errors means the secret and URL are right.

## 4. Run it for real
```
node scripts/mac-sms-bridge/bridge.mjs
```
Then turn texting on at **Texting** in the app (`/app/texting`). Set `BRIDGE_SMS_FALLBACK=true` if you have an iPhone paired with Text Message Forwarding and want non-iMessage numbers to get a green SMS instead of failing.

## Voice notes
Record or upload your intro voice note at **Texting → Voice note** and turn it on. The bridge downloads it, converts it to `.m4a` and sends it as an audio message.
- Voice notes are staged in `~/Pictures/HomeQuote Bridge` (recent macOS versions only let scripts send files Messages can read from there). Change it with `BRIDGE_MEDIA_DIR`. Files are deleted after an hour.
- **Updating from an older bridge:** pull the latest code and restart the bridge (`launchctl unload ~/Library/LaunchAgents/com.homequote.sms-bridge.plist && launchctl load ~/Library/LaunchAgents/com.homequote.sms-bridge.plist`). An older bridge is never handed voice notes, so nothing goes out blank.

## Texts you send yourself
Texts you send by hand to a homeowner the app has texted, from this Mac's Messages or from the iPhone signed in to
the same Apple ID (with Messages in iCloud on), show up on the lead's timeline and text thread. The first one hands
the conversation to you: the assistant, no-reply follow-ups and workflow texts stop (appointment reminders still go
out). Hand it back to the assistant on the Texting thread to turn them on again. Texts to numbers the app never
texted are ignored and never stored. Needs this bridge version: pull the latest code and restart the bridge (see
"Updating" above).

## 5. Keep it running after restarts
Copy `com.homequote.sms-bridge.plist` to `~/Library/LaunchAgents/`, edit the three `CHANGE_ME` values, then:
```
launchctl load ~/Library/LaunchAgents/com.homequote.sms-bridge.plist
```
Logs: `/tmp/homequote-sms-bridge.log`.

## Safety built in
- Nothing is sent until an admin turns texting on; the **Stop all texting** button halts it instantly.
- Texts go out only 8am–9pm in the lead's time zone (changeable), at most the daily limit, a few seconds apart.
- Anyone who replies STOP is never texted again. The AI never quotes prices, never sends links, and hands off to a person on anything unusual.
- The bridge only ever replies to people the app texted first.

## Call via Mac (FaceTime Audio for callers on Windows)

`call-bridge.mjs` lets a caller click **Call via Mac** on a prospect in `/app/calls`. This Mac places the
call as FaceTime Audio, and the caller hears and talks in their browser (a LiveKit audio room). Only one
call at a time. FaceTime Audio only reaches iPhone users; other numbers fall back to a normal cell call
through the paired iPhone (Continuity), which shows that iPhone's number.

Set up once:

1. `brew install blackhole-2ch blackhole-16ch switchaudio-osx` (virtual audio cables and a tool to switch the Mac's sound devices). Install Google Chrome if it isn't there.
2. FaceTime > Video > Microphone > **Use System Setting** (the bridge points the system input at BlackHole 16ch during a call).
3. System Settings > Privacy & Security > **Accessibility**: allow Terminal (or node) so the bridge can press FaceTime's Call and End buttons.
4. Test: `HQN_URL=… SMS_BRIDGE_TOKEN=… node scripts/mac-sms-bridge/call-bridge.mjs`, then click Call via Mac on a prospect.
5. Keep it running: copy `com.homequote.call-bridge.plist` to `~/Library/LaunchAgents/`, fill in the CHANGE_ME values, `launchctl load ~/Library/LaunchAgents/com.homequote.call-bridge.plist`.

During a call the Mac's sound output and input are switched to the BlackHole devices, so you won't hear
the Mac; they switch back when the call ends. The caller sees "Ringing" until FaceTime shows the call timer
(answered), then "Connected"; when the timer goes away (the other person hung up) the bridge ends the call.
A call nobody hangs up closes after 60 minutes. The line window is started with `open -n -a "Google Chrome"`
so macOS gives it Chrome's own microphone permission (macOS may ask once: Allow). The log shows the line
page's status ("Phone line connected.") for each call.
