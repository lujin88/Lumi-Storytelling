// @ts-check
// Everything Lumi reads back from this browser (localStorage, IndexedDB) can be edited by hand or left over from a
// broken save. Bad values must fall back to a clean default: no markup, no page error, never a blank page.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const WORK = 'lumi-workbench-v1', STYLES = 'lumi-styles-v1', MODELS = 'lumi-models-v1', KEYS = 'lumi-api-keys-v1';
const TAG = `"><img src=x onerror="window.__xss=1" class=lumi-marker>`;
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const IDS = ['stake', 'challenge', 'reframe', 'decision', 'outcome', 'wisdom'];
/** A finished project, so every view has something to draw. */
const GOOD = {
  lang: 'zh', brief: '我重做了核对流程。', purpose: 'interview', duration: '10', styleAsked: true, sample: false,
  found: Object.fromEntries(IDS.map((id) => [id, { text: '我做了 ' + id }])), three: ['一', '二', '三'], threeAuto: ['一', '', ''],
  followups: [{ parent: 'outcome', q: '怎么算的？', text: '' }], skippedFollowups: [{ parent: 'stake', q: '为什么？', text: '' }],
  defend: { 0: '回答' }, audience: { interview: ['design', 'c:朋友'] }, customRoles: { interview: ['朋友'] }, answers: ['[story] 记一下'],
  scenes: IDS.map((id) => ({ type: 'number', job: id, ev: 'stated', zh: id, en: id, zhp: '3 天', enp: '3 days' })),
  script: { zh: '讲稿' }, scriptEdited: { zh: true }, direction: {}, approved: {}, visualSource: 'style:abc', selected: 0,
};

/** Draw every view in both languages; returns what threw, what was blank and what became markup. */
async function drawAll(page, languages = ['zh', 'en']) {
  return page.evaluate((languages) => {
    const out = [];
    const draw = (name, fn) => {
      try { fn(); } catch (e) { out.push(name + ' threw ' + e.message); return; }
      if (!document.querySelector('#content h1')?.textContent.trim()) out.push(name + ' is blank');
      if (document.querySelector('.lumi-marker')) out.push(name + ' has markup');
    };
    const modal = document.querySelector('#modal');
    for (const lang of languages) for (const lessonAll of [false, true]) {
      Object.assign(state, { lang, lessonAll, editing: null, focus: null, threeFocus: null });
      draw('step1 as saved', () => { state.page = 'dump'; render(); });
      const beat = state.dumpBeat;
      for (const b of ['purpose', 'audience', 'duration', 'notes']) draw('step1 ' + b, () => { state.page = 'dump'; state.dumpBeat = b; render(); });
      state.dumpBeat = beat;
      for (const p of ['story', 'build', 'defend', 'publish', 'settings', 'support', 'privacy']) draw(`${lang} ${p}`, () => { state.page = p; render(); });
      draw('zoom', () => { state.page = 'build'; render(); openZoom(0); }); modal.close();
      draw('styles', () => { state.styleAsked = false; render(); state.styleAsked = true; });
      for (const s of myStyles) { draw('edit style', () => styleModal(s.id)); modal.close(); }
      draw('export', () => { if (/lumi-marker/.test(new DOMParser().parseFromString(presentationHTML(), 'text/html').querySelector('.lumi-marker')?.className || '')) throw new Error('markup in export'); });
    }
    return out;
  }, languages);
}
async function opensClean(page, storage, languages = ['zh', 'en']) {
  const errors = await openApp(page, { http: true, storage });
  expect(await drawAll(page, languages)).toEqual([]);
  await page.reload();
  await expect(page.locator('#content h1')).toBeVisible();
  expect(await drawAll(page, languages)).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => /** @type {any} */ (window).__xss)).toBeUndefined();
}

test.describe('a whole stored value is broken', () => {
  for (const raw of ['null', '5', '"x"', '[]', '[null]', '{"a":1}', '{not json', JSON.stringify(TAG), 'true', ''])
    test(`every key holds ${raw || '(empty)'}`, async ({ page }) => {
      await opensClean(page, { [WORK]: raw, [STYLES]: raw, [MODELS]: raw, [KEYS]: raw, 'lumi-usage-consent-v1': raw, 'lumi-usage-id-v1': raw });
    });
});

