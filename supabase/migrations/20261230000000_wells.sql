-- QuickLook Stage 3: wells table and private file storage.
-- Every row and every file belongs to one user, and row level security (RLS)
-- lets a signed-in user reach only their own.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table public.wells (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  file_name text not null check (char_length(file_name) between 1 and 200),
  -- Where the LAS file is in the "las-files" bucket: <user id>/<well id>.las
  file_path text not null unique,
  top_ft double precision not null,
  base_ft double precision not null,
  -- Formations with their tops, rock type and parameters.
  zones jsonb not null default '[]'::jsonb
    check (jsonb_typeof(zones) = 'array' and pg_column_size(zones) < 200000),
  created_at timestamptz not null default now(),
  -- A row can only point at a file inside its owner's folder.
  constraint wells_file_in_own_folder
    check (file_path = user_id::text || '/' || id::text || '.las')
);

create index wells_user_id_idx on public.wells (user_id);

alter table public.wells enable row level security;

-- Only signed-in users may use the table at all.
revoke all on public.wells from anon, public;
grant select, insert, update, delete on public.wells to authenticated;

create policy "wells: owner can read"
  on public.wells for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "wells: owner can add"
  on public.wells for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "wells: owner can change"
  on public.wells for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "wells: owner can delete"
  on public.wells for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Private bucket: files are stored as <user id>/<well id>.las
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('las-files', 'las-files', false, 5242880, array['text/plain'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "las-files: owner can read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'las-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "las-files: owner can add"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'las-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "las-files: owner can delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'las-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
