// @ts-check
// Row 6, option B: usage data and voluntary feedback. Off without a key; with a key nobody is recorded
// before they say yes; events carry only listed fields; the story leaves only when the person ticks the box.
// PostHog is mocked with a page route; every other request is blocked by openApp.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const POSTHOG = 'https://eu.i.posthog.com/**';
const SECRET_NOTES = 'SECRET-NOTES-9f3a project notes the person typed';

/** Open the page with (or without) an analytics key and collect what is sent to PostHog. */
async function open(page, { key = 'phc_TESTKEY', storage = {} } = {}) {
  const sent = [];
  await page.route(POSTHOG, (route) => {
    const body = route.request().postData() || '{}';
    sent.push(JSON.parse(body));
    return route.fulfill({ status: 200, body: '{}' });
  });
  if (key) await page.addInitScript((k) => { window.LUMI_ANALYTICS_KEY = k; }, key);
  const errors = await openApp(page, { storage });
  return { sent, errors };
}
const notice = (page) => page.locator('aside.usage-note');
const consent = (page) => page.evaluate(() => localStorage.getItem('lumi-usage-consent-v1'));
/** Let a few events through: the beacon is async. */
const settle = (page) => page.waitForTimeout(150);
/** A Claude-reviewed score, so the score card shows the feedback row. */
async function reviewedScore(page) {
  await page.evaluate((notes) => {
    state.brief = notes;
    state.lessonAll = true;
    state.claudeScore = { key: storyKey(), dims: Object.fromEntries(SCORE_DIMS.map((d) => [d[0], 2])) };
    go('story');
  }, SECRET_NOTES);
  await page.locator('[data-action="scoreToggle"]').click();
}

test('no analytics key: nothing is shown, stored or sent', async ({ page }) => {
  const { sent, errors } = await open(page, { key: '' });
  await expect(notice(page)).toHaveCount(0);
  await page.evaluate(() => go('settings'));
  await expect(page.locator('.usage-note')).toHaveCount(0);
  await reviewedScore(page).catch(() => {});
  await expect(page.locator('.sc-fb')).toHaveCount(0);
  await settle(page);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('lumi-usage')))).toEqual([]);
  expect(errors).toEqual([]);
});

test('with a key, nothing is sent until the person says yes (EU and Swiss visitors included)', async ({ page }) => {
  const { sent } = await open(page);
  await expect(notice(page)).toBeVisible();
  await page.evaluate(() => { go('story'); go('build'); });
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await settle(page);
  expect(sent).toEqual([]);
  expect(await consent(page)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('lumi-usage-id-v1'))).toBeNull();
});

test('"No thanks" records nothing, keeps no id and stops asking', async ({ page }) => {
  const { sent } = await open(page);
  await notice(page).locator('[data-action="usageConsent:no"]').click();
  await expect(notice(page)).toHaveCount(0);
  await page.evaluate(() => go('story'));
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await settle(page);
  expect(sent).toEqual([]);
  expect(await consent(page)).toBe('no');
  expect(await page.evaluate(() => localStorage.getItem('lumi-usage-id-v1'))).toBeNull();
});

test('after "Allow": each step is counted once, only listed fields leave, no notes or keys', async ({ page }) => {
  const { sent } = await open(page);
  await page.evaluate((n) => { state.brief = n; state.keys.claude = 'FAKE-CLAUDE-KEY-FOR-TEST-ONLY'; }, SECRET_NOTES);
  await notice(page).locator('[data-action="usageConsent:yes"]').click();
  await expect(notice(page)).toHaveCount(0);
  await page.evaluate(() => { go('story'); go('story'); go('build'); });
  await settle(page);
  const views = sent.filter((e) => e.event === 'lumi_step_view');
  expect(views.map((e) => e.properties.step)).toEqual(['dump', 'story', 'build']);
  for (const e of sent) {
    expect(e.api_key).toBe('phc_TESTKEY');
    expect(e.properties.$process_person_profile).toBe(false);
    expect(e.properties.$geoip_disable).toBe(true);
    const allowed = { lumi_step_view: ['step', 'lang', 'narrow'], lumi_step_exit: ['step', 'furthest', 'finished'], lumi_ai_error: ['step', 'provider', 'kind'], lumi_score_shown: ['band'], lumi_feedback: ['vote', 'band'], lumi_feedback_note: ['vote', 'band', 'comment', 'story'] }[e.event];
    expect(allowed, `${e.event} is a known event`).toBeTruthy();
    for (const k of Object.keys(e.properties).filter((k) => !k.startsWith('$'))) expect(allowed, `${e.event} sends ${k}`).toContain(k);
  }
  expect(views[0].properties).toMatchObject({ step: 'dump', lang: 'zh', narrow: false });
  const wire = JSON.stringify(sent);
  expect(wire).not.toContain('SECRET-NOTES');
  expect(wire).not.toContain('FAKE-CLAUDE-KEY');
  expect(wire).not.toContain('file://');
  expect(new Set(sent.map((e) => e.distinct_id)).size).toBe(1);
});

