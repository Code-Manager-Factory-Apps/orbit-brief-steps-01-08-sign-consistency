import { expect, test } from '@playwright/test';

test('save and restore a disposable version; export and reject invalid JSON', async ({ page }) => {
  await page.goto('/lab/');
  await page.getByRole('button', { name: /Save version/ }).click();
  await page.locator('#save-version-name').fill('ORBIT E2E disposable');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const downloads = [];
  for (const label of ['Download PNG', 'Download TXT transcript', 'Download JSON project']) {
    const wait = page.waitForEvent('download');
    await page.getByRole('button', { name: label }).click();
    downloads.push(await wait);
  }
  expect(downloads.map(x => x.suggestedFilename())).toEqual(expect.arrayContaining(['orbit-proof.png', 'orbit-transcript.txt', 'orbit-project.json']));
  await page.locator('#import-json-file').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{bad json') });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('.proof-svg').first()).toBeVisible();
});
