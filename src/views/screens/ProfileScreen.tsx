import { useEffect, useState } from 'react';
import { useAuth } from '../../controllers/AuthProvider';
import { useReactionsStore } from '../../controllers/useReactionsStore';
import { REACTION } from '../../models/reaction';
import { BasicMovie } from '../../models/movie';
import { loadBasicMovieById } from '../../api/movies';


interface ProfileScreenProps {
    onSelectMovie: (movie: BasicMovie) => void;
}

export function ProfileScreen({
                                  onSelectMovie,
                              }: ProfileScreenProps) {
    const { user } = useAuth();

    const reactions = useReactionsStore((s) => s.reactions);

    const [likedMovies, setLikedMovies] = useState<BasicMovie[]>([]);
    const [lovedMovies, setLovedMovies] = useState<BasicMovie[]>([]);

    const [showAllLoved, setShowAllLoved] = useState(false);
    const [showAllLiked, setShowAllLiked] = useState(false);

    const likedIds = Object.entries(reactions)
        .filter(([, reaction]) => reaction === REACTION.like)
        .map(([id]) => Number(id));

    const lovedIds = Object.entries(reactions)
        .filter(([, reaction]) => reaction === REACTION.love)
        .map(([id]) => Number(id));

    const displayedLovedMovies = showAllLoved
        ? lovedMovies
        : lovedMovies.slice(0, 6);

    const displayedLikedMovies = showAllLiked
        ? likedMovies
        : likedMovies.slice(0, 6);

    useEffect(() => {
        async function loadMovies() {
            const liked = await Promise.all(
                likedIds.map(loadBasicMovieById)
            );

            const loved = await Promise.all(
                lovedIds.map(loadBasicMovieById)
            );

            setLikedMovies(liked);
            setLovedMovies(loved);
        }

        loadMovies().catch(console.error);
    }, [reactions]);

    return (
        <main className="px-6 py-6 pb-10">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-3xl font-semibold mb-6">
                    Profile
                </h1>

                <div className="space-y-4 rounded-lg border p-6">
                    <div>
                        <p className="text-sm text-muted-foreground">
                            Username
                        </p>
                        <p>{user?.name}</p>
                    </div>

                    <div>
                        <p className="text-sm text-muted-foreground">
                            Email
                        </p>
                        <p>{user?.email}</p>
                    </div>
                </div>

                {/* Loved Movies */}
                <div className="mt-8">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xl font-semibold">
                            ⭐ Loved Movies ({lovedMovies.length})
                        </h2>

                        {lovedMovies.length > 10 && (
                            <button
                                onClick={() =>
                                    setShowAllLoved(!showAllLoved)
                                }
                                className="text-sm text-primary hover:underline"
                            >
                                {showAllLoved
                                    ? 'Show less'
                                    : 'See all'}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-6 gap-4">
                        {displayedLovedMovies.map((movie) => (
                            <div
                                key={movie.id}
                                onClick={() =>
                                    onSelectMovie(movie)
                                }
                                className="cursor-pointer hover:opacity-80 hover:scale-[1.02] transition-all"
                            >
                                <img
                                    src={movie.posterUrl}
                                    alt={movie.title}
                                    className="rounded-lg w-full"
                                />

                                <p className="mt-2 text-sm line-clamp-2">
                                    {movie.title}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Liked Movies */}
                <div className="mt-8">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xl font-semibold">
                            👍 Liked Movies ({likedMovies.length})
                        </h2>

                        {likedMovies.length > 10 && (
                            <button
                                onClick={() =>
                                    setShowAllLiked(!showAllLiked)
                                }
                                className="text-sm text-primary hover:underline"
                            >
                                {showAllLiked
                                    ? 'Show less'
                                    : 'See all'}
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 lg:grid-cols-6 gap-4">
                        {displayedLikedMovies.map((movie) => (
                            <div
                                key={movie.id}
                                onClick={() =>
                                    onSelectMovie(movie)
                                }
                                className="cursor-pointer hover:opacity-80 hover:scale-[1.02] transition-all"
                            >
                                <img
                                    src={movie.posterUrl}
                                    alt={movie.title}
                                    className="rounded-lg w-full"
                                />

                                <p className="mt-2 text-sm line-clamp-2">
                                    {movie.title}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </main>
    );
}