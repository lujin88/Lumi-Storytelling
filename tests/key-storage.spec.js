// @ts-check
// Chrome shares one localStorage across every file:// page, so keys saved there are
// readable by any local HTML file. Keys and the GitHub token persist only on http(s);
// opened as a file they stay in memory and any old copies are wiped.
// Lu chose this on 2026-10-23; see decisions.md.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const KEY = 'FAKE-CLAUDE-KEY-FOR-TEST-ONLY';
const TOKEN = 'FAKE-GITHUB-TOKEN-FOR-TEST-ONLY';
const stored = (page, name) => page.evaluate((k) => localStorage.getItem(k), name);

async function typeClaudeKey(page) {
  await page.click('#sidebar [data-page="settings"]');
  await page.fill('#key-claude', KEY);
}

for (const http of [true, false]) {
  test(`Settings discloses where text and images go (${http ? 'http' : 'file'})`, async ({ page }) => {
    await openApp(page, { http });
    await page.click('#sidebar [data-page="settings"]');
    const note = page.locator('.settings-note');
    await expect(note.locator('details p').first()).toBeHidden();
    await note.getByText('查看各发给谁').click();
    await expect(note.locator('details p').first()).toBeVisible();
    await expect(note).toContainText('检查和打分');
    await expect(note).toContainText('请求修改文字或图片');
    await expect(note).toContainText('发给浏览器厂商');
    await expect(note).toContainText('打开「页面和讲稿」时，Lumi 可能会自动把回答发给已连接的 Claude、OpenAI 或 Gemini');
    await expect(note).toContainText('图片只在本地读取');
    await expect(note).toContainText('OpenAI 会收到图片和改图指令');
    await expect(note).not.toContainText('停止录音就会把音频发给 Gemini');
    await expect(page.locator('.prov-doc').filter({ hasText: '起草文字' })).toHaveCount(2);
    await page.evaluate(() => { state.lang = 'en'; render(); });
    await note.getByText('See what goes where').click();
    await expect(note).toContainText('Claude for review and scoring');
    await expect(note).toContainText('text or image edit');
    await expect(note).toContainText('browser vendor');
    await expect(note).toContainText('Opening Slides & script may automatically send your answers');
    await expect(note).toContainText('Claude receives your request, slide text and script');
    await expect(note).toContainText('OpenAI receives the image and editing instructions');
    await expect(note).not.toContainText('stopping the recording sends the audio to Gemini');
    await expect(page.locator('.prov-doc').filter({ hasText: 'Drafts' })).toHaveCount(3);
    if (!http) await expect(note).toContainText('Lumi doesn’t save keys');
  });
}

test('file://: a typed key is not saved and is gone after reload', async ({ page }) => {
  const errors = await openApp(page);
  await typeClaudeKey(page);
  expect(await stored(page, 'lumi-api-keys-v1')).toBeNull();
  await expect(page.locator('.settings-note')).toContainText('双击打开时不会保存密钥');
  await page.reload();
  await page.click('#sidebar [data-page="settings"]');
  await expect(page.locator('#key-claude')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('file://: keys and token saved by older versions are wiped on load', async ({ page }) => {
  const errors = await openApp(page, {
    storage: {
      'lumi-api-keys-v1': JSON.stringify({ claude: KEY }),
      'lumi-github-token-v1': TOKEN,
    },
  });
  expect(await stored(page, 'lumi-api-keys-v1')).toBeNull();
  expect(await stored(page, 'lumi-github-token-v1')).toBeNull();
  await page.click('#sidebar [data-page="settings"]');
  await expect(page.locator('#key-claude')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('http: a typed key survives a reload and any legacy GitHub token is wiped', async ({ page }) => {
  const errors = await openApp(page, { http: true, storage: { 'lumi-github-token-v1': TOKEN } });
  expect(await stored(page, 'lumi-github-token-v1')).toBeNull();
  await typeClaudeKey(page);
  expect(JSON.parse((await stored(page, 'lumi-api-keys-v1')) || '{}').claude).toBe(KEY);
  await expect(page.locator('.settings-note')).not.toContainText('双击打开');
  await page.reload();
  await page.click('#sidebar [data-page="settings"]');
  await expect(page.locator('#key-claude')).toHaveValue(KEY);
  expect(await stored(page, 'lumi-github-token-v1')).toBeNull();
  expect(errors).toEqual([]);
});

test('dead GitHub publish helpers are removed from the app and docs', async ({ page }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const removed = ['Request', 'ConnectModal', 'IntegrationMarkdown'].map((s) => 'github' + s);
  const errors = await openApp(page);
  const defined = await page.evaluate((names) => names.filter((n) => typeof window[n] !== 'undefined'), removed);
  expect(defined).toEqual([]);
  for (const rel of ['index.html', 'README.md', 'docs/plans/tech-debt-tracker.md']) {
    const txt = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const sym of removed) expect(txt, `${rel} contains ${sym}`).not.toContain(sym);
  }
  expect(errors).toEqual([]);
});

test('mobile Settings keeps the first key visible and explains browser speech before recording', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { http: true });
  for (const [lang, notice] of [['zh', '发给浏览器厂商'], ['en', 'browser vendor']]) {
    await page.evaluate(lang => { state.lang = lang; go('settings'); }, lang);
    await expect(page.locator('#key-claude')).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => micGuide());
    await expect(page.locator('#modal')).toContainText(notice);
    await page.keyboard.press('Escape');
  }
});
