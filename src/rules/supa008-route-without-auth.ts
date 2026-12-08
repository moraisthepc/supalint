import type { RawFinding, Rule } from '../types.js';
import { stripJsComments } from '../utils/js.js';
import { lineOf } from '../utils/text.js';

const APP_ROUTE = /(^|\/)app\/(?:.+\/)?route\.[cm]?[jt]sx?$/;
const PAGES_API = /(^|\/)pages\/api\/.+\.[cm]?[jt]sx?$/;

/**
 * Signals that a handler checks who is calling. Kept deliberately broad: this rule is a heuristic
 * and a false negative is cheaper than training people to ignore it.
 */
export const AUTH_SIGNALS: RegExp[] = [
  /\.auth\s*\.\s*(?:getUser|getSession|getClaims)\s*\(/, // Supabase
  /\bgetUser\s*\(/,
  /\bgetSession\s*\(/,
  /\bgetClaims\s*\(/,
  /\bgetServerSession\s*\(/, // NextAuth v4
  /\bauth\s*\(\s*\)/, // NextAuth v5 / Clerk
  /\bcurrentUser\s*\(/, // Clerk
  /\bgetAuth\s*\(/, // Clerk / Firebase
  /\bgetToken\s*\(/, // next-auth/jwt
  /\bwithAuth\b/,
  /\bwithApiAuthRequired\b/, // Auth0
  /\bgetKindeServerSession\b/,
  /\bvalidateRequest\s*\(/, // Lucia
  /\brequire(?:Auth|User|Session|Admin)\s*\(/,
  /\bjwtVerify\s*\(/, // jose
  /\bjwt\s*\.\s*verify\s*\(/, // jsonwebtoken
  /\bverifyToken\s*\(/,
  /\bverifyIdToken\s*\(/, // Firebase admin
  /\bconstructEvent(?:Async)?\s*\(/, // Stripe webhook signature
  /\bverify(?:Webhook|Signature)\w*\s*\(/,
  /\bwebhooks?\s*\.\s*(?:verify|unwrap)\s*\(/i, // Standard Webhooks / Dodo
  /\bnew\s+Webhook\s*\([^)]*\)\s*\.\s*verify\s*\(/, // svix
  /\bwh\s*\.\s*verify\s*\(/, // svix, common variable name
  /\btimingSafeEqual\s*\(/,
  /\bCRON_SECRET\b/, // Vercel cron
  /headers(?:\(\))?\s*\.\s*get\s*\(\s*['"`]authorization['"`]/i,
  /\.headers\s*\.\s*authorization\b/i, // pages router
];

const HANDLER_EXPORT =
  /export\s+(?:async\s+)?(?:function\s+(GET|POST|PUT|PATCH|DELETE)\b|const\s+(GET|POST|PUT|PATCH|DELETE)\b)|export\s+default\b/g;

export function hasAuthCheck(code: string): boolean {
  const stripped = stripJsComments(code);
  return AUTH_SIGNALS.some((re) => re.test(stripped));
}

export const supa008: Rule = {
  id: 'SUPA008',
  title: 'API route without an authentication check',
  category: 'nextjs',
  severity: 'medium',
  description:
    "Route handlers and API routes are public URLs. A handler that never checks who is calling lets anyone trigger it, and if it uses a service role client it can leak or modify any user's data. This rule is a heuristic: health checks, public forms and webhooks may be public on purpose.",
  fix: "Check the user at the top of the handler (`const { data: { user } } = await supabase.auth.getUser(); if (!user) return new Response('Unauthorized', { status: 401 })`). For webhooks, verify the provider signature. If the route is public on purpose, add `// supalint-ignore SUPA008` above the handler.",
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      const isAppRoute = APP_ROUTE.test(file);
      if (!isAppRoute && !PAGES_API.test(file)) continue;
      const code = ctx.read(file);
      if (hasAuthCheck(code)) continue;

      const stripped = stripJsComments(code);
      const handlers = [...stripped.matchAll(HANDLER_EXPORT)];
      if (handlers.length === 0) continue;
      const first = handlers[0];
      const methods = handlers.map((m) => m[1] ?? m[2]).filter((m): m is string => Boolean(m));
      const label =
        isAppRoute && methods.length > 0 ? methods.join(', ') + ' handler' : 'API route';
      findings.push({
        file,
        line: lineOf(stripped, first?.index ?? 0),
        message: `${label} has no authentication check (no getUser/getSession/auth()/signature verification found).`,
      });
    }
    return findings;
  },
};
