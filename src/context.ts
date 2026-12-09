import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ignore, { type Ignore } from 'ignore';
import { glob } from 'tinyglobby';
import type { ProjectContext } from './types.js';

/** Folders that never contain source the user wrote. */
export const DEFAULT_IGNORES = [
  '**/node_modules/**',
  '**/.git/**',
  '**/.next/**',
  '**/.vercel/**',
  '**/.turbo/**',
  '**/.svelte-kit/**',
  '**/.output/**',
  '**/.cache/**',
  '**/dist/**',
  '**/build/**',
  '**/out/**',
  '**/coverage/**',
  '**/supabase/.temp/**',
  '**/supabase/.branches/**',
  '**/package-lock.json',
  '**/pnpm-lock.yaml',
  '**/yarn.lock',
  '**/bun.lock',
  '**/*.min.js',
];

const SCANNABLE =
  /\.(?:[cm]?[jt]sx?|json|sql|ya?ml|toml|md|html|vue|svelte|astro|py|sh)$|(^|\/)\.env(\..+)?$|(^|\/)\.gitignore$/i;

const MAX_FILE_BYTES = 1024 * 1024;

/**
 * Builds a context from a list of files and a reader. Shared by the disk and in-memory contexts so
 * tests exercise exactly the same .gitignore logic as real scans.
 */
export function buildContext(
  files: string[],
  read: (file: string) => string,
  trackedFiles: readonly string[] = [],
): ProjectContext {
  const tracked = new Set(trackedFiles);
  const sorted = [...files].sort();
  const cache = new Map<string, string>();
  const readCached = (file: string): string => {
    let text = cache.get(file);
    if (text === undefined) {
      text = read(file);
      cache.set(file, text);
    }
    return text;
  };

  const gitignores: { dir: string; ig: Ignore }[] = sorted
    .filter((f) => f === '.gitignore' || f.endsWith('/.gitignore'))
    .map((f) => ({
      dir: f.slice(0, f.length - '.gitignore'.length),
      ig: ignore().add(readCached(f)),
    }))
    // Shallow first, so deeper files can override (like git does).
    .sort((a, b) => a.dir.length - b.dir.length);

  return {
    files: sorted,
    read: readCached,
    isGitTracked: (file) => tracked.has(file),
    isGitIgnored(file) {
      let ignored = false;
      for (const { dir, ig } of gitignores) {
        if (!file.startsWith(dir)) continue;
        const result = ig.test(file.slice(dir.length));
        if (result.ignored) ignored = true;
        else if (result.unignored) ignored = false;
      }
      return ignored;
    },
  };
}

/** Lists and lazily reads the scannable files under `root`. */
export async function createDiskContext(
  root: string,
  ignorePaths: string[] = [],
): Promise<ProjectContext> {
  const entries = await glob(['**/*'], {
    cwd: root,
    dot: true,
    onlyFiles: true,
    followSymbolicLinks: false,
    ignore: [...DEFAULT_IGNORES, ...ignorePaths],
  });
  const files = entries.filter((f) => {
    if (!SCANNABLE.test(f)) return false;
    try {
      return statSync(join(root, f)).size <= MAX_FILE_BYTES;
    } catch {
      return false;
    }
  });
  let trackedFiles: string[] = [];
  try {
    trackedFiles = execFileSync(
      'git',
      ['ls-files', '-z', '--', ':(glob,icase)**/.env', ':(glob,icase)**/.env.*'],
      {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        windowsHide: true,
        timeout: 5000,
      },
    )
      .split('\0')
      .filter(Boolean);
  } catch {
    // Git is optional: unavailable Git and non-repository folders still scan normally.
  }
  return buildContext(files, (f) => readFileSync(join(root, f), 'utf8'), trackedFiles);
}

/** In-memory context, used by tests and by anyone embedding supalint. */
export function createMemoryContext(
  files: Record<string, string>,
  trackedFiles: readonly string[] = [],
): ProjectContext {
  return buildContext(
    Object.keys(files),
    (f) => {
      const text = files[f];
      if (text === undefined) throw new Error(`File not found in memory context: ${f}`);
      return text;
    },
    trackedFiles,
  );
}
