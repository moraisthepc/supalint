# SUPA004: Table without Row Level Security

| Severity | Category |
| -------- | -------- |
| critical | database |

## What it detects

Tables created in `supabase/migrations/*.sql`, `supabase/schema.sql` or `supabase/schemas/*.sql`, in the `public` schema, that never get `alter table ... enable row level security` (or get it disabled again later). Migrations are read in file-name order, so enabling RLS in a later migration counts.

Temporary/unlogged tables, partitions, dropped tables and tables in other schemas (which the Data API does not expose by default) are skipped.

## Why it matters

Every table in `public` is reachable through `https://<project>.supabase.co/rest/v1/<table>` using the **anon key, which is public** (it ships in your frontend). Without RLS, that request returns every row, and inserts/updates/deletes work too. This is the most common way Supabase apps leak data.

## Vulnerable

```sql
create table invoices (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users,
  amount_cents integer
);
```

## Fixed

```sql
create table invoices (...);

alter table invoices enable row level security;

create policy "Users manage their own invoices"
  on invoices for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
```

With RLS enabled and no policies, the table is closed to the anon and authenticated roles, which is a safe default.

## Limitations

supalint reads migration files, not your live database. Tables created in the dashboard without a migration are invisible to it. Use `supalint --live` (SUPA011) or the Supabase Security Advisor to check the real database.

## References

- [Supabase: Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
