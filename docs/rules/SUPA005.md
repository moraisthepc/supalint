# SUPA005: Overly permissive RLS policy

| Severity                       | Category |
| ------------------------------ | -------- |
| critical / high / medium / low | database |

## What it detects

`create policy` statements that do not actually restrict anything. Severity depends on the case:

| Case                                                                                                                 | Severity |
| -------------------------------------------------------------------------------------------------------------------- | -------- |
| `using (true)` or `with check (true)` on INSERT/UPDATE/DELETE/ALL, granted to `anon` or to everyone (no `to` clause) | critical |
| Same, granted to `authenticated` or another role                                                                     | high     |
| A write policy for `anon`/everyone whose expressions never reference `auth.uid()`, `auth.jwt()` or `auth.role()`     | medium   |
| `using (true)` on SELECT                                                                                             | low      |

Restrictive policies (`as restrictive`) are skipped because they can only narrow access.

## Why it matters

Enabling RLS is only half the work. `using (true)` means "every row matches", so any user (or any visitor, for `anon`/public) can edit or delete data that belongs to other users. A policy with no `to` clause applies to `public`, which includes `anon`.

## Vulnerable

```sql
create policy "Anyone can update profiles" on profiles for update using (true);
```

## Fixed

```sql
create policy "Users update their own profile"
  on profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
```

## False positives

Public read access is often intentional (a product catalog, published blog posts). Those are reported as `low` so they do not fail CI with the default `--fail-on high`. Public insert forms (waitlist, contact) are reported as `medium`: make sure they are rate limited. Silence an intentional policy with `-- supalint-ignore SUPA005` on the line above it.

## References

- [Supabase: Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [PostgreSQL: CREATE POLICY](https://www.postgresql.org/docs/current/sql-createpolicy.html)
