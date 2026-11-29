import { renderHook, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSyncPreferences } from '@/controllers/useSyncPreferences';
import { useDisplayPrefsStore, defaultRatings } from '@/controllers/useDisplayPrefsStore';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  save: vi.fn(),
  user: null as { id: string } | null,
}));

vi.mock('@/models/profileRepository', () => ({
  getEnabledRatings: mocks.get,
  saveEnabledRatings: mocks.save,
}));
vi.mock('@/controllers/AuthProvider', () => ({
  useAuth: () => ({ user: mocks.user }),
}));

describe('useSyncPreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = null;
    mocks.save.mockResolvedValue(undefined);
    useDisplayPrefsStore.setState({ enabledRatings: defaultRatings });
  });

  it('loads the saved ratings into the store when logged in', async () => {
    mocks.user = { id: 'u1' };
    mocks.get.mockResolvedValue({ ...defaultRatings, imdb: false });
    renderHook(() => useSyncPreferences());
    await waitFor(() =>
      expect(useDisplayPrefsStore.getState().enabledRatings.imdb).toBe(false),
    );
    expect(mocks.get).toHaveBeenCalledWith('u1');
  });

  it('only updates the store when logged out', () => {
    const { result } = renderHook(() => useSyncPreferences());
    act(() => result.current({ ...defaultRatings, imdb: false }));
    expect(useDisplayPrefsStore.getState().enabledRatings.imdb).toBe(false);
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('saves to the profile when logged in', () => {
    mocks.user = { id: 'u1' };
    mocks.get.mockResolvedValue(null);
    const { result } = renderHook(() => useSyncPreferences());
    const next = { ...defaultRatings, metacritic: false };
    act(() => result.current(next));
    expect(mocks.save).toHaveBeenCalledWith('u1', next);
  });

  it('keeps the current choice when the account has no saved preferences', async () => {
    const next = { ...defaultRatings, imdb: false };
    useDisplayPrefsStore.setState({ enabledRatings: next });
    mocks.user = { id: 'u1' };
    mocks.get.mockResolvedValue(null);
    renderHook(() => useSyncPreferences());
    await act(async () => {});
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(next);
  });

  it('does not let a late response from the previous account replace the current account choices', async () => {
    let finishFirst: (value: typeof defaultRatings) => void;
    mocks.user = { id: 'u1' };
    mocks.get.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
    const { rerender } = renderHook(() => useSyncPreferences());
    mocks.user = { id: 'u2' };
    const second = { ...defaultRatings, metacritic: false };
    mocks.get.mockResolvedValue(second);
    rerender();
    await waitFor(() => expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(second));
    await act(async () => finishFirst({ ...defaultRatings, imdb: false }));
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(second);
  });

  it('ignores a pending account response after signing out', async () => {
    let finish: (value: typeof defaultRatings) => void;
    mocks.user = { id: 'u1' };
    mocks.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { rerender } = renderHook(() => useSyncPreferences());
    mocks.user = null;
    rerender();
    await act(async () => finish({ ...defaultRatings, imdb: false }));
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(defaultRatings);
  });

  it('retains local choices if loading account preferences fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.user = { id: 'u1' };
    mocks.get.mockRejectedValue(new Error('Unavailable'));
    renderHook(() => useSyncPreferences());
    await waitFor(() => expect(log).toHaveBeenCalled());
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(defaultRatings);
    log.mockRestore();
  });

  it('keeps the immediate local change when saving to the account fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.user = { id: 'u1' };
    mocks.get.mockResolvedValue(null);
    mocks.save.mockRejectedValue(new Error('Unavailable'));
    const { result } = renderHook(() => useSyncPreferences());
    const next = { ...defaultRatings, imdb: false };
    act(() => result.current(next));
    await waitFor(() => expect(log).toHaveBeenCalled());
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(next);
    expect(JSON.parse(localStorage.getItem('enabledRatings')!)).toEqual(next);
    log.mockRestore();
  });

});