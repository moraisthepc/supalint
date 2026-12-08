import { fileURLToPath } from 'node:url';
import { createMemoryContext } from '../src/context.js';
import { rules } from '../src/rules/index.js';
import { runRules } from '../src/scanner.js';
import type { Finding, SupalintConfig } from '../src/types.js';

export const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));

/** Runs a single rule against an in-memory project and returns its findings. */
export function check(
  ruleId: string,
  files: Record<string, string>,
  config: SupalintConfig = {},
): Finding[] {
  const rule = rules.find((r) => r.id === ruleId);
  if (!rule) throw new Error(`Unknown rule ${ruleId}`);
  return runRules(createMemoryContext(files), config, [rule]).findings;
}

/** Shorthand for a migration file. */
export function migration(sql: string): Record<string, string> {
  return { 'supabase/migrations/20240101000000_test.sql': sql };
}

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Builds an unsigned, fake Supabase-style JWT with the given role. */
export function fakeJwt(role: string): string {
  return [
    b64({ alg: 'HS256', typ: 'JWT' }),
    b64({ iss: 'supabase', ref: 'test', role, iat: 1700000000, exp: 2000000000 }),
    'ZmFrZS1zaWduYXR1cmUtbm90LWEtcmVhbC1rZXk',
  ].join('.');
}

/** Built at runtime so the repository never contains a string shaped like a real secret key. */
export const FAKE_SB_SECRET = ['sb', 'secret', 'FAKEfakeFAKEfake1234567890'].join('_');