test('leaving is recorded on pagehide only, with the furthest step; switching tabs is not leaving', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await page.evaluate(() => { go('story'); go('build'); go('story'); });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await settle(page);
  expect(sent.filter((e) => e.event === 'lumi_step_exit')).toEqual([]);
  await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pagehide')); });
  await settle(page);
  const exits = sent.filter((e) => e.event === 'lumi_step_exit');
  expect(exits).toHaveLength(1);
  expect(exits[0].properties).toMatchObject({ step: 'story', furthest: 'build', finished: false });
  await page.evaluate(() => { go('publish'); window.dispatchEvent(new Event('pagehide')); });
  await settle(page);
  expect(sent.filter((e) => e.event === 'lumi_step_exit').pop().properties).toMatchObject({ step: 'publish', furthest: 'publish', finished: true });
});

test('an AI error records the provider and kind, nothing from the call', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await page.evaluate(() => { try { throw aiFail('claude', 'credit'); } catch {} });
  await settle(page);
  const e = sent.find((x) => x.event === 'lumi_ai_error');
  expect(e.properties).toMatchObject({ step: 'dump', provider: 'claude', kind: 'credit' });
});

test('score band is sent once per score; a vote sends no story; the story needs the tick', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await reviewedScore(page);
  await page.evaluate(() => render());
  await settle(page);
  expect(sent.filter((e) => e.event === 'lumi_score_shown').map((e) => e.properties.band)).toEqual(['high']);
  await expect(page.locator('.sc-fb')).toBeVisible();
  await page.locator('[data-action="fbVote:down"]').click();
  await expect(page.locator('#fbText')).toBeVisible();
  await settle(page);
  expect(sent.filter((e) => e.event === 'lumi_feedback').map((e) => e.properties)).toEqual([expect.objectContaining({ vote: 'down', band: 'high' })]);
  expect(JSON.stringify(sent)).not.toContain('SECRET-NOTES');
  // Send a comment without the tick: the comment goes, the story does not.
  await page.fill('#fbText', 'Too generous for the vague parts');
  await page.locator('[data-action="fbSend"]').click();
  await settle(page);
  let note = sent.find((e) => e.event === 'lumi_feedback_note');
  expect(note.properties).toMatchObject({ vote: 'down', band: 'high', comment: 'Too generous for the vague parts' });
  expect(note.properties.story).toBeUndefined();
  expect(JSON.stringify(sent)).not.toContain('SECRET-NOTES');
  await expect(page.locator('.sc-fb-thanks')).toBeVisible();
});

test('ticking the box sends the six answers, and only then', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await page.evaluate(() => { state.found[FOUNDATION[0].id] = { text: 'MY-OWN-ANSWER-77' }; });
  await reviewedScore(page);
  await page.locator('[data-action="fbVote:up"]').click();
  await page.locator('#fbStory').check();
  await page.locator('[data-action="fbSend"]').click();
  await settle(page);
  const note = sent.find((e) => e.event === 'lumi_feedback_note');
  expect(note.properties.story).toContain('MY-OWN-ANSWER-77');
  expect(note.properties.story).not.toContain('SECRET-NOTES');
});

