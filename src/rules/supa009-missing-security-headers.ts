import type { RawFinding, Rule } from '../types.js';
import { stripJsComments } from '../utils/js.js';

const NEXT_CONFIG = /(^|\/)next\.config\.[cm]?[jt]s$/;

export const SECURITY_HEADERS: { name: string; pattern: RegExp }[] = [
  { name: 'Content-Security-Policy', pattern: /content-security-policy/i },
  { name: 'Strict-Transport-Security', pattern: /strict-transport-security/i },
  // frame-ancestors in a CSP is the modern replacement for X-Frame-Options.
  { name: 'X-Frame-Options', pattern: /x-frame-options|frame-ancestors/i },
  { name: 'X-Content-Type-Options', pattern: /x-content-type-options/i },
  { name: 'Referrer-Policy', pattern: /referrer-policy/i },
];

/** Files next to next.config where headers are commonly set instead. */
const HEADER_SOURCES = [
  'middleware.ts',
  'middleware.js',
  'src/middleware.ts',
  'src/middleware.js',
  'proxy.ts',
  'proxy.js',
  'src/proxy.ts',
  'src/proxy.js',
  'vercel.json',
];

function dirOf(file: string): string {
  const idx = file.lastIndexOf('/');
  return idx === -1 ? '' : file.slice(0, idx + 1);
}

export const supa009: Rule = {
  id: 'SUPA009',
  title: 'Missing HTTP security headers',
  category: 'nextjs',
  severity: 'low',
  description:
    "Next.js does not send security headers by default. Without a Content-Security-Policy, an XSS bug can exfiltrate the user's Supabase session; without X-Frame-Options/frame-ancestors the app can be framed for clickjacking; without HSTS the first request can be downgraded to HTTP.",
  fix: 'Return the headers from `async headers()` in next.config (or set them in middleware): Content-Security-Policy, Strict-Transport-Security, X-Frame-Options, X-Content-Type-Options: nosniff and Referrer-Policy: strict-origin-when-cross-origin.',
  check(ctx) {
    const findings: RawFinding[] = [];
    const configs = ctx.files.filter((f) => NEXT_CONFIG.test(f));

    // A Next.js app without next.config: report on package.json.
    if (configs.length === 0) {
      const pkg = ctx.files.find((f) => f === 'package.json');
      if (pkg && /"next"\s*:/.test(ctx.read(pkg))) configs.push(pkg);
    }

    for (const config of configs) {
      const dir = dirOf(config);
      let text = config.endsWith('.json') ? '' : stripJsComments(ctx.read(config));
      for (const extra of HEADER_SOURCES) {
        const path = dir + extra;
        if (ctx.files.includes(path)) text += '\n' + ctx.read(path);
      }
      const missing = SECURITY_HEADERS.filter((h) => !h.pattern.test(text)).map((h) => h.name);
      if (missing.length === 0) continue;
      findings.push({
        file: config,
        line: 1,
        message: `Missing security headers: ${missing.join(', ')}.`,
      });
    }
    return findings;
  },
};
