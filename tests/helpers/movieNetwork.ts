import { afterEach, beforeEach, expect, vi } from 'vitest';
import { movieApiResponse } from './fixtures/movieApi';

export function useMovieNetwork() {
  const state = { ratingsUnavailable: false, unexpected: [] as string[] };
  beforeEach(() => {
    state.ratingsUnavailable = false;
    state.unexpected = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const response = movieApiResponse(url, state.ratingsUnavailable);
      if (!response) {
        state.unexpected.push(url.href);
        throw new Error(`Unexpected request: ${url.href}`);
      }
      return Response.json(response.body, { status: response.status ?? 200 });
    }));
  });
  afterEach(() => expect(state.unexpected, 'Every external request must have an explicit fixture').toEqual([]));
  return state;
}
