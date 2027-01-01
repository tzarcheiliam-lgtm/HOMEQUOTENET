-- =============================================================================
-- 0081 — Daily call goal back to 100 (owner's call, 2026-12-21)
--
-- 0080 lowered the default goal to 15 when the goal started counting only
-- conversations with a decision maker. The owner wants the target to stay at
-- 100. The counting rule from 0080's release is unchanged: gatekeepers and
-- do-not-calls still don't count (lib/calls/goals.ts countsTowardGoal).
--
--   profiles.daily_call_goal   default 15 -> 100
--   every goal still at 0080's 15 moves back to 100
--
-- A goal an admin set to anything else is left as it is. Idempotent.
-- =============================================================================

alter table public.profiles
  alter column daily_call_goal set default 100;

update public.profiles
   set daily_call_goal = 100
 where daily_call_goal = 15;
