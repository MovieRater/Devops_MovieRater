import { useEffect } from 'react';
import { useAuth } from './AuthProvider';
import { useReactionsStore } from './useReactionsStore';
import { setVerdictSink, useTasteStore, verdictReaction } from './useTasteStore';
import { getReactions, removeReaction, saveReaction } from '@/models/reactionRepository';
import type { Reaction } from '@/models/reaction';

/**
 * Call once near the top of App. While a user is signed in, Suggest now verdicts
 * (not / like / super) are saved to movie_reactions. Unseen films, suggestion
 * reactions and mood stay local.
 */
export function useSyncTasteVerdicts() {
    const { user } = useAuth();
    const userId = user?.id;
    const setReaction = useReactionsStore((s) => s.setReaction);

    useEffect(() => {
        if (!userId) return;
        let cancelled = false;

        const persist = (movieId: number, reaction: Reaction | null) =>
            reaction === null ? removeReaction(userId, movieId) : saveReaction(userId, movieId, reaction);

        setVerdictSink((movieId, reaction) => {
            const previous = useReactionsStore.getState().reactions[movieId] ?? null;
            setReaction(movieId, reaction); // optimistic: other screens see it immediately
            persist(movieId, reaction).catch((e) => {
                console.error('Failed to save verdict', e);
                setReaction(movieId, previous);
            });
        });

        // Verdicts given before signing in: save the ones the account does not have yet.
        // The store is updated after each save, so useSyncReactions' own load cannot overwrite it.
        getReactions(userId)
            .then((saved) => {
                if (cancelled) return;
                for (const a of useTasteStore.getState().answers) {
                    const reaction = verdictReaction(a.verdict);
                    const movieId = a.film.tmdbId;
                    if (reaction === null || saved[movieId] !== undefined) continue;
                    persist(movieId, reaction)
                        .then(() => {
                            if (!cancelled) setReaction(movieId, reaction);
                        })
                        .catch((e) => console.error('Failed to upload verdict', e));
                }
            })
            .catch((e) => console.error('Failed to load reactions for upload', e));

        return () => {
            cancelled = true;
            setVerdictSink(null);
        };
    }, [userId, setReaction]);
}