const FIELDS = ['lang', 'brief', 'answers', 'purpose', 'duration', 'found', 'three', 'threeAuto', 'gapsAccepted', 'storyState', 'mapStale', 'script', 'scriptEdited', 'scenes', 'slidesDrafted', 'storyProvider', 'defend', 'followups', 'skippedFollowups', 'drafted', 'claudeScore', 'audience', 'customRoles', 'sample', 'preSample', 'scriptMode', 'selected', 'direction', 'approved', 'voiceModel', 'visualSource', 'keyScreenReady', 'generatedImage', 'dumpBeat', 'audAsked', 'durationSkipped', 'styleAsked'];
const BAD = { null: null, number: 7, text: TAG, list: [TAG, null, 3, { a: 1 }], object: { a: 1, zh: { b: 2 }, interview: [TAG, null, 'constructor', '\ud800'], report: 'x', 0: { c: 3 } }, true: true };
test.describe('one field of the saved project is broken', () => {
  for (const [name, bad] of Object.entries(BAD)) test(`each field in turn is ${name}`, async ({ page }) => {
    test.setTimeout(180000);
    const errors = await openApp(page, { http: true });
    // The page saves on unload, so the bad value is written at the start of the next load instead.
    await page.addInitScript((key) => { const v = sessionStorage.getItem('next'); if (v) localStorage.setItem(key, v); sessionStorage.removeItem('next'); }, WORK);
    const failed = [];
    for (const field of FIELDS) {
      await page.evaluate((v) => sessionStorage.setItem('next', v), JSON.stringify({ ...GOOD, [field]: bad }));
      await page.reload();
      const seen = await drawAll(page).catch((e) => [String(e).split('\n')[0]]);
      if (seen.length || errors.length) failed.push([field, seen[0], errors.splice(0)[0]]);
    }
    expect(failed).toEqual([]);
    expect(await page.evaluate(() => /** @type {any} */ (window).__xss)).toBeUndefined();
  });
});

test('nested values in the saved project become text or are dropped', async ({ page }) => {
  await opensClean(page, { [WORK]: JSON.stringify({
    ...GOOD, dumpBeat: TAG, storyProvider: 'constructor', drafted: { key: 'x', items: { stake: { a: 1 } } }, claudeScore: { key: 'x', dims: null },
    followups: [null, { parent: 'constructor', q: 'x' }, { parent: 'outcome', q: { a: 1 } }, { parent: 'outcome', q: TAG, text: { a: 1 } }], skippedFollowups: [5, { parent: 'stake', q: TAG }],
    audience: { interview: ['constructor', 'toString', '__proto__', 'c:' + TAG, 'c:\ud83d', 'design'] }, customRoles: { interview: [TAG, '\ud83d'] },
    defend: { 0: { a: 1 }, 1: TAG }, scenes: [{ zh: TAG, zhp: { a: 1 }, job: 'constructor', videoPrompt: { from: '["zh","",""]', text: { a: 1 } }, video: 'v-1' }],
  }) });
});

test('clearing the sample restores a clean project when the set-aside copy is broken', async ({ page }) => {
  for (const preSample of [{ scenes: 'x', three: null, found: 5, brief: { a: 1 }, followups: 'x', defend: null, answers: {} }, [1], TAG]) {
    const p = await page.context().newPage();
    const errors = await openApp(p, { http: true, storage: { [WORK]: JSON.stringify({ ...GOOD, sample: true, preSample }) } });
    await p.evaluate(() => clearSample());
    expect(await drawAll(p)).toEqual([]);
    expect(await p.evaluate(() => [state.sample, state.brief])).toEqual([false, '']);
    expect(errors).toEqual([]);
    await p.close();
  }
});

test('the copy set aside for the sample comes back unchanged', async ({ page }) => {
  await openApp(page, { http: true, storage: { [WORK]: JSON.stringify(GOOD) } });
  const read = () => page.evaluate(() => JSON.stringify([state.brief, state.found, state.scenes, state.followups, state.skippedFollowups, state.defend, state.script, state.answers]));
  const before = await read();
  await page.evaluate(() => loadSample());
  await page.reload();
  await page.evaluate(() => clearSample());
  expect(await read()).toBe(before);
});

