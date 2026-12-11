// @ts-check
// Row 6: anonymous usage data and voluntary feedback (Lu #22489 A). PostHog is mocked with a page route;
// every other request is blocked by openApp. Rules under test: nothing is sent without a key and a Yes,
// events carry no story text or keys, and the note and story leave only after the user ticks the box.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const PH = 'https://eu.i.posthog.com/**';
const FAKE_KEY = 'FAKE-POSTHOG-KEY-FOR-TEST-ONLY';

/** Open the page with (or without) an analytics key and collect what is sent to PostHog. */
async function open(page, { key = FAKE_KEY, consent = null } = {}) {
  const sent = [];
  await page.route(PH, (route) => {
    sent.push(JSON.parse(route.request().postData() || '{}'));
    return route.fulfill({ status: 200, body: '{}' });
  });
  await page.addInitScript(({ key, consent }) => {
    if (key) window.LUMI_ANALYTICS_KEY = key;
    if (consent && !sessionStorage.getItem('__c')) { localStorage.setItem('lumi-usage-v1', consent); sessionStorage.setItem('__c', '1'); }
  }, { key, consent });
  const errors = await openApp(page);
  return { sent, errors };
}
const events = (sent) => sent.map((b) => b.event);

test('without a PostHog key there is no banner and nothing is sent', async ({ page }) => {
  const { sent, errors } = await open(page, { key: '' });
  await expect(page.locator('#anBar')).toHaveCount(0);
  await page.evaluate(() => go('settings'));
  await expect(page.locator('.an-note')).toHaveCount(0);
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});

test('nothing is sent before the user says Allow, and No keeps it that way', async ({ page }) => {
  const { sent } = await open(page);
  await expect(page.locator('#anBar')).toBeVisible();
  await page.evaluate(() => go('settings'));
  expect(sent).toEqual([]);
  await page.click('#anBar [data-action="anNo"]');
  await expect(page.locator('#anBar')).toHaveCount(0);
  await page.evaluate(() => go('story'));
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('lumi-usage-v1'))).toBe('no');
  expect(await page.evaluate(() => localStorage.getItem('lumi-anon-v1'))).toBeNull();
});

test('after Allow, steps are recorded with no story text and no keys', async ({ page }) => {
  const { sent } = await open(page);
  await page.fill('#guideText', 'SECRET-STORY-TEXT-123 about a client');
  await page.click('#anBar [data-action="anYes"]');
  await page.evaluate(() => { state.keys.claude = 'sk-ant-FAKEKEY1234567890'; go('settings'); });
  await page.evaluate(() => go('story'));
  await expect.poll(() => events(sent)).toEqual(expect.arrayContaining(['lumi_step_view']));
  const steps = sent.filter((b) => b.event === 'lumi_step_view').map((b) => b.properties.step);
  expect(steps).toEqual(expect.arrayContaining(['dump', 'settings', 'story']));
  const wire = JSON.stringify(sent);
  expect(wire).not.toContain('SECRET-STORY-TEXT-123');
  expect(wire).not.toContain('sk-ant-FAKEKEY1234567890');
  expect(wire).toContain(FAKE_KEY); // the project key is the only secret-looking value, and it is the public PostHog one
  for (const b of sent) {
    expect(b.properties.$process_person_profile).toBe(false);
    expect(Object.keys(b.properties).filter((k) => !k.startsWith('$'))).toEqual(
      expect.not.arrayContaining(['story', 'comment', 'brief', 'notes']));
  }
});

test('an AI error is recorded with the provider and kind only', async ({ page }) => {
  const { sent } = await open(page, { consent: 'yes' });
  await page.evaluate(() => { try { throw aiFail('claude', 'rate'); } catch (e) { /* the event is sent when the error is made */ } });
  await expect.poll(() => events(sent)).toContain('lumi_error');
  const e = sent.find((b) => b.event === 'lumi_error').properties;
  expect(e.provider).toBe('claude');
  expect(e.kind).toBe('rate');
});

