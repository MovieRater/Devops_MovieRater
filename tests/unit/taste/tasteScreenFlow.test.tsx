import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Film, Hunch, Pick, RecommendationsRequest } from '@/models/taste';
import { TasteScreen } from '@/views/screens/TasteScreen';
import { useTasteStore } from '@/controllers/useTasteStore';

// The whole flow through the screen, with only the taste API replaced.
const api = vi.hoisted(() => ({
  fetchAnchors: vi.fn(),
  fetchHunches: vi.fn(),
  fetchRecommendations: vi.fn(),
}));
vi.mock('@/api/taste', () => ({ ...api, RELAY_TIMEOUT_MS: 1 }));

type User = ReturnType<typeof userEvent.setup>;
const film = (id: number): Film => ({ tmdbId: id, title: `Film ${id}`, year: 2000, genres: ['Drama'], posterPath: null });
const pick = (id: number): Pick => ({ ...film(id), reason: `Reason ${id}` });
const anchors = Array.from({ length: 12 }, (_, i) => film(i + 1));
const hunch = (id: string, ids: number[]): Hunch => ({
  id, label: `Pattern ${id}`, basis: `Basis ${id}`,
  films: ids.map((tmdbId, i) => ({ ...film(tmdbId), role: i === 0 ? 'confirm' : 'split', testing: `Tests ${tmdbId}` })),
});
const request = (call = 0): RecommendationsRequest => api.fetchRecommendations.mock.calls[call][0];
const verdicts = () => useTasteStore.getState().answers.map((a) => `${a.film.tmdbId}:${a.verdict}:${a.source}`);

async function warmUp(user: User, verdict = 'Like') {
  render(<TasteScreen />);
  await user.click(screen.getByRole('button', { name: 'Start' }));
  for (let i = 1; i <= 5; i++) {
    await screen.findByText(`Film ${i}`);
    await user.click(screen.getByRole('button', { name: verdict }));
  }
}

async function mood(user: User, answers: (string | RegExp)[] = []) {
  for (let i = 0; i < 4; i++) {
    await screen.findByText(`Your mood · ${i + 1} of 4`);
    await user.click(screen.getByRole('button', { name: answers[i] ?? 'Either is fine' }));
  }
}

beforeEach(() => {
  useTasteStore.setState({ answers: [], reactions: [] });
  api.fetchAnchors.mockResolvedValue({ mode: 'fake', anchors });
  api.fetchHunches.mockResolvedValue({ mode: 'fake', hunches: [] });
  api.fetchRecommendations.mockResolvedValue({ mode: 'fake', picks: [pick(100), pick(101), pick(102), pick(103)] });
});

