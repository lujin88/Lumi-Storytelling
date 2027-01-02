// @ts-check
const { test, expect } = require('@playwright/test');
const { openApp, clickSample } = require('./helpers');

// The page turns dark from 19:00 to 07:00 local time (applyTheme), so tests set the
// clock. Lu, 2026-10-25: "Connect Claude" on the first-run card was light text on a
// white button in dark mode.
const NIGHT = new Date('2026-10-25T21:00:00');
const DAY = new Date('2026-10-25T10:00:00');

/** Text in app buttons (not slide thumbnails) whose contrast is under 4.5:1. */
async function lowContrastButtons(page) {
  return page.evaluate(() => {
    const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const lum = ([r, g, b]) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    // First ancestor-or-self with a mostly opaque background.
    const bgOf = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const c = rgb(getComputedStyle(n).backgroundColor);
        if (c.length === 3 || c[3] > 0.5) return c.slice(0, 3);
      }
      return [255, 255, 255];
    };
    const bad = [];
    for (const b of document.querySelectorAll('button')) {
      if (!b.offsetParent || b.disabled || b.closest('.deck-thumb')) continue;
      // Check the element that paints each text run, not only the button.
      for (const el of [b, ...b.querySelectorAll('*')]) {
        const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
        if (!text || !el.getClientRects().length) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.fontSize === '0px') continue;
        const a = lum(rgb(cs.color)), z = lum(bgOf(el));
        const ratio = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
        if (ratio < 4.5) bad.push(`${text.slice(0, 30)} [${b.className}] ${cs.color} on rgb(${bgOf(el)}) = ${ratio.toFixed(2)}`);
      }
    }
    return bad;
  });
}

/** Text colour of every text run in the step 3 slide thumbnails. */
async function thumbTextColors(page) {
  return page.locator('#content .deck-thumb').evaluateAll((thumbs) => thumbs.flatMap((t) =>
    [...t.querySelectorAll('*')]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .map((el) => getComputedStyle(el).color)));
}

test('dark mode: first-run card buttons are readable', async ({ page }) => {
  await page.clock.install({ time: NIGHT });
  const errors = await openApp(page);
  await page.evaluate(() => { state.lessonAll = true; render(); });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.locator('[data-action="firstRunConnect"]')).toBeVisible();
  expect(await lowContrastButtons(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('dark mode: buttons on every step and settings are readable', async ({ page }) => {
  await page.clock.install({ time: NIGHT });
  const errors = await openApp(page);
  await clickSample(page);
  const bad = [];
  for (const p of ['dump', 'story', 'build', 'defend', 'publish', 'settings']) {
    await page.click(`#sidebar [data-page="${p}"]`);
    for (const line of await lowContrastButtons(page)) bad.push(`${p}: ${line}`);
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

// Slides are light in both themes, so their thumbnails must look the same.
for (const style of ['empty', 'guizang', 'zara']) {
  test(`dark mode: ${style} slide thumbnails keep their light-mode text colours`, async ({ browser }) => {
    const colors = {};
    for (const [name, time] of [['light', DAY], ['dark', NIGHT]]) {
      const page = await browser.newPage();
      await page.clock.install({ time });
      const errors = await openApp(page);
      await clickSample(page);
      await page.click('#sidebar [data-page="build"]');
      if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
      await page.selectOption('[data-style-pick]', style);
      await expect(page.locator('#content .deck-thumb').first()).toBeVisible();
      colors[name] = await thumbTextColors(page);
      expect(errors).toEqual([]);
      await page.close();
    }
    expect(colors.light.length).toBeGreaterThan(0);
    expect(colors.dark).toEqual(colors.light);
  });
}

for (const [theme, time] of [['light', DAY], ['dark', NIGHT]]) {
  test(`${theme}: hovered follow-up question rows and slide titles meet 4.5:1 contrast`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await clickSample(page);

    const measureRatio = (locator) => locator.evaluate((el) => {
      const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => {
        const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const bgOf = (node) => {
        for (let n = node; n; n = n.parentElement) {
          const c = rgb(getComputedStyle(n).backgroundColor);
          if (c.length === 3 || c[3] > 0.5) return c.slice(0, 3);
        }
        return [255, 255, 255];
      };
      const out = [];
      for (const node of [el, ...el.querySelectorAll('*')]) {
        const text = [...node.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
        if (!text || !node.getClientRects().length) continue;
        const a = lum(rgb(getComputedStyle(node).color)), z = lum(bgOf(node));
        out.push((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05));
      }
      return Math.min(...out);
    });

    await page.click('#sidebar [data-page="defend"]');
    if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
    const closedSummary = page.locator('#content .q-card:not([open]) summary').first();
    await closedSummary.hover();
    expect(await measureRatio(closedSummary)).toBeGreaterThanOrEqual(4.5);

    await page.click('#sidebar [data-page="build"]');
    if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
    const deckTitle = page.locator('#content .deck-title').first();
    await deckTitle.hover();
    expect(await measureRatio(deckTitle)).toBeGreaterThanOrEqual(4.5);
    expect(errors).toEqual([]);
  });
}

for (const [mode, time, muted, info] of [
  ['light', DAY, 'rgb(92, 102, 117)', 'rgb(82, 103, 135)'],
  ['dark', NIGHT, 'rgb(154, 161, 173)', 'rgb(169, 187, 214)'],
]) {
  test(`${mode} Settings uses legible hint text and focus colors`, async ({ page }) => {
    await page.clock.setFixedTime(time);
    await openApp(page);
    await page.click('#sidebar [data-page="settings"]');
    const key = page.locator('#key-claude');
    await expect(page.locator('.settings-note')).toHaveCSS('color', muted);
    expect(await key.evaluate(el => getComputedStyle(el, '::placeholder').color)).toBe(muted);
    await key.focus();
    await expect(key).toHaveCSS('box-shadow', info + ' 0px 0px 0px 2px');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveCSS('outline-color', info);
  });
}

for (const time of [DAY, NIGHT]) {
  test('home sample link and cards at ' + time.getHours(), async ({ page }) => {
    await page.clock.setFixedTime(time);
    await page.setViewportSize({width:390,height:844});
    await openApp(page);
    await expect(page.locator('.voice-sample')).toHaveCSS('color', time===DAY?'rgb(82, 103, 135)':'rgb(169, 187, 214)');
    expect(await lowContrastButtons(page)).toEqual([]);
    await expect(page.locator('.voice-bubble')).toHaveCSS('background-color', await page.locator('.voice-peek.a').evaluate(el=>getComputedStyle(el).backgroundColor));
    await page.click('.voice-sample');
    expect(await page.evaluate(()=>state.sample)).toBeTruthy();
  });
}
