import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReactionButtons } from '@/views/components/ReactionButtons';
import { ProfileScreen } from '@/views/screens/ProfileScreen';
import { useReactionsStore } from '@/controllers/useReactionsStore';
import { clearRatedMoviesCache } from '@/controllers/useRatedMovies';

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  remove: vi.fn(),
  getBasicMovie: vi.fn(),
  user: null as { id: string; name: string; email: string } | null,
}));

vi.mock('@/models/reactionRepository', () => ({
  getReactions: vi.fn(),
  saveReaction: mocks.save,
  removeReaction: mocks.remove,
}));
vi.mock('@/controllers/AuthProvider', () => ({
  useAuth: () => ({ user: mocks.user }),
}));
vi.mock('@/api/tmdb', () => ({ getBasicMovie: mocks.getBasicMovie }));

const film = (id: number) => ({ id, title: `Film ${id} title`, year: 2000 + id, posterUrl: '', genre: [] });

beforeEach(() => {
  mocks.user = { id: 'u1', name: 'Ada', email: 'ada@example.com' };
  mocks.save.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
  mocks.getBasicMovie.mockImplementation(async (id: number) => film(id));
  useReactionsStore.getState().clear();
  clearRatedMoviesCache();
});

describe('ReactionButtons', () => {
  it.each([
    ['Not for me', 0],
    ['Like', 1],
    ['Super like', 2],
  ])('saves "%s" as %i for the signed-in user', async (label, value) => {
    const user = userEvent.setup();
    render(<ReactionButtons movieId={10} movieTitle="Arrival" />);
    await user.click(screen.getByRole('button', { name: label }));
    expect(mocks.save).toHaveBeenCalledWith('u1', 10, value);
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'true');
  });

  it('changes a rating, and removes it when the chosen one is clicked again', async () => {
    const user = userEvent.setup();
    useReactionsStore.getState().setAll({ 10: 1 });
    render(<ReactionButtons movieId={10} movieTitle="Arrival" />);
    expect(screen.getByRole('button', { name: 'Like' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Super like' }));
    expect(mocks.save).toHaveBeenCalledWith('u1', 10, 2);

    await user.click(screen.getByRole('button', { name: 'Super like' }));
    expect(mocks.remove).toHaveBeenCalledWith('u1', 10);
    expect(useReactionsStore.getState().reactions).toEqual({});
  });

  it('is disabled with a hint when signed out', () => {
    mocks.user = null;
    render(<ReactionButtons movieId={10} movieTitle="Arrival" />);
    expect(screen.getByRole('button', { name: 'Like' })).toBeDisabled();
    expect(screen.getByText('Sign in to rate this film.')).toBeVisible();
  });
});

describe('ProfileScreen ratings', () => {
  it('tells a user without ratings how to rate', () => {
    render(<ProfileScreen />);
    expect(screen.getByText(/You have not rated any films yet/)).toBeVisible();
    expect(mocks.getBasicMovie).not.toHaveBeenCalled();
  });

  it('lists the rated films by rating, best first, with titles from TMDB', async () => {
    useReactionsStore.getState().setAll({ 1: 0, 2: 2, 3: 1, 4: 2 });
    render(<ProfileScreen />);
    expect(await screen.findByText('Film 4 title')).toBeVisible();
    expect(screen.getByText('4 films rated. Click a rating again to remove it.')).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.trim()))
      .toEqual(['Super like (2)', 'Like (1)', 'Not for me (1)']);
    const superLiked = screen.getByRole('heading', { name: 'Super like (2)' }).parentElement!;
    expect(within(superLiked).getByText('Film 2 title')).toBeVisible();
    expect(within(superLiked).getByText('Film 4 title')).toBeVisible();
  });

  it('moves a film when its rating changes and drops it when the rating is removed', async () => {
    const user = userEvent.setup();
    useReactionsStore.getState().setAll({ 1: 1 });
    render(<ProfileScreen />);
    await screen.findByText('Film 1 title');
    const rating = () => screen.getByRole('group', { name: 'Your rating of Film 1 title' });

    await user.click(within(rating()).getByRole('button', { name: 'Super like' }));
    expect(mocks.save).toHaveBeenCalledWith('u1', 1, 2);
    expect(screen.getByRole('heading', { name: 'Super like (1)' })).toBeVisible();

    await user.click(within(rating()).getByRole('button', { name: 'Super like' }));
    expect(mocks.remove).toHaveBeenCalledWith('u1', 1);
    await waitFor(() => expect(screen.queryByText('Film 1 title')).not.toBeInTheDocument());
  });

  it('opens a rated film, and still lists one TMDB cannot find', async () => {
    const user = userEvent.setup();
    const onSelectMovie = vi.fn();
    mocks.getBasicMovie.mockImplementation(async (id: number) => {
      if (id === 2) throw new Error('TMDB 404');
      return film(id);
    });
    useReactionsStore.getState().setAll({ 1: 2, 2: 1 });
    render(<ProfileScreen onSelectMovie={onSelectMovie} />);

    await user.click(await screen.findByRole('button', { name: /Film 1 title/ }));
    expect(onSelectMovie).toHaveBeenCalledWith(film(1));
    expect(await screen.findByText('Film 2')).toBeVisible();
  });
});
