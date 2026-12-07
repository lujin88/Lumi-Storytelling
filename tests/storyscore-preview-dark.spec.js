// @ts-check
const { test, expect } = require('@playwright/test');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

// Row 24 (visualqa #27539): the StoryScore preview follows dark mode like the other previews with a dark theme.
test('StoryScore preview turns dark with ?theme=dark and the OS dark setting, light stays light', async ({ browser }) => {
  const url = 'file://' + path.join(ROOT, 'design-system/components/StoryScore/preview.html');
  const bg = async (q, scheme) => {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const p = await ctx.newPage();
    await p.goto(url + q);
    const v = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await ctx.close();
    return v;
  };
  expect(await bg('?theme=dark', 'light')).toBe('rgb(23, 25, 31)');
  expect(await bg('', 'dark')).toBe('rgb(23, 25, 31)');
  expect(await bg('', 'light')).toBe('rgb(247, 245, 240)');
  expect(await bg('?theme=light', 'dark')).toBe('rgb(247, 245, 240)');
});
