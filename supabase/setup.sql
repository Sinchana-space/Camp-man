-- Camp-Man: optional Supabase hardening. Run once in the Supabase SQL editor
-- AFTER `npm run db:migrate` (or db:push) has created the tables.
--
-- The app itself talks to Postgres through DATABASE_URL (the `postgres` role),
-- which bypasses RLS, so nothing here changes how the app works. It does three things:
--   1. Turns on Row Level Security so the public anon key cannot read or write any table.
--   2. Lets signed-in, provisioned Camp-Man users READ the tables that Realtime watches
--      (Realtime only delivers rows the subscriber may select).
--   3. Creates the private Storage bucket for worker ID / visa documents.

-- 1. Row Level Security on every table (no policy = no access through the API).
alter table public.camps             enable row level security;
alter table public.rooms             enable row level security;
alter table public.beds              enable row level security;
alter table public.workers           enable row level security;
alter table public.repair_alerts     enable row level security;
alter table public.camp_audit_logs   enable row level security;
alter table public.app_users         enable row level security;
alter table public.worker_stays      enable row level security;
alter table public.worker_documents  enable row level security;
alter table public.notification_log  enable row level security;

-- Is the current Supabase user an active Camp-Man user? SECURITY DEFINER so it can
-- read app_users without granting the API any access to that table.
create or replace function public.is_camp_man_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_users
    where auth_user_id = auth.uid() and is_active
  );
$$;
revoke all on function public.is_camp_man_user() from public;
grant execute on function public.is_camp_man_user() to authenticated;

-- 2. Read-only policies for the tables the live view subscribes to.
drop policy if exists "camp-man users read beds" on public.beds;
create policy "camp-man users read beds" on public.beds
  for select to authenticated using (public.is_camp_man_user());

drop policy if exists "camp-man users read workers" on public.workers;
create policy "camp-man users read workers" on public.workers
  for select to authenticated using (public.is_camp_man_user());

drop policy if exists "camp-man users read alerts" on public.repair_alerts;
create policy "camp-man users read alerts" on public.repair_alerts
  for select to authenticated using (public.is_camp_man_user());

drop policy if exists "camp-man users read audit" on public.camp_audit_logs;
create policy "camp-man users read audit" on public.camp_audit_logs
  for select to authenticated using (public.is_camp_man_user());

-- Realtime publication (ignore "already member" errors if you re-run this).
do $$
declare t text;
begin
  foreach t in array array['beds', 'workers', 'repair_alerts', 'camp_audit_logs'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 3. Private bucket for worker documents (the app uploads with the service-role key).
insert into storage.buckets (id, name, public, file_size_limit)
values ('worker-documents', 'worker-documents', false, 5242880)
on conflict (id) do nothing;
