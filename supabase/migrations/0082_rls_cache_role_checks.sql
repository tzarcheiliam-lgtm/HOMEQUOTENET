-- Row-level security speed-up: check the signed-in user's role once per
-- query, not once per row.
--
-- Most policies call is_admin(), is_staff(), auth.uid() and similar helpers
-- bare. Postgres cannot inline these SECURITY DEFINER functions, so it ran
-- them (each one a profiles lookup) for every row scanned. A caller counting
-- their ~4,000 prospects took ~510 ms; the same query with the checks wrapped
-- in (select …) took ~5 ms. Pages and the "save outcome" action run dozens
-- of these queries, which is where the multi-second waits came from.
--
-- Wrapping a call that takes no arguments in (select …) makes it an InitPlan:
-- evaluated once, same result. Who can see or change what is unchanged.
-- Helpers that take a row column (prospect_assigned_to_me(prospect_id) …)
-- depend on the row and are left as they are.
--
-- Rewrites every policy in the public schema. Safe to run again: calls that
-- are already wrapped are skipped.

do $$
declare
  p record;
  fns constant text := '(is_admin|is_staff|is_call_agent|is_contractor_owner|auth_contractor_id|auth_role)';
  new_qual text;
  new_check text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname = 'public'
  loop
    new_qual := p.qual;
    new_check := p.with_check;

    if new_qual is not null then
      new_qual := regexp_replace(new_qual, '(?<!SELECT )(?<![a-z_.])(public\.)?' || fns || '\(\)', '(select public.\2())', 'g');
      new_qual := regexp_replace(new_qual, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    end if;
    if new_check is not null then
      new_check := regexp_replace(new_check, '(?<!SELECT )(?<![a-z_.])(public\.)?' || fns || '\(\)', '(select public.\2())', 'g');
      new_check := regexp_replace(new_check, '(?<!SELECT )auth\.uid\(\)', '(select auth.uid())', 'g');
    end if;

    if new_qual is not distinct from p.qual and new_check is not distinct from p.with_check then
      continue;
    end if;

    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then
      stmt := stmt || format(' using (%s)', new_qual);
    end if;
    if new_check is not null then
      stmt := stmt || format(' with check (%s)', new_check);
    end if;
    execute stmt;
  end loop;
end
$$;
