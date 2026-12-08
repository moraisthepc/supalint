import { describe, expect, it } from 'vitest';
import { check } from '../helpers.js';

const ALL_HEADERS = `
module.exports = {
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'self'" },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ]}];
  },
};`;

describe('SUPA009 missing security headers', () => {
  it('lists every missing header', () => {
    const findings = check('SUPA009', { 'next.config.mjs': 'export default {};' });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ file: 'next.config.mjs', severity: 'low' });
    expect(findings[0]?.message).toContain('Content-Security-Policy');
    expect(findings[0]?.message).toContain('Referrer-Policy');
  });

  it('reports only the headers that are missing', () => {
    const findings = check('SUPA009', {
      'next.config.ts': ALL_HEADERS.replace(/.*Referrer-Policy.*\n/, ''),
    });
    expect(findings[0]?.message).toBe('Missing security headers: Referrer-Policy.');
  });

  it('accepts a config that sets all headers', () => {
    expect(check('SUPA009', { 'next.config.js': ALL_HEADERS })).toEqual([]);
  });

  it('accepts headers set in middleware or vercel.json next to the config', () => {
    expect(
      check('SUPA009', {
        'next.config.js': 'module.exports = {};',
        'src/middleware.ts': ALL_HEADERS,
      }),
    ).toEqual([]);
  });

  it('accepts CSP frame-ancestors instead of X-Frame-Options', () => {
    expect(
      check('SUPA009', {
        'next.config.js': ALL_HEADERS.replace(/.*X-Frame-Options.*\n/, '').replace(
          "default-src 'self'",
          "default-src 'self'; frame-ancestors 'none'",
        ),
      }),
    ).toEqual([]);
  });

  it('ignores headers that only appear in comments', () => {
    expect(
      check('SUPA009', {
        'next.config.js': `// TODO: ${ALL_HEADERS.replace(/\n/g, ' ')}\nmodule.exports = {};`,
      }),
    ).toHaveLength(1);
  });

  it('reports a Next.js app without next.config on package.json', () => {
    const findings = check('SUPA009', { 'package.json': '{"dependencies":{"next":"15.0.0"}}' });
    expect(findings[0]?.file).toBe('package.json');
  });

  it('does nothing for projects that are not Next.js', () => {
    expect(check('SUPA009', { 'package.json': '{"dependencies":{"vite":"6.0.0"}}' })).toEqual([]);
  });
});
