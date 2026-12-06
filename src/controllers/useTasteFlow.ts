import { useRef, useState } from 'react';
import type {
  AiMode, Answer, Film, Hunch, HunchFilm, NoteVerdict, Pick, PickReaction, Reaction, Verdict,
} from '@/models/taste';
import { ERAS, vibeEra } from '@/models/taste';
import { useTasteStore } from './useTasteStore';
import {
  ANCHORS_NEEDED, MAX_HUNCH_ROUNDS, MAX_PICK_ROUNDS, MORE_ANCHORS, VIBE_PAIRS,
  anchorOpinions, hunchStatus, nextAnchor, nextHunchFilm, picksMissed, stripEmoji,
} from './tasteGame';
import { RELAY_TIMEOUT_MS, fetchAnchors, fetchHunches, fetchRecommendations } from '@/api/taste';

export type Phase = 'intro' | 'anchors' | 'thinking' | 'hunches' | 'vibe' | 'picking' | 'picks' | 'stuck' | 'error';
/** Why the search stopped: the AI found no film, or too many rounds went by without a yes. */
export type StuckReason = 'none' | 'many';

/**
 * Where the user is in the flow. Undo steps back through exactly this, so a new field
 * here is saved and restored without any other change.
 */
interface Flow {
  phase: Phase;
  hunches: Hunch[];
  hunchRounds: number;
  vibeIndex: number;
  vibeChoices: string[];
  picks: Pick[];
  /** Picks are shown one at a time: the one at this index. */
  pickIndex: number;
  /** The pick the user said yes to. */
  chosen: Pick | null;
  refineOpen: boolean;
  /** Rounds of suggestions asked for since the last yes (or since the user changed something). */
  pickRounds: number;
  stuckReason: StuckReason;
  /** Anchors with a real answer needed before moving on; "Rate more films" raises it. */
  anchorTarget: number;
  /** True while rating more films after a failed search: the next step is picks, not the mood questions. */
  resumePicks: boolean;
}

const INITIAL_FLOW: Flow = {
  phase: 'intro',
  hunches: [],
  hunchRounds: 0,
  vibeIndex: 0,
  vibeChoices: [],
  picks: [],
  pickIndex: 0,
  chosen: null,
  refineOpen: false,
  pickRounds: 0,
  stuckReason: 'none',
  anchorTarget: ANCHORS_NEEDED,
  resumePicks: false,
};

/** Everything Undo needs to step back one choice. */
interface Snapshot {
  flow: Flow;
  answers: Answer[];
  reactions: PickReaction[];
}

/**
 * The Suggest now flow: warm-up films, hunches, mood questions, suggestions, and what
 * happens when none of them fits. TasteScreen shows the state and calls the actions.
 */
