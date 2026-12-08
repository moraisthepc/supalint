import type { RawFinding, Rule } from '../types.js';
import { isClientFile, stripJsComments } from '../utils/js.js';
import { lineOf, matchParen } from '../utils/text.js';

const CREATE_CLIENT =
  /\b(createClient|createBrowserClient|createServerClient)\s*(?:<[^>()]*>)?\s*\(/g;
const SERVICE_KEY_REFERENCE =
  /service[_-]?role|service[_-]?key|SUPABASE_SECRET|sb_secret_|secretKey|adminKey/i;

export interface ServiceClientCall {
  fn: string;
  line: number;
  /** Offsets of the argument list in the comment-stripped code. */
  start: number;
  end: number;
}

/** Finds Supabase client constructors whose arguments reference a service role / secret key. */
export function findServiceClientCalls(code: string): ServiceClientCall[] {
  const stripped = stripJsComments(code);
  const calls: ServiceClientCall[] = [];
  for (const m of stripped.matchAll(CREATE_CLIENT)) {
    const open = (m.index ?? 0) + m[0].length - 1;
    const close = matchParen(stripped, open);
    if (close === -1) continue;
    const args = stripped.slice(open + 1, close);
    if (!SERVICE_KEY_REFERENCE.test(args)) continue;
    calls.push({
      fn: m[1] ?? 'createClient',
      line: lineOf(stripped, m.index ?? 0),
      start: open,
      end: close,
    });
  }
  return calls;
}

export const supa010: Rule = {
  id: 'SUPA010',
  title: 'Supabase client created with the service key in a client component',
  category: 'nextjs',
  severity: 'critical',
  description:
    'A Supabase client built with the service role key ignores every RLS policy. When that client lives in a "use client" component, the key is sent to the browser and every visitor gets admin access to the database.',
  fix: 'In client components, create the client with the anon/publishable key only (createBrowserClient from @supabase/ssr). Move admin operations to a route handler or server action that checks the user first.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      const code = ctx.read(file);
      if (!isClientFile(file, code)) continue;
      for (const call of findServiceClientCalls(code)) {
        findings.push({
          file,
          line: call.line,
          message: `${call.fn}() is called with a service role / secret key inside a client component.`,
        });
      }
    }
    return findings;
  },
};
