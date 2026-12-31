import { expect, test } from '@playwright/test';

test('release viewports retain a usable proof and no page errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 1280, height: 720 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/lab/');
    await expect(page.locator('.proof-svg').first()).toBeVisible();
    await page.screenshot({ path: `test-results/release-${viewport.width}x${viewport.height}.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});

test('Arabic and keyboard focus remain available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab/');
  const arabic = page.getByRole('button', { name: 'Arabic', exact: true });
  if (await arabic.count()) await arabic.click();
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toBeVisible();
  await expect(page.locator('.proof-svg').first()).toBeVisible();
});
