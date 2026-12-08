import type { ProjectContext } from '../types.js';
import { isCodeFile } from '../utils/js.js';
import { isSchemaSqlFile, splitSqlStatements, type SqlStatement } from '../utils/sql.js';
import { lineOf } from '../utils/text.js';

export interface LocatedStatement extends SqlStatement {
  file: string;
  /** 1-based line where the statement starts. */
  line: number;
}

const statementCache = new WeakMap<ProjectContext, LocatedStatement[]>();

/** All statements from supabase/migrations/*.sql and supabase/schema.sql, in file-name order. */
export function schemaStatements(ctx: ProjectContext): LocatedStatement[] {
  const cached = statementCache.get(ctx);
  if (cached) return cached;
  const result: LocatedStatement[] = [];
  for (const file of ctx.files.filter(isSchemaSqlFile)) {
    const sql = ctx.read(file);
    for (const stmt of splitSqlStatements(sql)) {
      result.push({ ...stmt, file, line: lineOf(sql, stmt.offset) });
    }
  }
  statementCache.set(ctx, result);
  return result;
}

export function codeFiles(ctx: ProjectContext): string[] {
  return ctx.files.filter(isCodeFile);
}

/** `.env`, `.env.local`, `.env.production`, ... */
export function isEnvFile(file: string): boolean {
  const base = file.split('/').pop() ?? '';
  return /^\.env(\..+)?$/.test(base);
}

/** Env files meant to be committed, such as `.env.example`. */
export function isEnvTemplate(file: string): boolean {
  const base = file.split('/').pop() ?? '';
  return /^\.env\.(example|sample|template|dist|defaults)$/.test(base);
}

/** Line number (1-based) for each match of `pattern` in `text`. */
export function matchLines(text: string, pattern: RegExp): { line: number; match: string }[] {
  const flags = pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g';
  const re = new RegExp(pattern.source, flags);
  const out: { line: number; match: string }[] = [];
  for (const m of text.matchAll(re)) {
    out.push({ line: lineOf(text, m.index ?? 0), match: m[0] });
  }
  return out;
}