test('saved styles: markup and CSS in any field stays out of the page', async ({ page }) => {
  const style = { id: 'abc', name: TAG, img: PNG, bg: 'dark', accent: '#7e8fae', font: 'serif', note: TAG };
  const bad = [null, 'x', { ...style, id: TAG }, { ...style, id: 7 }, { ...style, id: 'b1', accent: TAG }, { ...style, id: 'b2', accent: 'red;background:url(https://evil.test/a)' }, { ...style, id: 'b3', img: `${PNG});background:url(https://evil.test/b` }, { ...style, id: 'b4', img: TAG, bg: TAG, font: TAG, name: { a: 1 } }];
  await opensClean(page, { [STYLES]: JSON.stringify([style, ...bad]), [WORK]: JSON.stringify(GOOD) });
  const html = await page.evaluate(() => { state.lang = 'zh'; state.page = 'build'; state.styleAsked = false; state.lessonAll = false; state.sample = false; render(); return document.querySelector('#content').innerHTML + presentationHTML(); });
  expect(html).not.toContain('evil.test');
  expect(await page.evaluate(() => myStyles.map((s) => [s.id, s.img, s.bg, s.accent, s.font]))).toEqual([
    ['abc', PNG, 'dark', '#7e8fae', 'serif'], ['b1', PNG, 'dark', '#7e8fae', 'serif'], ['b2', PNG, 'dark', '#7e8fae', 'serif'], ['b3', '', 'dark', '#7e8fae', 'serif'], ['b4', '', 'light', '#7e8fae', 'sans']]);
  // The good style still shows its name as plain text.
  await expect(page.locator('#content .template-chip', { hasText: TAG }).first()).toBeVisible();
});

test('saved models and keys: only plain text gets in, good ones stay', async ({ page }) => {
  await openApp(page, { http: true, storage: { [MODELS]: JSON.stringify({ claude: `x${TAG}</option></select>`, gemini: { a: 1 }, openai: 5 }), [KEYS]: JSON.stringify({ claude: { a: 1 }, openai: 'sk-good', gemini: 9 }) } });
  await page.evaluate(() => go('settings'));
  await expect(page.locator('.lumi-marker')).toHaveCount(0);
  await expect(page.locator('[data-model="claude"]')).toHaveValue('claude-opus-5-5');
  await expect(page.locator('[data-model="gemini"]')).toHaveValue('gemini-3.8-flash');
  await expect(page.locator('#key-claude')).toHaveValue('');
  await expect(page.locator('#key-openai')).toHaveValue('sk-good');
  await expect(page.locator('#key-gemini')).toHaveValue('');
});

test('a saved model Lumi does not list stays selected', async ({ page }) => {
  await openApp(page, { http: true, storage: { [MODELS]: JSON.stringify({ claude: 'claude-future-9' }) } });
  await page.evaluate(() => go('settings'));
  await expect(page.locator('[data-model="claude"]')).toHaveValue('claude-future-9');
});

test('a stored video that is not a video is ignored, on the slide and in the download', async ({ page }) => {
  const scenes = GOOD.scenes.map((s, i) => ({ ...s, video: 'v-' + i }));
  await openApp(page, { http: true, storage: { [WORK]: JSON.stringify({ ...GOOD, scenes }) } });
  await page.evaluate(async () => {
    const put = (id, v) => videoStore('readwrite', (st) => st.put(v, id));
    await put('v-0', new Blob(['x'], { type: 'video/mp4' }));
    await put('v-1', new Blob(['x'], { type: 'video/mp4"><img class=lumi-marker>' }));
    await put('v-2', new Blob(['<script>1</script>'], { type: 'text/html' }));
    await put('v-3', 'text'); await put('v-4', { a: 1 });
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => videoURLs.has('v-0'))).toBe(true);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => [...videoURLs.keys()])).toEqual(['v-0']);
  expect(await page.evaluate(async () => new DOMParser().parseFromString(await presentationExport(), 'text/html').querySelectorAll('.lumi-marker').length)).toBe(0);
});

