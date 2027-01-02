// @ts-check
// Mobile fixes from the round-1 visual audit (docs/research/LUMI_VISUAL_AUDIT_2026_10_22.md).
const { test, expect } = require('@playwright/test');
const { openApp, fillStepOne, clickSample, reachNotes } = require('./helpers');

const NOTES = '我重新设计了团队的研究流程。产品经理反对，我放弃了自动生成，结果交付时间从两周降到三天。';

/** Document width beyond the viewport, in px (0 = no sideways scroll). */
const sidewaysOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const width of [320, 390]) {
  for (const lang of ['zh', 'en']) {
    test(`Gather has no sideways scroll at ${width}px (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 });
      await openApp(page, { storage: { 'lumi-workbench-v1': JSON.stringify({ lang }) } });
      await expect(page.locator('html')).toHaveAttribute('lang', lang === 'en' ? 'en' : 'zh-CN');
      await page.evaluate(() => { state.dumpBeat = 'purpose'; render(); });
      await page.click('[data-action="purpose:interview"]');
      await page.click('[data-action="lessonNext"]');
      await page.click('[data-action="lessonSkip"]');
      await expect(page.locator('.choice-row.compact .choice')).toHaveCount(4);
      expect(await sidewaysOverflow(page)).toBe(0);
      // Every duration option sits inside the viewport, and its label fits on one line.
      const options = await page.locator('.choice-row.compact .choice').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, height: r.height, textHeight: el.querySelector('strong').getBoundingClientRect().height };
        }));
      for (const o of options) {
        expect(o.left).toBeGreaterThanOrEqual(0);
        expect(o.right).toBeLessThanOrEqual(width);
        expect(o.textHeight).toBeLessThanOrEqual(o.height);
      }
    });
  }

  test(`step CTA is 48px tall at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await openApp(page);
    await reachNotes(page);
    const height = await page.locator('#footer .outside-cta').first().evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBe(48);
  });
}

test('desktop step CTA keeps the 40px control height', async ({ page }) => {
  await openApp(page);
  await reachNotes(page);
  const height = await page.locator('#footer .outside-cta').first().evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBe(40);
});

test('score hides the key prompt', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await openApp(page);
  await fillStepOne(page, NOTES);
  await page.click('#footer [data-action="next"]');
  await expect(page.locator('.sc-note')).toHaveCount(0);
});

test('mobile slide rows keep 16px side padding', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await openApp(page);
  await fillStepOne(page, NOTES);
  // The sidebar is off-canvas at this width; trigger its Slides link directly.
  await page.locator('#sidebar [data-page="build"]').evaluate((el) => el.click());
  if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
  const row = page.locator('#content .deck-row').first();
  await expect(row).toBeVisible();
  await expect(row).toHaveCSS('padding-left', '16px');
  await expect(row).toHaveCSS('padding-right', '16px');
});

// Visual review on #72: at 390px the slide modal kept the 32px desktop padding, because
// a later `.modal{padding:var(--s-6)!important}` overrode the narrow-screen 16px.
// The page goes dark 19:00-07:00 (applyTheme), so the clock picks the theme.
for (const [scheme, time] of [['light', '2026-10-25T10:00:00'], ['dark', '2026-10-25T21:00:00']]) {
  test(`${scheme}: the wide slide modal keeps 16px padding at 390px`, async ({ page }) => {
    await page.clock.install({ time: new Date(time) });
    await page.setViewportSize({ width: 390, height: 850 });
    await openApp(page);
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark');
    await fillStepOne(page, NOTES);
    await page.locator('#sidebar [data-page="build"]').evaluate((el) => el.click());
    if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
    await page.locator('[data-action="deckZoom:0"]').first().evaluate((el) => el.click());
    const modal = page.locator('#modal.wide');
    await expect(modal).toBeVisible();
    for (const side of ['top', 'right', 'bottom', 'left']) await expect(modal).toHaveCSS(`padding-${side}`, '16px');
  });
}

for (const width of [390, 700, 1440]) {
  test(`steps 1–4 reserve bottom padding for a multi-line composer at ${width}px, and Settings mic row stays 2-col below 900px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openApp(page);
    await clickSample(page);
    for (const step of ['dump', 'story', 'build', 'defend']) {
      await page.evaluate((s) => { go(s); }, step);
      await page.fill('#guideText', '第一行\n第二行\n第三行\n第四行');
      await expect.poll(() => page.evaluate(() => {
        const content = document.getElementById('content');
        const footer = document.getElementById('footer');
        window.scrollTo(0, document.documentElement.scrollHeight);
        content.scrollTop = content.scrollHeight;
        const last = content.lastElementChild.getBoundingClientRect();
        return footer.getBoundingClientRect().top - last.bottom;
      }), `${step} at ${width}px`).toBeGreaterThanOrEqual(8);
    }
    await page.evaluate(() => { go('settings'); });
    const cols = await page.locator('#content .prov-mic').evaluate((el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
    expect(cols).toBe(width <= 900 ? 2 : 3);
  });
}

test('the text links on the first screen are at least 24px tall at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await openApp(page);
  await page.evaluate(() => { state.dumpBeat = 'purpose'; render(); });
  for (const link of ['[data-action="firstRunSample"]', '.lesson-all .text-link'])
    expect((await page.locator('#content ' + link).boundingBox())?.height, link).toBeGreaterThanOrEqual(24);
});

for (const lang of ['zh', 'en']) test(`the one-question buttons fit at 320px (${lang})`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openApp(page);
  // Every question of step 2 with its Previous / Next row, then a follow-up after an unclear reply.
  const over = await page.evaluate((lang) => {
    Object.assign(state, { lang, purpose: 'interview', duration: '10', brief: 'x', page: 'story', lessonAll: false, gapsAccepted: true, followups: [{ parent: 'stake', q: 'Why?', text: '' }], skippedFollowups: [], found: {} });
    const wide = () => { render(); return document.documentElement.scrollWidth - innerWidth; };
    const out = FOUNDATION.map((f) => { state.focus = f.id; state.threeFocus = null; return wide(); });
    for (const i of [0, 1, 2]) { state.focus = null; state.threeFocus = i; out.push(wide()); }
    state.threeFocus = null; state.focus = 'fu0'; out.push(wide());
    state.followups[0].text = 'not loading time, approval time'; out.push(wide());
    for (const p of ['dump', 'build', 'defend', 'publish']) { state.page = p; for (const b of p === 'dump' ? ['purpose', 'audience', 'duration', 'notes'] : [null]) { state.dumpBeat = b; out.push(wide()); } }
    return out;
  }, lang);
  expect(over.filter((x) => x > 0)).toEqual([]);
  // The next button stays inside the answer area without overflowing.
  const [card, next] = await page.evaluate(() => { state.page = 'story'; state.focus = 'fu0'; render(); return ['.lesson-answer', '.lesson-nav [data-action="lessonNext"]'].map((q) => { const r = document.querySelector('#content ' + q).getBoundingClientRect(); return { left: r.left, right: r.right }; }); });
  expect(next.left).toBeGreaterThanOrEqual(card.left - 1);
  expect(next.right).toBeLessThanOrEqual(card.right + 1);
});
