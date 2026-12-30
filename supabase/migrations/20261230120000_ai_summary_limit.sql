-- QuickLook Stage 5: per-user limit on AI summaries.
-- Each summary request is one row. A user may make 10 in an hour and 30 in a
-- day. Rows can only be added through claim_ai_summary(), which checks the
-- limit and adds the row in one step, so a user cannot skip or reset it.

create table public.ai_summary_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index ai_summary_calls_user_time_idx
  on public.ai_summary_calls (user_id, created_at desc);

alter table public.ai_summary_calls enable row level security;

-- A user may see their own rows. Nobody may add, change or delete rows directly.
revoke all on public.ai_summary_calls from anon, authenticated, public;
grant select on public.ai_summary_calls to authenticated;

create policy "ai_summary_calls: owner can read"
  on public.ai_summary_calls for select to authenticated
  using ((select auth.uid()) = user_id);

-- Returns true and records the request if the signed-in user is under the
-- limit; returns false if not.
create function public.claim_ai_summary()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  in_hour integer;
  in_day integer;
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

  insert into public.ai_summary_calls (user_id) values (uid);
  return true;
end;
$$;

revoke all on function public.claim_ai_summary() from public, anon;
grant execute on function public.claim_ai_summary() to authenticated;
