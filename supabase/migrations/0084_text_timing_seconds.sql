-- =============================================================================
-- 0084 — Text timing in seconds
--
-- first_text_delay_seconds: how long after a lead submits the form the first
-- text goes out (replaces first_text_delay_minutes, which is kept but no longer
-- read once this column exists). Existing values carry over (minutes x 60).
-- reply_delay_seconds: the soonest a reply goes out after the homeowner's text
-- arrived, so answers don't land instantly. Default 5.
-- Idempotent.
-- =============================================================================
alter table public.sms_settings
  add column if not exists first_text_delay_seconds integer,
  add column if not exists reply_delay_seconds integer not null default 5;

update public.sms_settings
   set first_text_delay_seconds = coalesce(first_text_delay_minutes, 0) * 60
 where first_text_delay_seconds is null;

alter table public.sms_settings
  alter column first_text_delay_seconds set default 0,
  alter column first_text_delay_seconds set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sms_settings_first_text_delay_seconds_check') then
    alter table public.sms_settings add constraint sms_settings_first_text_delay_seconds_check
      check (first_text_delay_seconds between 0 and 86400);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sms_settings_reply_delay_seconds_check') then
    alter table public.sms_settings add constraint sms_settings_reply_delay_seconds_check
      check (reply_delay_seconds between 0 and 120);
  end if;
end
$$;

comment on column public.sms_settings.first_text_delay_seconds is 'Seconds after the form is submitted before the first text goes out (texting hours still apply).';
comment on column public.sms_settings.reply_delay_seconds is 'Soonest a reply goes out, in seconds after the homeowner''s text arrived.';
