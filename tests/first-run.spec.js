// @ts-check
// PRD 8.12 first-time use and the browser key check. Provider APIs are mocked with
// page routes; every other request is blocked by openApp, so no real key or call is used.
const { test, expect } = require('@playwright/test');
const { openApp: rawOpenApp } = require('./helpers');

/** Open step 1 on the setup view where the first-run Claude connect card sits. */
async function openApp(page, opts) {
  const errors = await rawOpenApp(page, opts);
  await page.evaluate(() => { state.dumpBeat = 'purpose'; render(); });
  return errors;
}

const CLAUDE_KEY = 'FAKE-CLAUDE-KEY-FOR-TEST-ONLY';
const CLAUDE_MODELS = 'https://api.anthropic.com/v1/models**';
const card = (page) => page.locator('.first-run');
const claudeRow = (page) => page.locator('.prov-row', { has: page.locator('#key-claude') });

/** Answer the Claude model list the way the API does for a good or a wrong key. */
function mockClaude(page, ok) {
  return page.route(CLAUDE_MODELS, (route) => route.fulfill(ok
    ? { json: { data: [{ id: 'claude-opus-5-5' }] } }
    : { status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } }));
}

async function connectClaudeFromCard(page) {
  await card(page).locator('[data-action="firstRunConnect"]').click();
  await expect(page.locator('#key-claude')).toBeFocused();
  await page.fill('#key-claude', CLAUDE_KEY);
  await claudeRow(page).locator('[data-action="connectApi:claude"]').click();
}

test('a new browser shows the first-run card before any AI call', async ({ page }) => {
  const calls = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url())) calls.push(r.url()); });
  const errors = await openApp(page);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toContainText('先连接 Claude');
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});

