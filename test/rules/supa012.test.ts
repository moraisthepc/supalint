import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

describe('SUPA012 Permissive CORS in route handlers', () => {
  it('flags reflected origin with Allow-Credentials: true as high', () => {
    const findings = check('SUPA012', {
      'app/api/me/route.ts': `
        export async function GET(request: Request) {
          return Response.json({ ok: true }, {
            headers: {
              'Access-Control-Allow-Origin': request.headers.get('origin') ?? '*',
              'Access-Control-Allow-Credentials': 'true',
            },
          });
        }
      `,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'high' });
  });

  it('flags wildcard origin with Allow-Credentials: true as high', () => {
    const findings = check('SUPA012', {
      'pages/api/session.ts': `
        export default function handler(req, res) {
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.json({ ok: true });
        }
      `,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'high' });
  });

  it('flags wildcard origin on an authenticated route as medium', () => {
    const findings = check('SUPA012', {
      'app/api/profile/route.ts': `
        export async function GET() {
          const { data: { user } } = await supabase.auth.getUser();
          return Response.json(user, {
            headers: { 'Access-Control-Allow-Origin': '*' },
          });
        }
      `,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'medium' });
  });

  it('flags wildcard origin on its own as low', () => {
    const findings = check('SUPA012', {
      'next.config.js': `
        module.exports = {
          async headers() {
            return [{ source: '/api/:path*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }] }];
          },
        };
      `,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'low' });
  });

  it('flags wildcard origin in middleware', () => {
    const findings = check('SUPA012', {
      'src/middleware.ts': `
        export function middleware() {
          const res = NextResponse.next();
          res.headers.set('Access-Control-Allow-Origin', '*');
          return res;
        }
      `,
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'low' });
  });

  it('does not flag a fixed allowlist origin', () => {
    expect(
      check('SUPA012', {
        'app/api/me/route.ts': `
          export async function GET() {
            return Response.json({ ok: true }, {
              headers: {
                'Access-Control-Allow-Origin': 'https://app.example.com',
                'Access-Control-Allow-Credentials': 'true',
              },
            });
          }
        `,
      }),
    ).toEqual([]);
  });
});