test('Settings shows the state and can stop recording, which removes the id', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes', 'lumi-usage-id-v1': 'abc' } });
  await page.evaluate(() => go('settings'));
  const sec = page.locator('section.usage-note');
  await expect(sec).toContainText('已开启');
  await sec.locator('[data-action="usageConsent:no"]').click();
  await expect(sec).toContainText('已关闭');
  expect(await consent(page)).toBe('no');
  expect(await page.evaluate(() => localStorage.getItem('lumi-usage-id-v1'))).toBeNull();
  const before = sent.length;
  await page.evaluate(() => { go('story'); window.dispatchEvent(new Event('pagehide')); go('settings'); });
  await settle(page);
  expect(sent.length).toBe(before);
  await sec.locator('[data-action="usageConsent:yes"]').click();
  await expect(sec).toContainText('已开启');
});

test('the notice does not move the first screen and does not overflow, desktop and phone', async ({ browser }) => {
  for (const [w, h] of [[1512, 850], [1280, 560], [390, 844], [320, 568]]) {
    const tops = [];
    for (const key of ['', 'phc_TESTKEY']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      await open(page, { key });
      await page.waitForTimeout(700);
      tops.push(await page.evaluate(() => {
        const r = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : null; };
        return { h1: r('#content h1'), footer: r('#footer .composer'), over: document.documentElement.scrollWidth - innerWidth };
      }));
      if (key) {
        const n = page.locator('aside.usage-note');
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        const box = await n.boundingBox();
        const f = await page.locator('#footer').boundingBox();
        if (f) expect(box.y + box.height, `${w}x${h} notice sits above the composer`).toBeLessThanOrEqual(f.y + 1);
        else expect(box.y + box.height, `${w}x${h} notice stays in the viewport`).toBeLessThanOrEqual(h + 1);
        for (const b of await n.locator('button').all()) {
          const bb = await b.boundingBox();
          if (w <= 720) expect(bb.height, `${w} tap target`).toBeGreaterThanOrEqual(44);
        }
      }
      await ctx.close();
    }
    expect(tops[1], `${w}x${h} first screen same with and without the notice`).toEqual(tops[0]);
    expect(tops[1].over, `${w} sideways scroll`).toBeLessThanOrEqual(0);
  }
});

test('the CSP adds PostHog EU to connect-src and nothing else', () => {
  const csp = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;
  const connect = csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('connect-src')).split(/\s+/).slice(1);
  expect(connect).toEqual(["'self'", 'data:', 'blob:', 'https://api.anthropic.com', 'https://api.openai.com', 'https://generativelanguage.googleapis.com', 'https://eu.i.posthog.com']);
});

test('the short notice names what is recorded, the vote and PostHog EU; the long list sits behind Details (zh and en)', async ({ page }) => {
  await open(page);
  const n = notice(page);
  await expect(n).toContainText('帮 Lumi 变好？');
  await expect(n).toContainText('准／不准');
  await expect(n).toContainText('不会自动记你写的内容、密钥和姓名');
  await expect(n).toContainText('PostHog（欧盟）');
  await expect(n).not.toContainText('点「发送」');
  expect((await n.innerText()).replace(/\s/g, '').length).toBeLessThanOrEqual(75);
  await page.evaluate(() => { state.lang = 'en'; render(); });
  await expect(n).toContainText('Received by PostHog (EU)');
  await expect(n).toContainText('Fair/Off vote');
  expect((await n.innerText()).split(/\s+/).length).toBeLessThanOrEqual(45);
  const bw = await n.locator('.secondary').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().width)));
  expect(bw[0]).toBe(bw[1]);
  await page.evaluate(() => { go('settings'); });
  const sec = page.locator('section.usage-note');
  await expect(sec).toContainText('Usage data:');
  await expect(sec).toContainText(/Usage data: (On|Off)\./);
  await expect(sec).not.toContainText('Only if you press Send');
  await sec.locator('[data-page="privacy"]').click();
  await expect(page.locator('#content h1')).toContainText('How Lumi uses usage data');
  await expect(page.locator('.privacy-page')).toContainText('press “Send”');
  await expect(page.locator('.privacy-page')).toContainText('Also attach the answers I filled in');
});

