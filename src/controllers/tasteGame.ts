import type { Answer, Film, Hunch, HunchFilm, HunchStatus, PickReaction, Verdict } from '@/models/taste';

/** The "would you rather" questions about right now, asked in this order. */
export const VIBE_PAIRS: [string, string][] = [
  ['😂 Laugh', '😬 Tension'],
  ['🍿 Easy watch', '🧠 Something to chew on'],
  ['⏱ Under 2 hours', "🛋 Epic, I've got time"],
  ['🆕 Newer', '🎞 Classic'],
];
/** What can be adjusted when the suggestions miss. */
export const REFINE_CHIPS = ['Lighter', 'Darker', 'Newer', 'Older', 'Less mainstream', 'Shorter'];
/** Rounds of hunches asked for when none of them gives a lead. */
export const MAX_HUNCH_ROUNDS = 2;
/** "😂 Laugh" -> "Laugh": the word sent to the AI and matched against the eras. */
export const stripEmoji = (s: string) => s.replace(/^[^A-Za-z]+/, '');

/** Anchors answered with a real opinion (not "haven't seen") before hunches start. */
export const ANCHORS_NEEDED = 5;
/** Extra films asked for when no suggestion fits ("Rate more films"). */
export const MORE_ANCHORS = 3;
/**
 * Rounds of suggestions (about 10 films each) shown without a yes before the game stops
 * asking the AI for more and asks the user to rate more films instead.
 */
export const MAX_PICK_ROUNDS = 3;
/** Thumbs down on this many picks (out of the first 5 reacted to) opens the refine step. */
export const MISSES_FOR_REFINE = 3;

const liked = (v: Verdict) => v === 'like' || v === 'super';

export function answerFor(answers: Answer[], tmdbId: number): Answer | undefined {
  return answers.find((a) => a.film.tmdbId === tmdbId);
}

/** Anchors answered with a real opinion so far. */
export function anchorOpinions(answers: Answer[]): number {
  return answers.filter((a) => a.source === 'anchor' && a.verdict !== 'unseen').length;
}

/**
 * Next anchor card, or null once enough anchors have a real answer (or the list runs out).
 * "Rate more films" raises `needed` above the usual five.
 */
export function nextAnchor(anchors: Film[], answers: Answer[], needed = ANCHORS_NEEDED): Film | null {
  if (anchorOpinions(answers) >= needed) return null;
  return anchors.find((f) => !answerFor(answers, f.tmdbId)) ?? null;
}

/**
 * Walks the hunch tree. Within a hunch the films come in order; if the user says
 * "not for me" to the first (confirm) film, the hunch is dropped and its other films are skipped.
 */
export function nextHunchFilm(hunches: Hunch[], answers: Answer[]): { hunch: Hunch; film: HunchFilm } | null {
  for (const hunch of hunches) {
    const first = hunch.films[0];
    const firstAnswer = first && answerFor(answers, first.tmdbId);
    const droppedEarly = first?.role === 'confirm' && firstAnswer?.verdict === 'not';
    for (const film of hunch.films) {
      if (answerFor(answers, film.tmdbId)) continue;
      if (droppedEarly) break;
      return { hunch, film };
    }
  }
  return null;
}

/** confirmed = liked every film seen; dropped = liked none; narrowed = mixed; open = none seen. */
export function hunchStatus(hunch: Hunch, answers: Answer[]): HunchStatus {
  const seen = hunch.films
    .map((f) => answerFor(answers, f.tmdbId)?.verdict)
    .filter((v): v is Verdict => !!v && v !== 'unseen');
  if (!seen.length) return 'open';
  const likes = seen.filter(liked).length;
  if (likes === seen.length) return 'confirmed';
  if (likes === 0) return 'dropped';
  return 'narrowed';
}

/** True when the current picks clearly missed: mostly thumbs down. "Later" counts as a reaction, not a miss. */
export function picksMissed(pickIds: number[], reactions: PickReaction[]): boolean {
  const reacted = pickIds
    .map((id) => reactions.find((r) => r.film.tmdbId === id)?.reaction)
    .filter((r) => !!r)
    .slice(0, 5);
  return reacted.filter((r) => r === 'down').length >= MISSES_FOR_REFINE;
}
