/** Matches anything shaped like a JWT: three base64url segments, the first two starting with `eyJ` ("{"). */
export const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/** Supabase "new style" secret API keys (replacement for the service_role JWT). */
export const SUPABASE_SECRET_KEY_PATTERN = /\bsb_secret_[A-Za-z0-9_-]{16,}/g;

export interface JwtPayload {
  role?: unknown;
  iss?: unknown;
  ref?: unknown;
  [key: string]: unknown;
}

/** Decodes the payload of a JWT without verifying it. Returns null if it is not valid JSON. */
export function decodeJwtPayload(token: string): JwtPayload | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const json = Buffer.from(payload, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as JwtPayload) : null;
  } catch {
    return null;
  }
}

export function jwtRole(token: string): string | null {
  const role = decodeJwtPayload(token)?.role;
  return typeof role === 'string' ? role : null;
}
