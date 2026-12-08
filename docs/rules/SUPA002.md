# SUPA002: Hardcoded Supabase service role key

| Severity | Category |
| -------- | -------- |
| critical | secrets  |

## What it detects

Strings shaped like a JWT (`eyJ...eyJ...sig`) whose decoded payload has `"role": "service_role"`, and new-style Supabase secret keys (`sb_secret_...`), in source files, SQL, JSON, YAML, Markdown and in `.env*` files that git does **not** ignore (including `.env.example`).

The payload is only base64-decoded locally. supalint never sends the key anywhere and never prints it in full.

## Why it matters

A key committed to git lives forever in the history, in every clone and in every fork. On public repositories, bots scrape new commits for keys within minutes.

## Vulnerable

```ts
const supabase = createClient(
  'https://xyz.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0...',
);
```

## Fixed

1. Rotate the key in the Supabase dashboard (Project Settings → API). This is the only step that actually protects you.
2. Load it from an environment variable available only on the server:

```ts
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);
```

3. Optionally, rewrite git history (`git filter-repo`) so the old key stops showing up in scans.

## False positives

The anon key is a JWT with `"role": "anon"` and is public by design: it is never flagged. Test fixtures with fake keys can be excluded with `ignorePaths` in `supalint.config.json`, or with `// supalint-ignore SUPA002` on the line.

## References

- [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys)
- [GitHub: Removing sensitive data from a repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