describe('warm-up', () => {
  it('counts only real opinions towards the five, and shows the clue totals', async () => {
    const user = userEvent.setup();
    render(<TasteScreen />);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Warm-up · 1 of 5')).toBeVisible();
    await user.click(screen.getByRole('button', { name: "Haven't seen" }));
    expect(await screen.findByText('Film 2')).toBeVisible();
    expect(screen.getByText('Warm-up · 1 of 5')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Super like' }));
    expect(await screen.findByText('Warm-up · 2 of 5')).toBeVisible();
    expect(screen.getByText('⭐ 1 · 👍 0 · 👎 0 · unseen 1')).toBeVisible();
    expect(screen.getByText('Fake AI (no Claude key)')).toBeVisible();
  });

  it('offers to continue with earlier clues and then skips the warm-up', async () => {
    const user = userEvent.setup();
    anchors.slice(0, 5).forEach((f) => useTasteStore.getState().answer(f, 'like', 'anchor'));
    render(<TasteScreen />);
    await user.click(screen.getByRole('button', { name: 'Continue with my 5 clues' }));
    expect(await screen.findByText('Your mood · 1 of 4')).toBeVisible();
    expect(api.fetchHunches).toHaveBeenCalledTimes(1);
  });

  it('"Start over" clears the clues', async () => {
    const user = userEvent.setup();
    await warmUp(user);
    await screen.findByText('Your mood · 1 of 4');
    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(await screen.findByText('Warm-up · 1 of 5')).toBeVisible();
    expect(verdicts()).toEqual([]);
  });
});

describe('hunches', () => {
  it('walks the hunch films, skips a dropped hunch, and sends the statuses with the request', async () => {
    api.fetchHunches.mockResolvedValue({ mode: 'fake', hunches: [hunch('h1', [20, 21]), hunch('h2', [30, 31])] });
    const user = userEvent.setup();
    await warmUp(user);

    expect(await screen.findByRole('heading', { name: 'Is this your style?' })).toBeVisible();
    expect(screen.getByText('Tests 20')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Like' }));
    await screen.findByText('Film 21');
    await user.click(screen.getByRole('button', { name: 'Like' }));
    await screen.findByText('Film 30');
    await user.click(screen.getByRole('button', { name: 'Not for me' })); // drops h2: film 31 is skipped

    await mood(user);
    await screen.findByText('Film 100');
    expect(request().hunches.map((h) => [h.hunch.id, h.status])).toEqual([['r1-h1', 'confirmed'], ['r1-h2', 'dropped']]);
    expect(verdicts()).toContain('20:like:hunch');
    expect(screen.getByText('✅ confirmed')).toBeVisible();
    expect(screen.getByText('✖ dropped')).toBeVisible();
  });

  it('asks for a second round when no hunch gave a lead, and then stops', async () => {
    api.fetchHunches
      .mockResolvedValueOnce({ mode: 'fake', hunches: [hunch('h1', [20])] })
      .mockResolvedValueOnce({ mode: 'fake', hunches: [hunch('h1', [40])] });
    const user = userEvent.setup();
    await warmUp(user);
    await screen.findByText('Film 20');
    await user.click(screen.getByRole('button', { name: 'Not for me' }));
    await screen.findByText('Film 40');
    await user.click(screen.getByRole('button', { name: 'Not for me' }));
    expect(await screen.findByText('Your mood · 1 of 4')).toBeVisible();
    expect(api.fetchHunches).toHaveBeenCalledTimes(2);
  });

  it('"Enough, show me films" goes to the mood questions', async () => {
    api.fetchHunches.mockResolvedValue({ mode: 'fake', hunches: [hunch('h1', [20, 21])] });
    const user = userEvent.setup();
    await warmUp(user);
    await user.click(await screen.findByRole('button', { name: 'Enough, show me films' }));
    expect(screen.getByText('Your mood · 1 of 4')).toBeVisible();
  });
});

describe('mood', () => {
  it('sends the chosen words without emoji, and arrow keys choose too', async () => {
    const user = userEvent.setup();
    await warmUp(user);
    await screen.findByText('Your mood · 1 of 4');
    await user.keyboard('{ArrowLeft}');
    await screen.findByText('Your mood · 2 of 4');
    await user.keyboard('{ArrowRight}');
    await screen.findByText('Your mood · 3 of 4');
    await user.click(screen.getByRole('button', { name: 'Either is fine' }));
    await user.click(await screen.findByRole('button', { name: /Classic/ }));
    await screen.findByText('Film 100');
    expect(request().vibe).toEqual({ choices: ['Laugh', 'Something to chew on', 'Classic'], refineChips: [], refineText: undefined });
    expect(screen.getByText('Vibe: Laugh, Something to chew on, Classic')).toBeVisible();
  });
});

describe('picks', () => {
  it('shows one pick at a time; yes ends on that film and "Show me another" continues', async () => {
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    expect(await screen.findByText('Our pick for you')).toBeVisible();
    expect(screen.getByText('Reason 100')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'No' }));
    expect(await screen.findByText('Next pick · 2')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    expect(await screen.findByRole('heading', { name: 'Enjoy Film 101! 🍿' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show me another' }));
    expect(await screen.findByText('Film 102')).toBeVisible();
    expect(useTasteStore.getState().reactions.map((r) => `${r.film.tmdbId}:${r.reaction}`)).toEqual(['100:down', '101:up']);
  });

  it('"Seen it?" turns the pick into a rating and moves on', async () => {
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    await screen.findByText('Film 100');
    await user.click(screen.getByRole('button', { name: 'Seen it?' }));
    await user.click(screen.getByRole('button', { name: 'Super like' }));
    expect(await screen.findByText('Film 101')).toBeVisible();
    expect(verdicts()).toContain('100:super:pick');
    expect(screen.queryByText('Already seen it? Rate it:')).not.toBeInTheDocument();
  });

  it('keeps "Later" films in a list they can be removed from', async () => {
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    await screen.findByText('Film 100');
    await user.click(screen.getByRole('button', { name: 'Later' }));
    const later = (await screen.findByRole('heading', { name: 'Later (1)' })).parentElement!;
    expect(within(later).getByText('Film 100')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Remove Film 100 from Later' }));
    expect(screen.queryByRole('heading', { name: /Later/ })).not.toBeInTheDocument();
  });

  it('asks for more when the list runs out, sending the reactions so far', async () => {
    api.fetchRecommendations
      .mockResolvedValueOnce({ mode: 'fake', picks: [pick(100)] })
      .mockResolvedValueOnce({ mode: 'fake', picks: [pick(200)] });
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    await screen.findByText('Film 100');
    await user.click(screen.getByRole('button', { name: 'No' }));
    expect(await screen.findByText('Film 200')).toBeVisible();
    expect(request(1).reactions.map((r) => r.film.tmdbId)).toEqual([100]);
  });
});

describe('refine', () => {
  it('opens after three misses and sends chips and note; Newer and Older exclude each other', async () => {
    api.fetchRecommendations
      .mockResolvedValueOnce({ mode: 'fake', picks: [pick(100), pick(101), pick(102), pick(103)] })
      .mockResolvedValueOnce({ mode: 'fake', picks: [pick(200)], note: { relevant: true, understood: 'something calm' } });
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    for (const id of [100, 101]) {
      await screen.findByText(`Film ${id}`);
      await user.click(screen.getByRole('button', { name: 'No' }));
      expect(screen.queryByRole('heading', { name: "What's off?" })).not.toBeInTheDocument();
    }
    await screen.findByText('Film 102');
    await user.click(screen.getByRole('button', { name: 'No' }));
    expect(await screen.findByRole('heading', { name: "What's off?" })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Older' }));
    await user.click(screen.getByRole('button', { name: 'Darker' }));
    await user.click(screen.getByRole('button', { name: 'Newer' }));
    await user.type(screen.getByPlaceholderText('…or tell us (optional)'), 'calm');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Film 200')).toBeVisible();
    expect(request(1).vibe).toEqual({ choices: [], refineChips: ['Darker', 'Newer'], refineText: 'calm' });
    expect(screen.getByText('Your note: “something calm”')).toBeVisible();
    expect(screen.queryByRole('heading', { name: "What's off?" })).not.toBeInTheDocument();
  });

  it('says so when the note was not about films', async () => {
    api.fetchRecommendations.mockResolvedValue({ mode: 'fake', picks: [pick(100)], note: { relevant: false, understood: '' } });
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    await user.click(await screen.findByRole('button', { name: 'Not quite right?' }));
    await user.type(screen.getByPlaceholderText('…or tell us (optional)'), 'what is 2+2');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/We couldn't use your note/)).toBeVisible();
  });
});

describe('undo', () => {
  it('is disabled with nothing to undo, and steps back one choice at a time', async () => {
    const user = userEvent.setup();
    render(<TasteScreen />);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await screen.findByText('Film 1');
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Like' }));
    await screen.findByText('Film 2');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Film 1')).toBeVisible();
    expect(verdicts()).toEqual([]);
  });

  it('takes back a mood answer, a reaction and a "seen it" rating', async () => {
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user, [/Laugh/]);
    await screen.findByText('Film 100');
    await user.click(screen.getByRole('button', { name: 'No' }));
    await screen.findByText('Film 101');
    await user.click(screen.getByRole('button', { name: 'Seen it?' }));
    await user.click(screen.getByRole('button', { name: 'Like' }));
    await screen.findByText('Film 102');

    await user.click(screen.getByRole('button', { name: 'Undo' })); // the rating
    expect(await screen.findByText('Film 101')).toBeVisible();
    expect(verdicts()).not.toContain('101:like:pick');
    await user.click(screen.getByRole('button', { name: 'Undo' })); // the "No"
    expect(await screen.findByText('Film 100')).toBeVisible();
    expect(useTasteStore.getState().reactions).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Undo' })); // the last mood answer
    expect(await screen.findByText('Your mood · 4 of 4')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await user.click(screen.getByRole('button', { name: 'Undo' })); // the first mood answer (Laugh)
    expect(await screen.findByText('Your mood · 1 of 4')).toBeVisible();
    await mood(user);
    await screen.findByText('Film 100');
    expect(request(1).vibe.choices).toEqual([]);
  });

  it('ignores an answer that arrives after undo', async () => {
    let answerHunches: (v: unknown) => void = () => {};
    api.fetchHunches.mockReturnValue(new Promise((resolve) => { answerHunches = resolve; }));
    const user = userEvent.setup();
    await warmUp(user);
    expect(await screen.findByText('Looking for patterns in your answers…')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Film 5')).toBeVisible();
    answerHunches({ mode: 'fake', hunches: [hunch('h1', [20])] });
    await Promise.resolve();
    expect(screen.getByText('Film 5')).toBeVisible();
    expect(screen.queryByText('Film 20')).not.toBeInTheDocument();
  });
});

describe('errors', () => {
  it('shows the message and goes back to the start', async () => {
    api.fetchRecommendations.mockRejectedValue(new Error('Too many suggestions for now. Try again in an hour.'));
    const user = userEvent.setup();
    await warmUp(user);
    await mood(user);
    expect(await screen.findByText('Something went wrong')).toBeVisible();
    expect(screen.getByText('Too many suggestions for now. Try again in an hour.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back to start' }));
    expect(screen.getByRole('button', { name: 'Continue with my 5 clues' })).toBeVisible();
  });
});
