import { create } from 'zustand';
import type { Answer, Film, PickReaction, Reaction, Verdict } from '@/models/taste';
import { REACTION, type Reaction as MovieReaction } from '@/models/reaction';

// Clues and suggestion reactions live in localStorage. Verdicts on seen films are also
// reported to the verdict sink, which saves them to movie_reactions for a signed-in user.
const ANSWERS_KEY = 'tasteClues';
const REACTIONS_KEY = 'tastePickReactions';

function load<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(key: string, items: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* storage unavailable: keep the in-memory value */
  }
}

/** A verdict as stored in movie_reactions. "unseen" is not a verdict and stays local. */
export function verdictReaction(verdict: Verdict): MovieReaction | null {
  if (verdict === 'not') return REACTION.dislike;
  if (verdict === 'like') return REACTION.like;
  if (verdict === 'super') return REACTION.love;
  return null;
}

/** Receives every change to a film's verdict; null means the verdict was taken back. */
export type VerdictSink = (movieId: number, reaction: MovieReaction | null) => void;

let verdictSink: VerdictSink | null = null;

/** Set by useSyncTasteVerdicts while a user is signed in, null otherwise. */
export function setVerdictSink(sink: VerdictSink | null) {
  verdictSink = sink;
}

function reportVerdictChanges(before: Answer[], after: Answer[]) {
  if (!verdictSink) return;
  const byFilm = (list: Answer[]) => new Map(list.map((a) => [a.film.tmdbId, verdictReaction(a.verdict)]));
  const old = byFilm(before);
  const now = byFilm(after);
  for (const movieId of new Set([...old.keys(), ...now.keys()])) {
    const next = now.get(movieId) ?? null;
    if ((old.get(movieId) ?? null) !== next) verdictSink(movieId, next);
  }
}

interface TasteState {
  /** Clues: every answer so far. Re-answering a film replaces the earlier answer. */
  answers: Answer[];
  /** Reactions to suggestions. Clicking the same reaction again removes it. */
  reactions: PickReaction[];
  answer: (film: Film, verdict: Verdict, source: Answer['source'], hunchId?: string) => void;
  react: (film: Film, reaction: Reaction) => void;
  /** Puts back an earlier state (used by Undo). */
  restore: (answers: Answer[], reactions: PickReaction[]) => void;
  /** Starts over. Films saved for later are kept, and so are verdicts already saved to the account. */
  reset: () => void;
}

export const useTasteStore = create<TasteState>((set, get) => ({
  answers: load<Answer>(ANSWERS_KEY),
  reactions: load<PickReaction>(REACTIONS_KEY),
  answer: (film, verdict, source, hunchId) => {
    const before = get().answers;
    const next: Answer = { film, verdict, source, hunchId, answeredAt: new Date().toISOString() };
    const answers = [...before.filter((a) => a.film.tmdbId !== film.tmdbId), next];
    save(ANSWERS_KEY, answers);
    set({ answers });
    reportVerdictChanges(before, answers);
  },
  react: (film, reaction) =>
    set((state) => {
      const previous = state.reactions.find((r) => r.film.tmdbId === film.tmdbId);
      const others = state.reactions.filter((r) => r.film.tmdbId !== film.tmdbId);
      const reactions = previous?.reaction === reaction
        ? others
        : [...others, { film, reaction, reactedAt: new Date().toISOString() }];
      save(REACTIONS_KEY, reactions);
      return { reactions };
    }),
  restore: (answers, reactions) => {
    const before = get().answers;
    save(ANSWERS_KEY, answers);
    save(REACTIONS_KEY, reactions);
    set({ answers, reactions });
    reportVerdictChanges(before, answers);
  },
  reset: () => {
    // No reportVerdictChanges here: Start over clears the game, not the user's ratings.
    const reactions = get().reactions.filter((r) => r.reaction === 'later');
    save(ANSWERS_KEY, []);
    save(REACTIONS_KEY, reactions);
    set({ answers: [], reactions });
  },
}));
