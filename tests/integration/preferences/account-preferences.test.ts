import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEnabledRatings, saveEnabledRatings } from '@/models/profileRepository';
import type { EnabledRatings } from '@/models/movie';

// Exercise the real repository and Supabase SDK against an HTTP fixture.
// Database persistence and row-level security need a separate real-database suite.
let account: EnabledRatings | null;
let unavailable: boolean;
let unexpected: string[];
beforeEach(() => {
  account = { imdb: false, rottenTomatoes: true, metacritic: true };
  unavailable = false;
  unexpected = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? 'GET';
    if (url.origin !== 'https://example.supabase.co' || url.pathname !== '/rest/v1/profiles' || url.searchParams.get('id') !== 'eq.viewer' || !['GET', 'PATCH'].includes(method)) {
      unexpected.push(`${method} ${url.href}`);
      throw new Error('Unexpected account request');
    }
    if (unavailable) return Response.json({ message: 'Account preferences unavailable' }, { status: 503 });
    if (method === 'PATCH') {
      account = JSON.parse(String(init.body)).enabled_ratings;
      return new Response(null, { status: 204 });
    }
    return Response.json(account ? { enabled_ratings: account } : null);
  }));
});
afterEach(() => {
  vi.useRealTimers();
  expect(unexpected).toEqual([]);
});

describe('Account rating preferences', () => {
  it('restores saved sources and reads back an updated choice through the Supabase client', async () => {
    expect(await getEnabledRatings('viewer')).toEqual({ imdb: false, rottenTomatoes: true, metacritic: true });
    const next = { imdb: true, rottenTomatoes: false, metacritic: true };
    await saveEnabledRatings('viewer', next);
    expect(await getEnabledRatings('viewer')).toEqual(next);
  });

  it('reports no saved choice for an account without a profile', async () => {
    account = null;
    expect(await getEnabledRatings('viewer')).toBeNull();
  });

  it('reports a failed load so the app can retain its local choice', async () => {
    unavailable = true;
    // The SDK retries temporary read failures; advance its backoff without real waits.
    vi.useFakeTimers();
    const failed = expect(getEnabledRatings('viewer')).rejects.toMatchObject({ message: 'Account preferences unavailable' });
    await vi.runAllTimersAsync();
    await failed;
  });

  it('reports a failed save without claiming that the account choice changed', async () => {
    unavailable = true;
    await expect(saveEnabledRatings('viewer', { imdb: true, rottenTomatoes: false, metacritic: true })).rejects.toMatchObject({ message: 'Account preferences unavailable' });
    unavailable = false;
    expect(await getEnabledRatings('viewer')).toEqual({ imdb: false, rottenTomatoes: true, metacritic: true });
  });
});
