# SUPA012: Server action without an authentication check

| Severity | Category |
| -------- | -------- |
| medium   | nextjs   |

## What it detects

Files with a top-level `'use server'` directive that export `async` server action functions without any of the usual authentication or verification calls anywhere in the file. It reuses the same auth-signal heuristic as [SUPA008](SUPA008.md) (`supabase.auth.getUser()`, `getClaims()`, `getSession()`, `getServerSession()`, `auth()`, `currentUser()`, `requireAuth()`, JWT/webhook verification, etc.).

Calls inside comments do not count. The full list lives in [`src/rules/supa008-route-without-auth.ts`](../../src/rules/supa008-route-without-auth.ts).

## Why it matters

Server actions are public HTTP `POST` endpoints. Even if the button that triggers an action is only rendered for signed-in users or admins, anyone can invoke the endpoint directly with arbitrary arguments. If the action skips authentication and uses a service role client or privileged operation, unauthenticated callers can read or mutate data.

## Vulnerable

```ts
// app/actions.ts
'use server';

import { admin } from '@/lib/supabase/admin';

export async function deleteInvoice(id: string) {
  await admin.from('invoices').delete().eq('id', id);
}
```

## Fixed

```ts
// app/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';

export async function deleteInvoice(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  await supabase.from('invoices').delete().eq('id', id);
}
```

## False positives & limits

- This rule is a heuristic, so it is `medium` and does not fail CI by default. Public forms (such as contact or sign-up actions) may skip authentication intentionally — silence them with:

```ts
'use server';

// supalint-ignore SUPA012
export async function submitContactForm(formData: FormData) {
  // ...
}
```

- Auth checks are currently detected at the **file** level (matching SUPA008): if one action in a file checks auth, other actions in the same file are not flagged.
- Inline `'use server'` actions declared inside component functions are not covered yet.
- If your project wraps auth in a custom helper name, consider opening a PR to add it to `AUTH_SIGNALS` in `supa008-route-without-auth.ts`.

## References

- [Next.js: Data Security & Server Actions](https://nextjs.org/docs/app/guides/data-security)
- [Supabase: Server-side auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)
