import { describe, expect, it } from 'vitest';
import { check, migration } from '../helpers.js';

describe('SUPA004 table without RLS', () => {
  it('flags public tables that never enable RLS', () => {
    const findings = check(
      'SUPA004',
      migration(
        '-- comment\ncreate table public.invoices (id int);\ncreate table notes (id int);\n',
      ),
    );
    expect(findings.map((f) => f.message)).toEqual([
      expect.stringContaining('"public.invoices"'),
      expect.stringContaining('"public.notes"'),
    ]);
    expect(findings[0]).toMatchObject({ line: 2, severity: 'critical' });
  });

  it('accepts RLS enabled in a later migration', () => {
    expect(
      check('SUPA004', {
        'supabase/migrations/001_a.sql': 'create table if not exists posts (id int);',
        'supabase/migrations/002_b.sql': 'alter table public.posts enable row level security;',
      }),
    ).toEqual([]);
  });

  it('flags tables whose RLS was disabled again', () => {
    const findings = check(
      'SUPA004',
      migration(
        'create table posts (id int);\nalter table posts enable row level security;\nalter table only posts disable row level security;',
      ),
    );
    expect(findings).toHaveLength(1);
  });

  it('handles quoted, case-sensitive identifiers', () => {
    expect(
      check(
        'SUPA004',
        migration(
          'create table "public"."UserData" (id int);\nalter table public."UserData" enable row level security;',
        ),
      ),
    ).toEqual([]);
    expect(check('SUPA004', migration('create table "UserData" (id int);'))).toHaveLength(1);
  });

  it('ignores tables in non-exposed schemas, temp tables and dropped tables', () => {
    expect(
      check(
        'SUPA004',
        migration(
          [
            'create table private.secrets (id int);',
            'create temporary table scratch (id int);',
            'create table old_stuff (id int);',
            'drop table if exists old_stuff;',
          ].join('\n'),
        ),
      ),
    ).toEqual([]);
  });

  it('ignores "create table" inside comments, strings and function bodies', () => {
    expect(
      check(
        'SUPA004',
        migration(
          [
            '/* create table ghost (id int); */',
            "select 'create table ghost2 (id int);';",
            'create function f() returns void language plpgsql as $$ begin execute $q$create table ghost3 (id int)$q$; end; $$;',
          ].join('\n'),
        ),
      ),
    ).toEqual([]);
  });

  it('only reads supabase schema files', () => {
    expect(check('SUPA004', { 'scripts/dump.sql': 'create table x (id int);' })).toEqual([]);
    expect(check('SUPA004', { 'supabase/schema.sql': 'create table x (id int);' })).toHaveLength(1);
  });
});
