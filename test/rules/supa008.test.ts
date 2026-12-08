import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

describe('SUPA008 API route without auth check', () => {
  it('flags app router handlers without any auth check', () => {
    const findings = check('SUPA008', {
      'app/api/users/route.ts':
        "import { db } from '@/db';\n\nexport async function GET() {\n  return Response.json(await db.users());\n}\nexport const POST = async () => new Response();",
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ line: 3, severity: 'medium' });
    expect(findings[0]?.message).toContain('GET, POST handler');
  });

  it('flags pages router API routes', () => {
    expect(
      check('SUPA008', {
        'src/pages/api/export.ts': 'export default function handler(req, res) { res.json([]) }',
      }),
    ).toHaveLength(1);
  });

  it.each([
    ['Supabase getUser', 'const { data } = await supabase.auth.getUser();'],
    ['Supabase getClaims', 'await supabase.auth.getClaims();'],
    ['NextAuth v4', 'const session = await getServerSession(authOptions);'],
    ['NextAuth v5 / Clerk', 'const session = await auth();'],
    ['Clerk currentUser', 'const user = await currentUser();'],
    ['Stripe webhook', 'stripe.webhooks.constructEvent(body, sig, secret);'],
    ['Svix webhook', 'new Webhook(secret).verify(payload, headers);'],
    ['Bearer token', "const token = request.headers.get('authorization');"],
    ['Vercel cron secret', 'if (auth !== `Bearer ${process.env.CRON_SECRET}`) return;'],
    ['jose', 'await jwtVerify(token, key);'],
  ])('accepts %s', (_name, line) => {
    expect(
      check('SUPA008', {
        'app/api/x/route.ts': `export async function POST(request: Request) {\n  ${line}\n  return new Response();\n}`,
      }),
    ).toEqual([]);
  });

  it('does not count auth calls that are commented out', () => {
    expect(
      check('SUPA008', {
        'app/api/x/route.ts':
          'export async function GET() {\n  // await supabase.auth.getUser();\n  return new Response();\n}',
      }),
    ).toHaveLength(1);
  });

  it('can be silenced with a supalint-ignore comment', () => {
    expect(
      check('SUPA008', {
        'app/api/health/route.ts':
          '// supalint-ignore SUPA008\nexport function GET() { return Response.json({ ok: true }); }',
      }),
    ).toEqual([]);
  });

  it('ignores files that are not route handlers', () => {
    expect(
      check('SUPA008', {
        'app/api/users/helpers.ts': 'export function GET() {}',
        'app/dashboard/page.tsx': 'export default function Page() { return null }',
        'lib/route.ts': 'export function GET() {}',
      }),
    ).toEqual([]);
  });
});
