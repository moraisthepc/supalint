import type { RawFinding, Rule } from '../types.js';
import { hasUseServerDirective, isCodeFile, stripJsComments } from '../utils/js.js';
import { lineOf } from '../utils/text.js';
import { hasAuthCheck } from './supa008-route-without-auth.js';

const EXPORTED_ASYNC_ACTION =
  /export\s+(?:default\s+)?async\s+function(?:\s+([A-Za-z_$][\w$]*))?\s*(?:<[^>]*>)?\s*\(|export\s+const\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*async\b/g;

export const supa012: Rule = {
  id: 'SUPA012',
  title: 'Server action without an authentication check',
  category: 'nextjs',
  severity: 'medium',
  description:
    "Server actions (`'use server'`) are public POST endpoints that anyone can invoke directly with arbitrary arguments, even if the button that calls them is hidden in the UI. A server action that never checks who is calling lets unauthenticated users trigger it, and with a service role client it can expose or mutate any user's data. This rule is a heuristic and currently checks for auth signals across the file; inline `'use server'` actions inside component bodies are not covered yet.",
  fix: "Check the caller at the top of the action (`const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error('Unauthorized')`). If the action is public on purpose (for example, a public contact form or sign-up action), add `// supalint-ignore SUPA012` above it.",
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      if (!isCodeFile(file)) continue;
      const code = ctx.read(file);
      if (!hasUseServerDirective(code)) continue;
      if (hasAuthCheck(code)) continue;

      const stripped = stripJsComments(code);
      for (const match of stripped.matchAll(EXPORTED_ASYNC_ACTION)) {
        const name = match[1] ?? match[2] ?? 'default';
        findings.push({
          file,
          line: lineOf(stripped, match.index ?? 0),
          message: `Server action "${name}" has no authentication check (no getUser/getSession/auth()/signature verification found).`,
        });
      }
    }
    return findings;
  },
};
