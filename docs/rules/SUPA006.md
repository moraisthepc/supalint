# SUPA006: SECURITY DEFINER function without a fixed search_path

| Severity | Category |
| -------- | -------- |
| high     | database |

## What it detects

`create function` / `create procedure` statements with `security definer` that do not include `set search_path`, unless a later `alter function ... set search_path` fixes it. The function body is ignored, so `set search_path` inside the body does not count.

## Why it matters

A `security definer` function runs with the privileges of its owner, usually `postgres`, and bypasses RLS. Unqualified names inside it (`profiles`, `now()`) are resolved through the caller's `search_path`. A user who can create objects in a schema searched first can shadow those names and run their own code as the function owner.

Supabase's own database linter reports this as `function_search_path_mutable`.

## Vulnerable

```sql
create function public.make_admin(target uuid) returns void
language plpgsql security definer
as $$ begin update profiles set is_admin = true where id = target; end; $$;
```

## Fixed

```sql
create function public.make_admin(target uuid) returns void
language plpgsql security definer
set search_path = ''
as $$ begin update public.profiles set is_admin = true where id = target; end; $$;
```

With an empty `search_path`, every object must be schema-qualified (`public.profiles`). Also ask whether the function needs `security definer` at all: `security invoker` (the default) respects RLS.

## References

- [Supabase database linter: function_search_path_mutable](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable)
- [PostgreSQL: Writing SECURITY DEFINER functions safely](https://www.postgresql.org/docs/current/sql-createfunction.html#SQL-CREATEFUNCTION-SECURITY)
