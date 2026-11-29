import { describe, expect, it } from 'vitest';
import { compareRatings, formatRating, hasAnyRating, hasRating, isListable, ratingColor } from '@/models/ratingDisplay';

describe('ratingDisplay', () => {
  it('treats 0 as a missing rating', () => {
    expect(hasRating(0)).toBe(false);
    expect(hasRating(6.4)).toBe(true);
  });

  it('knows when a film has no score from any source', () => {
    expect(hasAnyRating({ imdb: 0, rottenTomatoes: 0, metacritic: 0 })).toBe(false);
    expect(hasAnyRating({ imdb: 0, rottenTomatoes: 0, metacritic: 55 })).toBe(true);
    expect(hasAnyRating({ imdb: 6.1, rottenTomatoes: 0, metacritic: 0 })).toBe(true);
  });

  it('lists films with a score or with ratings still to be retried, not films without any', () => {
    const none = { imdb: 0, rottenTomatoes: 0, metacritic: 0 };
    expect(isListable({ ratings: none })).toBe(false);
    expect(isListable({ ratings: none, retryNeeded: true })).toBe(true);
    expect(isListable({ ratings: { ...none, imdb: 6 } })).toBe(true);
  });

  it('shows a dash instead of 0 for every source', () => {
    expect(formatRating(0, 'imdb')).toBe('–');
    expect(formatRating(0, 'rottenTomatoes')).toBe('–');
    expect(formatRating(0, 'metacritic')).toBe('–');
  });

  it('formats real ratings per source', () => {
    expect(formatRating(7, 'imdb')).toBe('7.0');
    expect(formatRating(85, 'rottenTomatoes')).toBe('85%');
    expect(formatRating(72, 'metacritic')).toBe('72');
  });

  it('mutes missing ratings instead of colouring them red', () => {
    expect(ratingColor(0, 'imdb')).toBe('text-muted-foreground');
    expect(ratingColor(3, 'imdb')).toBe('text-red-400');
    expect(ratingColor(5, 'imdb')).toBe('text-yellow-400');
    expect(ratingColor(60, 'rottenTomatoes')).toBe('text-green-400');
    expect(ratingColor(60, 'metacritic')).toBe('text-yellow-400');
  });

  it('sorts missing ratings last in both directions', () => {
    const values = [0, 5, 0, 8, 3];
    expect([...values].sort((a, b) => compareRatings(a, b, 'desc'))).toEqual([8, 5, 3, 0, 0]);
    expect([...values].sort((a, b) => compareRatings(a, b, 'asc'))).toEqual([3, 5, 8, 0, 0]);
  });
});
