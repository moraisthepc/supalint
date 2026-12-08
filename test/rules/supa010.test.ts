import { describe, expect, it } from 'vitest';
import { FAKE_SB_SECRET, check } from '../helpers.js';

describe('SUPA010 service client in a client component', () => {
  it('flags createClient with the service key in a "use client" file', () => {
    const findings = check('SUPA010', {
      'app/admin/page.tsx':
        "'use client';\nimport { createClient } from '@supabase/supabase-js';\n\nconst supabase = createClient(\n  process.env.NEXT_PUBLIC_SUPABASE_URL!,\n  process.env.SUPABASE_SERVICE_ROLE_KEY!,\n);",
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 4, severity: 'critical' });
  });

  it('flags variables named like a service key and sb_secret_ literals', () => {
    const findings = check('SUPA010', {
      'components/A.tsx': '"use client";\nconst a = createClient(url, serviceRoleKey);',
      'components/B.tsx': `"use client";\nconst b = createBrowserClient(url, "${FAKE_SB_SECRET}");`,
    });
    expect(findings).toHaveLength(2);
  });

  it('handles generic type arguments', () => {
    expect(
      check('SUPA010', {
        'app/page.tsx':
          '"use client";\nconst s = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);',
      }),
    ).toHaveLength(1);
  });

  it('does not flag anon clients in client components', () => {
    expect(
      check('SUPA010', {
        'app/page.tsx':
          '"use client";\nconst s = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);',
      }),
    ).toEqual([]);
  });

  it('does not flag service clients in server code', () => {
    expect(
      check('SUPA010', {
        'lib/admin.ts':
          'export const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);',
        'app/api/x/route.ts':
          'const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!);',
      }),
    ).toEqual([]);
  });

  it('does not flag a "use client" string that is not the directive', () => {
    expect(
      check('SUPA010', {
        'lib/x.ts':
          "import a from 'b';\nconst note = 'use client';\nconst s = createClient(url, serviceRoleKey);",
      }),
    ).toEqual([]);
  });
});
