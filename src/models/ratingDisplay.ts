import type { Rating } from './movie';

export type RatingSource = keyof Rating;

/**
 * Ratings use 0 for "not available": OMDb has no score for the film, or it has not loaded yet.
 * No real IMDb or Metacritic score is 0. A true 0% on Rotten Tomatoes is rare enough to accept.
 */
export function hasRating(value: number): boolean {
    return value > 0;
}

/** False when no source has a score for the film; such films are left out of the list. */
export function hasAnyRating(ratings: Rating): boolean {
    return hasRating(ratings.imdb) || hasRating(ratings.rottenTomatoes) || hasRating(ratings.metacritic);
}

/**
 * Whether a trending film belongs in the list: it has a score, or its ratings could not be
 * fetched yet (retryNeeded) and are retried on the next load. Only films that OMDb answered
 * for without any score are left out, so an OMDb outage does not empty the front page.
 */
export function isListable(movie: { ratings: Rating; retryNeeded?: boolean }): boolean {
    return hasAnyRating(movie.ratings) || Boolean(movie.retryNeeded);
}

/** Shown instead of a number when a rating is missing. */
export const MISSING_RATING = '–';

/** IMDb with one decimal, Rotten Tomatoes with %, Metacritic as is; '–' when missing. */
export function formatRating(value: number, source: RatingSource): string {
    if (!hasRating(value)) return MISSING_RATING;
    if (source === 'imdb') return value.toFixed(1);
    if (source === 'rottenTomatoes') return `${value}%`;
    return String(value);
}

/** Text colour for a rating; missing ratings are muted, never red. */
export function ratingColor(value: number, source: RatingSource): string {
    if (!hasRating(value)) return 'text-muted-foreground';
    const [green, yellow] = source === 'imdb' ? [7, 5] : source === 'rottenTomatoes' ? [60, 40] : [61, 40];
    if (value >= green) return 'text-green-400';
    if (value >= yellow) return 'text-yellow-400';
    return 'text-red-400';
}

/** Sort comparison where missing ratings always go last, whichever way the list is sorted. */
export function compareRatings(a: number, b: number, order: 'asc' | 'desc'): number {
    const aHas = hasRating(a);
    const bHas = hasRating(b);
    if (!aHas || !bHas) return Number(bHas) - Number(aHas);
    return order === 'desc' ? b - a : a - b;
}
