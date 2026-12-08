import type { RawFinding, Rule } from '../types.js';
import { JWT_PATTERN, SUPABASE_SECRET_KEY_PATTERN, jwtRole } from '../utils/jwt.js';
import { isEnvFile, matchLines } from './helpers.js';

/** Files that can contain a pasted key and end up in git. */
const TEXT_FILE = /\.(?:[cm]?[jt]sx?|json|sql|ya?ml|toml|md|html|vue|svelte|astro|py|sh)$/i;

export const supa002: Rule = {
  id: 'SUPA002',
  title: 'Hardcoded Supabase service role key',
  category: 'secrets',
  severity: 'critical',
  description:
    'A Supabase key whose JWT payload has "role": "service_role" (or a new-style sb_secret_ key) is written directly in a file that is committed to git. Anyone with access to the repository, its forks or its history can use it to bypass Row Level Security.',
  fix: 'Rotate the key in the Supabase dashboard (Project Settings → API), then load it from an environment variable that is only available on the server.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const file of ctx.files) {
      if (isEnvFile(file)) {
        // A real .env that git ignores is the right place for the key.
        if (ctx.isGitIgnored(file)) continue;
      } else if (!TEXT_FILE.test(file)) {
        continue;
      }
      const text = ctx.read(file);

      for (const { line, match } of matchLines(text, JWT_PATTERN)) {
        if (jwtRole(match) !== 'service_role') continue;
        findings.push({
          file,
          line,
          message: 'Hardcoded JWT with "role": "service_role". This key bypasses all RLS policies.',
        });
      }
      for (const { line } of matchLines(text, SUPABASE_SECRET_KEY_PATTERN)) {
        findings.push({
          file,
          line,
          message:
            'Hardcoded Supabase secret key (sb_secret_...). This key bypasses all RLS policies.',
        });
      }
    }
    return findings;
  },
};
