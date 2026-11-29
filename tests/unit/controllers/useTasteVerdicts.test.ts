import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSyncTasteVerdicts } from '@/controllers/useTasteVerdicts';
import { setVerdictSink, useTasteStore, verdictReaction } from '@/controllers/useTasteStore';
import { useReactionsStore } from '@/controllers/useReactionsStore';
import type { Film } from '@/models/taste';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  user: null as { id: string } | null,
}));

vi.mock('@/models/reactionRepository', () => ({
  getReactions: mocks.get,
  saveReaction: mocks.save,
  removeReaction: mocks.remove,
}));
vi.mock('@/controllers/AuthProvider', () => ({
  useAuth: () => ({ user: mocks.user }),
}));

const film = (tmdbId: number): Film => ({ tmdbId, title: `Film ${tmdbId}`, year: 2000, genres: [], posterPath: null });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = null;
  mocks.get.mockResolvedValue({});
  mocks.save.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
  setVerdictSink(null);
  useTasteStore.getState().restore([], []);
  useReactionsStore.getState().clear();
});

describe('verdictReaction', () => {
  it('maps verdicts to movie_reactions values and keeps unseen out', () => {
    expect(verdictReaction('not')).toBe(0);
    expect(verdictReaction('like')).toBe(1);
    expect(verdictReaction('super')).toBe(2);
    expect(verdictReaction('unseen')).toBeNull();
  });
});

describe('taste store verdict sink', () => {
  it('reports new, changed and taken-back verdicts, but not unseen or Start over', () => {
    const sink = vi.fn();
    setVerdictSink(sink);
    const { answer, restore, reset } = useTasteStore.getState();

    answer(film(1), 'unseen', 'anchor');
    expect(sink).not.toHaveBeenCalled();

    answer(film(1), 'like', 'pick'); // "Seen it?" turns an unseen film into a verdict
    expect(sink).toHaveBeenLastCalledWith(1, 1);

    const snapshot = useTasteStore.getState().answers;
    answer(film(2), 'super', 'anchor');
    expect(sink).toHaveBeenLastCalledWith(2, 2);

    restore(snapshot, []); // Undo takes the verdict on film 2 back
    expect(sink).toHaveBeenLastCalledWith(2, null);

    sink.mockClear();
    reset();
    expect(sink).not.toHaveBeenCalled();
  });
});

describe('useSyncTasteVerdicts', () => {
  it('saves verdicts for a signed-in user and updates the reactions store', async () => {
    mocks.user = { id: 'u1' };
    renderHook(() => useSyncTasteVerdicts());
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('u1'));

    useTasteStore.getState().answer(film(10), 'not', 'anchor');
    expect(mocks.save).toHaveBeenCalledWith('u1', 10, 0);
    expect(useReactionsStore.getState().reactions[10]).toBe(0);

    useTasteStore.getState().answer(film(10), 'unseen', 'anchor');
    expect(mocks.remove).toHaveBeenCalledWith('u1', 10);
    expect(useReactionsStore.getState().reactions[10]).toBeUndefined();
  });

  it('rolls the reactions store back when a save fails', async () => {
    mocks.user = { id: 'u1' };
    mocks.save.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderHook(() => useSyncTasteVerdicts());
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());

    useTasteStore.getState().answer(film(10), 'like', 'anchor');
    await waitFor(() => expect(useReactionsStore.getState().reactions[10]).toBeUndefined());
    expect(useTasteStore.getState().answers).toHaveLength(1); // the local clue is kept
  });

  it('on sign-in uploads only verdicts the account does not have yet', async () => {
    useTasteStore.getState().answer(film(1), 'super', 'anchor');
    useTasteStore.getState().answer(film(2), 'like', 'anchor');
    useTasteStore.getState().answer(film(3), 'unseen', 'anchor');
    expect(mocks.save).not.toHaveBeenCalled(); // guest: nothing leaves the browser

    mocks.user = { id: 'u1' };
    mocks.get.mockResolvedValue({ 2: 0 });
    renderHook(() => useSyncTasteVerdicts());

    await waitFor(() => expect(useReactionsStore.getState().reactions[1]).toBe(2));
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save).toHaveBeenCalledWith('u1', 1, 2);
  });

  it('stops saving after sign-out', () => {
    mocks.user = { id: 'u1' };
    const { unmount } = renderHook(() => useSyncTasteVerdicts());
    unmount();
    useTasteStore.getState().answer(film(5), 'like', 'anchor');
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
