import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rules } from '../src/rules/index.js';
import { scan } from '../src/scanner.js';
import { FIXTURES } from './helpers.js';

describe('fixture projects', () => {
  it('the vulnerable project triggers every static rule', async () => {
    const result = await scan(join(FIXTURES, 'vulnerable'));
    const triggered = new Set(result.findings.map((f) => f.ruleId));
    for (const rule of rules) {
      expect(triggered, `${rule.id} did not fire on the vulnerable fixture`).toContain(rule.id);
    }
    expect(result.errors).toEqual([]);
  });

  it('the vulnerable project report is stable', async () => {
    const result = await scan(join(FIXTURES, 'vulnerable'));
    const summary = result.findings.map((f) => `${f.severity} ${f.ruleId} ${f.file}:${f.line}`);
    expect(summary).toMatchInlineSnapshot(`
      [
        "critical SUPA001 .env.local:3",
        "critical SUPA010 app/dashboard/page.tsx:6",
        "critical SUPA001 components/AdminPanel.tsx:4",
        "critical SUPA002 lib/supabase-admin.ts:4",
        "critical SUPA001 next.config.js:5",
        "critical SUPA005 supabase/migrations/20240101000000_init.sql:10",
        "critical SUPA004 supabase/migrations/20240101000000_init.sql:20",
        "high SUPA003 .env.local:1",
        "high SUPA012 app/api/cors/route.ts:6",
        "high SUPA006 supabase/migrations/20240101000000_init.sql:27",
        "medium SUPA008 app/api/cors/route.ts:1",
        "medium SUPA008 app/api/users/route.ts:3",
        "medium SUPA008 pages/api/export.ts:4",
        "medium SUPA005 supabase/migrations/20240101000000_init.sql:14",
        "medium SUPA007 supabase/migrations/20240101000000_init.sql:38",
        "low SUPA009 next.config.js:1",
      ]
    `);
  });

  it('the secure project triggers nothing', async () => {
    const result = await scan(join(FIXTURES, 'secure'));
    expect(result.findings).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.filesScanned).toBeGreaterThan(5);
  });
});
