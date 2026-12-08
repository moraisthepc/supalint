# SUPA009: Missing HTTP security headers

| Severity | Category |
| -------- | -------- |
| low      | nextjs   |

## What it detects

For each `next.config.{js,mjs,cjs,ts}` (or `package.json` with a `next` dependency when there is no config), which of these headers are not set in the config, `middleware.ts`, `proxy.ts` or `vercel.json` next to it:

- `Content-Security-Policy`
- `Strict-Transport-Security`
- `X-Frame-Options` (or `frame-ancestors` in the CSP)
- `X-Content-Type-Options`
- `Referrer-Policy`

## Why it matters

Next.js sends none of them by default.

- **CSP** limits what an XSS bug can do. Supabase stores the session in cookies or `localStorage`, and an injected script can read it and send it anywhere.
- **X-Frame-Options / frame-ancestors** stops other sites from framing your app for clickjacking.
- **HSTS** forces HTTPS on future visits.
- **X-Content-Type-Options: nosniff** stops browsers from executing uploaded files as scripts.
- **Referrer-Policy** keeps tokens in URLs (password reset links, magic links) from leaking to third parties.

## Fixed

```js
// next.config.mjs
const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: "default-src 'self'; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'",
  },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];

export default {
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
};
```

Start the CSP in `Content-Security-Policy-Report-Only` mode if you are not sure what your app loads.

## References

- [Next.js: Content Security Policy](https://nextjs.org/docs/app/guides/content-security-policy)
- [OWASP Secure Headers Project](https://owasp.org/www-project-secure-headers/)
