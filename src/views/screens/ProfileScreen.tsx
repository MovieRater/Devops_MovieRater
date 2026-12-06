import { useAuth } from '../../controllers/AuthProvider';
import { useReactionsStore } from '../../controllers/useReactionsStore';
import { useRatedMovies } from '../../controllers/useRatedMovies';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { REACTION_OPTIONS, ReactionButtons } from '../components/ReactionButtons';
import type { BasicMovie } from '../../models/movie';

interface ProfileScreenProps {
    onSelectMovie?: (movie: BasicMovie) => void;
}

export function ProfileScreen({ onSelectMovie }: ProfileScreenProps) {
    const { user } = useAuth();
    const reactions = useReactionsStore((s) => s.reactions);
    const ratedIds = Object.keys(reactions).map(Number);
    const { movies, loading } = useRatedMovies(ratedIds);

    return (
        <main className="px-6 py-6 pb-10">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-3xl font-semibold mb-6">Profile</h1>

                <div className="space-y-4 rounded-lg border p-6">
                    <div>
                        <p className="text-sm text-muted-foreground">Username</p>
                        <p>{user?.name}</p>
                    </div>

                    <div>
                        <p className="text-sm text-muted-foreground">Email</p>
                        <p>{user?.email}</p>
                    </div>
                </div>

                <section className="mt-8" aria-labelledby="my-ratings">
                    <h2 id="my-ratings" className="text-2xl font-semibold mb-1">My ratings</h2>
                    <p className="text-sm text-muted-foreground mb-6">
                        {ratedIds.length === 0
                            ? 'You have not rated any films yet. Open a film and choose Not for me, Like or Super like.'
                            : `${ratedIds.length} ${ratedIds.length === 1 ? 'film' : 'films'} rated. Click a rating again to remove it.`}
                    </p>

                    {/* Best first: super like, like, not for me */}
                    {[...REACTION_OPTIONS].reverse().map(({ reaction, label, Icon }) => {
                        const ids = ratedIds.filter((id) => reactions[id] === reaction);
                        if (!ids.length) return null;
                        return (
                            <div key={reaction} className="mb-8">
                                <h3 className="flex items-center gap-2 text-lg font-medium mb-3">
                                    <Icon className="w-4 h-4" /> {label} ({ids.length})
                                </h3>
                                <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                    {ids.map((id) => {
                                        const movie = movies[id];
                                        const title = movie?.title ?? (loading ? 'Loading…' : `Film ${id}`);
                                        return (
                                            <li key={id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                                                <button
                                                    type="button"
                                                    disabled={!movie || !onSelectMovie}
                                                    onClick={() => movie && onSelectMovie?.(movie)}
                                                    className="flex flex-1 min-w-0 items-center gap-3 text-left enabled:hover:text-primary transition-colors"
                                                >
                                                    <div className="w-12 h-[72px] flex-shrink-0 rounded-md overflow-hidden bg-secondary">
                                                        {movie?.posterUrl && (
                                                            <ImageWithFallback src={movie.posterUrl} alt="" className="w-full h-full object-cover" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="truncate">{title}</div>
                                                        {movie && movie.year > 0 && (
                                                            <div className="text-sm text-muted-foreground">{movie.year}</div>
                                                        )}
                                                    </div>
                                                </button>
                                                <ReactionButtons movieId={id} movieTitle={title} compact />
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        );
                    })}
                </section>
            </div>
        </main>
    );
}
