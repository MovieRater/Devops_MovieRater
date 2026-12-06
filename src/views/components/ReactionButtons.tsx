import { Star, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useReaction } from '../../controllers/useReactions';
import { REACTION, type Reaction } from '../../models/reaction';

export const REACTION_OPTIONS: { reaction: Reaction; label: string; Icon: typeof Star }[] = [
    { reaction: REACTION.dislike, label: 'Not for me', Icon: ThumbsDown },
    { reaction: REACTION.like, label: 'Like', Icon: ThumbsUp },
    { reaction: REACTION.love, label: 'Super like', Icon: Star },
];

interface ReactionButtonsProps {
    movieId: number;
    movieTitle: string;
    /** Smaller buttons without the sign-in hint, for lists. */
    compact?: boolean;
}

/**
 * The user's own rating of a film: 0 (not for me), 1 (like) or 2 (super like), saved to their
 * account. Clicking the chosen rating again removes it.
 */
export function ReactionButtons({ movieId, movieTitle, compact = false }: ReactionButtonsProps) {
    const { reaction, toggle, canReact } = useReaction(movieId);

    return (
        <div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={`Your rating of ${movieTitle}`}>
                {REACTION_OPTIONS.map(({ reaction: value, label, Icon }) => {
                    const chosen = reaction === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            onClick={() => toggle(value)}
                            disabled={!canReact}
                            aria-pressed={chosen}
                            aria-label={compact ? label : undefined}
                            title={compact ? label : undefined}
                            className={`flex items-center gap-2 rounded-lg border transition-colors disabled:opacity-50 disabled:pointer-events-none
                                ${compact ? 'p-2' : 'px-4 py-2 text-sm'}
                                ${chosen ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-secondary'}`}
                        >
                            <Icon className="w-4 h-4" />
                            {!compact && label}
                        </button>
                    );
                })}
            </div>
            {!canReact && !compact && (
                <p className="mt-2 text-xs text-muted-foreground">Sign in to rate this film.</p>
            )}
        </div>
    );
}
