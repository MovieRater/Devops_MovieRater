import { test as base, expect } from '@playwright/test';
import { movieApiResponse } from './fixtures/movieApi';
import type { EnabledRatings } from '../../src/models/movie';

export const test = base.extend<{ services: { ratingsUnavailable: boolean; savedRatings: EnabledRatings; failSave: boolean; writes: number } }>({
  services: [async ({ page }, use) => {
    const state = { ratingsUnavailable: false, savedRatings: { imdb: false, rottenTomatoes: true, metacritic: true }, failSave: false, writes: 0 };
    const unexpected: string[] = [];
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin === 'http://127.0.0.1:5173') return route.continue();
      const movie = movieApiResponse(url, state.ratingsUnavailable);
      if (movie) return route.fulfill({ status: movie.status ?? 200, json: movie.body });
      if (url.origin === 'https://example.supabase.co' && url.pathname === '/rest/v1/profiles' && url.searchParams.get('id') === 'eq.test-user') {
        if (route.request().method() === 'GET') return route.fulfill({ json: { enabled_ratings: state.savedRatings } });
        if (route.request().method() === 'PATCH') {
          state.writes++;
          if (state.failSave) return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
          state.savedRatings = route.request().postDataJSON().enabled_ratings;
          return route.fulfill({ status: 204 });
        }
      }
      // The signed-in user's reactions (useSyncReactions loads them on login); none in these scenarios.
      if (url.origin === 'https://example.supabase.co' && url.pathname === '/rest/v1/movie_reactions'
        && url.searchParams.get('user_id') === 'eq.test-user' && route.request().method() === 'GET') {
        return route.fulfill({ json: [] });
      }
      unexpected.push(`${route.request().method()} ${url.href}`);
      await route.abort();
    });
    await use(state);
    expect(unexpected, 'No unconfigured external services should be contacted').toEqual([]);
  }, { auto: true }],
});
export { expect };

// Seed an already authenticated session: OAuth itself is outside this suite.
export async function signInSession(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    localStorage.setItem('sb-example-auth-token', JSON.stringify({
      access_token: 'test-access-token', refresh_token: 'test-refresh-token', token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 'test-user', aud: 'authenticated', role: 'authenticated', email: 'viewer@example.test', user_metadata: { name: 'Movie Viewer' }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
    }));
  });
}
