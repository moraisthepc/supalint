import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

describe('SUPA003 .env file not ignored by git', () => {
  it('flags env files when there is no .gitignore', () => {
    const findings = check('SUPA003', { '.env': 'A=1', '.env.local': 'B=2' });
    expect(findings.map((f) => f.file)).toEqual(['.env', '.env.local']);
    expect(findings[0]?.severity).toBe('high');
  });

  it('flags env files that the .gitignore does not cover', () => {
    const findings = check('SUPA003', {
      '.gitignore': '.env\nnode_modules\n',
      '.env': 'A=1',
      '.env.production': 'B=2',
    });
    expect(findings.map((f) => f.file)).toEqual(['.env.production']);
  });

  it('respects negations', () => {
    const findings = check('SUPA003', {
      '.gitignore': '.env*\n!.env.local\n',
      '.env.local': 'A=1',
    });
    expect(findings).toHaveLength(1);
  });

  it('does not flag templates such as .env.example', () => {
    expect(check('SUPA003', { '.env.example': 'A=', '.env.sample': 'A=' })).toEqual([]);
  });

  it('does not flag ignored env files, including via nested .gitignore files', () => {
    expect(
      check('SUPA003', {
        '.gitignore': '.env*.local\n',
        '.env.local': 'A=1',
        'apps/web/.gitignore': '.env\n',
        'apps/web/.env': 'A=1',
      }),
    ).toEqual([]);
  });

  it('does not flag files that merely contain "env" in their name', () => {
    expect(check('SUPA003', { 'src/env.ts': 'export {}', 'environment.json': '{}' })).toEqual([]);
  });
});
