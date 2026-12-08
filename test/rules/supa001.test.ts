import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

describe('SUPA001 service role key exposed to the browser', () => {
  it('flags NEXT_PUBLIC_ service role variables in env files', () => {
    const findings = check('SUPA001', {
      '.env.local': 'NEXT_PUBLIC_SUPABASE_URL=x\nNEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=abc\n',
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ file: '.env.local', line: 2, severity: 'critical' });
  });

  it('flags NEXT_PUBLIC_ service role variables in server code too (they are still inlined)', () => {
    const findings = check('SUPA001', {
      'lib/admin.ts': 'export const key = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_KEY;',
    });
    expect(findings).toHaveLength(1);
  });

  it('flags the service role key referenced in a "use client" file', () => {
    const findings = check('SUPA001', {
      'app/page.tsx': `"use client";\nconst k = process.env.SUPABASE_SERVICE_ROLE_KEY;\n`,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.line).toBe(2);
  });

  it('flags components that use hooks and reference the service key', () => {
    const findings = check('SUPA001', {
      'src/components/Panel.tsx':
        "import { useState } from 'react';\nexport function P() { const [k] = useState(process.env.SUPABASE_SERVICE_ROLE_KEY); return k; }",
    });
    expect(findings).toHaveLength(1);
  });

  it('flags server secrets listed in next.config env, once per key', () => {
    const findings = check('SUPA001', {
      'next.config.js':
        'module.exports = {\n  env: {\n    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,\n  },\n};',
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.line).toBe(3);
  });

  it('does not flag the service key in server-only code', () => {
    expect(
      check('SUPA001', {
        'lib/admin.ts': "import 'server-only';\nconst k = process.env.SUPABASE_SERVICE_ROLE_KEY;",
        'app/api/x/route.ts': 'const k = process.env.SUPABASE_SERVICE_ROLE_KEY;',
      }),
    ).toEqual([]);
  });

  it('does not flag anon / publishable keys or a server .env', () => {
    expect(
      check('SUPA001', {
        '.env': 'SUPABASE_SERVICE_ROLE_KEY=abc\nNEXT_PUBLIC_SUPABASE_ANON_KEY=def\n',
        'app/page.tsx': '"use client";\nconst k = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;',
      }),
    ).toEqual([]);
  });

  it('ignores mentions inside comments', () => {
    expect(
      check('SUPA001', {
        'app/page.tsx': '"use client";\n// never use SUPABASE_SERVICE_ROLE_KEY here\n',
      }),
    ).toEqual([]);
  });

  it('leaves createClient(…service key…) to SUPA010', () => {
    expect(
      check('SUPA001', {
        'app/page.tsx':
          '"use client";\nconst s = createClient(\n  url,\n  process.env.SUPABASE_SERVICE_ROLE_KEY!,\n);',
      }),
    ).toEqual([]);
  });

  it('does not treat components without hooks as client code', () => {
    expect(
      check('SUPA001', {
        'components/ServerList.tsx':
          'export async function List() { const k = process.env.SUPABASE_SERVICE_ROLE_KEY; return null; }',
      }),
    ).toEqual([]);
  });
});
