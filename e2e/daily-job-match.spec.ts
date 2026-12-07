import { expect, panelAlert, test } from './support/fixtures';

const salaryOnly = { salary: '$80k+', location: '', radiusMiles: null };

test('saves Daily Job Match, restores it on reload, and keeps the saved state on failure', async ({
  page,
  stub,
}) => {
  await stub.set({ dailyJobMatchCriteria: salaryOnly });
  await page.goto('/dashboard/settings');
  const toggle = page.getByRole('switch', { name: 'Daily Job Match' });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('status')).toHaveText('Subscribe');
  await toggle.click();
  await expect(page.getByRole('status')).toHaveText('Subscribed');
  await page.reload();
  await expect(toggle).toBeChecked();

  await stub.set({ dailyJobMatchSaveStatus: 503 });
  await toggle.click();
  await expect(panelAlert(page)).toContainText('Could not save Daily Job Match.');
  await expect(toggle).toBeChecked();

  await stub.set({ dailyJobMatchSaveStatus: 200 });
  await toggle.click();
  await expect(page.getByRole('status')).toHaveText('Subscribe');
  await expect(toggle).not.toBeChecked();
});

test('asks the user to upload a résumé when a subscription is rejected', async ({ page, stub }) => {
  await stub.set({ dailyJobMatchSaveStatus: 422, dailyJobMatchCriteria: salaryOnly });
  await page.goto('/dashboard/settings');
  const toggle = page.getByRole('switch', { name: 'Daily Job Match' });
  await toggle.click();
  await expect(panelAlert(page)).toHaveText(
    'Upload a résumé before subscribing to Daily Job Match.'
  );
  await expect(toggle).not.toBeChecked();
});

test('requires at least one saved search preference', async ({ page, stub }) => {
  await page.goto('/dashboard/settings');
  await page.getByText('Subscribe', { exact: true }).click();

  await expect(panelAlert(page)).toHaveText(
    'Enter at least one preference to enable Daily Job Match.'
  );
  await expect(page.getByRole('switch', { name: 'Daily Job Match' })).not.toBeChecked();
  expect((await stub.requests()).filter(({ method }) => method === 'PUT')).toHaveLength(0);
});

test('requires saving edited preferences before the first subscription', async ({ page, stub }) => {
  await page.goto('/dashboard/settings');
  const toggle = page.getByRole('switch', { name: 'Daily Job Match' });
  const salary = page.getByLabel('Minimum salary');
  const save = page.getByRole('button', { name: 'Save preferences' });

  await expect(save).toBeDisabled();
  await salary.selectOption(salaryOnly.salary);
  await toggle.click();
  await expect(panelAlert(page)).toHaveText(
    'Save your preferences before subscribing to Daily Job Match.'
  );
  expect((await stub.requests()).filter(({ method }) => method === 'PUT')).toHaveLength(0);

  await save.click();
  await expect(page.getByText('Preferences saved.')).toBeVisible();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await expect(salary).toHaveValue(salaryOnly.salary);
  await expect(toggle).toBeChecked();
  const writes = (await stub.requests()).filter(({ method }) => method === 'PUT');
  expect(writes).toEqual([
    { method: 'PUT', path: '/users/me/daily-job-match/criteria', hasBearer: true },
    { method: 'PUT', path: '/users/me/daily-job-match', hasBearer: true },
  ]);
});

test('saves a location without salary and restores the chosen radius', async ({ page, stub }) => {
  await stub.set({ dailyJobMatchCriteria: null });
  await page.goto('/dashboard/settings');
  const location = page.getByLabel('City or ZIP code');
  const radius = page.getByLabel('Radius');

  await expect(radius).toBeDisabled();
  await location.fill('10001');
  await expect(radius).toHaveValue('25');
  await radius.selectOption('50');
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByText('Preferences saved.')).toBeVisible();
  await page.reload();
  await expect(location).toHaveValue('10001');
  await expect(radius).toHaveValue('50');
  await expect(page.getByLabel('Minimum salary')).toHaveValue('');
  await location.clear();
  await expect(radius).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save preferences' })).toBeDisabled();
});

test('reports invalid locations and keeps previously saved preferences after a failed save', async ({
  page,
  stub,
}) => {
  await stub.set({ dailyJobMatchCriteria: salaryOnly, dailyJobMatchCriteriaStatus: 422 });
  await page.goto('/dashboard/settings');
  const location = page.getByLabel('City or ZIP code');
  const save = page.getByRole('button', { name: 'Save preferences' });
  await location.fill('Unrecognized city');
  await save.click();
  await expect(panelAlert(page)).toHaveText('Enter a valid US city or ZIP code.');
  await expect(location).toHaveValue('Unrecognized city');
  await expect(page.getByText('Preferences saved.')).toHaveCount(0);

  await stub.set({ dailyJobMatchCriteriaStatus: 503 });
  await save.click();
  await expect(panelAlert(page)).toHaveText(
    'Could not save your job match preferences. Please try again.'
  );
  await page.reload();
  await expect(page.getByLabel('Minimum salary')).toHaveValue(salaryOnly.salary);
  await expect(location).toHaveValue('');
});

test('disables settings after a load failure and recovers on reload', async ({ page, stub }) => {
  await stub.set({ dailyJobMatchLoadStatus: 503 });
  await page.goto('/dashboard/settings');
  const toggle = page.getByRole('switch', { name: 'Daily Job Match' });

  await expect(panelAlert(page)).toHaveText(
    'Could not load Daily Job Match. Please refresh to try again.'
  );
  await expect(toggle).toBeDisabled();
  await expect(page.getByLabel('Minimum salary')).toBeDisabled();

  await stub.set({ dailyJobMatchLoadStatus: 200 });
  await page.reload();
  await expect(toggle).toBeEnabled();
  await expect(panelAlert(page)).toHaveCount(0);
});

test('describes catalog-triggered digests in settings', async ({ page, stub }) => {
  await stub.set({ dailyJobMatchCriteria: null });
  await page.goto('/dashboard/settings');
  await expect(page.getByRole('switch', { name: 'Daily Job Match' })).toHaveAccessibleDescription(
    /receive daily matches after the job catalog refreshes/
  );
});
