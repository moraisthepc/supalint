<div align="center">

# supalint

**Find the mistakes that leak data in Supabase + Next.js apps, before they ship.**

[![CI](https://github.com/moraisthepc/supalint/actions/workflows/ci.yml/badge.svg)](https://github.com/moraisthepc/supalint/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/supalint.svg)](https://www.npmjs.com/package/supalint)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Quickstart](#quickstart) · [Rules](#rules) · [CI](#use-it-in-ci) · [Configuration](#configuration) · [Contributing](CONTRIBUTING.md) · [Português](README.pt-BR.md)

</div>

---

supalint is a zero-config security linter for SaaS apps built with **Supabase** and **Next.js**. It reads your code and your `supabase/migrations`, and reports the handful of mistakes behind most real-world leaks: a service role key shipped to the browser, a table without Row Level Security, a policy that says `using (true)`, an API route that never checks who is calling.

```bash
npx supalint
```

No account, no API key, no config file. Your code never leaves your machine.

## Why

Supabase and Next.js make it possible to ship a SaaS in a weekend. They also make a few mistakes very easy to make and very hard to notice:

- The anon key is **public by design**. Any table without RLS can be read, and often written, by anyone who opens DevTools.
- One `NEXT_PUBLIC_` prefix on the service role key hands every visitor admin access to your database.
- An RLS policy with `using (true)` looks like security and does nothing.
- Route handlers are public URLs. Middleware that redirects to `/login` usually does not cover `/api`.

These are not exotic attacks. They show up again and again in apps built fast, including apps written with AI assistants. supalint checks for them in seconds, and fails CI when one slips in.

## What it looks like

```text
$ npx supalint

 CRITICAL (7)

  ✖ SUPA010  Supabase client created with the service key in a client component
    app/dashboard/page.tsx:6
    6 │ const supabase = createClient(
    createClient() is called with a service role / secret key inside a client component.
    Fix: In client components, create the client with the anon/publishable key only (createBrowserClient from @supabase/ssr). ...
    Docs: https://github.com/moraisthepc/supalint/blob/main/docs/rules/SUPA010.md

  ✖ SUPA004  Table without Row Level Security
    supabase/migrations/20240101000000_init.sql:20
    20 │ create table invoices (
    Table "public.invoices" does not have Row Level Security enabled. Anyone with the anon key can read and write it.
    Fix: Add `alter table public.invoices enable row level security;` and create policies for the access you intend.
    Docs: https://github.com/moraisthepc/supalint/blob/main/docs/rules/SUPA004.md

  ...

 MEDIUM (4)

  ▲ SUPA008  API route without an authentication check
    app/api/users/route.ts:3
    3 │ export async function GET() {
    GET, DELETE handler has no authentication check (no getUser/getSession/auth()/signature verification found).
    ...

✖ 14 problems (7 critical, 2 high, 4 medium, 1 low) · 11 files scanned in 24ms
```

This is the real output for [`test/fixtures/vulnerable`](test/fixtures/vulnerable), a small app that makes every mistake on purpose.

## Quickstart

Requires Node.js 20 or newer. In the root of your project:

```bash
npx supalint
```

Scan another folder, or get machine-readable output:

```bash
npx supalint ./apps/web
npx supalint --format json > supalint.json
npx supalint --format sarif --output supalint.sarif
```

Exit codes: `0` nothing at or above `--fail-on`, `1` findings at or above `--fail-on` (default `high`), `2` usage or configuration error.

## Rules

| ID                               | Severity        | What it catches                                                                                     |
| -------------------------------- | --------------- | --------------------------------------------------------------------------------------------------- |
| [SUPA001](docs/rules/SUPA001.md) | critical        | Service role key in client code, in a `NEXT_PUBLIC_` variable or in `next.config` `env`             |
| [SUPA002](docs/rules/SUPA002.md) | critical        | Hardcoded JWT with `"role": "service_role"`, or an `sb_secret_` key                                 |
| [SUPA003](docs/rules/SUPA003.md) | high            | `.env*` file not covered by `.gitignore`                                                            |
| [SUPA004](docs/rules/SUPA004.md) | critical        | Table in `public` created without `enable row level security`                                       |
| [SUPA005](docs/rules/SUPA005.md) | critical to low | RLS policy with `using (true)` / `with check (true)`, or open to `anon` without checking the caller |
| [SUPA006](docs/rules/SUPA006.md) | high            | `security definer` function without `set search_path`                                               |
| [SUPA007](docs/rules/SUPA007.md) | medium          | Storage bucket created with `public = true`                                                         |
| [SUPA008](docs/rules/SUPA008.md) | medium          | Route handler / API route with no authentication or signature check (heuristic)                     |
| [SUPA009](docs/rules/SUPA009.md) | low             | `next.config` without CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy           |
| [SUPA010](docs/rules/SUPA010.md) | critical        | `createClient` with the service key inside a client component                                       |
| [SUPA011](docs/rules/SUPA011.md) | critical        | **Live mode only:** table that returns rows to the anon key                                         |
| [SUPA012](docs/rules/SUPA012.md) | high to low     | Route handler / middleware / `next.config` with wildcard or reflected CORS                          |

Every rule page explains the risk, shows vulnerable and fixed code, and lists known false positives. `npx supalint --list-rules` prints the same list.

## Live mode (optional)

> **Only run live mode against Supabase projects you own or are explicitly authorized to test.**

Static analysis only sees your migration files. Tables created in the dashboard or policies edited by hand are invisible to it. Live mode asks your real API what an anonymous visitor can read:

```bash
npx supalint --live --url https://<project>.supabase.co --anon-key "$NEXT_PUBLIC_SUPABASE_ANON_KEY"
```

It sends one `GET /rest/v1/<table>?select=*&limit=1` per table with only the anon key and reports the tables that return rows. It never writes, never prints or stores the returned data, and refuses to run with a service role key. See [SUPA011](docs/rules/SUPA011.md).

## Use it in CI

### GitHub Action

Findings show up in the **Security → Code scanning** tab and as annotations on pull requests.

```yaml
# .github/workflows/supalint.yml
name: supalint
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  security-events: write # upload SARIF to code scanning

jobs:
  supalint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: moraisthepc/supalint@v1
        with:
          fail-on: high # critical | high | medium | low | none
```

| Input          | Default          | Description                                              |
| -------------- | ---------------- | -------------------------------------------------------- |
| `path`         | `.`              | Directory to scan                                        |
| `fail-on`      | `high`           | Fail the job when a finding is at or above this severity |
| `upload-sarif` | `true`           | Upload results to GitHub code scanning                   |
| `sarif-file`   | `supalint.sarif` | Where to write the SARIF report                          |
| `config`       |                  | Path to a config file                                    |

Code scanning is free for public repositories. On private repositories it requires GitHub Advanced Security; set `upload-sarif: false` there and the job still fails on findings.

### Any other CI

```bash
npx --yes supalint --fail-on high
```

## Configuration

Optional. Create `supalint.config.json` in the scanned directory:

```json
{
  "ignoreRules": ["SUPA009"],
  "ignorePaths": ["scripts/**", "supabase/seed.sql"],
  "severity": { "SUPA008": "low" },
  "failOn": "critical"
}
```

| Option        | Description                                               |
| ------------- | --------------------------------------------------------- |
| `ignoreRules` | Rule IDs to skip entirely                                 |
| `ignorePaths` | Glob patterns (relative to the scanned directory) to skip |
| `severity`    | Change the severity of a rule                             |
| `failOn`      | Default for `--fail-on`                                   |

### Ignore a single finding

Put a comment on the reported line or the line above it:

```ts
// supalint-ignore SUPA008
export function GET() {
  return Response.json({ ok: true });
}
```

```sql
-- supalint-ignore SUPA007
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
```

Without a rule ID, `supalint-ignore` silences every rule on that line. Prefer listing the ID so the comment documents what was accepted.

## CLI reference

```text
Usage: supalint [options] [path]

Options:
  -v, --version          output the version number
  -f, --format <format>  output format (choices: "pretty", "json", "sarif", default: "pretty")
  -o, --output <file>    write the report to a file instead of stdout
  --fail-on <severity>   exit 1 when a finding is at or above: critical, high, medium, low, none (default: "high")
  -c, --config <file>    path to a config file (default: ./supalint.config.json)
  --ignore-rules <ids>   comma-separated rule IDs to skip, e.g. SUPA008,SUPA009
  --live                 also probe the live Supabase API with the anon key (only for projects you own)
  --url <url>            Supabase project URL for --live
  --anon-key <key>       anon / publishable key for --live (never the service role key)
  --tables <names>       comma-separated tables to probe with --live (default: auto-detect)
  --no-color             disable colors
  --list-rules           print every rule and exit
```

## How it works

- Only reads files. Never runs your code, never installs anything, never sends your code anywhere. The only network access is the opt-in `--live` mode.
- SQL is split into statements with comments, strings and `$$` function bodies handled, so `create table` inside a comment or a function body is not mistaken for a real table.
- JavaScript/TypeScript checks are pattern-based. They are fast and dependency-free, and they can be fooled by unusual code. Each rule page lists its known limits.
- `node_modules`, `.next`, `dist`, `build`, lockfiles and files over 1 MB are skipped.

supalint complements, and does not replace, the [Supabase Security Advisor](https://supabase.com/docs/guides/database/database-advisors), code review and a real penetration test.

## Roadmap

- [ ] More secret detectors: Stripe, Mercado Pago, Asaas, OpenAI and Firebase keys in client code
- [ ] Storage policies on `storage.objects` that allow everything
- [ ] CORS `*` with credentials in route handlers
- [ ] Missing rate limiting on auth-related routes
- [ ] Server actions without an auth check
- [ ] Detect `.env` files that are already tracked by git
- [ ] Views without `security_invoker` that bypass RLS
- [ ] `--fix` for the mechanical cases (adding `enable row level security`, `set search_path = ''`)
- [ ] JSON schema for `supalint.config.json`

Ideas welcome: [open an issue](https://github.com/moraisthepc/supalint/issues/new/choose). Issues labelled [`good first issue`](https://github.com/moraisthepc/supalint/labels/good%20first%20issue) are a good place to start.

## Contributing

New rules are the best way to help, and adding one takes about an hour. [CONTRIBUTING.md](CONTRIBUTING.md) walks through it step by step.

Please report vulnerabilities in supalint itself privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
