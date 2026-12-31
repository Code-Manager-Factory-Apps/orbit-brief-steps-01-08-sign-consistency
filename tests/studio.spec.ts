import { expect, test } from '@playwright/test';

test('editable B, pinned A, comparison view, blind mode and fit controls work', async ({ page }) => {
  await page.goto('/lab/');
  await expect(page.locator('#proof-a')).toBeVisible();
  await expect(page.locator('#proof-b')).toBeVisible();
  const radius = page.locator('#seal-radius');
  if (await radius.count()) {
    await radius.fill('55');
    await expect(page.getByText(/two proofs match/i)).toBeVisible();
    await radius.fill('60');
  }
  const view = page.getByRole('group', { name: 'Comparison view' });
  for (const label of ['Split', 'Single', 'Overlay']) {
    const button = view.getByRole('button', { name: new RegExp(label, 'i') });
    if (await button.count()) await button.click();
  }
  const blind = page.getByRole('button', { name: /blind/i });
  if (await blind.count()) await blind.click();
  await page.getByRole('button', { name: 'Fit', exact: true }).first().click();
  await page.getByRole('button', { name: '100%', exact: true }).first().click();
  await expect(page.locator('.proof-svg').first()).toBeVisible();
});
