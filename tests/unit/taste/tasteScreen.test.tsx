import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Film, Pick, RecommendationsRequest } from '@/models/taste';
import { TasteScreen } from '@/views/screens/TasteScreen';
import { useTasteStore } from '@/controllers/useTasteStore';
import { MAX_PICK_ROUNDS } from '@/controllers/tasteGame';

const api = vi.hoisted(() => ({
  fetchAnchors: vi.fn(),
  fetchHunches: vi.fn(),
  fetchRecommendations: vi.fn(),
}));
vi.mock('@/api/taste', () => ({ ...api, RELAY_TIMEOUT_MS: 1 }));

const film = (id: number): Film => ({ tmdbId: id, title: `Film ${id}`, year: 2000, genres: ['Drama'], posterPath: null });
const pick = (id: number): Pick => ({ ...film(id), reason: `Reason ${id}` });
const anchors = Array.from({ length: 12 }, (_, i) => film(i + 1));

/** Start, like five warm-up films, and answer the four mood questions. */
async function playToPicks(user: ReturnType<typeof userEvent.setup>, mood = 'Either is fine') {
  render(<TasteScreen />);
  await user.click(screen.getByRole('button', { name: 'Start' }));
  for (let i = 1; i <= 5; i++) {
    await screen.findByText(`Film ${i}`);
    await user.click(screen.getByRole('button', { name: 'Like' }));
  }
  for (let i = 0; i < 4; i++) {
    await screen.findByText(`Your mood · ${i + 1} of 4`);
    await user.click(screen.getByRole('button', { name: i === 3 ? new RegExp(mood) : 'Either is fine' }));
  }
}

beforeEach(() => {
  useTasteStore.setState({ answers: [], reactions: [] });
  api.fetchAnchors.mockResolvedValue({ mode: 'fake', anchors });
  api.fetchHunches.mockResolvedValue({ mode: 'fake', hunches: [] });
  api.fetchRecommendations.mockResolvedValue({ mode: 'fake', picks: [] });
});

describe('Suggest now when no film is found', () => {
  it('asks the user to rate more films instead of searching again', async () => {
    const user = userEvent.setup();
    await playToPicks(user);
    expect(await screen.findByRole('heading', { name: "We couldn't find a film for right now" })).toBeVisible();
    expect(screen.getByText(/Rate a few more films you like/)).toBeVisible();
    expect(api.fetchRecommendations).toHaveBeenCalledTimes(1);
  });

  it('says which years were asked for when the mood was Newer', async () => {
    const user = userEvent.setup();
    await playToPicks(user, 'Newer');
    expect(await screen.findByText(/You asked for films released 2022 or later/)).toBeVisible();
    const req: RecommendationsRequest = api.fetchRecommendations.mock.calls[0][0];
    expect(req.vibe.choices).toEqual(['Newer']);
  });

  it('"Rate more films" shows three more films and then looks again with the same mood', async () => {
    const user = userEvent.setup();
    await playToPicks(user, 'Newer');
    await user.click(await screen.findByRole('button', { name: 'Rate more films' }));

    api.fetchRecommendations.mockResolvedValue({ mode: 'fake', picks: [pick(100)] });
    for (let i = 6; i <= 8; i++) {
      await screen.findByText(`Film ${i}`);
      expect(screen.getByText(`A few more · ${9 - i} to go`)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Super like' }));
    }

    expect(await screen.findByText('Film 100')).toBeVisible();
    expect(api.fetchHunches).toHaveBeenCalledTimes(1); // no new round of hunches or mood questions
    const req: RecommendationsRequest = api.fetchRecommendations.mock.calls[1][0];
    expect(req.vibe.choices).toEqual(['Newer']);
    expect(req.answers).toHaveLength(8);
  });

  it('"Change my mood" goes back to the first mood question', async () => {
    const user = userEvent.setup();
    await playToPicks(user, 'Newer');
    await user.click(await screen.findByRole('button', { name: 'Change my mood' }));
    expect(screen.getByText('Your mood · 1 of 4')).toBeVisible();
  });
});

describe('Suggest now when the user keeps saying no', () => {
  it(`stops after ${MAX_PICK_ROUNDS} rounds and asks for more ratings`, async () => {
    let next = 100;
    api.fetchRecommendations.mockImplementation(async () => ({ mode: 'fake', picks: [pick(next++), pick(next++)] }));
    const user = userEvent.setup();
    await playToPicks(user);

    for (let i = 0; i < MAX_PICK_ROUNDS * 2; i++) {
      await screen.findByText(`Film ${100 + i}`);
      await user.click(screen.getByRole('button', { name: 'No' }));
    }

    expect(await screen.findByRole('heading', { name: 'Still nothing that fits?' })).toBeVisible();
    expect(api.fetchRecommendations).toHaveBeenCalledTimes(MAX_PICK_ROUNDS);
  });

  it('starts the count again after a yes', async () => {
    let next = 100;
    api.fetchRecommendations.mockImplementation(async () => ({ mode: 'fake', picks: [pick(next++)] }));
    const user = userEvent.setup();
    await playToPicks(user);

    for (let i = 0; i < MAX_PICK_ROUNDS - 1; i++) {
      await screen.findByText(`Film ${100 + i}`);
      await user.click(screen.getByRole('button', { name: 'No' }));
    }
    await screen.findByText(`Film ${100 + MAX_PICK_ROUNDS - 1}`);
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    await user.click(await screen.findByRole('button', { name: 'Show me another' }));

    expect(await screen.findByText(`Film ${100 + MAX_PICK_ROUNDS}`)).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Still nothing that fits?' })).not.toBeInTheDocument();
  });
});
