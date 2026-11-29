// External response fixtures shared by integration and browser tests.
// Application modules, mapping, caching and rendering remain real.
const movies = [
  { id: 1, title: 'Arrival', release_date: '2016-11-11', genre_ids: [18], poster_path: null },
  { id: 2, title: 'The Matrix', release_date: '1999-03-31', genre_ids: [28], poster_path: null },
];

export function movieApiResponse(url: URL, ratingsUnavailable = false): { status?: number; body: unknown } | undefined {
  if (url.origin === 'https://www.omdbapi.com') {
    if (ratingsUnavailable) return { status: 503, body: { Error: 'Unavailable' } };
    return { body: { Response: 'True', Ratings: [
      { Source: 'Internet Movie Database', Value: url.searchParams.get('i') === 'tt1' ? '7.9/10' : '8.7/10' },
      { Source: 'Rotten Tomatoes', Value: '94%' },
      { Source: 'Metacritic', Value: '81/100' },
    ] } };
  }
  if (url.origin !== 'https://tmdb.test') return undefined;
  const path = url.pathname.replace(/^\/3\//, '');
  if (path === 'genre/movie/list') return { body: { genres: [{ id: 18, name: 'Drama' }, { id: 28, name: 'Action' }] } };
  if (path === 'trending/movie/week') return { body: { results: movies } };
  if (path === 'search/movie') return { body: { results: movies.filter(movie => movie.title.toLowerCase().includes((url.searchParams.get('query') ?? '').toLowerCase())) } };
  const match = path.match(/^movie\/(1|2)(?:\/(credits|external_ids|release_dates))?$/);
  if (!match) return undefined;
  const [, id, resource] = match;
  if (resource === 'credits') return { body: { crew: [{ job: 'Director', name: id === '1' ? 'Denis Villeneuve' : 'The Wachowskis' }], cast: [{ name: id === '1' ? 'Amy Adams' : 'Keanu Reeves' }] } };
  if (resource === 'external_ids') return { body: { imdb_id: `tt${id}` } };
  if (resource === 'release_dates') return { body: { results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'PG-13' }] }] } };
  return { body: { runtime: 116, overview: id === '1' ? 'A linguist learns to communicate with visitors from another world.' : 'A hacker discovers the world is a simulation.', original_language: 'en', origin_country: ['US'] } };
}
