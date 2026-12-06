// -------------------------------------------------------------
// CONFIG
// -------------------------------------------------------------

const OMDB_API_KEY = import.meta.env.VITE_OMDB_API_KEY;
const OMDB_BASE_URL = "https://www.omdbapi.com";

if (!OMDB_API_KEY) {
    console.error("OMDB_API_KEY is missing. Check your .env.");
}

// -------------------------------------------------------------
// BASE FETCH WRAPPER
// -------------------------------------------------------------

async function omdbFetch(params: Record<string, string>) {
    const url = new URL(OMDB_BASE_URL);
    url.searchParams.set("apikey", OMDB_API_KEY);

    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }

    const res = await fetch(url.toString());

    if (!res.ok) {
        throw new Error(`OMDB error: ${res.status} ${res.statusText}`);
    }

    const json = await res.json();

    // OMDB returns { Response: "False", Error: "Movie not found!" }
    if (json.Response === "False") {
        throw new Error(json.Error || "Unknown OMDB error");
    }

    return json;
}

// -------------------------------------------------------------
// PUBLIC API FUNCTIONS
// -------------------------------------------------------------

export async function getOmdbByImdbId(imdbId: string) {
    return omdbFetch({ i: imdbId });
}

// -------------------------------------------------------------
// RATING PARSER
// -------------------------------------------------------------
interface OmdbRatingEntry {
    Source: string;
    Value: string;
}

interface OmdbMovieResponse {
    Ratings: OmdbRatingEntry[];
}

export type OmdbRatings = {
    imdb: number;
    rottenTomatoes: number;
    metacritic: number;
};

export function mapOmdbRatings(omdb: OmdbMovieResponse): OmdbRatings {
    const ratingsArray = omdb.Ratings || [];

    let imdb = 0;
    let rottenTomatoes = 0;
    let metacritic = 0;

    for (const r of ratingsArray) {
        if (r.Source === "Internet Movie Database") {
            imdb = parseFloat(r.Value.split("/")[0]) || 0;
        } else if (r.Source === "Rotten Tomatoes") {
            rottenTomatoes = parseFloat(r.Value.replace("%", "")) || 0;
        } else if (r.Source === "Metacritic") {
            metacritic = parseFloat(r.Value.split("/")[0]) || 0;
        }
    }

    return { imdb, rottenTomatoes, metacritic };
}

// -------------------------------------------------------------
// LOCAL CACHE (OMDB HAS STRICT LIMITS)
// -------------------------------------------------------------
const OMDB_CACHE_KEY = "omdb_cache";

const HOUR_MS = 60 * 60 * 1000;
/** Films with all three scores rarely change. */
export const OMDB_COMPLETE_TTL_MS = 7 * 24 * HOUR_MS;
/**
 * A missing score (often Rotten Tomatoes on a new film) usually arrives later, so incomplete
 * ratings are asked for again soon. Shorter than the 24-hour trending list, so its next
 * refresh picks the score up.
 */
export const OMDB_INCOMPLETE_TTL_MS = 12 * HOUR_MS;

interface OmdbCacheEntry {
    ratings: OmdbRatings;
    fetchedAt: number;
}

type OmdbCache = Record<string, OmdbCacheEntry>;

function loadOmdbCache(): OmdbCache {
    try {
        const parsed = JSON.parse(localStorage.getItem(OMDB_CACHE_KEY) || "{}");
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
}

function saveOmdbCache(cache: OmdbCache) {
    try {
        localStorage.setItem(OMDB_CACHE_KEY, JSON.stringify(cache));
    } catch {
        /* storage full or unavailable: the ratings are still returned */
    }
}

function isComplete(ratings: OmdbRatings): boolean {
    return ratings.imdb > 0 && ratings.rottenTomatoes > 0 && ratings.metacritic > 0;
}

/** Entries saved before the cache had timestamps have no fetchedAt and count as expired. */
function isFresh(entry: OmdbCacheEntry | undefined, now: number): entry is OmdbCacheEntry {
    if (!entry || typeof entry.fetchedAt !== "number" || !entry.ratings) return false;
    const ttl = isComplete(entry.ratings) ? OMDB_COMPLETE_TTL_MS : OMDB_INCOMPLETE_TTL_MS;
    return now - entry.fetchedAt < ttl;
}

// -------------------------------------------------------------
// CACHED LOOKUP
// -------------------------------------------------------------

/** Lookups in progress, so the same film is not asked for twice at the same time. */
const inFlight = new Map<string, Promise<OmdbRatings>>();

export async function getOmdbRatingsCached(imdbId: string): Promise<OmdbRatings> {
    const cached = loadOmdbCache()[imdbId];

    if (isFresh(cached, Date.now())) {
        return cached.ratings;
    }

    const pending = inFlight.get(imdbId);
    if (pending) return pending;

    const request = (async () => {
        try {
            const ratings = mapOmdbRatings(await getOmdbByImdbId(imdbId));

            // Read the cache again before writing. The trending page looks up many films at
            // once; writing back the copy read before the request would drop their entries.
            const cache = loadOmdbCache();
            cache[imdbId] = { ratings, fetchedAt: Date.now() };
            saveOmdbCache(cache);

            return ratings;
        } catch (err) {
            console.error(`OMDB fetch failed for ${imdbId}:`, err);

            // Rethrow, so the caller marks the movie for retry. Empty ratings would look like
            // "this film has no ratings" and hide it (isListable), emptying the page in an outage.
            throw err;
        } finally {
            inFlight.delete(imdbId);
        }
    })();

    inFlight.set(imdbId, request);
    return request;
}