test('the feedback box says on the spot what Send and the tick send (zh and en)', async ({ page }) => {
  await open(page, { storage: { 'lumi-usage-consent-v1': 'yes', 'lumi-usage-id-v1': 'abc' } });
  await reviewedScore(page);
  await page.evaluate(() => render());
  await settle(page);
  await page.locator('[data-action="fbVote:down"]').click();
  const fb = page.locator('.sc-fb');
  await expect(fb).toContainText('点「发送」才会发出这句话，最多 280 字');
  await expect(fb).toContainText('同时附上我填的回答（最多 4000 字；PostHog 欧盟接收）');
  await expect(fb).toContainText('不勾就不发。请别写别人的姓名或联系方式');
  await page.evaluate(() => { state.lang = 'en'; render(); });
  await expect(fb).toContainText('Sent only when you press Send. Up to 280 characters.');
  await expect(fb).toContainText('Also attach the answers I filled in (up to 4000 characters; received by PostHog, EU)');
  await expect(fb).toContainText('Not sent unless ticked.');
});

test('Allow and No thanks look the same, Details opens the privacy page, the card is paper not filled', async ({ page }) => {
  await open(page);
  const allow = notice(page).locator('[data-action="usageConsent:yes"]');
  const no = notice(page).locator('[data-action="usageConsent:no"]');
  expect(await allow.evaluate((e) => e.className)).toBe(await no.evaluate((e) => e.className));
  const [a, b] = await Promise.all([allow.boundingBox(), no.boundingBox()]);
  expect(Math.abs(a.height - b.height)).toBeLessThan(1);
  expect(await notice(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
  await notice(page).locator('[data-action="usageDetails"]').click();
  await expect(page.locator('.privacy-page')).toBeVisible();
  await expect(page.locator('#content h1')).toContainText('Lumi 使用数据说明');
  await expect(page.locator('.privacy-page')).toContainText('PostHog');
  await expect(page.locator('.usage-tbd').first()).toContainText('待确认');
});

for (const lang of ['zh', 'en']) test(`every button the privacy page quotes has that exact label (${lang})`, async ({ page }) => {
  await open(page);
  await page.evaluate((lang) => { state.lang = lang; render(); }, lang);
  const labels = [], read = async (sel) => labels.push(...(await page.locator(sel).allInnerTexts()).map((x) => x.trim()));
  await read('aside.usage-note button.secondary');
  await page.locator('[data-action="usageConsent:yes"]').click();
  await reviewedScore(page);
  await read('.sc-vote');
  await page.locator('[data-action="fbVote:up"]').click();
  await read('.sc-fb-check'); await read('[data-action="fbSend"]');
  await page.evaluate(() => go('settings'));
  await read('.usage-note button.secondary'); await read('#content h1');
  await page.evaluate(() => go('privacy'));
  const text = await page.locator('.privacy-page').innerText();
  const quoted = [...text.matchAll(/[「“]([^」”]+)[」”]/g)].flatMap((m) => m[1].split('／'));
  expect(quoted.length).toBeGreaterThan(6);
  // The tick's label goes on with its limit in brackets; the page quotes the part before it.
  expect(quoted.filter((q) => !labels.some((l) => l === q || l.startsWith(q + '（') || l.startsWith(q + ' (')))).toEqual([]);
  const votes = lang === 'zh' ? ['准', '不准'] : ['Fair', 'Off'];
  for (const v of votes) expect(quoted).toContain(v);
});

test('the privacy page follows the language switch and keeps 待确认 placeholders (zh and en)', async ({ page }) => {
  await open(page);
  await page.evaluate(() => go('privacy'));
  const article = page.locator('.privacy-page');
  await expect(page.locator('#content h1')).toHaveText('Lumi 使用数据说明');
  await expect(article).toContainText('只有你点了「允许」才会记录');
  await expect(article).toContainText('收集者：');
  await expect(article).toContainText('保存时间：');
  await expect(article).toContainText('联系邮箱：');
  await expect(article.locator('.usage-tbd')).toHaveCount(4);
  await expect(article).not.toContainText('已签 DPA');
  await expect(article).not.toContainText('符合 GDPR');
  await page.evaluate(() => { state.lang = 'en'; render(); });
  await expect(page.locator('#content h1')).toHaveText('How Lumi uses usage data');
  await expect(article).toContainText('Nothing is recorded unless you choose “Allow”');
  await expect(article).toContainText('Collected by:');
  await expect(article).toContainText('Kept for:');
  await expect(article).toContainText('contact email:');
  await expect(article.locator('.usage-tbd')).toHaveCount(4);
  await expect(article.locator('.usage-tbd').first()).toHaveText('to be confirmed');
});

test('the story is only the answers the person filled in, never text lifted from the notes', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await page.evaluate(() => { state.found[FOUNDATION[0].id] = { text: 'MY-OWN-ANSWER-77' }; });
  await reviewedScore(page);
  // make sure the notes would otherwise fill other questions from the brief
  const fromNotes = await page.evaluate(() => { state.brief = 'NOTES-SENTENCE the risk and cost were high. NOTES-SENTENCE it was hard and people pushed back. NOTES-SENTENCE the real problem turned out to be root cause.'; state.claudeScore.key = storyKey(); render(); return FOUNDATION.some((f) => foundationValue(f).src === 'brief'); });
  expect(fromNotes).toBe(true);
  await page.locator('[data-action="fbVote:up"]').click();
  await page.locator('#fbStory').check();
  await page.locator('[data-action="fbSend"]').click();
  await settle(page);
  const note = sent.find((e) => e.event === 'lumi_feedback_note');
  expect(note.properties.story).toBe('MY-OWN-ANSWER-77');
  expect(JSON.stringify(sent)).not.toContain('NOTES-SENTENCE');
});

test('the note is capped at 280 characters', async ({ page }) => {
  const { sent } = await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await reviewedScore(page);
  await page.locator('[data-action="fbVote:down"]').click();
  expect(await page.locator('#fbText').getAttribute('maxlength')).toBe('280');
  await page.evaluate(() => { document.querySelector('#fbText').value = 'x'.repeat(400); });
  await page.locator('[data-action="fbSend"]').click();
  await settle(page);
  expect(sent.find((e) => e.event === 'lumi_feedback_note').properties.comment.length).toBe(280);
});

test('a chosen vote uses the action colour and border, not bold', async ({ page }) => {
  await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await reviewedScore(page);
  await page.locator('[data-action="fbVote:up"]').click();
  const up = page.locator('[data-action="fbVote:up"]'), down = page.locator('[data-action="fbVote:down"]');
  const css = (l) => l.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, bd: c.borderTopColor, fw: c.fontWeight }; });
  const [u, d] = [await css(up), await css(down)];
  expect(u.fw).toBe(d.fw);
  expect(u.bg).not.toBe(d.bg);
  expect(u.bd).not.toBe(d.bd);
});

