import { useEffect, useState } from 'react';
import { Clock, EyeOff, Loader2, Search, Star, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import type { Answer, Film, Hunch, PickReaction, Reaction, Verdict } from '@/models/taste';
import { hunchStatus } from '@/controllers/tasteGame';

// The building blocks of the Suggest now screen. They only show what they are given.

export const poster = (f: Film) => (f.posterPath ? `https://image.tmdb.org/t/p/w342${f.posterPath}` : undefined);

const VERDICTS: { verdict: Verdict; label: string; Icon: typeof Star }[] = [
  { verdict: 'not', label: 'Not for me', Icon: ThumbsDown },
  { verdict: 'like', label: 'Like', Icon: ThumbsUp },
  { verdict: 'super', label: 'Super like', Icon: Star },
  { verdict: 'unseen', label: "Haven't seen", Icon: EyeOff },
];

export function VerdictButtons({ onAnswer, current, compact = false, only }: {
  onAnswer: (v: Verdict) => void; current?: Verdict; compact?: boolean; only?: Verdict[];
}) {
  const shown = only ? VERDICTS.filter((v) => only.includes(v.verdict)) : VERDICTS;
  return (
    <div className={`grid ${shown.length === 3 ? 'grid-cols-3' : 'grid-cols-4'} gap-2 ${compact ? '' : 'mt-4'}`}>
      {shown.map(({ verdict, label, Icon }) => (
        <button
          key={verdict}
          onClick={() => onAnswer(verdict)}
          aria-pressed={current === verdict}
          className={`flex flex-col items-center gap-1 rounded-xl border px-2 ${compact ? 'py-1.5 text-[11px]' : 'py-3 text-xs'} transition-colors
            ${current === verdict ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-secondary'}`}
        >
          <Icon className={compact ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
          {label}
        </button>
      ))}
    </div>
  );
}

const REACTIONS: { reaction: Reaction; label: string; Icon: typeof Star }[] = [
  { reaction: 'up', label: 'Yes', Icon: ThumbsUp },
  { reaction: 'down', label: 'No', Icon: ThumbsDown },
  { reaction: 'later', label: 'Later', Icon: Clock },
];

/** Yes / No / Later on a suggestion. Not a rating: the user has not seen the film. */
export function PickReactionButtons({ onReact, current }: { onReact: (r: Reaction) => void; current?: Reaction }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {REACTIONS.map(({ reaction, label, Icon }) => (
        <button
          key={reaction}
          onClick={() => onReact(reaction)}
          aria-pressed={current === reaction}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs transition-colors
            ${current === reaction ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-secondary'}`}
        >
          <Icon className="w-3.5 h-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}

export function FilmCard({ film, kicker, question, note, onAnswer }: {
  film: Film; kicker: React.ReactNode; question?: string; note?: string; onAnswer: (v: Verdict) => void;
}) {
  return (
    <div className="max-w-[260px] mx-auto">
      <div className="text-sm text-muted-foreground mb-2 min-h-5">{kicker}</div>
      {question && <h3 className="text-xl font-semibold mb-3">{question}</h3>}
      <div className="rounded-2xl overflow-hidden border border-border bg-secondary aspect-[2/3]">
        {poster(film) && <img src={poster(film)} alt={`${film.title} poster`} className="w-full h-full object-cover" />}
      </div>
      <div className="mt-3">
        <div className="text-lg font-semibold">{film.title} <span className="text-muted-foreground font-normal">({film.year})</span></div>
        <div className="text-xs text-muted-foreground">{film.genres.slice(0, 3).join(' · ')}</div>
        {note && <p className="text-sm mt-2 italic">{note}</p>}
      </div>
      <VerdictButtons onAnswer={onAnswer} />
    </div>
  );
}

const STATUS_STYLE = {
  confirmed: '✅ confirmed', narrowed: '🎯 narrowed', dropped: '✖ dropped', open: '… open',
};

export function LaterList({ reactions, onRemove }: { reactions: PickReaction[]; onRemove: (film: Film) => void }) {
  const later = reactions.filter((r) => r.reaction === 'later');
  if (!later.length) return null;
  return (
    <aside className="rounded-2xl border border-border p-4 text-sm h-fit">
      <h4 className="font-semibold mb-2 flex items-center gap-2"><Clock className="w-4 h-4" /> Later ({later.length})</h4>
      <ul className="space-y-1">
        {later.map((r) => (
          <li key={r.film.tmdbId} className="flex items-start gap-2">
            <span className="flex-1">{r.film.title} <span className="text-muted-foreground">({r.film.year})</span></span>
            <button
              onClick={() => onRemove(r.film)}
              className="text-muted-foreground hover:text-foreground mt-0.5"
              aria-label={`Remove ${r.film.title} from Later`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function CluesBoard({ hunches, answers }: { hunches: Hunch[]; answers: Answer[] }) {
  const counts = { super: 0, like: 0, not: 0, unseen: 0 };
  answers.forEach((a) => counts[a.verdict]++);
  return (
    <aside className="rounded-2xl border border-border p-4 text-sm h-fit">
      <h4 className="font-semibold mb-2 flex items-center gap-2"><Search className="w-4 h-4" /> Clues</h4>
      <p className="text-muted-foreground mb-3">
        ⭐ {counts.super} · 👍 {counts.like} · 👎 {counts.not} · unseen {counts.unseen}
      </p>
      {hunches.length > 0 && (
        <ul className="space-y-2">
          {hunches.map((h) => (
            <li key={h.id}>
              <div className="font-medium">{h.label}</div>
              <div className="text-xs text-muted-foreground">{STATUS_STYLE[hunchStatus(h, answers)]}</div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

export function Spinner({ text, relay = false }: { text: string; relay?: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="py-16 text-center text-muted-foreground">
      <div className="flex items-center gap-3 justify-center">
        <Loader2 className="w-5 h-5 animate-spin" /> {text}
      </div>
      {relay ? (
        <p className="text-xs mt-3">
          Claude Code is answering by hand. This usually takes 30–60 seconds · {seconds}s
        </p>
      ) : seconds >= 15 && (
        <p className="text-xs mt-3">Still working. This can take a minute or two · {seconds}s</p>
      )}
    </div>
  );
}
