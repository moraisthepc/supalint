import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatJson, formatPretty, formatSarif } from '../src/reporters/index.js';
import { allRuleMeta } from '../src/rules/index.js';
import { scan } from '../src/scanner.js';
import { FIXTURES } from './helpers.js';

const vulnerable = await scan(join(FIXTURES, 'vulnerable'));
const secure = await scan(join(FIXTURES, 'secure'));

describe('pretty reporter', () => {
  it('groups by severity and ends with a summary', () => {
    const out = formatPretty(vulnerable, { color: false });
    const critical = out.indexOf(' CRITICAL (');
    const high = out.indexOf(' HIGH (');
    const low = out.indexOf(' LOW (');
    expect(critical).toBeGreaterThan(-1);
    expect(critical).toBeLessThan(high);
    expect(high).toBeLessThan(low);
    expect(out).toMatch(/✖ 16 problems \(7 critical, 3 high, 5 medium, 1 low\)/);
    expect(out).toContain('supabase/migrations/20240101000000_init.sql:20');
    expect(out).toContain('Fix:');
    expect(out).toContain('Docs: https://github.com/moraisthepc/supalint/blob/main/docs/rules/');
  });

  it('prints source snippets when a line reader is given', () => {
    const out = formatPretty(vulnerable, { color: false, readLine: () => 'the source line' });
    expect(out).toContain('│ the source line');
  });

  it('says so when there is nothing to report', () => {
    expect(formatPretty(secure, { color: false })).toContain('✔ No problems found.');
  });
});

describe('json reporter', () => {
  it('produces a parseable report with a summary', () => {
    const json = JSON.parse(formatJson(vulnerable, '1.2.3'));
    expect(json.tool).toEqual({ name: 'supalint', version: '1.2.3' });
    expect(json.summary).toMatchObject({ total: 16, critical: 7, high: 3, medium: 5, low: 1 });
    expect(json.findings[0]).toMatchObject({
      ruleId: expect.stringMatching(/^SUPA\d{3}$/),
      severity: 'critical',
      file: expect.any(String),
      line: expect.any(Number),
      message: expect.any(String),
      fix: expect.any(String),
      docsUrl: expect.any(String),
    });
  });
});

describe('sarif reporter', () => {
  const sarif = JSON.parse(formatSarif(vulnerable, '1.2.3'));
  const run = sarif.runs[0];

  it('is SARIF 2.1.0 with every rule described', () => {
    expect(sarif.version).toBe('2.1.0');
    expect(run.tool.driver.name).toBe('supalint');
    expect(run.tool.driver.rules.map((r: { id: string }) => r.id)).toEqual(
      allRuleMeta.map((r) => r.id),
    );
    for (const rule of run.tool.driver.rules) {
      expect(rule.helpUri).toMatch(/docs\/rules\/SUPA\d{3}\.md$/);
      expect(Number(rule.properties['security-severity'])).toBeGreaterThan(0);
    }
  });

  it('makes URIs relative to baseDir so GitHub can find files in subfolders', () => {
    const nested = JSON.parse(formatSarif(vulnerable, '1.2.3', { baseDir: FIXTURES }));
    const uri = nested.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri;
    expect(uri).toMatch(/^vulnerable\/[^\\]+$/);
  });

  it('maps severities to SARIF levels and includes locations', () => {
    expect(run.results).toHaveLength(16);
    const levels = new Set(run.results.map((r: { level: string }) => r.level));
    expect(levels).toEqual(new Set(['error', 'warning', 'note']));
    const result = run.results[0];
    expect(result.locations[0].physicalLocation.artifactLocation.uri).not.toContain('\\');
    expect(result.locations[0].physicalLocation.region.startLine).toBeGreaterThan(0);
    expect(run.tool.driver.rules[result.ruleIndex].id).toBe(result.ruleId);
  });
});
