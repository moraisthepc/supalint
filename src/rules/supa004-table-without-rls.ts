import type { ProjectContext, RawFinding, Rule } from '../types.js';
import { QUALIFIED_IDENT, normalizeTableName } from '../utils/sql.js';
import { schemaStatements } from './helpers.js';

const CREATE_TABLE = new RegExp(
  String.raw`^create\s+(?:(?:global|local)\s+)?(?:(temp|temporary|unlogged)\s+)?table\s+(?:if\s+not\s+exists\s+)?` +
    QUALIFIED_IDENT,
);
const ALTER_TABLE = new RegExp(
  String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?` +
    QUALIFIED_IDENT +
    String.raw`\s+(.*)$`,
  's',
);
const DROP_TABLE = new RegExp(String.raw`^drop\s+table\s+(?:if\s+exists\s+)?` + QUALIFIED_IDENT);

/** Schemas exposed through the Supabase Data API by default. */
const EXPOSED_SCHEMAS = new Set(['public']);

export const supa004: Rule = {
  id: 'SUPA004',
  title: 'Table without Row Level Security',
  category: 'database',
  severity: 'critical',
  description:
    'Tables in the public schema are reachable through the Supabase REST and GraphQL APIs with the anon key, which is public by design. Without Row Level Security enabled, anyone can read and modify every row.',
  fix: 'Run `alter table <name> enable row level security;` in a migration, then add policies that only allow the access you intend (e.g. `using (auth.uid() = user_id)`).',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const [name, table] of collectTables(ctx)) {
      const schema = name.split('.')[0] ?? 'public';
      if (!EXPOSED_SCHEMAS.has(schema) || table.rls) continue;
      findings.push({
        file: table.file,
        line: table.line,
        message: `Table "${name}" does not have Row Level Security enabled. Anyone with the anon key can read and write it.`,
        fix: `Add \`alter table ${name} enable row level security;\` and create policies for the access you intend.`,
      });
    }
    return findings;
  },
};

export interface TableInfo {
  file: string;
  line: number;
  rls: boolean;
}

/** Tables created by the migrations (keyed by `schema.name`), with their final RLS state. */
export function collectTables(ctx: ProjectContext): Map<string, TableInfo> {
  const tables = new Map<string, TableInfo>();
  for (const stmt of schemaStatements(ctx)) {
    const sql = stmt.normalized;
    const original = stmt.text;

    const create = CREATE_TABLE.exec(sql);
    if (create) {
      if (create[1]) continue; // temporary/unlogged scratch tables
      if (/\bpartition\s+of\b/.test(sql)) continue; // partitions inherit access through the parent
      const name = normalizeTableName(identFromOriginal(original, create[2] ?? ''));
      tables.set(name, { file: stmt.file, line: stmt.line, rls: false });
      continue;
    }

    const alter = ALTER_TABLE.exec(sql);
    if (alter) {
      const name = normalizeTableName(identFromOriginal(original, alter[1] ?? ''));
      const table = tables.get(name);
      if (!table) continue;
      const actions = alter[2] ?? '';
      if (/\benable\s+row\s+level\s+security\b/.test(actions)) table.rls = true;
      if (/\bdisable\s+row\s+level\s+security\b/.test(actions)) table.rls = false;
      continue;
    }

    const drop = DROP_TABLE.exec(sql);
    if (drop) tables.delete(normalizeTableName(identFromOriginal(original, drop[1] ?? '')));
  }
  return tables;
}

/**
 * The regexes run on lowercased SQL. Quoted identifiers are case-sensitive in Postgres, so we
 * recover the original spelling from the untouched statement when it was quoted.
 */
function identFromOriginal(original: string, lowered: string): string {
  if (!lowered.includes('"')) return lowered;
  const idx = original.toLowerCase().indexOf(lowered);
  return idx === -1 ? lowered : original.slice(idx, idx + lowered.length);
}
