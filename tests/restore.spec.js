// @ts-check
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

for (const lang of ['zh', 'en']) {
  test(`restore offers the five sidebar destinations in dark mode (${lang})`, async ({ page }) => {
    const errors = await openApp(page);
    await page.evaluate(lang => {
      state.lang = lang;
      loadSample();
      reworkModal();
      document.documentElement.classList.add('dark');
    }, lang);
    const cards = page.locator('.restore-card');
    await expect(cards.locator('strong')).toHaveText(lang === 'zh'
      ? ['收集素材', '找到故事', '页面和讲稿', '追问准备', '下载文件']
      : ['Gather', 'Find the story', 'Slides & script', 'Follow-ups', 'Download']);
    const surface = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = 'var(--surface)';
      document.body.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    await expect(cards.first()).toHaveCSS('background-color', surface);
    await cards.first().hover();
    await expect(cards.first()).toHaveCSS('background-color', surface);
    await cards.last().click();
    await expect(page.locator('#content .page-publish')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
