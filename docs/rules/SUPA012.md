# SUPA012: Permissive CORS in route handlers

| Severity    | Category |
| ----------- | -------- |
| high to low | nextjs   |

## What it detects

Next.js route handlers, `pages/api` routes, middleware/proxy files and `next.config` files that set `Access-Control-Allow-Origin` to `*` or reflect the incoming `Origin` header:

- **high**: `Access-Control-Allow-Credentials: true` together with `*` or a reflected `Origin` header.
- **medium**: `Access-Control-Allow-Origin: *` on a route that also checks authentication.
- **low**: `Access-Control-Allow-Origin: *` on its own.

## Why it matters

`Access-Control-Allow-Origin: *` lets any website call the endpoint from a visitor's browser and read the response. When combined with `Access-Control-Allow-Credentials: true` or dynamic `Origin` reflection, third-party sites can make authenticated requests using the victim's cookies.

## Vulnerable

```ts
// app/api/me/route.ts
return Response.json(user, {
  headers: {
    'Access-Control-Allow-Origin': request.headers.get('origin') ?? '*',
    'Access-Control-Allow-Credentials': 'true',
  },
});
```

## Fixed

```ts
const ALLOWED_ORIGINS = new Set(['https://app.example.com']);
const origin = request.headers.get('origin');
const headers: HeadersInit =
  origin && ALLOWED_ORIGINS.has(origin)
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        Vary: 'Origin',
      }
    : {};
```

## References

- [MDN: Cross-Origin Resource Sharing (CORS)](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)
- [OWASP: Cross-Origin Resource Sharing](https://owasp.org/www-community/attacks/CORS_OriginHeaderScrutiny)
