# SUPA011: Table readable with the anon key (live check)

| Severity | Category |
| -------- | -------- |
| critical | live     |

> **Only use `--live` on Supabase projects you own or are explicitly authorized to test.**

## What it detects

Runs only with `--live --url <project-url> --anon-key <anon-key>`. supalint:

1. Lists the tables exposed by the Data API (from the PostgREST OpenAPI document, falling back to the tables in your local migrations, or the list passed with `--tables`).
2. Sends `GET /rest/v1/<table>?select=*&limit=1` with only the anon key, exactly like an anonymous visitor.
3. Reports every table that returns at least one row.

Only read requests are made. Returned rows are discarded immediately and never printed or saved. supalint refuses to run if the key you pass is a service role or secret key, because those bypass RLS and would make every table look exposed.

## Why it matters

Static analysis only sees your migration files. Tables created in the dashboard, policies edited by hand, or a migration that never ran will not show up there. The live check tests what an attacker actually sees.

## Fixed

Enable RLS on the table and replace any `using (true)` policy for `anon`/public with one that checks `auth.uid()` (see [SUPA004](SUPA004.md) and [SUPA005](SUPA005.md)). Then run the check again:

```bash
npx supalint --live --url https://xyz.supabase.co --anon-key "$NEXT_PUBLIC_SUPABASE_ANON_KEY"
```

## Limitations

- A table that is open but currently empty is not reported.
- Only `SELECT` is tested. Writes are never attempted.
- Tables that are intentionally public (a product catalog) will be reported: add `"SUPA011"` to `ignoreRules` or pass `--tables` with the tables you want checked.

## References

- [Supabase: Securing your API](https://supabase.com/docs/guides/api/securing-your-api)
