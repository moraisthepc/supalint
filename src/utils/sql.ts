/** A single SQL statement with its position in the original file. */
export interface SqlStatement {
  /** Statement text with comments blanked out. Original casing. */
  text: string;
  /** Lowercased `text` with dollar-quoted bodies blanked out, for keyword matching. */
  normalized: string;
  /** Character offset of the first non-whitespace character in the file. */
  offset: number;
}

/**
 * Blanks out `-- line` and `/* block *\/` comments (keeping newlines), leaving strings,
 * quoted identifiers and dollar-quoted bodies intact.
 */
export function stripSqlComments(sql: string): string {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i] as string;
    const next = sql[i + 1];
    if (ch === "'" || ch === '"') {
      const end = findQuoteEnd(sql, i, ch);
      out += sql.slice(i, end);
      i = end;
      continue;
    }
    const tag = dollarTagAt(sql, i);
    if (tag) {
      const close = sql.indexOf(tag, i + tag.length);
      const end = close === -1 ? sql.length : close + tag.length;
      out += sql.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      const close = sql.indexOf('*/', i + 2);
      const end = close === -1 ? sql.length : close + 2;
      out += sql.slice(i, end).replace(/[^\n]/g, ' ');
      i = end;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Splits a SQL file into statements on `;`, respecting strings and dollar quoting. */
export function splitSqlStatements(sql: string): SqlStatement[] {
  const clean = stripSqlComments(sql);
  const statements: SqlStatement[] = [];
  let start = 0;
  let i = 0;
  const push = (end: number) => {
    const raw = clean.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const text = raw.trim();
    if (text) {
      statements.push({
        text,
        normalized: maskDollarBodies(text).toLowerCase(),
        offset: start + lead,
      });
    }
  };
  while (i < clean.length) {
    const ch = clean[i] as string;
    if (ch === "'" || ch === '"') {
      i = findQuoteEnd(clean, i, ch);
      continue;
    }
    const tag = dollarTagAt(clean, i);
    if (tag) {
      const close = clean.indexOf(tag, i + tag.length);
      i = close === -1 ? clean.length : close + tag.length;
      continue;
    }
    if (ch === ';') {
      push(i);
      start = i + 1;
    }
    i++;
  }
  push(clean.length);
  return statements;
}

/** Replaces the contents of $$...$$ / $tag$...$tag$ blocks with spaces. */
export function maskDollarBodies(sql: string): string {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const tag = dollarTagAt(sql, i);
    if (tag) {
      const close = sql.indexOf(tag, i + tag.length);
      const end = close === -1 ? sql.length : close + tag.length;
      out += tag + sql.slice(i + tag.length, end - tag.length).replace(/[^\n]/g, ' ') + tag;
      i = end;
      continue;
    }
    out += sql[i];
    i++;
  }
  return out;
}

function findQuoteEnd(text: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === quote) {
      if (text[i + 1] === quote) {
        i += 2;
        continue;
      }
      return i + 1;
    }
    i++;
  }
  return text.length;
}

function dollarTagAt(text: string, i: number): string | null {
  if (text[i] !== '$') return null;
  const match = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(i, i + 64));
  return match ? match[0] : null;
}

/** Regex source for a possibly schema-qualified, possibly quoted identifier. */
export const QUALIFIED_IDENT = String.raw`((?:"[^"]+"|[a-z_][a-z0-9_$]*)(?:\s*\.\s*(?:"[^"]+"|[a-z_][a-z0-9_$]*))?)`;

/** Normalizes `Public."Users"` to `public.Users` and `users` to `public.users`. */
export function normalizeTableName(raw: string): string {
  const parts = raw.split('.').map((p) => {
    const t = p.trim();
    return t.startsWith('"') ? t.slice(1, -1) : t.toLowerCase();
  });
  return parts.length === 1 ? `public.${parts[0]}` : `${parts[0]}.${parts[1]}`;
}

/** Removes redundant outer parentheses and whitespace: `( (true) )` -> `true`. */
export function normalizeExpression(expr: string): string {
  let e = expr.replace(/\s+/g, ' ').trim().toLowerCase();
  while (e.startsWith('(') && e.endsWith(')') && balancedInner(e)) {
    e = e.slice(1, -1).trim();
  }
  return e;
}

function balancedInner(e: string): boolean {
  let depth = 0;
  for (let i = 0; i < e.length; i++) {
    if (e[i] === '(') depth++;
    if (e[i] === ')') depth--;
    if (depth === 0 && i < e.length - 1) return false;
  }
  return depth === 0;
}

export function isSqlFile(file: string): boolean {
  return /\.sql$/i.test(file);
}

/** SQL files that describe the database schema: supabase/migrations/*.sql and supabase/schema.sql. */
export function isSchemaSqlFile(file: string): boolean {
  return /(^|\/)supabase\/(migrations\/[^/]+\.sql|schema\.sql|schemas\/[^/]+\.sql)$/i.test(file);
}
