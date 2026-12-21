-- =============================================================================
-- 0080 — The daily call goal counts owner conversations (default 15)
--
-- Until now the calling HUD counted every pickup (gatekeepers and do-not-calls
-- included) against a goal of 100. That rewarded racing through dials: the
-- callers with the most dials booked the fewest meetings. From this release
-- the goal counts only conversations with a decision maker
-- (lib/calls/goals.ts countsTowardGoal), so 100 is no longer reachable.
--
--   profiles.daily_call_goal   default 100 -> 15
--   every goal still at the old untouched default (100) moves to 15
--
-- A goal an admin set to anything other than 100 is left as it is. Admins can
-- still set each person's goal on /app/calls/stats or /app/team/[id].
-- Idempotent; safe to re-run.
-- =============================================================================

alter table public.profiles
  alter column daily_call_goal set default 15;

update public.profiles
   set daily_call_goal = 15
 where daily_call_goal = 100;

comment on column public.profiles.daily_call_goal is
  'Owner (decision-maker) conversations per day the calling HUD counts toward. Set by an administrator.';
