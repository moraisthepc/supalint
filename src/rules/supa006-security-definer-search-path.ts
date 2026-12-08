import type { RawFinding, Rule } from '../types.js';
import { QUALIFIED_IDENT, normalizeTableName } from '../utils/sql.js';
import { schemaStatements } from './helpers.js';

const CREATE_FUNCTION = new RegExp(
  String.raw`^create\s+(?:or\s+replace\s+)?(?:function|procedure)\s+` +
    QUALIFIED_IDENT +
    String.raw`\s*\(`,
);
const ALTER_FUNCTION = new RegExp(String.raw`^alter\s+(?:function|procedure)\s+` + QUALIFIED_IDENT);

export const supa006: Rule = {
  id: 'SUPA006',
  title: 'SECURITY DEFINER function without a fixed search_path',
  category: 'database',
  severity: 'high',
  description:
    'A SECURITY DEFINER function runs with the privileges of its owner (usually postgres), bypassing RLS. If it does not pin `search_path`, a caller can create objects in a schema that is searched first and hijack the function to run their own code with elevated privileges.',
  fix: "Add `set search_path = ''` to the function definition and fully qualify every object inside it (e.g. `public.profiles`). Prefer SECURITY INVOKER when elevated privileges are not required.",
  check(ctx) {
    const candidates: { name: string; file: string; line: number }[] = [];
    const fixedLater = new Set<string>();

    for (const stmt of schemaStatements(ctx)) {
      const sql = stmt.normalized; // dollar-quoted bodies are masked here
      const create = CREATE_FUNCTION.exec(sql);
      if (create) {
        if (!/\bsecurity\s+definer\b/.test(sql)) continue;
        if (/\bset\s+search_path\b/.test(sql)) continue;
        candidates.push({
          name: normalizeTableName(create[1] ?? ''),
          file: stmt.file,
          line: stmt.line,
        });
        continue;
      }
      const alter = ALTER_FUNCTION.exec(sql);
      if (alter && /\bset\s+search_path\b/.test(sql)) {
        fixedLater.add(normalizeTableName(alter[1] ?? ''));
      }
    }

    const findings: RawFinding[] = [];
    for (const fn of candidates) {
      if (fixedLater.has(fn.name)) continue;
      findings.push({
        file: fn.file,
        line: fn.line,
        message: `Function ${fn.name}() is SECURITY DEFINER but does not set search_path.`,
      });
    }
    return findings;
  },
};
