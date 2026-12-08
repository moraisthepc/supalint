import type { RawFinding, RuleMeta } from '../types.js';
import { jwtRole } from '../utils/jwt.js';

export const supa011: RuleMeta = {
  id: 'SUPA011',
  title: 'Table readable with the anon key (live check)',
  category: 'live',
  severity: 'critical',
  description:
    "Only runs with --live. supalint called your project's REST API with nothing but the anon key, exactly like an anonymous visitor would, and the table returned rows. Anyone can download that data.",
  fix: 'Enable Row Level Security on the table and replace any `using (true)` policy for anon/public with one that checks `auth.uid()`. Re-run `supalint --live` to confirm the table now returns no rows.',
};

export interface LiveOptions {
  /** Project URL, e.g. https://abcd.supabase.co */
  url: string;
  /** The project's anon / publishable key. Never a service role key. */
  anonKey: string;
  /** Tables to probe. When omitted, they are discovered from the API or the local migrations. */
  tables?: string[];
  /** Injected in tests. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export interface LiveResult {
  findings: RawFinding[];
  tablesChecked: string[];
  /** Where the table list came from. */
  source: 'option' | 'openapi' | 'migrations' | 'none';
}

export class LiveError extends Error {}

/** Throws when the options are unsafe or malformed. */
export function validateLiveOptions(opts: LiveOptions): URL {
  let url: URL;
  try {
    url = new URL(opts.url);
  } catch {
    throw new LiveError(`--url is not a valid URL: ${opts.url}`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new LiveError('--url must start with https://');
  }
  const key = opts.anonKey.trim();
  if (!key) throw new LiveError('--anon-key is required with --live.');
  if (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role') {
    throw new LiveError(
      '--anon-key is a service role / secret key. The live check must use the public anon key: a service key bypasses RLS, so every table would look exposed. Never paste the service key into tools you do not control.',
    );
  }
  return url;
}

function headersFor(anonKey: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: anonKey, Accept: 'application/json' };
  // Legacy anon keys are JWTs and go in Authorization too. New publishable keys do not.
  if (anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${anonKey}`;
  return headers;
}

async function discoverTables(
  base: string,
  anonKey: string,
  doFetch: typeof fetch,
  timeoutMs: number,
): Promise<string[]> {
  try {
    const res = await doFetch(`${base}/rest/v1/`, {
      headers: { ...headersFor(anonKey), Accept: 'application/openapi+json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return [];
    const spec = (await res.json()) as { paths?: Record<string, unknown> };
    return Object.keys(spec.paths ?? {})
      .filter((p) => p !== '/' && !p.startsWith('/rpc/'))
      .map((p) => p.slice(1));
  } catch {
    return [];
  }
}

/**
 * Probes each table with the anon key and reports the ones that return rows.
 * Only the row count matters; returned data is discarded and never printed.
 */
export async function probeLive(
  opts: LiveOptions,
  localTables: string[] = [],
): Promise<LiveResult> {
  const url = validateLiveOptions(opts);
  const base = url.origin;
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const anonKey = opts.anonKey.trim();

  let tables: string[];
  let source: LiveResult['source'];
  if (opts.tables && opts.tables.length > 0) {
    tables = opts.tables;
    source = 'option';
  } else {
    tables = await discoverTables(base, anonKey, doFetch, timeoutMs);
    source = 'openapi';
    if (tables.length === 0) {
      tables = localTables;
      source = tables.length > 0 ? 'migrations' : 'none';
    }
  }

  const findings: RawFinding[] = [];
  const queue = [...new Set(tables)];
  const worker = async () => {
    for (let table = queue.shift(); table !== undefined; table = queue.shift()) {
      try {
        const res = await doFetch(`${base}/rest/v1/${encodeURIComponent(table)}?select=*&limit=1`, {
          headers: headersFor(anonKey),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) continue;
        const body: unknown = await res.json();
        if (Array.isArray(body) && body.length > 0) {
          findings.push({
            message: `Table "${table}" returned rows to an anonymous request (anon key only, no login).`,
          });
        }
      } catch {
        // Network errors and timeouts are not findings.
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));

  findings.sort((a, b) => a.message.localeCompare(b.message));
  return { findings, tablesChecked: [...new Set(tables)], source };
}
