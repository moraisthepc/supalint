# SUPA001: Supabase service role key exposed to the browser

| Severity | Category |
| -------- | -------- |
| critical | secrets  |

## What it detects

- Any `NEXT_PUBLIC_*` variable whose name contains `SERVICE_ROLE`, `SERVICE_KEY`, `SUPABASE_SECRET` or `SB_SECRET`, in code or in `.env*` files.
- `SUPABASE_SERVICE_ROLE_KEY` (or `SERVICE_ROLE_KEY`, `SUPABASE_SERVICE_KEY`, `SUPABASE_SECRET_KEY`) referenced in client code: files with a `"use client"` directive, or files in a `components/` folder that use React hooks and are not marked `server-only`.
- Server secrets listed in the `env` block of `next.config`, which Next.js inlines into the browser bundle.

## Why it matters

The service role key (and the newer `sb_secret_...` key) **bypasses Row Level Security**. Whoever holds it can read, change and delete every row in every table, and manage your users.

Next.js copies every `NEXT_PUBLIC_*` variable, and everything in `next.config` `env`, into the JavaScript sent to the browser. Once deployed, anyone can open DevTools and copy the key.

## Vulnerable

```ts
// .env.local
NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=eyJ...

// next.config.js
module.exports = { env: { SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY } };

// app/dashboard/page.tsx
'use client';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
```

## Fixed

```ts
// .env.local (git-ignored)
SUPABASE_SERVICE_ROLE_KEY=eyJ...

// lib/supabase/admin.ts
import 'server-only';
import { createClient } from '@supabase/supabase-js';

export const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);
```

Use `admin` only from route handlers or server actions that have already checked the user.

**If the key was ever deployed with a `NEXT_PUBLIC_` prefix, rotate it** in the Supabase dashboard (Project Settings → API). Removing it from the code does not remove it from old deployments, caches or the browser history of your visitors.

## False positives

Server-only code is never flagged. If a file in `components/` uses hooks but only runs on the server, add `import 'server-only'` to it.

## References

- [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys)
- [Next.js: Environment variables](https://nextjs.org/docs/app/guides/environment-variables)
