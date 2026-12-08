import type { RawFinding, Rule, Severity } from '../types.js';
import { QUALIFIED_IDENT, normalizeExpression, normalizeTableName } from '../utils/sql.js';
import { matchParen } from '../utils/text.js';
import { schemaStatements } from './helpers.js';

const CREATE_POLICY = new RegExp(
  String.raw`^create\s+policy\s+(?:"((?:[^"]|"")+)"|([a-z_][a-z0-9_$]*))\s+on\s+` + QUALIFIED_IDENT,
);

const WRITE_COMMANDS = new Set(['all', 'insert', 'update', 'delete']);

export interface ParsedPolicy {
  name: string;
  table: string;
  command: 'all' | 'select' | 'insert' | 'update' | 'delete';
  roles: string[];
  restrictive: boolean;
  using: string | null;
  withCheck: string | null;
}

/**
 * Parses a `create policy` statement. `sql` must be lowercased; pass the `original` text to keep
 * the policy name's casing. Returns null for any other statement.
 */
export function parsePolicy(sql: string, original: string = sql): ParsedPolicy | null {
  const head = CREATE_POLICY.exec(sql);
  if (!head) return null;
  const originalHead = new RegExp(CREATE_POLICY.source, 'i').exec(original);
  const rest = sql.slice(head[0].length);
  const command = (/\bfor\s+(all|select|insert|update|delete)\b/.exec(rest)?.[1] ??
    'all') as ParsedPolicy['command'];
  const rolesMatch = /\bto\s+(.+?)(?=\s+using\b|\s+with\s+check\b|$)/s.exec(rest);
  const roles = rolesMatch
    ? (rolesMatch[1] ?? '')
        .split(',')
        .map((r) => r.trim().replace(/^"|"$/g, ''))
        .filter(Boolean)
    : ['public'];
  return {
    name: originalHead?.[1] ?? originalHead?.[2] ?? head[1] ?? head[2] ?? '',
    table: normalizeTableName(head[3] ?? ''),
    command,
    roles,
    restrictive: /\bas\s+restrictive\b/.test(rest),
    using: clauseExpression(rest, /\busing\s*\(/),
    withCheck: clauseExpression(rest, /\bwith\s+check\s*\(/),
  };
}

function clauseExpression(sql: string, keyword: RegExp): string | null {
  const m = keyword.exec(sql);
  if (!m) return null;
  const open = m.index + m[0].length - 1;
  const close = matchParen(sql, open);
  if (close === -1) return null;
  return normalizeExpression(sql.slice(open + 1, close));
}

const ALWAYS_TRUE = new Set(['true', '1 = 1', '1=1', "'t'", 'true::boolean']);

function isAlwaysTrue(expr: string | null): boolean {
  return expr !== null && ALWAYS_TRUE.has(expr);
}

/** Does the expression depend on who is calling? */
function referencesCaller(expr: string | null): boolean {
  return (
    expr !== null &&
    /\bauth\s*\.\s*(uid|jwt|role|email)\s*\(|\bcurrent_user\b|\bcurrent_setting\s*\(/.test(expr)
  );
}

export const supa005: Rule = {
  id: 'SUPA005',
  title: 'Overly permissive RLS policy',
  category: 'database',
  severity: 'high',
  description:
    'A policy with `using (true)` or `with check (true)` on insert, update or delete lets every user who matches the role change any row, including rows that belong to other users. Policies granted to `anon` (or to everyone, when no role is given) without checking the caller expose the table to unauthenticated visitors.',
  fix: 'Restrict the policy to the owner of the row, for example `using (auth.uid() = user_id) with check (auth.uid() = user_id)`, and grant it `to authenticated` instead of `anon`/public.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const stmt of schemaStatements(ctx)) {
      const policy = parsePolicy(stmt.normalized, stmt.text);
      if (!policy || policy.restrictive) continue;

      const isWrite = WRITE_COMMANDS.has(policy.command);
      const forAnon = policy.roles.includes('anon') || policy.roles.includes('public');
      const trueUsing = isAlwaysTrue(policy.using);
      const trueCheck = isAlwaysTrue(policy.withCheck);
      const callerChecked = referencesCaller(policy.using) || referencesCaller(policy.withCheck);
      const who = forAnon
        ? 'anyone (including unauthenticated visitors)'
        : `any ${policy.roles.join('/')} user`;
      const op = policy.command === 'all' ? 'read and modify' : policy.command;

      let severity: Severity | null = null;
      let message = '';

      if (isWrite && (trueUsing || trueCheck)) {
        severity = forAnon ? 'critical' : 'high';
        const clause = trueUsing ? 'using (true)' : 'with check (true)';
        message = `Policy "${policy.name}" on ${policy.table} uses ${clause} for ${policy.command.toUpperCase()}: ${who} can ${op} every row.`;
      } else if (isWrite && forAnon && !callerChecked) {
        severity = 'medium';
        message = `Policy "${policy.name}" on ${policy.table} lets ${who} ${op} rows without checking who they are.`;
      } else if (!isWrite && trueUsing) {
        severity = 'low';
        message = `Policy "${policy.name}" on ${policy.table} makes every row readable by ${who}. Fine for public data, a leak for anything user-specific.`;
      }

      if (severity) {
        findings.push({ file: stmt.file, line: stmt.line, severity, message });
      }
    }
    return findings;
  },
};
