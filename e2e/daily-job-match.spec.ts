import { expect, panelAlert, test } from './support/fixtures';

test('saves Daily Job Match, restores it on reload, and keeps the saved state on failure', async ({
  page,
  stub,
}) => {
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
  await stub.set({ dailyJobMatchSaveStatus: 422 });
  await page.goto('/dashboard/settings');
  const toggle = page.getByRole('switch', { name: 'Daily Job Match' });
  await toggle.click();
  await expect(panelAlert(page)).toHaveText(
    'Upload a résumé before subscribing to Daily Job Match.'
  );
  await expect(toggle).not.toBeChecked();
});

test('requires at least one saved search preference', async ({ page, stub }) => {
  await stub.set({ dailyJobMatchCriteria: null });
  await page.goto('/dashboard/settings');
  await page.getByText('Subscribe', { exact: true }).click();

  await expect(panelAlert(page)).toHaveText(
    'Enter at least one preference to enable Daily Job Match.'
  );
  await expect(page.getByRole('switch', { name: 'Daily Job Match' })).not.toBeChecked();
  expect((await stub.requests()).filter(({ method }) => method === 'PUT')).toHaveLength(0);
});
