import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

describe('SUPA012 server action without auth check', () => {
  it('flags exported async functions in a top-level use server file', () => {
    const findings = check('SUPA012', {
      'app/actions.ts': [
        "'use server';",
        '',
        'export async function deleteInvoice(id: string) {',
        "  await admin.from('invoices').delete().eq('id', id);",
        '}',
        '',
        'export const archiveInvoice = async (id: string) => {',
        "  await admin.from('invoices').update({ archived: true }).eq('id', id);",
        '};',
      ].join('\n'),
    });
    expect(findings).toHaveLength(2);
    expect(findings[0]).toMatchObject({ line: 3, severity: 'medium' });
    expect(findings[0]?.message).toContain('"deleteInvoice"');
    expect(findings[1]).toMatchObject({ line: 7, severity: 'medium' });
    expect(findings[1]?.message).toContain('"archiveInvoice"');
  });

  it('flags default exported async function in a use server file', () => {
    const findings = check('SUPA012', {
      'app/actions.ts':
        "// leading comment\n'use server';\nexport default async function () { return true; }",
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 3, severity: 'medium' });
    expect(findings[0]?.message).toContain('"default"');
  });

  it.each([
    ['Supabase getUser', 'const { data } = await supabase.auth.getUser();'],
    ['Supabase getClaims', 'await supabase.auth.getClaims();'],
    ['NextAuth v4', 'const session = await getServerSession(authOptions);'],
    ['NextAuth v5 / Clerk', 'const session = await auth();'],
    ['Clerk currentUser', 'const user = await currentUser();'],
    ['requireAuth helper', 'await requireAuth();'],
  ])('accepts %s', (_name, line) => {
    expect(
      check('SUPA012', {
        'app/actions.ts': `'use server';\nexport async function deleteInvoice(id: string) {\n  ${line}\n  return id;\n}`,
      }),
    ).toEqual([]);
  });

  it('does not count auth calls that are commented out', () => {
    expect(
      check('SUPA012', {
        'app/actions.ts':
          "'use server';\nexport async function deleteInvoice() {\n  // await supabase.auth.getUser();\n}",
      }),
    ).toHaveLength(1);
  });

  it('can be silenced with a supalint-ignore comment', () => {
    expect(
      check('SUPA012', {
        'app/actions.ts':
          "'use server';\n// supalint-ignore SUPA012\nexport async function submitContactForm() {}",
      }),
    ).toEqual([]);
  });

  it('ignores non-server-action files and inline use server directives', () => {
    expect(
      check('SUPA012', {
        'lib/helpers.ts': 'export async function deleteInvoice() {}',
        'app/page.tsx':
          'export default function Page() {\n  async function submit() {\n    "use server";\n  }\n  return <form action={submit} />;\n}',
      }),
    ).toEqual([]);
  });
});
