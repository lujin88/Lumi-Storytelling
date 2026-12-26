// Direction D keeps one Lumi on the story page. The old score-card face is gone,
// so the ring no longer holds a second mascot.
const { test, expect } = require('@playwright/test');
const { openWithKeys } = require('./helpers');

test('story page shows one Lumi and no score-card face', async ({ page }) => {
  await openWithKeys(page, []);
  await page.click('[data-action="firstRunSample"]');
  await page.evaluate(() => go('story'));
  await expect(page.locator('.sc-face')).toHaveCount(0);
  const visible = await page.locator('#content img[data-lumi], #content video[data-lumi-video]').evaluateAll((els) =>
    els.filter((el) => getComputedStyle(el).display !== 'none' && el.getClientRects().length).length);
  expect(visible).toBe(1);
  await expect(page.locator('#content .lesson-lumi')).toBeVisible();
});
