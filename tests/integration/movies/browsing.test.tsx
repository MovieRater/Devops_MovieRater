import { render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { AuthProvider } from '@/controllers/AuthProvider';
import { defaultRatings, useDisplayPrefsStore } from '@/controllers/useDisplayPrefsStore';
import { useMovieNetwork } from '../../helpers/movieNetwork';

const network = useMovieNetwork();
const card = (title: string) => screen.getByRole('button', { name: new RegExp(`${title}.*Directed by`) });
async function browse() {
  render(<AuthProvider><App /></AuthProvider>);
  await screen.findByRole('heading', { name: 'Arrival' });
  await screen.findByRole('heading', { name: 'The Matrix' });
}

beforeEach(() => useDisplayPrefsStore.setState({ enabledRatings: defaultRatings }));

describe('Discover and explore movies', () => {
  it('shows movie titles, directors and ratings from both providers', async () => {
    await browse();
    expect(within(card('Arrival')).getByText('Directed by Denis Villeneuve')).toBeVisible();
    expect(within(card('Arrival')).getByText('7.9')).toBeVisible();
    expect(within(card('Arrival')).getByText('94%')).toBeVisible();
    expect(within(card('Arrival')).getByText('81')).toBeVisible();
  });

  it('searches the catalogue, opens the matching details and keeps the query when returning', async () => {
    const user = userEvent.setup();
    await browse();
    await user.type(screen.getByPlaceholderText('Search for movies, directors...'), 'arrival');
    await user.click(await screen.findByRole('button', { name: 'Arrival 2016 Drama' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Arrival' })).toBeVisible();
    expect(screen.getByText('Amy Adams')).toBeVisible();
    expect(screen.getAllByText('116 min')[0]).toBeVisible();
    expect(screen.getByText('7.9')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByPlaceholderText('Search for movies, directors...')).toHaveValue('arrival');
    await user.clear(screen.getByPlaceholderText('Search for movies, directors...'));
    expect(screen.queryByRole('button', { name: 'Arrival 2016 Drama' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
  });

  it('combines genre, year and minimum rating and restores movies when filters are cleared', async () => {
    const user = userEvent.setup();
    await browse();
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.click(await screen.findByRole('button', { name: 'Drama' }));
    await user.click(screen.getByRole('button', { name: '2016' }));
    expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Arrival']);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '9' } });
    expect(screen.getByText('No movies match your filters')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
  });

  it('still lets the user read movie details when the ratings provider is unavailable', async () => {
    network.ratingsUnavailable = true;
    const user = userEvent.setup();
    await browse();
    await user.click(card('Arrival'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Arrival' })).toBeVisible();
    expect(screen.getByText('Amy Adams')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeVisible();
  });
});
