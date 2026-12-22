-- =============================================================================
-- 0083 — How a sales meeting went
--
-- meeting_recap: the closer's own words after a sales meeting (what they said,
-- objections, next step), saved with Sold / Not sold / Not decided. Admin-only,
-- like the other sale columns: the pay guard now refuses it from anyone else.
-- Idempotent.
-- =============================================================================
alter table public.prospect_sales_appointments
  add column if not exists meeting_recap text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sales_appointments_meeting_recap_check') then
    alter table public.prospect_sales_appointments add constraint sales_appointments_meeting_recap_check
      check (meeting_recap is null or char_length(meeting_recap) <= 4000);
  end if;
end $$;

comment on column public.prospect_sales_appointments.meeting_recap is
  'How the sales meeting went, in the closer''s words (objections, next step). Admin-only.';

create or replace function public.guard_sales_appointment_pay()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      if new.sale_outcome is not null or new.sale_decided_at is not null
         or new.sale_decided_by is not null or new.setter_pay_amount is not null
         or new.monthly_fee is not null or new.churned_at is not null
         or new.meeting_recap is not null then
        raise exception 'Only an HQN administrator can record a sale';
      end if;
    elsif new.sale_outcome is distinct from old.sale_outcome
       or new.sale_decided_at is distinct from old.sale_decided_at
       or new.sale_decided_by is distinct from old.sale_decided_by
       or new.setter_pay_amount is distinct from old.setter_pay_amount
       or new.monthly_fee is distinct from old.monthly_fee
       or new.churned_at is distinct from old.churned_at
       or new.meeting_recap is distinct from old.meeting_recap
       or new.partner_id is distinct from old.partner_id then
      raise exception 'Only an HQN administrator can record a sale or change who booked a meeting';
    end if;
  end if;
  return new;
end;
$$;