test.describe('a stored value is huge', () => {
  // The first fixture is the one that blanked every view: a goal word in 350,000 clauses.
  const END = 'Time fell from 8 days to 5 days.';
  for (const [name, text] of [
    ['a goal word in every clause', '目标，'.repeat(350000) + END], ['no punctuation', '一二三四五六七八九'.repeat(110000) + END], ['one long number', '1'.repeat(1000000)],
    ['thousands of changes', '加载时间从 12 分钟降到 3 分钟。审批时间从 9 天降到 3 天。'.repeat(30000)], ['line breaks', '\n'.repeat(1000000) + END], ['English', 'Our goal was speed. Time fell from 12 minutes to 3 minutes. '.repeat(16000)],
    // One line with no sentence end, which nothing may cut.
    ['one line, thousands of changes', '加载时间从 12 分钟降到 3 分钟，'.repeat(50000)], ['one line, 200 changes far apart', ('x'.repeat(5000) + ' 加载时间从 12 分钟降到 3 分钟，').repeat(200)], ['one line, only measures', '时间'.repeat(500000) + '从 12 分钟降到 3 分钟'], ['one line of words', 'loading '.repeat(125000) + 'time fell from 12 minutes to 3 minutes'], ['spaces', '1' + ' '.repeat(1000000) + 'x'],
  ]) for (const [where, work] of /** @type {[string, any][]} */ ([['the notes', { lang: 'en', brief: text }], ['an answer', { ...GOOD, scenes: null, found: { ...GOOD.found, outcome: { text } } }], ['a slide', { ...GOOD, scenes: GOOD.scenes.map((s) => (s.job === 'outcome' ? { ...s, zh: text, zhp: text } : s)) }]]))
    test(`${where}: ${name}`, async ({ page }) => {
      const errors = await openApp(page, { http: true, storage: { [WORK]: JSON.stringify(work) } });
      await page.reload();
      await expect(page.locator('#content h1')).toBeVisible();
      const t0 = Date.now();
      const kept = await page.evaluate(() => { const out = []; for (const p of ['dump', 'story', 'build', 'defend', 'publish', 'settings']) { state.page = p; render(); if (!document.querySelector('#content h1')?.textContent.trim()) out.push(p + ' is blank'); } persist(); return out; });
      console.log(`${where}: ${name}: ${Date.now() - t0}ms`);
      expect(kept).toEqual([]);
      expect(errors).toEqual([]);
      // Reading less of it must not cut what the user wrote.
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lumi-workbench-v1')))).toMatchObject({ brief: work.brief, ...(work.found ? { found: work.found } : {}) });
    });
  // Exercise the million-character project before and after reload in each language independently.
  for (const lang of ['zh', 'en']) test(`every view and the download open with the notes that used to blank the page (${lang})`, async ({ page }) => {
    await opensClean(page, { [WORK]: JSON.stringify({ brief: '目标，'.repeat(350000) + END }) }, [lang]);
  });
  test('with too many changes to tell apart, nothing is picked', async ({ page }) => {
    await openApp(page, { http: true, storage: { [WORK]: JSON.stringify({ lang: 'zh', brief: '加载时间从 12 分钟降到 3 分钟。错误从 9 个降到 3 个。'.repeat(400) }) } });
    const read = () => page.evaluate(() => { state.scenes = null; const s = getScenes().find((x) => x.job === 'outcome'); return [sceneStat(s), s.zh, threeDraft()[2]]; });
    expect(await read()).toEqual(['', '[待补] 结果', '']);
    await page.evaluate(() => { state.found.outcome = { text: state.brief }; });
    expect(await read()).toEqual(['', '[待补] 结果', '']);
  });
  test('the end of long notes is still read', async ({ page }) => {
    await openApp(page, { http: true, // The full stop keeps the measured sentence apart from the goal words: a number in a goal sentence is not shown big.
    storage: { [WORK]: JSON.stringify({ lang: 'en', brief: '目标，'.repeat(350000) + '。' + END }) } });
    expect(await page.evaluate(() => sceneStat(getScenes().find((s) => s.job === 'outcome')))).toBe('8 → 5 days');
  });
});

test.describe('a stored text holds nothing but separators', () => {
  for (const [name, sep] of [['CR', '\r'], ['CRLF', '\r\n'], ['LF', '\n'], ['U+2028', '\u2028'], ['U+2029', '\u2029'], ['tab', '\t'], ['vertical tab', '\v'], ['form feed', '\f'], ['NEL', '\u0085'], ['no-break space', '\u00a0'], ['full-width space', '\u3000'], ['zero-width space', '\u200b'], ['empty', '']]) test(name, async ({ page }) => {
    const x = sep.repeat(1001);
    const fill = (v) => (typeof v === 'string' ? x : Array.isArray(v) ? v.map(fill) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, y]) => [k, ['job', 'type', 'parent', 'ev'].includes(k) ? y : fill(y)])) : v);
    await opensClean(page, { [WORK]: JSON.stringify({ brief: x }) });
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [WORK, JSON.stringify({ ...fill(GOOD), lang: 'zh', purpose: 'interview' })]);
    await page.reload();
    expect(await drawAll(page)).toEqual([]);
    // Separators in the middle of real notes are line breaks.
    expect(await page.evaluate((x) => pickResult('加载时间很长。' + x + '时间从 8 天降到 5 天。' + x).best?.to, x)).toBe('5');
  });
});
