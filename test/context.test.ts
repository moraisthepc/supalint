import * as childProcess from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDiskContext } from '../src/context.js';
import { supa003 } from '../src/rules/supa003-env-not-ignored.js';

vi.mock('node:child_process', { spy: true });

const dirs: string[] = [];
function folder() {
  const dir = mkdtempSync(join(tmpdir(), 'supalint-git-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.resetAllMocks();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('Git tracking in disk contexts', () => {
  it('finds tracked env files even after ignoring them, including scans inside a repository', async () => {
    const root = folder();
    const app = join(root, 'apps', 'web space');
    mkdirSync(app, { recursive: true });
    writeFileSync(join(root, '.env'), 'A=1');
    writeFileSync(join(app, '.env.local'), 'B=2');
    writeFileSync(join(app, '.env.example'), 'B=');
    const git = (...args: string[]) =>
      childProcess.execFileSync('git', args, { cwd: root, stdio: 'pipe' });
    git('init');
    git('add', '--', '.env', 'apps/web space/.env.local', 'apps/web space/.env.example');
    writeFileSync(join(root, '.gitignore'), '.env*\n');
    writeFileSync(join(app, '.gitignore'), '.env*\n');
    writeFileSync(join(app, '.env.untracked'), 'C=3');
    const calls = vi.mocked(childProcess.execFileSync).mockClear();
    const ctx = await createDiskContext(root);
    expect(calls).toHaveBeenCalledTimes(1);
    expect(ctx.isGitTracked('.env')).toBe(true);
    expect(ctx.isGitTracked('apps/web space/.env.local')).toBe(true);
    expect(ctx.isGitTracked('apps/web space/.env.untracked')).toBe(false);
    expect(supa003.check(ctx).map((f) => f.file)).toEqual(['.env', 'apps/web space/.env.local']);
    calls.mockClear();
    const nested = await createDiskContext(app);
    expect(calls).toHaveBeenCalledTimes(1);
    expect(nested.isGitTracked('.env.local')).toBe(true);
    expect(supa003.check(nested)).toMatchObject([{ file: '.env.local', severity: 'critical' }]);
  });

  it('skips the tracked check outside a Git repository', async () => {
    const root = folder();
    writeFileSync(join(root, '.env'), 'A=1');
    writeFileSync(join(root, '.gitignore'), '.env*');
    const ctx = await createDiskContext(root);
    expect(ctx.isGitTracked('.env')).toBe(false);
    expect(supa003.check(ctx)).toEqual([]);
  });

  it('continues scanning when Git is missing', async () => {
    const root = folder();
    writeFileSync(join(root, '.env'), 'A=1');
    writeFileSync(join(root, '.gitignore'), '.env*');
    vi.mocked(childProcess.execFileSync).mockImplementation(() => {
      throw Object.assign(new Error('spawn git ENOENT'), { code: 'ENOENT' });
    });
    const ctx = await createDiskContext(root);
    expect(ctx.read('.env')).toBe('A=1');
    expect(ctx.isGitTracked('.env')).toBe(false);
    expect(supa003.check(ctx)).toEqual([]);
  });
});
