-- 0081: "Call via Mac" — FaceTime Audio calls placed on the owner's Mac for callers on Windows.
--
-- A caller clicks "Call via Mac" on a prospect. The request waits here until the Mac bridge
-- (scripts/mac-sms-bridge/bridge.mjs) claims it, opens FaceTime Audio to the number and joins the
-- call's LiveKit audio room as the "phone line". The caller hears and talks in that room from their
-- browser. One Mac carries one call at a time, so at most one call may be active (queued, dialing,
-- live or ending) at once: the partial unique index enforces it.
--
-- Service role only: RLS on, no policies. The API routes check the caller's role themselves.
-- Additive and safe to re-run.

create table if not exists public.mac_calls (
  id            uuid primary key default gen_random_uuid(),
  to_number     text not null check (to_number ~ '^\+[0-9]{8,15}$'),
  prospect_id   uuid references public.contractor_prospects(id) on delete set null,
  requested_by  uuid references public.profiles(id) on delete set null,
  status        text not null default 'queued'
                check (status in ('queued', 'dialing', 'live', 'ending', 'ended', 'failed', 'cancelled')),
  error         text check (error is null or char_length(error) <= 300),
  created_at    timestamptz not null default now(),
  claimed_at    timestamptz,
  answered_at   timestamptz,
  -- When the caller hung up; the Mac ends FaceTime on its next poll (or the row closes itself after 30 s).
  ending_at     timestamptz,
  ended_at      timestamptz
);

create unique index if not exists mac_calls_one_active
  on public.mac_calls ((true)) where status in ('queued', 'dialing', 'live', 'ending');
create index if not exists mac_calls_created_idx on public.mac_calls (created_at desc);

alter table public.mac_calls enable row level security;