test('feedback: the vote goes alone; note and story go only after the box is ticked', async ({ page }) => {
  const { sent } = await open(page, { consent: 'yes' });
  await page.click('[data-action="firstRunSample"]');
  await page.evaluate(() => go('story'));
  await page.click('[data-action="scoreToggle"]');
  await page.click('[data-action="fbVote:up"]');
  await page.fill('#fbNote', 'MY-NOTE-ABC');
  await page.click('[data-action="fbSend"]');
  await expect(page.locator('.sc-fb-done')).toBeVisible();
  let fb = sent.filter((b) => b.event === 'lumi_feedback');
  expect(fb).toHaveLength(1);
  expect(fb[0].properties.vote).toBe('up');
  expect(fb[0].properties.bucket).toMatch(/^(0-3|4-6|7-8|9-10)$/);
  expect(fb[0].properties.comment).toBeUndefined();
  expect(fb[0].properties.story).toBeUndefined();

  // Second round, box ticked.
  await page.evaluate(() => { state.fb = null; render(); });
  await page.click('[data-action="scoreToggle"]').catch(() => {});
  if (!(await page.locator('.sc-fb').count())) await page.click('[data-action="scoreToggle"]');
  await page.click('[data-action="fbVote:down"]');
  await page.fill('#fbNote', 'MY-NOTE-ABC');
  await page.check('#fbShare');
  await page.click('[data-action="fbSend"]');
  await expect.poll(() => sent.filter((b) => b.event === 'lumi_feedback').length).toBe(2);
  fb = sent.filter((b) => b.event === 'lumi_feedback');
  expect(fb[1].properties.comment).toBe('MY-NOTE-ABC');
  expect(typeof fb[1].properties.story).toBe('string');
});

test('Settings can turn it off again and removes the anonymous id', async ({ page }) => {
  const { sent } = await open(page, { consent: 'yes' });
  await page.evaluate(() => go('settings'));
  await expect(page.locator('.an-note')).toContainText(/On|已开启/);
  await page.click('.an-note [data-action="anToggle"]');
  expect(await page.evaluate(() => localStorage.getItem('lumi-usage-v1'))).toBe('no');
  expect(await page.evaluate(() => localStorage.getItem('lumi-anon-v1'))).toBeNull();
  const n = sent.length;
  await page.evaluate(() => go('story'));
  expect(sent.length).toBe(n);
});

test('switching to another tab is not a leave; closing the page is', async ({ page }) => {
  const { sent } = await open(page, { consent: 'yes' });
  await expect.poll(() => events(sent).includes('lumi_step_view')).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  expect(events(sent)).not.toContain('lumi_leave');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect.poll(() => events(sent).filter((e) => e === 'lumi_leave').length).toBe(1);
});

// Layout: the banner must never move or cover the first screen (visualqa #31464, #31503).
// Desktop: it lives in the sidebar. Phone: it is the last thing in the page. So the heading,
// the choices and the upload guide sit exactly where they do without a banner.
const firstScreen = async (page) => { await page.waitForTimeout(700); return page.evaluate(() => {
  const r = (el) => el && Math.round(el.getBoundingClientRect().top);
  return { h1: r(document.querySelector('#content h1')), firstBtn: r(document.querySelector('#content .page button')), page: r(document.querySelector('#content .page')) };
}); };

