// @ts-check
const { test, expect } = require('@playwright/test');
const { openApp, clickSample } = require('./helpers');

// Fixes from the 2026-10-27 visual audit (V02-V06). The page turns dark from
// 19:00 to 07:00 local time (applyTheme), so tests set the clock.
const NIGHT = new Date('2026-10-25T21:00:00');
const DAY = new Date('2026-10-25T10:00:00');

for (const [theme, time] of [['light', DAY], ['dark', NIGHT]]) {
  test(`${theme}: step 2 of an empty project has one current row`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await page.click('#sidebar [data-page="story"]');
    const current = page.locator('#content .foundation-item.current');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('data-action', /^focus:/);
    expect(errors).toEqual([]);
  });

  test(`${theme}: a picked "remember" row is the only current row on step 2`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await page.click('#sidebar [data-page="story"]');
    if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
    await page.click('[data-action="three:1"]');
    await page.keyboard.press('Escape');
    const current = page.locator('#content .foundation-item.current');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('data-action', 'three:1');
    expect(errors).toEqual([]);
  });

  // QA, 2026-10-27: Lumi's review on "Next" moved the current row to a
  // follow-up but left the picked "remember" row current too, so the composer
  // overwrote that row instead of answering the follow-up.
  // runReview() backs the "Ask Lumi to review" card, which no page renders
  // today, so that case calls it directly.
  const reviews = [
    ['Next', page => page.click('#footer [data-action="next"]')],
    ['runReview', page => page.evaluate(() => runReview())],
  ];
  for (const [via, review] of reviews) test(`${theme}: Lumi's review (${via}) leaves the follow-up as the only current row`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await clickSample(page);
    await page.click('#sidebar [data-page="story"]');
    if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
    await page.click('[data-action="three:1"]');
    await page.keyboard.press('Escape');
    const kept = await page.evaluate(() => {
      state.found.stake = { text: '影响很大。' };
      state.storyReviewPass = false; render();
      return state.three[1];
    });
    expect(kept.trim()).not.toBe('');
    await review(page);
    const current = page.locator('#content .foundation-item.current');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute('data-action', /^fuFocus:/);
    await page.fill('#guideText', '影响了 12 个客户。');
    await page.press('#guideText', 'Enter');
    expect(await page.evaluate(() => state.three[1])).toBe(kept);
    expect(await page.evaluate(() => state.followups.map(x => x.text))).toContain('影响了 12 个客户。');
    expect(errors).toEqual([]);
  });

  test(`${theme}: selected step 1 choices use the shared action fill`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await page.evaluate(() => { state.dumpBeat = 'purpose'; render(); });
    await page.click('[data-action="purpose:interview"]');
    const [fill, actionBg] = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.background = 'var(--action-bg)';
      document.body.append(probe);
      const want = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return [getComputedStyle(document.querySelector('[data-action="purpose:interview"]')).backgroundColor, want];
    });
    expect(fill).toBe(actionBg);
    expect(errors).toEqual([]);
  });

  test(`${theme}: the score card focus ring uses the info token`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await clickSample(page);
    await page.click('#sidebar [data-page="story"]');
    await page.locator('.sc-head').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const [ring, offset, info] = await page.evaluate(() => {
      const cs = getComputedStyle(document.activeElement);
      const probe = document.createElement('div');
      probe.style.color = 'var(--info)';
      document.body.append(probe);
      const want = getComputedStyle(probe).color;
      probe.remove();
      return [`${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, cs.outlineOffset, want];
    });
    expect(await page.evaluate(() => document.activeElement?.classList.contains('sc-head'))).toBe(true);
    expect(ring).toBe(`solid 2px ${info}`);
    expect(offset).toBe('2px');
    expect(errors).toEqual([]);
  });

  test(`${theme}: pressed segments show by fill alone`, async ({ page }) => {
    await page.clock.install({ time });
    const errors = await openApp(page);
    await clickSample(page);
    await page.click('#sidebar [data-page="build"]');
    if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
    const shadows = await page.evaluate(() => [
      ...document.querySelectorAll('.language-picker button[aria-pressed="true"], .seg button.on, #content .script-seg button.on'),
    ].map((b) => getComputedStyle(b).boxShadow));
    expect(shadows.length).toBeGreaterThanOrEqual(2);
    expect(shadows.every((s) => s === 'none')).toBe(true);
    expect(errors).toEqual([]);
  });
}

// V02: the zoomed slide is light in both themes, so its text must keep light-mode colours.
for (const style of ['empty', 'guizang', 'zara']) {
  test(`dark mode: the zoomed ${style} slide keeps its light-mode text colours`, async ({ browser }) => {
    const colors = {};
    for (const [name, time] of [['light', DAY], ['dark', NIGHT]]) {
      const page = await browser.newPage();
      await page.clock.install({ time });
      const errors = await openApp(page);
      await clickSample(page);
      await page.click('#sidebar [data-page="build"]');
      if (await page.locator('[data-action="lessonAll"]').count()) await page.click('[data-action="lessonAll"]');
      await page.selectOption('[data-style-pick]', style);
      await page.locator('#content .deck-thumb').nth(1).click();
      const zoom = page.locator('.modal .deck-zoom');
      await expect(zoom).toBeVisible();
      colors[name] = await zoom.evaluate((z) => [...z.querySelectorAll('*')]
        .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
        .map((el) => getComputedStyle(el).color));
      expect(errors).toEqual([]);
      await page.close();
    }
    expect(colors.light.length).toBeGreaterThan(0);
    expect(colors.dark).toEqual(colors.light);
  });
}

// Lu #27111 (row 19): all CSS font sizes and rendered text sizes across every step are even px.
test('row 19: CSS and rendered pages use only even px font sizes and zero sideways scroll at 390px', async ({ page }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
  const styleBlock = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  const cssOdd = [];
  const re = /(?:font-size\s*:\s*|font\s*:\s*(?:[a-z0-9\s-]+\s+)?|--fs-\d+\s*:\s*)(\d+(?:\.\d+)?)\s*px|var\(--fs-(\d+)\)/gi;
  let m;
  while ((m = re.exec(styleBlock)) !== null) {
    const v = parseFloat(m[1] || m[2]);
    if (!Number.isInteger(v) || v % 2 !== 0) cssOdd.push(m[0]);
  }
  expect(cssOdd, 'odd px font-size declarations in <style>').toEqual([]);

  for (const w of [1512, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    const errors = await openApp(page);
    await page.evaluate(() => { if (!state.sample) loadSample(); });
    for (const p of ['dump', 'story', 'build', 'defend', 'publish', 'settings', 'support', 'privacy']) {
      await page.evaluate((step) => go(step), p);
      const { overflow, odd } = await page.evaluate(() => {
        const oddEls = [];
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          const px = parseFloat(cs.fontSize);
          if (px > 0 && (Math.abs(px - Math.round(px)) > 0.01 || Math.round(px) % 2 !== 0)) {
            oddEls.push(`${el.tagName.toLowerCase()}.${el.className}:${cs.fontSize}`);
          }
        }
        return { overflow: document.documentElement.scrollWidth - innerWidth, odd: [...new Set(oddEls)] };
      });
      expect(odd, `${w}px ${p} rendered odd font sizes`).toEqual([]);
      expect(overflow, `${w}px ${p} sideways scroll`).toBe(0);
    }
    expect(errors).toEqual([]);
  }
});

// Lu #27111 (row 21 + design-system): exported presentation HTML and design-system docs/previews use only even integer px font sizes.
test('row 21: exported presentation HTML and design-system docs/previews use even integer px font sizes at every width', async ({ page }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const oddFontRe = /(?:font-size\s*:\s*|font\s*:\s*(?:[a-z0-9\s-]+\s+)?)(\d+(?:\.\d+)?)px/gi;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
  const dsOdd = [];
  for (const f of walk(path.join(root, 'design-system'))) {
    const rel = path.relative(root, f);
    const txt = fs.readFileSync(f, 'utf8');
    if (f.endsWith('preview.html')) {
      let m; oddFontRe.lastIndex = 0;
      while ((m = oddFontRe.exec(txt)) !== null) {
        const v = parseFloat(m[1]);
        if (!Number.isInteger(v) || v % 2 !== 0) dsOdd.push(`${rel}:${m[0]}`);
      }
    } else if (f.endsWith('README.md')) {
      for (const m of txt.matchAll(/\b(11|13|15|17|19|23|25)px\b/g)) {
        dsOdd.push(`${rel}:${m[0]}`);
      }
    }
  }
  expect(dsOdd, 'odd px font sizes in design-system docs/previews').toEqual([]);

  const errors = await openApp(page);
  const exported = await page.evaluate(() => { if (!state.sample) loadSample(); return presentationHTML(); });
  expect(exported).not.toMatch(/clamp\(/);
  const exportPage = await page.context().newPage();
  await exportPage.setContent(exported, { waitUntil: 'load' });
  for (const w of [390, 800, 850, 900, 1000, 1150, 1200, 1512, 1905]) {
    await exportPage.setViewportSize({ width: w, height: 900 });
    const { overflow, odd } = await exportPage.evaluate(() => {
      const oddEls = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const px = parseFloat(cs.fontSize);
        if (px > 0 && (Math.abs(px - Math.round(px)) > 0.01 || Math.round(px) % 2 !== 0)) {
          oddEls.push(`${el.tagName.toLowerCase()}.${el.className}:${cs.fontSize}`);
        }
      }
      return { overflow: document.documentElement.scrollWidth - innerWidth, odd: [...new Set(oddEls)] };
    });
    expect(odd, `${w}px exported presentation odd/fractional font sizes`).toEqual([]);
    expect(overflow, `${w}px exported presentation sideways scroll`).toBe(0);
  }
  await exportPage.close();
  expect(errors).toEqual([]);
});

// Lu #27111 (row 23, visualqa #27448): every component preview page renders only even integer px font sizes (catches invalid `font: ... inherit` shorthands falling back to 13.333px Arial and UA `<small>` 11.667px).
test('row 23: all design-system component previews render even integer px font sizes', async ({ page }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const compsDir = path.join(root, 'design-system', 'components');
  const previews = fs.readdirSync(compsDir)
    .map((d) => path.join(compsDir, d, 'preview.html'))
    .filter((f) => fs.existsSync(f));
  await page.setViewportSize({ width: 1512, height: 900 });
  const bad = [];
  for (const file of previews) {
    await page.goto('file://' + file, { waitUntil: 'load' });
    const hits = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
          || ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName);
        if (!hasText) continue;
        const px = parseFloat(cs.fontSize);
        if (px > 0 && (Math.abs(px - Math.round(px)) > 0.01 || Math.round(px) % 2 !== 0)) {
          out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().split(/\s+/).join('.') : ''}:${cs.fontSize}`);
        }
      }
      return [...new Set(out)];
    });
    for (const h of hits) bad.push(`${path.relative(root, file)} -> ${h}`);
  }
  expect(bad, 'non-even rendered font sizes in component previews').toEqual([]);
});
