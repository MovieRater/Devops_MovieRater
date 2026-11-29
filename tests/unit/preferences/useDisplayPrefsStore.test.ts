import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultRatings, useDisplayPrefsStore } from '@/controllers/useDisplayPrefsStore';

describe('useDisplayPrefsStore', () => {
  beforeEach(() => {
    useDisplayPrefsStore.setState({ enabledRatings: defaultRatings });
  });

  it('starts with all rating sources enabled', () => {
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(defaultRatings);
  });

  it('updates state and saves to localStorage', () => {
    const next = { ...defaultRatings, imdb: false };
    useDisplayPrefsStore.getState().setEnabledRatings(next);

    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(next);
    expect(JSON.parse(localStorage.getItem('enabledRatings')!)).toEqual(next);
  });
});
describe('Restoring rating choices', () => {
  it('restores a saved choice when the application starts again', async () => {
    localStorage.setItem('enabledRatings', JSON.stringify({ imdb: false }));
    vi.resetModules();
    const { useDisplayPrefsStore: restored } = await import('@/controllers/useDisplayPrefsStore');
    expect(restored.getState().enabledRatings).toEqual({ ...defaultRatings, imdb: false });
  });

  it('uses defaults when saved choices are corrupt', async () => {
    localStorage.setItem('enabledRatings', '{broken');
    vi.resetModules();
    const { useDisplayPrefsStore: restored } = await import('@/controllers/useDisplayPrefsStore');
    expect(restored.getState().enabledRatings).toEqual(defaultRatings);
  });

  it('still updates the current choice when browser storage is unavailable', () => {
    const write = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('Storage denied'); });
    const next = { ...defaultRatings, metacritic: false };
    useDisplayPrefsStore.getState().setEnabledRatings(next);
    expect(useDisplayPrefsStore.getState().enabledRatings).toEqual(next);
    write.mockRestore();
  });
});
