import { test, expect, signInSession } from '../helpers/browserApp';

const arrival = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /Arrival.*Directed by/ });

test('a guest hides IMDb ratings and the choice survives reloading and opening details', async ({ page }) => {
  await page.goto('/');
  await expect(arrival(page).getByText('7.9', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('checkbox', { name: 'IMDb', exact: true }).uncheck();
  await page.keyboard.press('Escape');
  await expect(arrival(page).getByText('7.9', { exact: true })).toHaveCount(0);
  await expect(arrival(page).getByText('94%', { exact: true })).toBeVisible();
  await page.reload();
  await expect(arrival(page)).toBeVisible();
  await expect(arrival(page).getByText('7.9', { exact: true })).toHaveCount(0);
  await arrival(page).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Arrival' })).toBeVisible();
  await expect(page.getByText('7.9', { exact: true })).toHaveCount(0);
  await expect(page.getByText('94%', { exact: true })).toBeVisible();
});

test('at least one rating source remains enabled', async ({ page }) => {
  await page.goto('/');
  await expect(arrival(page)).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('checkbox', { name: 'IMDb', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Rotten Tomatoes', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Metacritic', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Metacritic', exact: true })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(arrival(page).getByText('81', { exact: true })).toBeVisible();
});

test('an account restores its choices after local preferences are cleared and the app reloads', async ({ page, services }) => {
  await signInSession(page);
  await page.goto('/');
  await expect(arrival(page)).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'IMDb', exact: true })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'IMDb', exact: true }).check();
  await expect.poll(() => services.writes).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.removeItem('enabledRatings'));
  await page.reload();
  await expect(arrival(page).getByText('7.9', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Metacritic', exact: true }).uncheck();
  await expect.poll(() => services.savedRatings.metacritic).toBe(false);
  await page.evaluate(() => localStorage.removeItem('enabledRatings'));
  await page.reload();
  await expect(arrival(page)).toBeVisible();
  await expect(arrival(page).getByText('81', { exact: true })).toHaveCount(0);
  await expect(arrival(page).getByText('94%', { exact: true })).toBeVisible();
});

test('an account can keep browsing with its local choice when saving fails', async ({ page, services }) => {
  await signInSession(page);
  services.failSave = true;
  await page.goto('/');
  await expect(arrival(page)).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'IMDb', exact: true })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Metacritic', exact: true }).uncheck();
  await expect.poll(() => services.writes).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(arrival(page).getByText('81', { exact: true })).toHaveCount(0);
  await arrival(page).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Arrival' })).toBeVisible();
  await expect(page.getByText('94%', { exact: true })).toBeVisible();
});
