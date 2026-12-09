import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { main } from '../src/run.js';
import { FIXTURES, fakeJwt } from './helpers.js';

async function run(...args: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await main(['node', 'supalint', ...args], {
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
  });
  return { code, stdout, stderr };
}

const vulnerable = join(FIXTURES, 'vulnerable');
const secure = join(FIXTURES, 'secure');
const tmp = mkdtempSync(join(tmpdir(), 'supalint-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('cli', () => {
  it('exits 1 when findings reach the default threshold (high)', async () => {
    const { code, stdout } = await run(vulnerable, '--no-color');
    expect(code).toBe(1);
    expect(stdout).toContain('CRITICAL');
  });

  it('exits 0 on a clean project', async () => {
    const { code, stdout } = await run(secure, '--no-color');
    expect(code).toBe(0);
    expect(stdout).toContain('No problems found');
  });

  it('respects --fail-on', async () => {
    expect((await run(vulnerable, '--fail-on', 'none')).code).toBe(0);
    expect(
      (
        await run(
          vulnerable,
          '--fail-on',
          'low',
          '--ignore-rules',
          'SUPA001,SUPA002,SUPA003,SUPA004,SUPA005,SUPA006,SUPA007,SUPA008,SUPA010',
        )
      ).code,
    ).toBe(1);
    expect(
      (
        await run(
          vulnerable,
          '--fail-on',
          'critical',
          '--ignore-rules',
          'SUPA001,SUPA002,SUPA003,SUPA004,SUPA005,SUPA010',
        )
      ).code,
    ).toBe(0);
  });

  it('rejects invalid options with exit code 2', async () => {
    expect((await run('--fail-on', 'urgent')).code).toBe(2);
    expect((await run('--format', 'xml')).code).toBe(2);
  });

  it('prints JSON with --format json', async () => {
    const { stdout } = await run(vulnerable, '--format', 'json', '--fail-on', 'none');
    expect(JSON.parse(stdout).summary.total).toBe(14);
  });

  it('writes SARIF to a file with --output and prints a summary on stderr', async () => {
    const out = join(tmp, 'report.sarif');
    const { code, stdout, stderr } = await run(vulnerable, '-f', 'sarif', '-o', out);
    expect(code).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toContain('14 finding(s)');
    expect(JSON.parse(readFileSync(out, 'utf8')).version).toBe('2.1.0');
  });

  it('reads supalint.config.json from the scanned directory', async () => {
    const dir = mkdtempSync(join(tmp, 'cfg-'));
    writeFileSync(join(dir, '.env'), 'A=1');
    writeFileSync(join(dir, 'supalint.config.json'), JSON.stringify({ ignoreRules: ['SUPA003'] }));
    expect((await run(dir)).code).toBe(0);
  });

  it('reports a broken config with exit code 2', async () => {
    const dir = mkdtempSync(join(tmp, 'bad-'));
    writeFileSync(join(dir, 'supalint.config.json'), '{ nope');
    const { code, stderr } = await run(dir);
    expect(code).toBe(2);
    expect(stderr).toContain('Could not parse');
  });

  it('requires --url and --anon-key for --live and refuses service keys', async () => {
    expect((await run(secure, '--live')).code).toBe(2);
    const { code, stderr } = await run(
      secure,
      '--live',
      '--url',
      'https://abc.supabase.co',
      '--anon-key',
      fakeJwt('service_role'),
      '--no-color',
    );
    expect(code).toBe(2);
    expect(stderr).toContain('Only run it against projects you own');
    expect(stderr).toContain('service role');
  });

  it('lists rules', async () => {
    const { code, stdout } = await run('--list-rules', '--no-color');
    expect(code).toBe(0);
    expect(stdout).toContain('SUPA001');
    expect(stdout).toContain('SUPA011');
  });
});
