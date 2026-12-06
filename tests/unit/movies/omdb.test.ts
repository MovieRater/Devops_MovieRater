import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getOmdbRatingsCached, mapOmdbRatings, OMDB_COMPLETE_TTL_MS, OMDB_INCOMPLETE_TTL_MS,
} from '@/api/omdb';

const IMDB = { Source: 'Internet Movie Database', Value: '7.4/10' };
const RT = { Source: 'Rotten Tomatoes', Value: '77%' };
const META = { Source: 'Metacritic', Value: '58/100' };
const ALL = { imdb: 7.4, rottenTomatoes: 77, metacritic: 58 };

/** OMDb answers: imdb id -> the Ratings array it returns. */
let omdb: Record<string, { Source: string; Value: string }[]>;
let fetchMock: ReturnType<typeof vi.fn>;

const requestsFor = (imdbId: string) =>
  fetchMock.mock.calls.filter(([url]) => new URL(url).searchParams.get('i') === imdbId).length;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
  omdb = {};
  fetchMock = vi.fn(async (url: string) => {
    const id = new URL(url).searchParams.get('i')!;
    const body = omdb[id] ? { Response: 'True', Ratings: omdb[id] } : { Response: 'False', Error: 'Movie not found!' };
    return { ok: true, json: async () => body };
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('mapOmdbRatings', () => {
  it('reads the three sources and leaves a missing one at 0', () => {
    expect(mapOmdbRatings({ Ratings: [IMDB, RT, META] })).toEqual(ALL);
    expect(mapOmdbRatings({ Ratings: [IMDB, META] })).toEqual({ ...ALL, rottenTomatoes: 0 });
    expect(mapOmdbRatings({ Ratings: [] })).toEqual({ imdb: 0, rottenTomatoes: 0, metacritic: 0 });
  });
});

describe('getOmdbRatingsCached', () => {
  it('keeps every film in the cache when many are looked up at once', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => `tt${i + 1}`);
    ids.forEach((id) => { omdb[id] = [IMDB, RT, META]; });

    await Promise.all(ids.map(getOmdbRatingsCached));
    expect(fetchMock).toHaveBeenCalledTimes(20);

    await Promise.all(ids.map(getOmdbRatingsCached));
    expect(fetchMock).toHaveBeenCalledTimes(20); // all 20 answered from the cache
  });

  it('asks OMDb once when the same film is looked up twice at the same time', async () => {
    omdb.tt1 = [IMDB, RT, META];
    const [a, b] = await Promise.all([getOmdbRatingsCached('tt1'), getOmdbRatingsCached('tt1')]);
    expect(a).toEqual(ALL);
    expect(b).toEqual(ALL);
    expect(requestsFor('tt1')).toBe(1);
  });

  it('fetches a missing Rotten Tomatoes score again once the short expiry has passed', async () => {
    omdb.tt1 = [IMDB, META];
    expect((await getOmdbRatingsCached('tt1')).rottenTomatoes).toBe(0);

    omdb.tt1 = [IMDB, RT, META]; // the Tomatometer has arrived
    vi.advanceTimersByTime(OMDB_INCOMPLETE_TTL_MS - 1000);
    expect((await getOmdbRatingsCached('tt1')).rottenTomatoes).toBe(0);
    expect(requestsFor('tt1')).toBe(1);

    vi.advanceTimersByTime(2000);
    expect(await getOmdbRatingsCached('tt1')).toEqual(ALL);
    expect(requestsFor('tt1')).toBe(2);
  });

  it('keeps complete ratings for a week', async () => {
    omdb.tt1 = [IMDB, RT, META];
    await getOmdbRatingsCached('tt1');

    vi.advanceTimersByTime(OMDB_COMPLETE_TTL_MS - 1000);
    await getOmdbRatingsCached('tt1');
    expect(requestsFor('tt1')).toBe(1);

    vi.advanceTimersByTime(2000);
    await getOmdbRatingsCached('tt1');
    expect(requestsFor('tt1')).toBe(2);
  });

  it('replaces entries saved by the old cache, which had no timestamp', async () => {
    localStorage.setItem('omdb_cache', JSON.stringify({ tt1: { imdb: 7.4, rottenTomatoes: 0, metacritic: 58 } }));
    omdb.tt1 = [IMDB, RT, META];
    expect(await getOmdbRatingsCached('tt1')).toEqual(ALL);
    expect(requestsFor('tt1')).toBe(1);
  });

  it('rethrows and caches nothing when OMDb fails, so the film is retried', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(getOmdbRatingsCached('tt404')).rejects.toThrow('Movie not found!');
    omdb.tt404 = [RT];
    expect((await getOmdbRatingsCached('tt404')).rottenTomatoes).toBe(77);
    expect(requestsFor('tt404')).toBe(2);
  });
});
