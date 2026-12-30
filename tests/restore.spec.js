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
  const firstFrames = await page.evaluate(() => {
    state.lang = 'zh';
    loadSample();
    reworkModal();
    const frame = () => {
      const style = getComputedStyle(document.querySelector('.page-restore'));
      return [style.animationName, style.transform, style.opacity];
    };
    const opened = frame();
    document.querySelector('[data-action="lang:en"]').click();
    const switched = frame();
    document.querySelector('[data-action="lang:zh"]').click();
    return [opened, switched];
  });
  expect(firstFrames).toEqual([['none', 'none', '1'], ['none', 'none', '1']]);
  const grid = page.locator('.restore-grid');
  await expect(grid.locator('.restore-end p')).toHaveText('从哪一步都能继续');
  await page.locator('[data-action="lang:en"]:visible').first().click();
  await expect(grid.locator('.restore-end p')).toHaveText('Pick up at any step.');
  await expect(grid.locator('.restore-end img')).toHaveCount(1);
  await expect(grid.locator('.restore-yarn path').first()).toHaveAttribute('d', /^M/);
  for (const width of [1240, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await grid.locator('.restore-end p').evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    })).toBe(1);
  }
  for (const el of await grid.locator('.restore-yarn,.restore-art,.restore-end img').all()) {
    await expect(el).toHaveAttribute('aria-hidden', 'true');
    await expect(el).toHaveCSS('pointer-events', 'none');
  }
  await grid.locator('small').first().evaluate(el => { el.textContent = el.textContent.repeat(4); });
  for (const width of [1440, 1024, 768, 390]) {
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
    // Inspect painted pixels: the continuous centreline also passes behind two cards.
    const result = await grid.evaluate(root => {
      const canvas = root.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      const box = canvas.getBoundingClientRect();
      const scale = canvas.width / box.width;
      function hasYarn(left, top, width, height) {
        const pixels = ctx.getImageData((left - box.left) * scale, (top - box.top) * scale,
          width * scale, height * scale).data;
        return pixels.some((v, i) => i % 4 === 3 && v > 128);
      }
      const hits = [...root.querySelectorAll('.restore-card-top,.restore-card-copy,.restore-card-arrow,p')].some(el => {
        const r = el.getBoundingClientRect();
        return hasYarn(r.left, r.top, r.width, r.height);
      });
      const [four, five] = [...root.querySelectorAll('.restore-card')].slice(3).map(el => el.getBoundingClientRect());
      const gap = (four.right + five.left) / 2;
      const behind = four.top === five.top &&
        hasYarn(gap - 2, four.top + 40, 4, 60) &&
        !hasYarn(four.left + 2, four.top + 40, four.width - 4, 60) &&
        !hasYarn(five.left + 2, five.top + 40, five.width - 4, 60) &&
        hasYarn(gap - 2, four.top + 115, 4, four.height - 115);
      return { hits, behind, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(result).toEqual({ hits: false, behind: width >= 1024, overflow: false });
    await expect(page.locator('.restore-note')).toHaveCSS('border-top-width', '0px');
  }
  await page.locator('h1').focus();
  await page.keyboard.press('Tab');
  const first = grid.getByRole('button').first();
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await expect(first).toHaveCSS('outline-width', '2px');
  await expect(first).toHaveCSS('outline-offset', '2px');
  await first.click({ position: { x: 8, y: 8 } });
  await expect(grid).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('one missing illustration leaves all five restore buttons usable without decoration', async ({ page }) => {
  const errors = await openApp(page, { http: true });
  await page.route('**/assets/restore/c3.webp', route => route.abort());
  await page.evaluate(() => { loadSample(); reworkModal(); });
  const grid = page.locator('.restore-grid');
  await expect(grid).toHaveClass(/art-failed/);
  await expect(grid.locator(':is(.restore-yarn,.restore-art,.restore-end):visible')).toHaveCount(0);
  const cards = grid.getByRole('button');
  await expect(cards).toHaveCount(5);
  for (const card of await cards.all()) {
    await expect(card.locator('strong')).toBeVisible();
    await expect(card.locator('small')).toBeVisible();
    await card.click({ trial: true });
  }
  await cards.last().click();
  await expect(page.locator('.page-publish')).toBeVisible();
  expect(errors).toEqual([]);
});

test('restore waits for the last illustration before showing yarn', async ({ page }) => {
  const errors = await openApp(page, { http: true });
  const pending = page.waitForRequest('**/assets/restore/build.webp');
  let release;
  const gate = new Promise(resolve => { release = () => resolve(undefined); });
  await page.route('**/assets/restore/build.webp', async route => {
    await gate;
    await route.fallback();
  });
  await page.evaluate(() => { loadSample(); reworkModal(); });
  await pending;
  const yarn = page.locator('.restore-yarn');
  await page.waitForFunction(() => [...document.querySelectorAll('.restore-art img')].every(img => img.naturalWidth));
  await expect(yarn).toBeHidden();
  release();
  await expect(yarn).toBeVisible();
  await expect(yarn.locator('path').first()).toHaveAttribute('d', /^M/);
  expect(errors).toEqual([]);
});
