# SUPA010: Supabase client created with the service key in a client component

| Severity | Category |
| -------- | -------- |
| critical | nextjs   |

## What it detects

Calls to `createClient`, `createBrowserClient` or `createServerClient` inside client code (see [SUPA001](SUPA001.md) for how client code is detected) whose arguments mention a service role or secret key: `SUPABASE_SERVICE_ROLE_KEY`, `serviceRoleKey`, `serviceKey`, `SUPABASE_SECRET_KEY`, `sb_secret_...`, `secretKey`, `adminKey`.

## Why it matters

A client built with the service role key ignores every RLS policy. In a `"use client"` component, the key travels to the browser (or the code silently gets `undefined` and someone "fixes" it by adding `NEXT_PUBLIC_`). Either way, every visitor ends up with admin access to the database.

## Vulnerable

```tsx
'use client';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);
```

## Fixed

```tsx
'use client';
import { createBrowserClient } from '@supabase/ssr';

const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);
```

Anything that really needs admin rights goes into a route handler or server action that checks the user first.

## References

- [Supabase: Creating a client for SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