for (const [width, height] of [[1905, 964], [1512, 900], [1512, 850], [1440, 900], [390, 844]]) {
  test(`the banner does not move or cover the first screen at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { key: '' });
    const without = await firstScreen(page);
    await open(page);
    await expect(page.locator('#anBar')).toBeVisible();
    expect(await firstScreen(page)).toEqual(without);
    const m = await page.evaluate(() => {
      const bar = document.querySelector('#anBar .an-bar').getBoundingClientRect();
      const foot = document.querySelector('#footer').getBoundingClientRect();
      const host = document.querySelector('#anBar').parentElement.id;
      return { host, barBottom: bar.bottom, barTop: bar.top, footTop: foot.top, vw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
    });
    expect(m.host).toBe(width > 720 ? 'sidebar' : 'content');
    expect(m.vw).toBeLessThanOrEqual(m.cw);
    if (width > 720) {
      const nav = await page.evaluate(() => ({ barTop: document.querySelector('#anBar').getBoundingClientRect().top, navBottom: [...document.querySelectorAll('#sidebar .nav:not(.bottomnav)')].pop().getBoundingClientRect().bottom, helpTop: document.querySelector('#sidebar .bottomnav').getBoundingClientRect().top, barBottom: document.querySelector('#anBar').getBoundingClientRect().bottom }));
      expect(nav.barTop).toBeGreaterThanOrEqual(nav.navBottom);
      expect(nav.barBottom).toBeLessThanOrEqual(nav.helpTop);
    }
  });
}

test('answering the banner does not move the heading', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 850 });
  await open(page);
  const before = await firstScreen(page);
  await page.click('#anBar [data-action="anNo"]');
  await expect(page.locator('#anBar')).toHaveCount(0);
  expect(await firstScreen(page)).toEqual(before);
});

test('the banner follows the viewport between phone and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 850 });
  await open(page);
  await expect(page.locator('#sidebar #anBar')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#content #anBar')).toHaveCount(1);
  await expect(page.locator('#anBar')).toHaveCount(1);
});

test('phone banner buttons are at least 44px tall and 44px wide, and fit the screen (PM #31532)', async ({ page }) => {
  for (const w of [390, 360]) {
    await page.setViewportSize({ width: w, height: 844 });
    await open(page);
    const r = await page.evaluate(() => [...document.querySelectorAll('#anBar .an-actions button')].map((b) => { const q = b.getBoundingClientRect(); return { h: q.height, w: q.width, right: q.right }; }));
    expect(r.length).toBe(2);
    for (const b of r) { expect(b.h).toBeGreaterThanOrEqual(44); expect(b.w).toBeGreaterThanOrEqual(44); expect(b.right).toBeLessThanOrEqual(w); }
    const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(o).toBeLessThanOrEqual(0);
  }
});

for (const [w, h, lang] of [[1093, 520, 'zh'], [1280, 560, 'en'], [1280, 600, 'en'], [1280, 639, 'en'], [1280, 700, 'en'], [1093, 640, 'en']]) {
  test(`short desktop window ${w}x${h} ${lang}: banner is fully visible and reachable (QA #31535)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page);
    await page.evaluate((l) => { state.lang = l; shell(); render(); }, lang);
    await expect(page.locator('#anBar')).toHaveCount(1);
    expect(await page.evaluate(() => state.lang)).toBe(lang);
    const m = await page.evaluate(() => {
      const host = document.querySelector('#anBar').parentElement.id;
      const bar = document.querySelector('#anBar .an-bar');
      const cut = bar.scrollHeight > bar.clientHeight + 1 || document.querySelector('#anBar').scrollHeight > document.querySelector('#anBar').clientHeight + 1;
      const side = document.querySelector('#sidebar');
      return { host, cut, sideOver: side.scrollHeight - side.clientHeight, lang: document.documentElement.lang };
    });
    expect(m.cut).toBe(false);
    expect(m.sideOver).toBeLessThanOrEqual(0);
    if (h < 640) expect(m.host).toBe('content'); else expect(m.host).toBe('sidebar');
    if (m.host === 'sidebar') {
      const b = await page.evaluate(() => { const x = document.querySelector('#anBar').getBoundingClientRect(); return { top: x.top, bottom: x.bottom, help: document.querySelector('#sidebar .bottomnav').getBoundingClientRect().top, vh: innerHeight }; });
      expect(b.bottom).toBeLessThanOrEqual(b.help);
      expect(b.bottom).toBeLessThanOrEqual(b.vh);
    } else {
      await page.locator('#anBar [data-action="anYes"]').scrollIntoViewIfNeeded();
      await expect(page.locator('#anBar [data-action="anYes"]')).toBeVisible();
      await page.locator('#anBar [data-action="anNo"]').click();
      await expect(page.locator('#anBar')).toHaveCount(0);
    }
  });
}

