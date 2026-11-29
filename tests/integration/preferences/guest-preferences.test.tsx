import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import App from '@/App';
import { AuthProvider } from '@/controllers/AuthProvider';
import { defaultRatings, useDisplayPrefsStore } from '@/controllers/useDisplayPrefsStore';
import { useMovieNetwork } from '../../helpers/movieNetwork';

useMovieNetwork();
beforeEach(() => useDisplayPrefsStore.setState({ enabledRatings: defaultRatings }));

it('hides a deselected rating on both movie cards and details while keeping the other ratings visible', async () => {
  const user = userEvent.setup();
  render(<AuthProvider><App /></AuthProvider>);
  const card = await screen.findByRole('button', { name: /Arrival.*Directed by/ });
  expect(within(card).getByText('7.9')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Settings' }));
  await user.click(await screen.findByRole('checkbox', { name: 'IMDb' }));
  await user.keyboard('{Escape}');
  expect(within(card).queryByText('7.9')).not.toBeInTheDocument();
  expect(within(card).getByText('94%')).toBeVisible();
  await user.click(card);
  expect(await screen.findByRole('heading', { level: 1, name: 'Arrival' })).toBeVisible();
  expect(screen.queryByText('7.9')).not.toBeInTheDocument();
  expect(screen.getByText('94%')).toBeVisible();
});
