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

test('restore yarn tracks wrapped cards and ends in Lumi’s hand', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => { state.lang = 'zh'; loadSample(); reworkModal(); });
  const grid = page.locator('.restore-grid');
  await expect(grid.locator('.restore-end p')).toHaveText('从哪一步都能继续');
  await page.locator('[data-action="lang:en"]:visible').first().click();
  await expect(grid.locator('.restore-end p')).toHaveText('Pick up at any step.');
  await expect(grid.locator('.restore-end img')).toHaveCount(1);
  for (const el of await grid.locator('.restore-yarn,.restore-art,.restore-end img').all()) {
    await expect(el).toHaveAttribute('aria-hidden', 'true');
    await expect(el).toHaveCSS('pointer-events', 'none');
  }
  await grid.locator('small').first().evaluate(el => { el.textContent = el.textContent.repeat(4); });
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => grid.evaluate(root => {
      const path = root.querySelector('path');
      const d = path.getAttribute('d') || '';
      const hand = root.querySelector('.restore-end img').getBoundingClientRect();
      const box = root.getBoundingClientRect();
      const end = path.getPointAtLength(path.getTotalLength());
      return (d.match(/M/gi) || []).length === 1 &&
        Math.hypot(end.x + box.left - hand.left - hand.width * .06,
          end.y + box.top - hand.top - hand.height * .585) < 1;
    })).toBe(true);
    const hits = await grid.evaluate(root => {
      const path = root.querySelector('path');
      const box = root.getBoundingClientRect();
      const copy = [...root.querySelectorAll('.restore-card-top,.restore-card-copy,p')].map(el => el.getBoundingClientRect());
      for (let i = 0; i < path.getTotalLength(); i += 4) {
        const pt = path.getPointAtLength(i);
        const x = pt.x + box.left, y = pt.y + box.top;
        if (copy.some(r => x > r.left - 3 && x < r.right + 3 && y > r.top - 3 && y < r.bottom + 3)) return true;
      }
      return false;
    });
    expect(hits).toBe(false);
  }
  await page.locator('h1').focus();
  await page.keyboard.press('Tab');
  const first = grid.getByRole('button').first();
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await first.click({ position: { x: 8, y: 8 } });
  await expect(grid).toHaveCount(0);
  expect(errors).toEqual([]);
});
