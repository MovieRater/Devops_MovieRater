import { test, expect } from '../helpers/browserApp';

test('a visitor searches for a movie, reads its details and returns to the search', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Arrival', exact: true })).toBeVisible();
  await page.getByPlaceholder('Search for movies, directors...').fill('matrix');
  await page.getByRole('button', { name: 'The Matrix 1999 Action', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'The Matrix' })).toBeVisible();
  await expect(page.getByText('Keanu Reeves')).toBeVisible();
  await expect(page.getByText('8.7', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByPlaceholder('Search for movies, directors...')).toHaveValue('matrix');
});

test('a visitor narrows movies by genre and clears the filter', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(2);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('button', { name: 'Action', exact: true }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['The Matrix']);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(2);
});
