import { describe, expect, it } from 'vitest';
import { parsePolicy } from '../../src/rules/supa005-permissive-policy.js';
import { check, migration } from '../helpers.js';

const policy = (sql: string) => check('SUPA005', migration(sql));

describe('SUPA005 overly permissive RLS policy', () => {
  it('flags using (true) on update for everyone as critical', () => {
    const findings = policy('create policy "Edit" on profiles for update using (true);');
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('critical');
    expect(findings[0]?.message).toContain('"Edit"');
  });

  it('flags with check (true) for authenticated users as high', () => {
    const findings = policy(
      'create policy p on posts for insert to authenticated with check ( ( true ) );',
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('treats a policy without FOR as ALL (writes included)', () => {
    expect(policy('create policy p on posts to authenticated using (true);')[0]?.severity).toBe(
      'high',
    );
  });

  it('flags writes granted to anon that never check the caller as medium', () => {
    const findings = policy(
      "create policy p on leads for insert to anon with check (email like '%@%');",
    );
    expect(findings[0]?.severity).toBe('medium');
  });

  it('flags select using (true) as low (often intended, worth a look)', () => {
    expect(policy('create policy p on products for select using (true);')[0]?.severity).toBe('low');
  });

  it('does not flag policies that check auth.uid()', () => {
    expect(
      policy(
        [
          'create policy a on posts for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);',
          'create policy b on posts for insert with check (auth.uid() = user_id);',
          'create policy c on posts for select to authenticated using (auth.uid() = user_id);',
        ].join('\n'),
      ),
    ).toEqual([]);
  });

  it('does not flag restrictive policies', () => {
    expect(
      policy('create policy p on posts as restrictive for delete to authenticated using (true);'),
    ).toEqual([]);
  });

  it('does not confuse "true" inside a longer expression', () => {
    expect(
      policy(
        'create policy p on posts for update to authenticated using (is_public = true and auth.uid() = owner);',
      ),
    ).toEqual([]);
  });
});

describe('parsePolicy', () => {
  it('parses every clause', () => {
    const sql = `create policy "My Policy" on public.posts as permissive for update to anon, authenticated using (owner = auth.uid()) with check (true)`;
    expect(parsePolicy(sql.toLowerCase(), sql)).toEqual({
      name: 'My Policy',
      table: 'public.posts',
      command: 'update',
      roles: ['anon', 'authenticated'],
      restrictive: false,
      using: 'owner = auth.uid()',
      withCheck: 'true',
    });
  });

  it('returns null for other statements', () => {
    expect(parsePolicy('drop policy x on y')).toBeNull();
  });
});
