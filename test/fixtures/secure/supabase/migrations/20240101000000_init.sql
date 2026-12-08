create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text
);
alter table public.profiles enable row level security;

create policy "Users read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create table public.invoices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users,
  amount_cents integer not null
);
alter table public.invoices enable row level security;

create policy "Users manage their own invoices"
  on public.invoices for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Restrictive policies only narrow access, so `using (true)` is harmless here.
create policy "No deletes"
  on public.invoices as restrictive for delete
  to authenticated
  using (false);

-- Tables outside the exposed schemas are not reachable through the API.
create schema if not exists private;
create table private.audit_log (id bigint primary key, payload jsonb);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The body may mention "security definer" without affecting anything.
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

insert into storage.buckets (id, name, public)
values ('invoices', 'invoices', false);