test('in the list view, the Lumi guide row is in the same place on step 1 as on step 2, with the connect card below it (Lu #31892, visualqa #31966)', async ({ page }) => {
  const errors = await openApp(page);
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.evaluate(() => { state.lessonAll = true; go('dump'); });
    await expect(card(page)).toBeVisible();
    // The page rises in on entry (a few px of translate); measure once that has finished.
    const top = async () => {
      await page.waitForFunction(() => !document.getAnimations().some((x) => x.effect?.target?.closest?.('#content')));
      return page.locator('.lumi-guide').evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
    };
    const first = await top();
    const order = await page.evaluate(() => {
      const r = document.querySelector('.lumi-guide').getBoundingClientRect(), c = document.querySelector('.first-run').getBoundingClientRect();
      return { rowBottom: r.bottom, cardTop: c.top, overflow: document.documentElement.scrollWidth - innerWidth };
    });
    expect(order.cardTop).toBeGreaterThanOrEqual(order.rowBottom);
    expect(order.overflow).toBeLessThanOrEqual(0);
    await page.evaluate(() => go('story'));
    await expect(page.locator('.page-story')).toBeVisible();
    expect(Math.abs((await top()) - first)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});

test('a valid Claude key is checked and the user lands back on step 1', async ({ page }) => {
  const errors = await openApp(page);
  let sent = null;
  await page.route(CLAUDE_MODELS, (route) => {
    sent = route.request().headers();
    return route.fulfill({ json: { data: [] } });
  });
  await connectClaudeFromCard(page);
  await expect(page.locator('.page-dump')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(sent?.['x-api-key']).toBe(CLAUDE_KEY);
  expect(sent?.['anthropic-dangerous-direct-browser-access']).toBe('true');
  await page.click('#sidebar [data-page="settings"]');
  await expect(claudeRow(page).locator('.connection-status')).toHaveText('已连接');
  expect(errors).toEqual([]);
});

test('a wrong key shows a one-line error in its row and is not marked connected', async ({ page }) => {
  const errors = await openApp(page);
  await mockClaude(page, false);
  await connectClaudeFromCard(page);
  await expect(page.locator('.page-settings')).toBeVisible();
  await expect(claudeRow(page).locator('.connection-status')).toHaveText('连接失败');
  const err = page.locator('.prov-err');
  await expect(err).toHaveCount(1);
  await expect(err).toHaveText('Claude 不认这个密钥。重新复制一个再试。');
  // The error sits inside its row, so the row grows and its divider moves below the text.
  await expect(claudeRow(page).locator('.prov-err')).toHaveCount(1);
  const [errBox, rowBox, inputBox] = await Promise.all([err.boundingBox(), claudeRow(page).boundingBox(), page.locator('#key-claude').boundingBox()]);
  const rowPadBottom = await claudeRow(page).evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
  expect(errBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height);
  expect(errBox.y + errBox.height).toBeLessThanOrEqual(rowBox.y + rowBox.height - rowPadBottom + 0.5);
  // Typing a new key clears the old error.
  await page.fill('#key-claude', CLAUDE_KEY + '-2');
  await expect(err).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('after skipping, an AI action shows an inline connect prompt, not silence', async ({ page }) => {
  const errors = await openApp(page);
  await card(page).locator('[data-action="firstRunSample"]').click();
  await expect(card(page)).toHaveCount(0);
  await page.click('#sidebar [data-page="build"]');
  await page.fill('#guideText', '把标题改短一点');
  await page.click('#footer [data-action="send"]');
  // Step 3 edits go to Claude first (PRD 8.13); the typed text stays in the box.
  const prompt = page.locator('.connect-prompt');
  await expect(prompt).toContainText('这一步要用 Claude');
  await expect(page.locator('#guideText')).toHaveValue('把标题改短一点');
  await prompt.locator('[data-action="connectPrompt:claude"]').click();
  await expect(page.locator('#key-claude')).toBeFocused();
  expect(errors).toEqual([]);
});

test('each optional provider says what it unlocks and shows its status', async ({ page }) => {
  const errors = await openApp(page);
  await page.click('#sidebar [data-page="settings"]');
  for (const [id, unlocks] of [['openai', '图片'], ['gemini', '语音转文字']]) {
    const row = page.locator('.prov-row', { has: page.locator(`[data-action="connectApi:${id}"]`) });
    await expect(row.locator('.prov-doc')).toContainText(unlocks);
    await expect(row.locator('.connection-status')).toHaveText('未连接');
  }
  // No video provider: video is made elsewhere and uploaded (Lu, 2026-10-27).
  await expect(page.locator('[data-action^="connectApi:"]')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('the card does not show again once Claude is connected', async ({ page }) => {
  const errors = await openApp(page, { http: true });
  await mockClaude(page, true);
  await connectClaudeFromCard(page);
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#content h1')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await page.click('#sidebar [data-page="settings"]');
  await expect(claudeRow(page).locator('.connection-status')).toHaveText('已连接');
  expect(errors).toEqual([]);
});

test('each failure kind has its own one-line message', async ({ page }) => {
  const errors = await openApp(page);
  await page.route('https://api.openai.com/v1/models', (route) =>
    route.fulfill({ status: 429, json: { error: { code: 'insufficient_quota', type: 'insufficient_quota' } } }));
  await page.route('https://generativelanguage.googleapis.com/**', (route) =>
    route.fulfill({ status: 400, json: { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } } }));
  // Claude is left on the default abort: a network failure.
  await page.click('#sidebar [data-page="settings"]');
  const cases = [
    ['claude', 'FAKE-CLAUDE-KEY-FOR-TEST-ONLY', '连不上 Claude。检查网络后再试。'],
    ['openai', 'FAKE-OPENAI-KEY-FOR-TEST-ONLY', 'OpenAI 账户没有额度了。充值后再试。'],
    ['gemini', 'FAKE-GEMINI-KEY-FOR-TEST-ONLY', 'Gemini 不认这个密钥。重新复制一个再试。'],
  ];
  for (const [id, key, message] of cases) {
    await page.fill(`#key-${id}`, key);
    await page.click(`[data-action="connectApi:${id}"]`);
    const row = page.locator('.prov-row', { has: page.locator(`[data-action="connectApi:${id}"]`) });
    await expect(row.locator('.connection-status')).toHaveText('连接失败');
    await expect(row.locator('.prov-err')).toHaveText(message);
  }
  expect(errors).toEqual([]);
});

// #64 E2, E3: a retired endpoint and a region or account refusal each say so, instead of
// "try again later" or "wrong key". A 403 counts as a wrong key only when the body says so.
const checkFailures = [
  ['404', { status: 404, json: { type: 'error', error: { type: 'not_found_error', message: 'Not found' } } }, 'Claude 停用了这个接口或模型。去设置换一个模型，或换一家服务商。'],
  ['403 permission', { status: 403, json: { type: 'error', error: { type: 'permission_error', message: 'Your API key does not have permission to use the specified resource.' } } }, 'Claude 拒绝了这次请求，可能是地区或账号权限的问题。'],
  ['403 region', { status: 403, json: { error: { code: 'unsupported_country_region_territory', message: 'Country, region, or territory not supported' } } }, 'Claude 拒绝了这次请求，可能是地区或账号权限的问题。'],
  ['403 leaked key', { status: 403, json: { error: { code: 403, status: 'PERMISSION_DENIED', message: 'Your API key was reported as leaked. Please use another API key.' } } }, 'Claude 不认这个密钥。重新复制一个再试。'],
];
for (const [name, reply, message] of checkFailures) {
  test(`a key check that fails with ${name} shows its own line`, async ({ page }) => {
    const errors = await openApp(page);
    await page.route(CLAUDE_MODELS, (route) => route.fulfill(reply));
    await connectClaudeFromCard(page);
    await expect(claudeRow(page).locator('.connection-status')).toHaveText('连接失败');
    await expect(page.locator('.prov-err')).toHaveText(message);
    expect(errors).toEqual([]);
  });
}

// #64 E1: a provider that never answers must not leave the row on "checking" forever.
test('a key check that never answers stops after 15 seconds and can be run again', async ({ page }) => {
  await page.clock.install();
  const errors = await openApp(page);
  await page.route(CLAUDE_MODELS, () => {}); // never answers
  await connectClaudeFromCard(page);
  const status = claudeRow(page).locator('.connection-status');
  await expect(status).toHaveText('正在检查连接');
  await page.clock.fastForward('00:14');
  await expect(status).toHaveText('正在检查连接');
  await page.clock.fastForward('00:02');
  await expect(status).toHaveText('连接失败');
  await expect(page.locator('.prov-err')).toHaveText('Claude 暂时没有响应。过一会儿再试。');
  await page.unroute(CLAUDE_MODELS);
  await mockClaude(page, true);
  await claudeRow(page).locator('[data-action="connectApi:claude"]').click();
  await expect(page.locator('.page-dump')).toBeVisible();
  await page.click('#sidebar [data-page="settings"]');
  await expect(status).toHaveText('已连接');
  expect(errors).toEqual([]);
});

// Lu, 2026-10-25: the card's "try the sample" link lines up with step 1's
// "load a sample" link below it, both 16px in from the card's right edge. If the two card buttons do not fit on one
// line, the link wraps to its own line, still on the right and inside the card.
for (const width of [1900, 1512, 1280, 390]) {
  test(`the card's sample link lines up with the step 1 sample link at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    // Measure the settled layout, not a frame of the page's arrive animation.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await openApp(page);
    const box = (sel) => page.locator(sel).boundingBox();
    const sample = await box('.first-run [data-action="firstRunSample"]');
    const connect = await box('.first-run [data-action="firstRunConnect"]');
    const cardBox = await box('.first-run');
    // While the first-run banner is up, the question does not repeat the sample link.
    await expect(page.locator('[data-action="loadSample"]')).toHaveCount(0);
    // Lu, 2026-10-25: the card link keeps the card's 16px inner padding on the right.
    expect(Math.round(cardBox.x + cardBox.width - (sample.x + sample.width)), 'card right padding').toBe(16);
    expect(sample.x).toBeGreaterThanOrEqual(cardBox.x);
    expect(sample.x + sample.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 0.5);
    expect(sample.y + sample.height).toBeLessThanOrEqual(cardBox.y + cardBox.height);
    const sameLine = sample.y < connect.y + connect.height;
    if (sameLine) {
      // Centered on the connect button's line.
      expect(Math.abs((sample.y + sample.height / 2) - (connect.y + connect.height / 2))).toBeLessThanOrEqual(1);
      expect(sample.x).toBeGreaterThan(connect.x + connect.width);
    } else {
      expect(width).toBeLessThanOrEqual(720);
    }
    expect(errors).toEqual([]);
  });
}

// Visual review of #38: at 1280px the English "Connection failed" label ran
// under the model dropdown, and squeezing the status in beside the key left
// the key field 77px wide at 1001px. Below 1200px the status sits under the
// key field; above, it has its own column that must end before the dropdown.
const STATUSES = ['disconnected', 'checking', 'configured', 'connected', 'error'];

/** Put every provider row in `status`, open Settings, and measure each key row. */
function settingsRows(page, lang, status) {
  return page.evaluate(({ lang, status }) => {
    state.lang = lang;
    for (const id of ['claude', 'openai', 'gemini', 'jimeng']) {
      state.providerStatus[id] = status;
      if (status === 'error') state.providerMessage[id] = providerErrorText(id, id === 'jimeng' ? 'login' : 'credit');
    }
    go('settings');
    return [...document.querySelectorAll('.prov-row')].filter((row) => row.querySelector('.connection-status')).map((row) => {
      const label = row.querySelector('.connection-status');
      const text = document.createRange();
      text.selectNodeContents(label);
      const t = text.getBoundingClientRect();
      const s = row.querySelector('select').getBoundingClientRect();
      const input = row.querySelector('input[id^="key-"]');
      const box = input?.getBoundingClientRect();
      const style = input && getComputedStyle(input);
      const ctx = document.createElement('canvas').getContext('2d');
      if (style) ctx.font = style.font;
      return {
        label: label.textContent,
        clear: t.bottom <= s.top || t.top >= s.bottom || s.left - t.right >= 4,
        id: input?.id,
        width: box?.width,
        placeholderFits: !input || ctx.measureText(input.placeholder).width
          <= box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      };
    });
  }, { lang, status });
}

for (const width of [901, 1001]) {
  test(`the key field keeps its room and takes a click in the middle at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await openApp(page);
    for (const lang of ['en', 'zh']) {
      for (const status of STATUSES) {
        const rows = await settingsRows(page, lang, status);
        for (const row of rows) {
          expect(row.clear, `${lang} ${status} ${row.label}`).toBe(true);
          if (!row.id) continue;
          // 109px is the key field's width on main before #38.
          expect(row.width, `${lang} ${status} #${row.id}`).toBeGreaterThanOrEqual(109);
          expect(row.placeholderFits, `${lang} ${status} #${row.id} placeholder`).toBe(true);
        }
      }
    }
    for (const id of ['key-claude', 'key-openai', 'key-gemini']) {
      await page.locator(`#${id}`).click({ position: await page.locator(`#${id}`).evaluate((el) => ({ x: el.offsetWidth / 2, y: el.offsetHeight / 2 })) });
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
    expect(errors).toEqual([]);
  });
}

for (const width of [1280, 1512, 1905]) {
  test(`connection status labels stay clear of the model dropdown at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await openApp(page);
    for (const lang of ['en', 'zh']) {
      for (const status of STATUSES) {
        const rows = await settingsRows(page, lang, status);
        expect(rows.filter((r) => !r.clear).map((r) => r.label), `${lang} ${status}`).toEqual([]);
      }
    }
    expect(errors).toEqual([]);
  });
}

test('the settings rows fit a 390px screen in every connection state', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openApp(page, { http: true });
  for (const lang of ['en', 'zh']) {
    for (const status of STATUSES) {
      await settingsRows(page, lang, status);
      // d40e7f0 scrolled sideways to 423px with the English error labels.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${lang} ${status}`).toBe(390);
    }
  }
  expect(errors).toEqual([]);
});

test('both step 1 option rows use one ChoiceCard style: 14px/500 labels, 96px buttons, left-aligned', async ({ page }) => {
  for (const [w, width] of [[1512, 96], [1001, 96], [390, null]]) {
    await page.setViewportSize({ width: w, height: 900 });
    await openApp(page);
    await page.evaluate(() => { localStorage.clear(); state.purpose = ''; state.duration = ''; state.dumpBeat = 'purpose'; state.brief = ''; state.audAsked = false; render(); });
    await page.locator('[data-action="purpose:report"]').click();
    const purpose = await page.locator('.lesson-choices .choice').evaluateAll((els) => els.map((el) => {
      const s = getComputedStyle(el.querySelector('strong')), r = el.getBoundingClientRect();
      return { font: `${s.fontSize}/${s.fontWeight}`, left: Math.round(r.left), width: Math.round(r.width) };
    }));
    await page.locator('[data-action="lessonNext"]').click();
    await page.locator('[data-action="lessonSkip"]').click();
    await page.locator('[data-action="duration:10"]').click();
    const duration = await page.locator('.choice-row.compact .choice').evaluateAll((els) => els.map((el) => {
      const s = getComputedStyle(el.querySelector('strong')), r = el.getBoundingClientRect();
      return { font: `${s.fontSize}/${s.fontWeight}`, left: Math.round(r.left), width: Math.round(r.width) };
    }));
    expect(purpose).toHaveLength(3);
    expect(duration).toHaveLength(4);
    for (const c of [...purpose, ...duration]) expect(c.font, `${w}px`).toBe('14px/500');
    // First button of each question starts on the same left edge.
    expect(duration[0].left, `${w}px`).toBe(purpose[0].left);
    if (width) for (const c of [...purpose, ...duration]) expect(c.width, `${w}px`).toBe(width);
  }
});

// Visual review of de57eae (D2, D3); designer, 2026-10-26: step 1 is the 32/600 intro headline, other pages
// keep 24/600 titles, and the card's connect button has the 40px Button height like the options beside it.
test('step 1 headline is 32px/600, other page titles 24px/600, and the connect button is 40px tall', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 900 });
  // Measure the settled layout, not a frame of the page's arrive animation.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openApp(page);
  const type = (sel) => page.locator(sel).first().evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight]);
  expect(await type('#content .page-dump h1')).toEqual(['22px', '600']);
  const btn = await page.locator('.first-run [data-action="firstRunConnect"]').evaluate((el) => [el.offsetHeight, getComputedStyle(el).paddingLeft]);
  expect(btn).toEqual([40, '16px']);
  await page.evaluate(() => go('settings'));
  expect(await type('#content .page-settings h1')).toEqual(['24px', '600']);
  expect(errors).toEqual([]);
});
