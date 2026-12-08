import { describe, expect, it } from 'vitest';
import { check, migration } from '../helpers.js';

const fn = (attrs: string) =>
  `create or replace function public.do_it(x uuid)\nreturns void\nlanguage plpgsql\n${attrs}\nas $$\nbegin\n  perform 1;\nend;\n$$;`;

describe('SUPA006 SECURITY DEFINER without search_path', () => {
  it('flags security definer functions that do not set search_path', () => {
    const findings = check('SUPA006', migration(fn('security definer')));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 1, severity: 'high' });
    expect(findings[0]?.message).toContain('public.do_it()');
  });

  it('accepts set search_path in the definition', () => {
    expect(check('SUPA006', migration(fn("security definer\nset search_path = ''")))).toEqual([]);
    expect(
      check('SUPA006', migration(fn('set search_path to public, pg_temp security definer'))),
    ).toEqual([]);
  });

  it('accepts a later alter function ... set search_path', () => {
    expect(
      check(
        'SUPA006',
        migration(
          fn('security definer') + "\nalter function public.do_it(uuid) set search_path = '';",
        ),
      ),
    ).toEqual([]);
  });

  it('does not flag security invoker functions', () => {
    expect(check('SUPA006', migration(fn('security invoker')))).toEqual([]);
    expect(check('SUPA006', migration(fn('')))).toEqual([]);
  });

  it('ignores the words "security definer" inside the function body', () => {
    const sql = "create function f() returns text language sql as $$ select 'security definer' $$;";
    expect(check('SUPA006', migration(sql))).toEqual([]);
  });

  it('does not accept "set search_path" that only appears inside the body', () => {
    const sql =
      'create function f() returns void language plpgsql security definer as $$ begin set search_path = public; end; $$;';
    expect(check('SUPA006', migration(sql))).toHaveLength(1);
  });
});
