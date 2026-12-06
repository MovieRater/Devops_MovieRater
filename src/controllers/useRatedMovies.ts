import { useEffect, useState } from 'react';
import { getBasicMovie } from '@/api/tmdb';
import type { BasicMovie } from '@/models/movie';

/** Films already looked up, kept for the session so the profile does not ask TMDB again. */
const known = new Map<number, BasicMovie>();
/** Lookups at a time, to stay under TMDB's rate limit when a user has rated many films. */
const BATCH_SIZE = 8;

/** For tests. */
export function clearRatedMoviesCache() {
    known.clear();
}

/**
 * Title, year and poster for rated films. movie_reactions only stores the TMDB id, so the
 * rest comes from TMDB. A film TMDB cannot answer for is left out of the map.
 */
export function useRatedMovies(movieIds: number[]) {
    const [movies, setMovies] = useState<Record<number, BasicMovie>>(() => Object.fromEntries(known));
    const [loading, setLoading] = useState(false);
    const key = [...movieIds].sort((a, b) => a - b).join(',');

    useEffect(() => {
        const missing = key ? key.split(',').map(Number).filter((id) => !known.has(id)) : [];
        if (!missing.length) {
            setLoading(false);
            return;
        }
        let cancelled = false;
        setLoading(true);

        (async () => {
            for (let i = 0; i < missing.length && !cancelled; i += BATCH_SIZE) {
                const batch = missing.slice(i, i + BATCH_SIZE);
                const found = await Promise.all(batch.map((id) => getBasicMovie(id).catch(() => null)));
                found.forEach((movie) => {
                    if (movie) known.set(movie.id, movie);
                });
                if (!cancelled) setMovies(Object.fromEntries(known));
            }
            if (!cancelled) setLoading(false);
        })();

        return () => {
            cancelled = true;
        };
    }, [key]);

    return { movies, loading };
}
