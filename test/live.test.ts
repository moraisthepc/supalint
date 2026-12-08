import { describe, expect, it, vi } from 'vitest';
import { LiveError, probeLive, validateLiveOptions } from '../src/live/probe.js';
import { FAKE_SB_SECRET, fakeJwt } from './helpers.js';

const URL_ = 'https://abc.supabase.co';
const ANON = fakeJwt('anon');

function mockFetch(routes: Record<string, { status: number; body: unknown }>) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const route = Object.entries(routes).find(([path]) => url === URL_ + path);
    const { status, body } = route?.[1] ?? { status: 404, body: {} };
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe('validateLiveOptions', () => {
  it('refuses service role and secret keys', () => {
    expect(() => validateLiveOptions({ url: URL_, anonKey: fakeJwt('service_role') })).toThrow(
      LiveError,
    );
    expect(() => validateLiveOptions({ url: URL_, anonKey: FAKE_SB_SECRET })).toThrow(
      /service role/,
    );
  });

  it('refuses invalid URLs and empty keys', () => {
    expect(() => validateLiveOptions({ url: 'not a url', anonKey: ANON })).toThrow(/valid URL/);
    expect(() => validateLiveOptions({ url: 'ftp://x', anonKey: ANON })).toThrow(/https/);
    expect(() => validateLiveOptions({ url: URL_, anonKey: '  ' })).toThrow(/required/);
  });
});

describe('probeLive', () => {
  it('discovers tables from the OpenAPI spec and reports the ones that return rows', async () => {
    const fetch = mockFetch({
      '/rest/v1/': {
        status: 200,
        body: { paths: { '/': {}, '/profiles': {}, '/invoices': {}, '/rpc/fn': {} } },
      },
      '/rest/v1/profiles?select=*&limit=1': {
        status: 200,
        body: [{ id: 1, email: 'secret@x.com' }],
      },
      '/rest/v1/invoices?select=*&limit=1': { status: 200, body: [] },
    });
    const result = await probeLive({ url: URL_, anonKey: ANON, fetch });
    expect(result.source).toBe('openapi');
    expect(result.tablesChecked).toEqual(['profiles', 'invoices']);
    expect(result.findings).toEqual([
      {
        message:
          'Table "profiles" returned rows to an anonymous request (anon key only, no login).',
      },
    ]);
    // Row data must never leak into the report.
    expect(JSON.stringify(result)).not.toContain('secret@x.com');
  });

  it('sends the anon key as apikey and, for JWT keys, as a bearer token', async () => {
    const fetch = mockFetch({});
    await probeLive({ url: URL_, anonKey: ANON, fetch, tables: ['t'] });
    const headers = fetch.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers.apikey).toBe(ANON);
    expect(headers.Authorization).toBe(`Bearer ${ANON}`);

    const fetch2 = mockFetch({});
    await probeLive({ url: URL_, anonKey: 'sb_publishable_abc123', fetch: fetch2, tables: ['t'] });
    const headers2 = fetch2.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers2.Authorization).toBeUndefined();
  });

  it('falls back to tables from local migrations when the spec is not available', async () => {
    const fetch = mockFetch({
      '/rest/v1/': { status: 401, body: {} },
      '/rest/v1/notes?select=*&limit=1': { status: 401, body: { message: 'denied' } },
    });
    const result = await probeLive({ url: URL_, anonKey: ANON, fetch }, ['notes']);
    expect(result.source).toBe('migrations');
    expect(result.findings).toEqual([]);
  });

  it('treats network errors as "not exposed"', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('ECONNRESET');
    }) as unknown as typeof globalThis.fetch;
    const result = await probeLive({ url: URL_, anonKey: ANON, fetch, tables: ['a'] });
    expect(result.findings).toEqual([]);
  });
});
