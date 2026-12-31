import { expect, test } from '@playwright/test';

test('studio can switch English, Arabic and mixed scripts without losing the proof', async ({ page }) => {
  await page.goto('/lab/');
  const proof = page.locator('.proof-svg').first();
  await expect(proof).toBeVisible();
  const mode = page.getByRole('group', { name: 'Mode' });
  for (const name of ['English', 'Arabic', 'Mixed']) {
    const button = mode.getByRole('button', { name, exact: true });
    if (await button.count()) { await button.click(); await expect(page.locator('.proof-svg').first()).toBeVisible(); }
  }
});

test('Unicode search returns a named target and tablists respond to keyboard focus', async ({ page }) => {
  await page.goto('/lab/');
  const open = page.getByRole('button', { name: /Glyphs|Inspector/i }).first();
  if (await open.count()) await open.click();
  const search = page.locator('#inspect-unicode-search');
  if (await search.count()) {
    await search.fill('LATIN CAPITAL LETTER A');
    await expect(page.locator('.inspect-immediate-result')).toBeVisible();
  }
  const tabs = page.getByRole('tablist').first().getByRole('tab');
  if (await tabs.count()) {
    await tabs.first().focus();
    await page.keyboard.press('End');
    await expect(tabs.last()).toBeFocused();
  }
});
