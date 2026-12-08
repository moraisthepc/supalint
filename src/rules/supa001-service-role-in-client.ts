import type { RawFinding, Rule } from '../types.js';
import { isClientFile, isCodeFile, stripJsComments } from '../utils/js.js';
import { lineOf } from '../utils/text.js';
import { isEnvFile, matchLines } from './helpers.js';
import { findServiceClientCalls } from './supa010-service-client-in-component.js';

/** NEXT_PUBLIC_ variables are inlined into the browser bundle by Next.js. */
const PUBLIC_SECRET_VAR =
  /\bNEXT_PUBLIC_[A-Z0-9_]*(?:SERVICE_ROLE|SERVICE_KEY|SUPABASE_SECRET|SB_SECRET)[A-Z0-9_]*\b/g;

/** Server-only Supabase secrets referenced by name. */
const SERVER_SECRET_VAR =
  /\b(?:SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY|SUPABASE_SERVICE_KEY|SUPABASE_SECRET_KEY)\b/g;

export const supa001: Rule = {
  id: 'SUPA001',
  title: 'Supabase service role key exposed to the browser',
  category: 'secrets',
  severity: 'critical',
  description:
    'The service_role key (or the newer sb_secret_ key) bypasses Row Level Security and has full access to your database. If it is referenced in client-side code or stored in a NEXT_PUBLIC_ variable, it is shipped to every visitor and anyone can read, change or delete all of your data.',
  fix: 'Only use the service role key in server-only code (route handlers, server actions, edge functions). Never prefix it with NEXT_PUBLIC_. If it was ever exposed, rotate it in the Supabase dashboard.',
  check(ctx) {
    const findings: RawFinding[] = [];

    for (const file of ctx.files) {
      const isCode = isCodeFile(file);
      if (!isCode && !isEnvFile(file)) continue;
      const text = ctx.read(file);

      // 1. NEXT_PUBLIC_*SERVICE_ROLE* anywhere (code or env files).
      const scanText = isCode ? stripJsComments(text) : text;
      for (const { line, match } of matchLines(scanText, PUBLIC_SECRET_VAR)) {
        findings.push({
          file,
          line,
          message: `"${match}" is a NEXT_PUBLIC_ variable, so its value is bundled into client-side JavaScript.`,
          fix: `Rename it without the NEXT_PUBLIC_ prefix (e.g. SUPABASE_SERVICE_ROLE_KEY), read it only on the server, and rotate the key in the Supabase dashboard.`,
        });
      }

      if (!isCode) continue;

      // 2. next.config `env: { SUPABASE_SERVICE_ROLE_KEY: ... }` also inlines into the bundle.
      if (/(^|\/)next\.config\.[cm]?[jt]s$/.test(file)) {
        const envBlock = /\benv\s*:\s*\{([^}]*)\}/s.exec(scanText);
        if (envBlock) {
          const blockStart = envBlock.index + envBlock[0].indexOf('{');
          // Only the keys matter: `KEY: process.env.KEY` would otherwise match twice.
          const ENV_KEY = new RegExp(String.raw`(?:${SERVER_SECRET_VAR.source})(?=['"]?\s*:)`, 'g');
          for (const m of (envBlock[1] ?? '').matchAll(ENV_KEY)) {
            findings.push({
              file,
              line: lineOf(scanText, blockStart + 1 + (m.index ?? 0)),
              message: `"${m[0]}" is listed in next.config "env", which inlines its value into the browser bundle.`,
              fix: 'Remove it from the "env" block of next.config. Server code can read process.env directly.',
            });
          }
        }
      }

      // 3. Service role key referenced from a client component.
      if (isClientFile(file, text)) {
        const serviceCalls = findServiceClientCalls(text);
        for (const m of scanText.matchAll(SERVER_SECRET_VAR)) {
          const offset = m.index ?? 0;
          // Already reported by SUPA010 when it is an argument of createClient().
          if (serviceCalls.some((c) => offset > c.start && offset < c.end)) continue;
          findings.push({
            file,
            line: lineOf(scanText, offset),
            message: `"${m[0]}" is referenced in a client component. Client code must never handle the service role key.`,
          });
        }
      }
    }
    return findings;
  },
};
