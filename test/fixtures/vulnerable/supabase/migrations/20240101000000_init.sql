-- Profiles: RLS is enabled, but the update policy lets anyone edit anyone.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  is_admin boolean default false
);

alter table public.profiles enable row level security;

create policy "Anyone can update profiles"
  on public.profiles for update
  using (true);

create policy "Anon can insert profiles"
  on public.profiles for insert
  to anon
  with check (char_length(full_name) < 100);

-- Invoices: RLS was never enabled.
create table invoices (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users,
  amount_cents integer not null
);

-- Runs as the table owner and trusts whatever search_path the caller has.
create or replace function public.make_admin(target uuid)
returns void
language plpgsql
security definer
as $$
begin
  update profiles set is_admin = true where id = target;
end;
$$;

-- Contracts uploaded by customers, readable by anyone with the URL.
insert into storage.buckets (id, name, public)
values ('contracts', 'contracts', true);
