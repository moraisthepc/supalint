import { describe, expect, it } from 'vitest';
import { ConfigError, validateConfig } from '../src/config.js';
import { createMemoryContext } from '../src/context.js';
import { isSuppressedByComment, runRules } from '../src/scanner.js';
import { shouldFail } from '../src/severity.js';
import type { Rule } from '../src/types.js';
import { migration } from './helpers.js';

const PROJECT = {
  ...migration('create table a (id int);\ncreate table b (id int); -- supalint-ignore SUPA004\n'),
  'app/api/x/route.ts': 'export function GET() { return new Response(); }',
  'scripts/app/api/y/route.ts': 'export function GET() { return new Response(); }',
};

describe('runRules', () => {
  it('fills in severity, fix and docs from the rule metadata', () => {
    const { findings } = runRules(createMemoryContext(PROJECT));
    const supa004 = findings.find((f) => f.ruleId === 'SUPA004');
    expect(supa004).toMatchObject({
      severity: 'critical',
      file: 'supabase/migrations/20240101000000_test.sql',
      line: 1,
      docsUrl: 'https://github.com/moraisthepc/supalint/blob/main/docs/rules/SUPA004.md',
    });
    expect(supa004?.fix).toBeTruthy();
  });

  it('honours supalint-ignore comments', () => {
    const { findings } = runRules(createMemoryContext(PROJECT));
    expect(findings.filter((f) => f.ruleId === 'SUPA004')).toHaveLength(1);
  });

  it('honours ignoreRules, ignorePaths and severity overrides from the config', () => {
    const { findings } = runRules(createMemoryContext(PROJECT), {
      ignoreRules: ['SUPA004'],
      ignorePaths: ['scripts/**'],
      severity: { SUPA008: 'low' },
    });
    expect(findings.map((f) => `${f.ruleId} ${f.severity} ${f.file}`)).toEqual([
      'SUPA008 low app/api/x/route.ts',
    ]);
  });

  it('sorts by severity, then file, then line', () => {
    const { findings } = runRules(createMemoryContext(PROJECT));
    const severities = findings.map((f) => f.severity);
    expect(severities).toEqual([...severities].sort((a, b) => order(a) - order(b)));
  });

  it('keeps going when a rule throws, and reports the error', () => {
    const broken: Rule = {
      id: 'SUPA999',
      title: 'Broken',
      category: 'secrets',
      severity: 'low',
      description: '',
      fix: '',
      check: () => {
        throw new Error('boom');
      },
    };
    const result = runRules(createMemoryContext(PROJECT), {}, [broken]);
    expect(result.errors).toEqual([{ ruleId: 'SUPA999', message: 'boom' }]);
  });

  it('removes exact duplicates', () => {
    const dup: Rule = {
      id: 'SUPA998',
      title: 'Dup',
      category: 'secrets',
      severity: 'low',
      description: '',
      fix: '',
      check: () => [
        { file: 'a.ts', line: 1, message: 'same' },
        { file: 'a.ts', line: 1, message: 'same' },
      ],
    };
    expect(runRules(createMemoryContext({ 'a.ts': '' }), {}, [dup]).findings).toHaveLength(1);
  });
});

function order(s: string): number {
  return ['critical', 'high', 'medium', 'low'].indexOf(s);
}

describe('isSuppressedByComment', () => {
  const lines = ['const a = 1; // supalint-ignore', '// supalint-ignore SUPA002', 'const b = 2;'];
  it('supports bare comments on the same line', () => {
    expect(isSuppressedByComment(lines, 1, 'SUPA001')).toBe(true);
  });
  it('supports comments on the line above, scoped to rule IDs', () => {
    expect(isSuppressedByComment(lines, 3, 'SUPA002')).toBe(true);
    expect(isSuppressedByComment(lines, 3, 'SUPA001')).toBe(false);
  });
});

describe('validateConfig', () => {
  it('accepts a full config', () => {
    expect(
      validateConfig({
        ignoreRules: ['SUPA009'],
        ignorePaths: ['x/**'],
        severity: { SUPA008: 'low' },
        failOn: 'critical',
      }),
    ).toEqual({
      ignoreRules: ['SUPA009'],
      ignorePaths: ['x/**'],
      severity: { SUPA008: 'low' },
      failOn: 'critical',
    });
  });

  it.each([
    [[], 'JSON object'],
    [{ ignoreRule: [] }, 'unknown option "ignoreRule"'],
    [{ ignoreRules: 'SUPA001' }, 'array of strings'],
    [{ severity: { SUPA001: 'urgent' } }, 'must be one of'],
    [{ failOn: 'warning' }, '"failOn"'],
  ])('rejects %j', (raw, message) => {
    expect(() => validateConfig(raw)).toThrow(ConfigError);
    expect(() => validateConfig(raw)).toThrow(message);
  });
});

describe('shouldFail', () => {
  const f = (severity: 'critical' | 'high' | 'medium' | 'low') => ({
    ruleId: 'X',
    severity,
    message: '',
    fix: '',
    docsUrl: '',
  });
  it('fails at or above the threshold only', () => {
    expect(shouldFail([f('medium')], 'high')).toBe(false);
    expect(shouldFail([f('high')], 'high')).toBe(true);
    expect(shouldFail([f('critical')], 'high')).toBe(true);
    expect(shouldFail([f('low')], 'low')).toBe(true);
    expect(shouldFail([f('critical')], 'none')).toBe(false);
  });
});
