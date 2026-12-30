-- QuickLook Stage 6: security hardening.
--
-- 1. A daily limit on AI summaries for the whole site. Sign-up is open, so
--    the per-user limit alone could be avoided by creating more accounts,
--    and every summary costs money on the Anthropic account.
-- 2. Remove table rights the app never uses.

create or replace function public.claim_ai_summary()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  in_hour integer;
  in_day integer;
  site_day integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  -- One request at a time per user, so two at once cannot both pass.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 5150));

  select count(*) filter (where created_at > now() - interval '1 hour'), count(*)
    into in_hour, in_day
    from public.ai_summary_calls
   where user_id = uid
     and created_at > now() - interval '1 day';

  if in_hour >= 10 or in_day >= 30 then
    return false;
  end if;

  -- All users together: 200 summaries a day.
  select count(*) into site_day
    from public.ai_summary_calls
   where created_at > now() - interval '1 day';

  if site_day >= 200 then
    return false;
  end if;

  insert into public.ai_summary_calls (user_id) values (uid);
  return true;
end;
$$;

revoke all on function public.claim_ai_summary() from public, anon;
grant execute on function public.claim_ai_summary() to authenticated;

create index if not exists ai_summary_calls_time_idx
  on public.ai_summary_calls (created_at desc);

revoke truncate, references, trigger on public.wells from authenticated;
