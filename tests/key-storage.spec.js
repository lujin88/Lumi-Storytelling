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

test('http: a typed key and the GitHub token survive a reload', async ({ page }) => {
  const errors = await openApp(page, { http: true, storage: { 'lumi-github-token-v1': TOKEN } });
  await typeClaudeKey(page);
  expect(JSON.parse((await stored(page, 'lumi-api-keys-v1')) || '{}').claude).toBe(KEY);
  await expect(page.locator('.settings-note')).not.toContainText('双击打开');
  await page.reload();
  await page.click('#sidebar [data-page="settings"]');
  await expect(page.locator('#key-claude')).toHaveValue(KEY);
  expect(await stored(page, 'lumi-github-token-v1')).toBe(TOKEN);
  expect(errors).toEqual([]);
});

test('dead GitHub publish helpers are removed and design-system docs/previews use even px font sizes', async ({ page }) => {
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
  const oddFontRe = /(?:font-size\s*:\s*|font\s*:\s*(?:[a-z0-9\s-]+\s+)?)(\d+(?:\.\d+)?)px/gi;
  const dsDir = path.join(root, 'design-system');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
  const oddHits = [];
  for (const f of walk(dsDir)) {
    const rel = path.relative(root, f);
    const txt = fs.readFileSync(f, 'utf8');
    if (f.endsWith('preview.html')) {
      let m; oddFontRe.lastIndex = 0;
      while ((m = oddFontRe.exec(txt)) !== null) {
        const v = parseFloat(m[1]);
        if (!Number.isInteger(v) || v % 2 !== 0) oddHits.push(`${rel}:${m[0]}`);
      }
    } else if (f.endsWith('README.md')) {
      for (const m of txt.matchAll(/\b(11|13|15|17|19|23|25)px\b/g)) {
        oddHits.push(`${rel}:${m[0]}`);
      }
    }
  }
  expect(oddHits, 'odd px font sizes in design-system docs/previews').toEqual([]);
  expect(errors).toEqual([]);
});
