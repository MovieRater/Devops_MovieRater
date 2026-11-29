import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadTrendingMovies, TRENDING_MAX_PAGES } from '@/api/movies';

const mocks = vi.hoisted(() => ({
  /** TMDB pages: page number -> movie ids on it. */
  pages: {} as Record<number, number[]>,
  /** Movie ids that OMDb has ratings for. */
  rated: new Set<number>(),
  omdbDown: false,
}));

vi.mock('@/api/tmdb', () => ({
  getTrendingMovies: vi.fn(async (page: number) => ({
    results: (mocks.pages[page] ?? []).map((id) => ({ id })),
  })),
  mapTmdbBasicMovie: (m: { id: number }) => ({ id: m.id, title: `Film ${m.id}`, year: 2026, posterUrl: '', genre: [] }),
  getMovieCredits: vi.fn(async () => ({ crew: [] })),
  safeGetExternalIds: vi.fn(async (id: number) => ({ imdb_id: `tt${id}`, retryNeeded: false })),
  searchMovies: vi.fn(),
  getMovieDetails: vi.fn(),
  getMovieReleaseDates: vi.fn(),
}));
vi.mock('@/api/omdb', () => ({
  getOmdbRatingsCached: vi.fn(async (imdbId: string) => {
    if (mocks.omdbDown) throw new Error('OMDb 503');
    const id = Number(imdbId.slice(2));
    return mocks.rated.has(id)
      ? { imdb: 7, rottenTomatoes: 80, metacritic: 70 }
      : { imdb: 0, rottenTomatoes: 0, metacritic: 0 };
  }),
}));

import { getTrendingMovies } from '@/api/tmdb';

const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
const rated = (movies: { ratings: { imdb: number } }[]) => movies.filter((m) => m.ratings.imdb > 0).length;

beforeEach(() => {
  vi.mocked(getTrendingMovies).mockClear();
  localStorage.clear();
  mocks.pages = {};
  mocks.rated = new Set();
  mocks.omdbDown = false;
});

describe('loadTrendingMovies', () => {
  it('stops after one page when it already has 20 rated films', async () => {
    mocks.pages = { 1: range(1, 20), 2: range(21, 20) };
    mocks.rated = new Set(range(1, 20));
    const movies = await loadTrendingMovies();
    expect(movies).toHaveLength(20);
    expect(getTrendingMovies).toHaveBeenCalledTimes(1);
  });

  it('fetches further pages until 20 films have a rating', async () => {
    mocks.pages = { 1: range(1, 20), 2: range(21, 20), 3: range(41, 20) };
    mocks.rated = new Set([...range(1, 12), ...range(21, 5), ...range(41, 10)]); // 12 + 5 + 10
    const movies = await loadTrendingMovies();
    expect(getTrendingMovies).toHaveBeenCalledTimes(3);
    expect(rated(movies)).toBe(27);
  });

  it(`gives up after ${TRENDING_MAX_PAGES} pages, or when TMDB runs out`, async () => {
    for (let p = 1; p <= 8; p++) mocks.pages[p] = range(p * 100, 20); // nothing rated
    await loadTrendingMovies();
    expect(getTrendingMovies).toHaveBeenCalledTimes(TRENDING_MAX_PAGES);

    vi.mocked(getTrendingMovies).mockClear();
    localStorage.clear();
    mocks.pages = { 1: range(1, 20), 2: range(21, 3) };
    await loadTrendingMovies();
    expect(getTrendingMovies).toHaveBeenCalledTimes(2);
  });

  it('keeps the films and fetches no further pages while OMDb is down', async () => {
    mocks.pages = { 1: range(1, 20), 2: range(21, 20) };
    mocks.omdbDown = true;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const movies = await loadTrendingMovies();
    expect(getTrendingMovies).toHaveBeenCalledTimes(1);
    expect(movies).toHaveLength(20);
    expect(movies.every((m) => m.retryNeeded)).toBe(true);
  });

  it('skips films that moved between pages instead of listing them twice', async () => {
    mocks.pages = { 1: range(1, 20), 2: [20, ...range(21, 19)] };
    mocks.rated = new Set(range(1, 15));
    const movies = await loadTrendingMovies();
    expect(new Set(movies.map((m) => m.id)).size).toBe(movies.length);
  });

  it('tops up a short cached list from the next page, keeping the cache', async () => {
    mocks.pages = { 1: range(1, 20), 2: range(21, 20) };
    mocks.rated = new Set([...range(1, 10), ...range(21, 20)]);
    localStorage.setItem('tmdb_trending_cache', JSON.stringify((await loadTrendingMovies()).slice(0, 20)));
    vi.mocked(getTrendingMovies).mockClear();

    const movies = await loadTrendingMovies();
    expect(getTrendingMovies).toHaveBeenCalledTimes(1);
    expect(getTrendingMovies).toHaveBeenCalledWith(2);
    expect(rated(movies)).toBe(30);
  });
});
