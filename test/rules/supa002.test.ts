import { describe, expect, it } from 'vitest';
import { FAKE_SB_SECRET, check, fakeJwt } from '../helpers.js';

describe('SUPA002 hardcoded service role key', () => {
  it('flags a hardcoded JWT whose role is service_role', () => {
    const findings = check('SUPA002', {
      'lib/admin.ts': `const a = 1;\nconst key = '${fakeJwt('service_role')}';\n`,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ file: 'lib/admin.ts', line: 2, severity: 'critical' });
  });

  it('flags new-style sb_secret_ keys', () => {
    const findings = check('SUPA002', { 'scripts/seed.js': `const k = "${FAKE_SB_SECRET}";` });
    expect(findings).toHaveLength(1);
  });

  it('flags service keys in committed .env files and in .env.example', () => {
    const jwt = fakeJwt('service_role');
    const findings = check('SUPA002', {
      '.env.example': `SUPABASE_SERVICE_ROLE_KEY=${jwt}\n`,
      'apps/web/.env': `SUPABASE_SERVICE_ROLE_KEY=${jwt}\n`,
    });
    expect(findings.map((f) => f.file).sort()).toEqual(['.env.example', 'apps/web/.env']);
  });

  it('does not flag a service key in a git-ignored .env file', () => {
    expect(
      check('SUPA002', {
        '.gitignore': '.env*\n!.env.example\n',
        '.env.local': `SUPABASE_SERVICE_ROLE_KEY=${fakeJwt('service_role')}\n`,
      }),
    ).toEqual([]);
  });

  it('does not flag anon keys or unrelated JWTs', () => {
    expect(
      check('SUPA002', {
        'lib/client.ts': `const anon = '${fakeJwt('anon')}';\nconst other = '${fakeJwt('authenticated')}';`,
      }),
    ).toEqual([]);
  });

  it('does not flag strings that only look like JWTs', () => {
    expect(
      check('SUPA002', {
        'lib/x.ts': "const s = 'eyJnotreallyjson.eyJalsonotjson.signaturehere';",
      }),
    ).toEqual([]);
  });

  it('ignores binary-ish and unknown file types', () => {
    expect(check('SUPA002', { 'public/logo.svg': fakeJwt('service_role') })).toEqual([]);
  });
});
