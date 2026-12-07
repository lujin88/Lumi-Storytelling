// @ts-check
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

// Row 25 (Lu #29972, visualqa bar item 7): the download card says how many files are picked,
// and whether the button gives one file or a ZIP.
async function openPublish(page) {
  const errors = await openApp(page);
  await page.evaluate(() => { loadSample(); go('publish'); });
  await expect(page.locator('.pkg-download')).toBeVisible();
  return errors;
}
const pick = (page, n) => page.evaluate((n) => {
  document.querySelectorAll('input[data-pkg]').forEach((i, ix) => {
    const want = ix < n;
    if (i.checked !== want) { i.checked = want; i.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}, n);

for (const lang of ['zh', 'en']) {
  test(`download button and note state the count and single file vs ZIP (${lang})`, async ({ page }) => {
    const errors = await openPublish(page);
    if ((await page.evaluate(() => state.lang)) !== lang) await page.evaluate(() => { state.lang = state.lang === 'zh' ? 'en' : 'zh'; render(); });
    const btn = page.locator('.pkg-download'), note = page.locator('#pkgNote');
    const T = {
      zh: { none: '下载', one: '下载 1 个文件', three: '下载 ZIP（3 个文件）', noteOne: '已选 1 个文件，下载为单个文件。', noteThree: '已选 3 个文件，下载为一个 ZIP。' },
      en: { none: 'Download', one: 'Download 1 file', three: 'Download ZIP (3 files)', noteOne: '1 file selected. Downloads as a single file.', noteThree: '3 files selected. Downloads as one ZIP.' },
    }[lang];
    await pick(page, 0);
    await expect(btn).toHaveText(T.none);
    await expect(btn).toBeDisabled();
    await pick(page, 1);
    await expect(btn).toHaveText(T.one);
    await expect(note).toHaveText(T.noteOne);
    await pick(page, 3);
    await expect(btn).toHaveText(T.three);
    await expect(note).toHaveText(T.noteThree);
    await page.setViewportSize({ width: 390, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });
}
