# SUPA008: API route without an authentication check

| Severity | Category |
| -------- | -------- |
| medium   | nextjs   |

## What it detects

Route handlers (`app/**/route.ts`) and API routes (`pages/api/**`) whose code contains none of the usual authentication or verification calls, for example:

- Supabase: `supabase.auth.getUser()`, `getClaims()`, `getSession()`
- NextAuth / Auth.js: `getServerSession()`, `auth()`, `getToken()`
- Clerk: `auth()`, `currentUser()`, `getAuth()`
- Auth0, Kinde, Lucia, `jose`, `jsonwebtoken`, Firebase Admin `verifyIdToken()`
- Webhook signatures: Stripe `constructEvent()`, Svix `verify()`, `timingSafeEqual()`, `CRON_SECRET`
- Reading the `Authorization` header

Calls inside comments do not count. The full list lives in [`src/rules/supa008-route-without-auth.ts`](../../src/rules/supa008-route-without-auth.ts).

## Why it matters

Every route handler is a public URL. If it reads or writes data with a service role client and never checks who is calling, anyone can call it directly, without going through your UI. Middleware that redirects unauthenticated users to `/login` often does not cover `/api/*`.

## Vulnerable

```ts
// app/api/users/route.ts
import { admin } from '@/lib/supabase/admin';

export async function GET() {
  const { data } = await admin.from('profiles').select('*');
  return Response.json(data);
}
```

## Fixed

```ts
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  const { data } = await supabase.from('profiles').select('*').eq('id', user.id);
  return Response.json(data);
}
```

## False positives

This rule is a heuristic, which is why it is `medium` and does not fail CI by default. Health checks, public forms and OAuth callbacks are public on purpose. Mark them:

```ts
// supalint-ignore SUPA008
export function GET() {
  return Response.json({ ok: true });
}
```

If your project wraps auth in a helper with a different name, the fastest fix is a PR adding it to the list.

## References

- [Supabase: Server-side auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Next.js: Authentication](https://nextjs.org/docs/app/guides/authentication)
