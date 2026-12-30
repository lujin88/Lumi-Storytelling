const { test, expect } = require('@playwright/test');
const { openApp, unzip } = require('./helpers');
const fs = require('node:fs');

async function start(page, lang, text) {
  const errors = await openApp(page);
  await page.evaluate(([lang, text]) => {
    state.lang = lang; loadSample();
    state.lessonAll = false; state.selected = 4;
    const slide = getScenes()[4];
    if (text !== undefined) {
      slide[lang] = lang === 'zh' ? '结果' : 'Result';
      slide[lang + 'p'] = text;
    }
    go('build');
  }, [lang, text]);
  return errors;
}

for (const lang of ['zh', 'en']) {
  const zh = lang === 'zh', gap = zh ? '[待补数字]' : '[number needed]';
  test('sample requires a deliberate choice, including after a rebuild and reload ' + lang, async ({page}) => {
    const errors = await start(page, lang);
    const hero = page.locator('.lesson .stat'), options = page.getByRole('radio');
    await expect(hero).toHaveText(gap);
    await expect(page.locator('[data-num=use]')).toBeDisabled();
    await expect(options.first()).toHaveAttribute('aria-checked', 'false');
    await options.first().focus();
    await page.keyboard.press('End');
    await expect(options.last()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(options.first()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await expect(hero).toHaveText(gap);
    const pair = options.filter({hasText: zh ? '三天 → 四小时' : 'three days → four hours'});
    await pair.first().click();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-num=again]')).toBeFocused();
    const value = zh ? '三天 → 四小时' : 'three days → four hours';
    await expect(hero).toHaveText(value);
    await page.reload();
    expect(await page.evaluate(() => {state.scenes = null; return sceneStat(getScenes()[4]);})).toBe(value);
    expect(await page.evaluate(() => {
      const s = getScenes()[4]; state.visualSource = 'zara';
      s[state.lang+'p'] += '\nOther notes changed.';
      const before = sceneStat(s);
      s[state.lang+'p'] = 'Edited ' + s[state.lang+'p'];
      return [before, sceneStat(s), presentationHTML().includes('四周 → 四小时')];
    })).toEqual([value, gap, false]);
    expect(errors).toEqual([]);
  });

  test('skip, no candidates, and the once-only reminder ' + lang, async ({page}) => {
    await start(page, lang, zh ? '完成率 42%' : 'Completion 42%');
    await page.click('[data-num=no]');
    await expect(page.locator('.lesson .stat')).toHaveCount(0);
    expect(await page.evaluate(() => resultNumbers.pending())).toEqual([]);
    await page.click('[data-num=again]');
    await page.evaluate(() => go('publish'));
    const button = page.locator('.pkg-download');
    await button.click();
    await expect(page.locator('[data-num^=review]')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#modal .close')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('[data-num^=review]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await button.click();
    await page.click('[data-num^=review]');
    await expect(page.locator('.lesson h1')).toBeFocused();
    await page.evaluate(() => go('publish'));
    await button.click();
    const [dl] = await Promise.all([page.waitForEvent('download'),page.click('[data-num=export]')]);
    const files = unzip(fs.readFileSync(await dl.path()));
    for (const name of ['talk.md', 'storyboard.md']) {
      const references = files[name].split('\n').filter(line => line.includes('42%'));
      expect(references.length).toBeGreaterThan(0);
      for (const line of references) expect(line).toContain(gap);
    }
    const bytes = files['index.html'];
    expect(bytes).toContain('<div class="stat">'+gap+'</div>');
    expect(bytes).not.toContain('<div class="stat">42%</div>');
    await Promise.all([page.waitForEvent('download'),button.click()]);
    await page.evaluate(() => {getScenes()[4][state.lang+'p']='No change';go('build')});
    await expect(page.locator('.num-block [data-num=edit]')).toBeVisible();
    await expect(page.locator('.lesson .stat')).toHaveCount(0);
    expect(await page.evaluate(() => resultNumbers.pending())).toEqual([]);
  });
}

test('manual edits preserve the old value until save and escape markup', async ({page}) => {
  const errors = await start(page, 'zh', '完成率 42%');
  await page.click('[data-num=yes]');
  await page.click('[data-num=again]');
  await expect(page.locator('#num-a')).toBeFocused();
  await page.fill('#num-a','');
  await page.keyboard.press('Enter');
  await expect(page.locator('#num-a')).toHaveAttribute('aria-invalid','true');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-num=again]')).toBeFocused();
  await page.click('[data-num=again]');
  await page.click('[data-num="mode:range"]');
  await page.fill('#num-a','11');
  await page.fill('#num-b','22');
  for (const opts of [{isComposing:true},{keyCode:229}]) {
    await page.locator('#num-b').dispatchEvent('keydown',{key:'Enter',...opts});
    await expect(page.locator('#num-b')).toBeVisible();
  }
  await expect(page.locator('.lesson .stat')).toHaveText('42%');
  await page.fill('#num-au','<img src=x onerror=alert(1)>');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lesson .stat')).toContainText('11–22<img');
  expect(await page.evaluate(() => presentationHTML().includes('<img src=x'))).toBe(false);
  expect(await page.evaluate(() => {
    const data=projectData();delete data.numberChoices;
    data.scenes[4].stat='AUTO';restoreProjectData(data,'old.zip');
    return sceneStat(getScenes()[4]);
  })).toBe('[待补数字]');
  expect(errors).toEqual([]);
});

test('the real package round-trips a decision and only a changed source prompts again', async ({page}) => {
  await start(page, 'en', 'Completion 42%. We added training.');
  await page.click('[data-num=yes]');
  await page.evaluate(() => {
    applyStep3({slides:[{index:4,title:'Result',body:'Completion 42%. Training changed.'}]}, 'en');
    state.defend[4]='<img src=x onerror=alert(1)>';
    go('publish');
  });
  const [dl] = await Promise.all([page.waitForEvent('download'),page.click('.pkg-download')]);
  const files = unzip(fs.readFileSync(await dl.path()));
  expect(files['index.html']).toContain('<div class="stat">42%</div>');
  expect(files['talk.md']).not.toContain('[number needed]');
  for (const file of Object.values(files)) expect(file).not.toContain('<img src=x');
  const data = JSON.parse(files['lumi-project.json']);
  expect(data.defend[4]).toContain('<img src=x');
  expect(await page.evaluate(data => {
    restoreProjectData(data,'current.zip');
    const before = sceneStat(getScenes()[4]);
    applyStep3({slides:[{index:4,title:'Result',body:'Completion 71%. Training changed.'}]}, 'en');
    return [before,sceneStat(getScenes()[4]),projectData().numberChoices];
  },data)).toEqual(['42%', '[number needed]', {}]);
});

test('mobile layout and keyboard access from the all-slides view', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await start(page, 'zh', '从三天缩短到四小时。');
  await page.click('[data-action=lessonAll]');
  await page.click('[data-num="goto:4"]');
  await expect(page.locator('.lesson h1')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-num=yes]')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(page.locator('#num-a')).toBeFocused();
  const thumb = await page.locator('.lesson .deck-thumb').boundingBox();
  const body = await page.locator('.lesson .deck-body').boundingBox();
  expect(body.y).toBeGreaterThanOrEqual(thumb.y+thumb.height-1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-num=edit]')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-num=again]')).toBeFocused();
  expect(await page.evaluate(() => presentationHTML().includes('<div class="stat">'))).toBe(false);
});
