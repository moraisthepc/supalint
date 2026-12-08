import type { RawFinding, Rule } from '../types.js';
import { matchParen, splitTopLevel } from '../utils/text.js';
import { schemaStatements } from './helpers.js';

const INSERT_BUCKET = /^insert\s+into\s+storage\s*\.\s*buckets\s*\(([^)]*)\)\s*values\s*/;
const UPDATE_BUCKET_PUBLIC = /^update\s+storage\s*\.\s*buckets\s+set\b[^;]*?\bpublic\s*=\s*true\b/;

export const supa007: Rule = {
  id: 'SUPA007',
  title: 'Public storage bucket',
  category: 'database',
  severity: 'medium',
  description:
    'Files in a public bucket can be downloaded by anyone who has (or guesses) the URL, with no authentication and no RLS check. That is fine for avatars or marketing images, but a leak for invoices, contracts, ID documents or user uploads.',
  fix: 'Create the bucket with `public = false` and serve files through signed URLs (`createSignedUrl`) or storage policies on `storage.objects` that check `auth.uid()`.',
  check(ctx) {
    const findings: RawFinding[] = [];
    for (const stmt of schemaStatements(ctx)) {
      const sql = stmt.normalized;

      const insert = INSERT_BUCKET.exec(sql);
      if (insert) {
        const columns = (insert[1] ?? '').split(',').map((c) => c.trim().replace(/"/g, ''));
        const publicIdx = columns.indexOf('public');
        const idIdx =
          columns.indexOf('id') !== -1 ? columns.indexOf('id') : columns.indexOf('name');
        if (publicIdx === -1) continue;
        let cursor = insert[0].length;
        while (cursor < sql.length) {
          const open = sql.indexOf('(', cursor);
          if (open === -1) break;
          const close = matchParen(sql, open);
          if (close === -1) break;
          const values = splitTopLevel(stmt.text.slice(open + 1, close));
          if ((values[publicIdx] ?? '').trim().toLowerCase() === 'true') {
            const bucket = idIdx === -1 ? '?' : (values[idIdx] ?? '?').replace(/^'|'$/g, '');
            findings.push({
              file: stmt.file,
              line: stmt.line,
              message: `Storage bucket "${bucket}" is created as public: every file in it is downloadable without authentication.`,
            });
          }
          cursor = close + 1;
          // Stop at `on conflict` / `returning`: only the VALUES list matters.
          if (!/^\s*,/.test(sql.slice(cursor))) break;
        }
        continue;
      }

      if (UPDATE_BUCKET_PUBLIC.test(sql)) {
        findings.push({
          file: stmt.file,
          line: stmt.line,
          message:
            'A storage bucket is switched to public: every file in it becomes downloadable without authentication.',
        });
      }
    }
    return findings;
  },
};
