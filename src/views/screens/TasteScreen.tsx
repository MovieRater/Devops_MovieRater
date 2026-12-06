import { useEffect } from 'react';
import { RotateCcw, Search, Sparkles, Undo2 } from 'lucide-react';
import { MAX_PICK_ROUNDS, ANCHORS_NEEDED, REFINE_CHIPS, VIBE_PAIRS, stripEmoji } from '@/controllers/tasteGame';
import { useTasteFlow } from '@/controllers/useTasteFlow';
import {
  CluesBoard, FilmCard, LaterList, PickReactionButtons, Spinner, VerdictButtons, poster,
} from '@/views/components/taste/TasteParts';

/** The Suggest now flow. Rendered inside the app, under the main header. The flow itself lives in useTasteFlow. */
export function TasteScreen() {
  const {
    phase, mode, error, canUndo, answers, reactions, hunches,
    currentAnchor, currentHunch, currentPick, opinions, anchorTarget,
    vibeIndex, vibeChoices, era, pickIndex, chosen, stuckReason,
    noteVerdict, refineOpen, refineChips, refineText, ratingOpen,
    start, undo, backToStart, answerAnchor, answerHunch, skipHunches, chooseVibe,
    reactToPick, ratePick, showAnother, openRating, openRefine, toggleRefineChip, setRefineText, refine,
    rateMore, changeMood, removeLater,
  } = useTasteFlow();
  const clueCount = answers.length;

  // Arrow keys for "would you rather".
  useEffect(() => {
    if (phase !== 'vibe') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') chooseVibe(VIBE_PAIRS[vibeIndex][0]);
      if (e.key === 'ArrowRight') chooseVibe(VIBE_PAIRS[vibeIndex][1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="px-6 py-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <h1 className="text-xl font-semibold flex items-center gap-2"><Sparkles className="w-5 h-5" /> Suggest now</h1>
        {mode && (
          <span className={`text-xs rounded-full px-2.5 py-1 border ${mode === 'fake' ? 'border-amber-500 text-amber-600' : 'border-border text-muted-foreground'}`}>
            {{ fake: 'Fake AI (no Claude key)', relay: 'AI: Claude Code (live)', claude: 'AI: Claude' }[mode]}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {phase !== 'intro' && (
            <button
              onClick={undo}
              disabled={!canUndo}
              className="h-9 px-3 flex items-center gap-1.5 rounded-lg border border-border text-sm hover:bg-secondary disabled:opacity-40 disabled:pointer-events-none"
            >
              <Undo2 className="w-4 h-4" /> Undo
            </button>
          )}
          {phase !== 'intro' && (
            <button
              onClick={() => start(true)}
              className="h-9 px-3 flex items-center gap-1.5 rounded-lg border border-border text-sm hover:bg-secondary"
            >
              <RotateCcw className="w-4 h-4" /> Start over
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-[1fr_220px]">
        <section>
          {phase === 'intro' && (
            <div className="max-w-md">
              <h2 className="text-2xl font-semibold mb-2">Let's find a film for right now</h2>
              <p className="text-muted-foreground mb-6">
                Rate a few films, and we'll follow the clues. No typing needed.
              </p>
              <div className="flex flex-wrap gap-3">
                {clueCount > 0 && (
                  <button onClick={() => start(false)} className="rounded-xl bg-primary text-primary-foreground px-4 py-2.5">
                    Continue with my {clueCount} clues
                  </button>
                )}
                <button
                  onClick={() => start(true)}
                  className={`rounded-xl px-4 py-2.5 ${clueCount ? 'border border-border hover:bg-secondary' : 'bg-primary text-primary-foreground'}`}
                >
                  {clueCount ? 'Start over' : 'Start'}
                </button>
              </div>
            </div>
          )}

          {phase === 'anchors' && !currentAnchor && <Spinner text="Getting films…" />}
          {currentAnchor && (
            <FilmCard
              key={currentAnchor.tmdbId}
              film={currentAnchor}
              kicker={anchorTarget > ANCHORS_NEEDED
                ? `A few more · ${anchorTarget - opinions} to go`
                : `Warm-up · ${Math.min(opinions + 1, ANCHORS_NEEDED)} of ${ANCHORS_NEEDED}`}
              onAnswer={(v) => answerAnchor(currentAnchor, v)}
            />
          )}

          {phase === 'thinking' && <Spinner text="Looking for patterns in your answers…" relay={mode === 'relay'} />}

          {currentHunch && (
            <>
              <FilmCard
                key={currentHunch.film.tmdbId}
                film={currentHunch.film}
                kicker={<><Search className="inline w-3.5 h-3.5 mr-1" />Hunch: <b>{currentHunch.hunch.label}</b> · {currentHunch.hunch.basis}</>}
                question={currentHunch.film.role === 'confirm' && currentHunch.film === currentHunch.hunch.films[0] ? 'Is this your style?' : undefined}
                note={currentHunch.film.testing}
                onAnswer={(v) => answerHunch(currentHunch.hunch, currentHunch.film, v)}
              />
              <div className="max-w-[260px] mx-auto mt-6 text-center">
                <button onClick={skipHunches} className="text-sm underline text-muted-foreground hover:text-foreground">
                  Enough, show me films
                </button>
              </div>
            </>
          )}

          {phase === 'vibe' && (
            <div className="max-w-lg mx-auto text-center">
              <div className="text-sm text-muted-foreground mb-2">Your mood · {vibeIndex + 1} of {VIBE_PAIRS.length}</div>
              <h2 className="text-2xl font-semibold mb-6">Right now, would you rather…</h2>
              <div className="grid grid-cols-2 gap-4">
                {VIBE_PAIRS[vibeIndex].map((option, i) => (
                  <button
                    key={option}
                    onClick={() => chooseVibe(option)}
                    className="rounded-2xl border border-border py-10 text-lg hover:bg-secondary hover:border-primary transition-colors"
                  >
                    {i === 0 ? '← ' : ''}{option}{i === 1 ? ' →' : ''}
                  </button>
                ))}
              </div>
              <button onClick={() => chooseVibe(null)} className="mt-4 text-sm underline text-muted-foreground hover:text-foreground">
                Either is fine
              </button>
            </div>
          )}

          {phase === 'picking' && <Spinner text="Picking films for right now…" relay={mode === 'relay'} />}

          {phase === 'picks' && (
            <div>
              <div className="flex items-end justify-between gap-4 mb-4">
                <div>
                  <p className="text-sm text-muted-foreground">Vibe: {vibeChoices.map(stripEmoji).join(', ') || 'anything'}</p>
                  {noteVerdict && (noteVerdict.relevant ? (
                    <p className="text-sm text-muted-foreground">Your note: “{noteVerdict.understood || refineText}”</p>
                  ) : (
                    <p className="text-sm text-amber-600">We couldn't use your note. It doesn't seem to be about films.</p>
                  ))}
                </div>
                <button onClick={openRefine} className="text-sm rounded-xl border border-border px-3 py-2 hover:bg-secondary">
                  Not quite right?
                </button>
              </div>

              {refineOpen && (
                <div className="rounded-2xl border border-primary/50 p-4 mb-6">
                  <h3 className="font-semibold mb-3">What's off?</h3>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {REFINE_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        onClick={() => toggleRefineChip(chip)}
                        className={`rounded-full border px-3 py-1 text-sm ${refineChips.includes(chip) ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-secondary'}`}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                  <input
                    value={refineText}
                    onChange={(e) => setRefineText(e.target.value)}
                    maxLength={200}
                    placeholder="…or tell us (optional)"
                    className="w-full rounded-xl border border-border bg-transparent px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                  <button
                    onClick={refine}
                    className="mt-3 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm"
                  >
                    Try again
                  </button>
                </div>
              )}

              {chosen && (
                <div className="max-w-[300px] mx-auto text-center">
                  <div className="rounded-2xl overflow-hidden border border-border bg-secondary aspect-[2/3] mb-4">
                    {poster(chosen) && <img src={poster(chosen)} alt={`${chosen.title} poster`} className="w-full h-full object-cover" />}
                  </div>
                  <h3 className="text-2xl font-semibold mb-1">Enjoy {chosen.title}! 🍿</h3>
                  <p className="text-sm text-muted-foreground mb-4">{chosen.year} · {chosen.genres.slice(0, 3).join(' · ')}</p>
                  <button
                    onClick={showAnother}
                    className="text-sm underline text-muted-foreground hover:text-foreground"
                  >
                    Show me another
                  </button>
                </div>
              )}

              {currentPick && (
                <div key={currentPick.tmdbId} className="max-w-[300px] mx-auto">
                  <div className="text-sm text-muted-foreground mb-2">
                    {pickIndex === 0 ? 'Our pick for you' : `Next pick · ${pickIndex + 1}`}
                  </div>
                  <div className="rounded-2xl overflow-hidden border border-border bg-secondary aspect-[2/3]">
                    {poster(currentPick) && <img src={poster(currentPick)} alt={`${currentPick.title} poster`} className="w-full h-full object-cover" />}
                  </div>
                  <div className="mt-3 mb-3">
                    <div className="text-lg font-semibold">{currentPick.title} <span className="text-muted-foreground font-normal">({currentPick.year})</span></div>
                    <div className="text-xs text-muted-foreground">{currentPick.genres.slice(0, 3).join(' · ')}</div>
                    <p className="text-sm mt-2">{currentPick.reason}</p>
                  </div>
                  <PickReactionButtons onReact={(r) => reactToPick(currentPick, r)} />
                  {ratingOpen ? (
                    <div className="mt-3">
                      <div className="text-xs text-muted-foreground mb-1">Already seen it? Rate it:</div>
                      <VerdictButtons compact only={['not', 'like', 'super']} onAnswer={(v) => ratePick(currentPick, v)} />
                    </div>
                  ) : (
                    <div className="text-center mt-3">
                      <button onClick={openRating} className="text-xs underline text-muted-foreground hover:text-foreground">
                        Seen it?
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {phase === 'stuck' && (
            <div className="max-w-md rounded-2xl border border-border p-6">
              <h2 className="text-2xl font-semibold mb-2">
                {stuckReason === 'many' ? 'Still nothing that fits?' : "We couldn't find a film for right now"}
              </h2>
              <p className="text-muted-foreground mb-2">
                {stuckReason === 'many'
                  ? `You have been through ${MAX_PICK_ROUNDS} rounds of suggestions without a match, so we stop here.`
                  : 'Nothing new came up that matches your taste and mood.'}
                {' '}Rate a few more films you like, and we will have more to go on.
              </p>
              {era && (
                <p className="text-sm text-muted-foreground mb-2">
                  You asked for films {era.label}. Changing your mood widens the search.
                </p>
              )}
              <div className="flex flex-wrap gap-3 mt-4">
                <button onClick={rateMore} className="rounded-xl bg-primary text-primary-foreground px-4 py-2.5">
                  Rate more films
                </button>
                <button onClick={changeMood} className="rounded-xl border border-border px-4 py-2.5 hover:bg-secondary">
                  Change my mood
                </button>
              </div>
            </div>
          )}

          {phase === 'error' && (
            <div className="rounded-2xl border border-destructive/50 p-4">
              <p className="font-semibold mb-1">Something went wrong</p>
              <p className="text-sm text-muted-foreground mb-3">{error}</p>
              <button onClick={backToStart} className="rounded-xl border border-border px-3 py-2 text-sm hover:bg-secondary">
                Back to start
              </button>
            </div>
          )}
        </section>

        {phase !== 'intro' && (
          <div className="space-y-3">
            <CluesBoard hunches={hunches} answers={answers} />
            <LaterList reactions={reactions} onRemove={removeLater} />
          </div>
        )}
      </div>
    </div>
  );
}