for (const w of [390, 800, 1440]) {
  test(`the feedback row sits outside the score card, right under it, with no buttons inside the card (${w}px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
    await reviewedScore(page);
    await page.locator('[data-action="fbVote:up"]').click();
    const r = await page.evaluate(() => {
      const card = document.querySelector('.score-card'), fb = document.querySelector('.sc-fb');
      const c = card.getBoundingClientRect(), f = fb.getBoundingClientRect();
      return { inside: card.contains(fb), gap: Math.round(f.top - c.bottom), left: Math.round(f.left - c.left), width: Math.round(f.width - c.width),
        cardButtons: [...card.querySelectorAll('button')].map((b) => b.className).filter((n) => !/sc-head|text-link|sc-connect/.test(n)) };
    });
    expect(r.inside).toBe(false);
    expect(r.gap).toBeGreaterThanOrEqual(0);
    expect(r.gap).toBeLessThanOrEqual(12);
    expect(r.left).toBe(0);
    expect(r.width).toBe(0);
    expect(r.cardButtons).toEqual([]);
  });
}

test('clicking inside the feedback row does not close the score card', async ({ page }) => {
  await open(page, { storage: { 'lumi-usage-consent-v1': 'yes' } });
  await reviewedScore(page);
  await page.locator('[data-action="fbVote:down"]').click();
  await page.locator('#fbText').click();
  await expect(page.locator('.score-card.open')).toHaveCount(1);
  await expect(page.locator('.sc-fb')).toBeVisible();
});
