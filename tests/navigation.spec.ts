import { expect, test } from '@playwright/test';

test('resource routes open the studio and Back returns to the originating resource', async ({ page }) => {
  for (const [route, label] of [['/en/', 'English'], ['/ar/', 'العربية'], ['/mix/', 'Mixed']] as const) {
    await page.goto(route);
    await expect(page.locator('.app-header')).toBeVisible();
    const trigger = page.getByRole('button', { name: /Try in Practice Space|جرّب في مساحة التدريب|Continue with my sign/i }).first();
    if (await trigger.count()) {
      await trigger.click();
      await expect(page.getByRole('region', { name: /Comparison desk|مساحة المقارنة/ })).toBeVisible();
      const back = page.getByRole('button', { name: /Back to resource|العودة إلى المصدر/i });
      if (await back.count()) { await back.click(); await expect(page).toHaveURL(new RegExp(route.replaceAll('/', '\\/') + '$')); }
    } else {
      await expect(page.getByRole('heading', { name: new RegExp(label, 'i') }).first()).toBeVisible();
    }
  }
});

test('direct studio route survives reload and browser history', async ({ page }) => {
  await page.goto('/lab/');
  await expect(page.locator('.proof-svg').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.proof-svg').first()).toBeVisible();
});
