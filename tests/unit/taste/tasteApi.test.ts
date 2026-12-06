import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TASTE_TIMEOUT_MS, fetchAnchors, fetchRecommendations } from '@/api/taste';

vi.mock('@/models/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) } },
}));

/** A server that never answers: the request only ends when its signal aborts. */
const hangingFetch = () => vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
  init.signal!.addEventListener('abort', () => reject(init.signal!.reason));
}));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('taste API client', () => {
  it('gives up with a clear message when the server does not answer in time', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const result = fetchRecommendations({ answers: [], hunches: [], vibe: { choices: [], refineChips: [] }, reactions: [] })
      .catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(TASTE_TIMEOUT_MS + 1);
    expect(await result).toBe('Suggest now took too long to answer. Please try again.');
  });

  it('waits for the given time when a longer limit is passed (relay mode)', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    let settled = false;
    const result = fetchRecommendations(
      { answers: [], hunches: [], vibe: { choices: [], refineChips: [] }, reactions: [] }, TASTE_TIMEOUT_MS * 2,
    ).catch((e: Error) => e.message).finally(() => { settled = true; });
    await vi.advanceTimersByTimeAsync(TASTE_TIMEOUT_MS + 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(TASTE_TIMEOUT_MS);
    expect(await result).toMatch(/took too long/);
  });

  it('returns the answer and sends the login token', async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => Response.json({ mode: 'fake', anchors: [] }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchAnchors()).toEqual({ mode: 'fake', anchors: [] });
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer token' });
  });

  it('passes on the error message from the server', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Too many suggestions for now.' }, { status: 429 })));
    await expect(fetchAnchors()).rejects.toThrow('Too many suggestions for now.');
  });
});