export function useTasteFlow() {
  const answers = useTasteStore((s) => s.answers);
  const answer = useTasteStore((s) => s.answer);
  const reactions = useTasteStore((s) => s.reactions);
  const react = useTasteStore((s) => s.react);
  const reset = useTasteStore((s) => s.reset);
  const restore = useTasteStore((s) => s.restore);

  const [flow, setFlow] = useState<Flow>(INITIAL_FLOW);
  /**
   * The newest flow. The actions read this instead of the rendered value, because they
   * continue after an await and may have changed the flow earlier in the same click.
   */
  const flowRef = useRef(flow);
  const current = () => flowRef.current;
  function update(patch: Partial<Flow>) {
    flowRef.current = { ...flowRef.current, ...patch };
    setFlow(flowRef.current);
  }

  // Not part of Undo: what the server said, and what is being typed.
  const [mode, setMode] = useState<AiMode | null>(null);
  const [error, setError] = useState('');
  const [anchors, setAnchors] = useState<Film[]>([]);
  const [noteVerdict, setNoteVerdict] = useState<NoteVerdict | undefined>();
  const [refineChips, setRefineChips] = useState<string[]>([]);
  const [refineText, setRefineText] = useState('');
  /** "Seen it?" opened on the current pick, to rate it instead. */
  const [ratingOpen, setRatingOpen] = useState(false);
  /** Undo history: one snapshot per choice. */
  const [history, setHistory] = useState<Snapshot[]>([]);
  /** Bumped to cancel an AI request whose answer is no longer wanted (after Undo or Start over). */
  const requestId = useRef(0);

  /** Call before every user choice, so Undo can step back to here. */
  function checkpoint() {
    const { answers: a, reactions: r } = useTasteStore.getState();
    const snapshot: Snapshot = { flow: current(), answers: a, reactions: r };
    setHistory((h) => [...h, snapshot]);
  }

  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    requestId.current++;
    setHistory(history.slice(0, -1));
    restore(last.answers, last.reactions);
    update(last.flow);
    setRatingOpen(false);
  }

  const fail = (err: unknown) => {
    setError(err instanceof Error ? err.message : String(err));
    update({ phase: 'error' });
  };

  const latest = () => useTasteStore.getState().answers;
  // Relay answers by hand and may take minutes; otherwise the default limit ends the spinner.
  const timeoutMs = mode === 'relay' ? RELAY_TIMEOUT_MS : undefined;

  async function start(fresh: boolean) {
    if (fresh) reset();
    const id = ++requestId.current;
    setHistory([]);
    update({
      hunches: [], hunchRounds: 0, picks: [], vibeIndex: 0, vibeChoices: [], refineOpen: false,
      pickRounds: 0, anchorTarget: ANCHORS_NEEDED, resumePicks: false, phase: 'anchors',
    });
    setRefineChips([]); setRefineText('');
    try {
      const res = await fetchAnchors();
      if (id !== requestId.current) return;
      setMode(res.mode);
      setAnchors(res.anchors);
      if (!nextAnchor(res.anchors, latest())) await loadHunches([], 0);
    } catch (err) { fail(err); }
  }

  async function loadHunches(existing: Hunch[], rounds: number) {
    update({ phase: 'thinking' });
    const id = ++requestId.current;
    try {
      const res = await fetchHunches({ answers: latest() }, timeoutMs);
      if (id !== requestId.current) return;
      setMode(res.mode);
      // Keep ids unique across rounds.
      const fresh = res.hunches.map((h) => ({ ...h, id: `r${rounds + 1}-${h.id}` }));
      const all = [...existing, ...fresh];
      update({ hunches: all, hunchRounds: rounds + 1 });
      if (nextHunchFilm(all, latest())) update({ phase: 'hunches' });
      else afterRating();
    } catch (err) { if (id === requestId.current) fail(err); }
  }

  /** Looks again with the mood and refinements already given. */
  const searchAgain = (round = 0) => loadPicks(current().vibeChoices, refineChips, refineText, round);

  /** Where the game goes when there is nothing more to rate. */
  function afterRating() {
    if (current().resumePicks) searchAgain();
    else update({ phase: 'vibe' });
  }

  function answerAnchor(film: Film, verdict: Verdict) {
    checkpoint();
    answer(film, verdict, 'anchor');
    if (nextAnchor(anchors, latest(), current().anchorTarget)) return;
    if (current().resumePicks) searchAgain();
    else loadHunches([], 0);
  }

  /**
   * No suggestion fits: get a few more ratings, then look again with the same mood.
   * More warm-up films first; when those run out, the AI proposes new films to rate.
   */
  async function rateMore() {
    checkpoint();
    const target = anchorOpinions(latest()) + MORE_ANCHORS;
    update({ resumePicks: true, anchorTarget: target });
    if (nextAnchor(anchors, latest(), target)) { update({ phase: 'anchors' }); return; }
    update({ phase: 'thinking' });
    const id = ++requestId.current;
    try {
      const res = await fetchAnchors(); // a new draw from the starter pool
      if (id !== requestId.current) return;
      if (nextAnchor(res.anchors, latest(), target)) {
        setAnchors(res.anchors);
        update({ phase: 'anchors' });
      } else await loadHunches(current().hunches, current().hunchRounds);
    } catch (err) { if (id === requestId.current) fail(err); }
  }

  function changeMood() {
    checkpoint();
    update({ resumePicks: false, vibeIndex: 0, vibeChoices: [], phase: 'vibe' });
    setRefineChips([]); setRefineText('');
  }

  function answerHunch(hunch: Hunch, film: HunchFilm, verdict: Verdict) {
    checkpoint();
    answer(film, verdict, 'hunch', hunch.id);
    const { hunches, hunchRounds, resumePicks } = current();
    if (nextHunchFilm(hunches, latest())) return;
    const anyLead = hunches.some((h) => ['confirmed', 'narrowed'].includes(hunchStatus(h, latest())));
    if (!anyLead && hunchRounds < MAX_HUNCH_ROUNDS && !resumePicks) loadHunches(hunches, hunchRounds);
    else afterRating();
  }

  /** "Enough, show me films": leaves the remaining hunch films unanswered. */
  function skipHunches() {
    checkpoint();
    afterRating();
  }

  /** `round` counts the requests since the last yes; 0 starts a new count. */
  async function loadPicks(choices: string[], chips: string[], text: string, round = 0) {
    update({ phase: 'picking' });
    const id = ++requestId.current;
    try {
      const res = await fetchRecommendations({
        answers: latest(),
        hunches: current().hunches.map((h) => ({ hunch: h, status: hunchStatus(h, latest()) })),
        vibe: { choices: choices.map(stripEmoji), refineChips: chips, refineText: text || undefined },
        reactions: useTasteStore.getState().reactions,
      }, timeoutMs);
      if (id !== requestId.current) return;
      setMode(res.mode);
      setRatingOpen(false);
      if (!res.picks.length) {
        // Nothing found: stop here and ask for more ratings, instead of asking the AI again.
        update({ pickRounds: round, picks: [], chosen: null, refineOpen: false, stuckReason: 'none', phase: 'stuck' });
        return;
      }
      setNoteVerdict(res.note);
      update({
        pickRounds: round, resumePicks: false, picks: res.picks, pickIndex: 0, chosen: null, refineOpen: false, phase: 'picks',
      });
    } catch (err) { if (id === requestId.current) fail(err); }
  }

  function chooseVibe(choice: string | null) {
    checkpoint();
    const { vibeChoices, vibeIndex } = current();
    const choices = choice ? [...vibeChoices, choice] : vibeChoices;
    update({ vibeChoices: choices });
    if (vibeIndex + 1 < VIBE_PAIRS.length) update({ vibeIndex: vibeIndex + 1 });
    else loadPicks(choices, [], '');
  }

  /**
   * Next pick; when the list runs out, ask for more (reacted films are never suggested again).
   * After MAX_PICK_ROUNDS rounds without a yes the search ends, so it cannot go on forever.
   */
  function nextPick(afterYes = false) {
    setRatingOpen(false);
    const { pickIndex, picks, pickRounds } = current();
    if (pickIndex + 1 < picks.length) update({ pickIndex: pickIndex + 1 });
    else if (afterYes) searchAgain();
    else if (pickRounds + 1 >= MAX_PICK_ROUNDS) update({ refineOpen: false, stuckReason: 'many', phase: 'stuck' });
    else searchAgain(pickRounds + 1);
  }

  function reactToPick(pick: Pick, reaction: Reaction) {
    checkpoint();
    react(pick, reaction);
    if (reaction === 'up') {
      update({ chosen: pick, pickRounds: 0 });
      return;
    }
    nextPick();
    if (picksMissed(current().picks.map((p) => p.tmdbId), useTasteStore.getState().reactions)) update({ refineOpen: true });
  }

  /** A suggestion the user has already seen becomes a rating (a clue), and the next pick shows. */
  function ratePick(pick: Pick, verdict: Verdict) {
    checkpoint();
    answer(pick, verdict, 'pick');
    nextPick();
  }

  /** After a yes: "Show me another". */
  function showAnother() {
    checkpoint();
    update({ chosen: null });
    nextPick(true);
  }

  function toggleRefineChip(chip: string) {
    setRefineChips((c) => (c.includes(chip)
      ? c.filter((x) => x !== chip)
      // Newer and Older exclude each other.
      : [...c.filter((x) => !(chip in ERAS && x in ERAS)), chip]));
  }

  const { phase, picks, pickIndex, chosen, hunches, vibeChoices, anchorTarget } = flow;

  return {
    // Where the user is
    phase,
    mode,
    error,
    canUndo: history.length > 0,
    answers,
    reactions,
    hunches,
    // What to show in each phase
    currentAnchor: phase === 'anchors' ? nextAnchor(anchors, answers, anchorTarget) : null,
    currentHunch: phase === 'hunches' ? nextHunchFilm(hunches, answers) : null,
    currentPick: phase === 'picks' && !chosen ? picks[pickIndex] : undefined,
    opinions: anchorOpinions(answers),
    anchorTarget,
    vibeIndex: flow.vibeIndex,
    vibeChoices,
    era: vibeEra({ choices: vibeChoices.map(stripEmoji), refineChips }),
    pickIndex,
    chosen,
    stuckReason: flow.stuckReason,
    noteVerdict,
    refineOpen: flow.refineOpen,
    refineChips,
    refineText,
    ratingOpen,
    // What the user can do
    start,
    undo,
    backToStart: () => update({ phase: 'intro' }),
    answerAnchor,
    answerHunch,
    skipHunches,
    chooseVibe,
    reactToPick,
    ratePick,
    showAnother,
    openRating: () => setRatingOpen(true),
    openRefine: () => update({ refineOpen: true }),
    toggleRefineChip,
    setRefineText,
    refine: () => searchAgain(),
    rateMore,
    changeMood,
    removeLater: (film: Film) => react(film, 'later'),
  };
}
