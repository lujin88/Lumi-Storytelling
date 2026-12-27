// @ts-check
// Without an AI model, rules pick the result number. Two metrics can share a name (加载时间 and 审批时间 are both 时间):
// they are never treated as one, the stated goal decides between them, and otherwise Lumi asks instead of guessing.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const LOAD = '加载时间从 10 分钟降到 5 分钟。', APPROVE = '审批时间从 5 分钟降到 2 分钟。';
/** The number on the result slide, the drafted takeaway and the follow-ups Lumi adds, for a project with only these notes. */
const read = (page, lang, brief) => page.evaluate(([lang, brief]) => {
  Object.assign(state, { lang, brief, found: {}, followups: [], skippedFollowups: [], scenes: null });
  const i = getScenes().findIndex((s) => s.job === 'outcome'), d = document.createElement('div');
  d.innerHTML = slideHTML(getScenes()[i], i);
  return { title: d.querySelector('h2').textContent, stat: d.querySelector('.stat').textContent, takeaway: threeDraft()[2], asked: ruleFollowups().filter((x) => x.parent === 'outcome' && /不止一个|more than one/.test(x.q)).map((x) => x.q) };
}, [lang, brief]);
const GAP = { zh: '[待补数字]', en: '[number needed]' };

test.describe('ambiguous: Lumi asks and shows a gap', () => {
  for (const [name, lang, brief, both] of [
    ['the second starts where the first ends', 'zh', LOAD + APPROVE, ['加载时间 10 → 5 分钟', '审批时间 5 → 2 分钟']],
    ['the other order', 'zh', APPROVE + LOAD, ['审批时间 5 → 2 分钟', '加载时间 10 → 5 分钟']],
    ['in one sentence', 'zh', '核对时间从 12 分钟降到 3 分钟，培训时间从 3 天降到 1 天。', ['核对时间 12 → 3 分钟', '培训时间 3 → 1 天']],
    ['both only called 时间', 'zh', '时间从 12 分钟降到 3 分钟。时间从 3 天降到 1 天。', ['时间 12 → 3 分钟', '时间 3 → 1 天']],
    ['the same full name with numbers that do not meet', 'zh', '核对时间从 12 分钟降到 3 分钟。核对时间从 3 天降到 1 天。', ['核对时间 12 → 3 分钟', '核对时间 3 → 1 天']],
    ['a percentage and a pair', 'zh', '加载时间降了 40%。审批时间从 5 天降到 2 天。', ['加载时间 40%', '审批时间 5 → 2 天']],
    ['another shared name', 'zh', '服务器成本从 10 万元降到 5 万元。人力成本从 8 万元降到 4 万元。', ['服务器成本 10 → 5 万元', '人力成本 8 → 4 万元']],
    ['a goal that names neither', 'zh', '目标是更快。' + LOAD + APPROVE, ['加载时间 10 → 5 分钟', '审批时间 5 → 2 分钟']],
    ['a goal that is ruled out', 'zh', '目标不是审批时间。' + LOAD + APPROVE, ['加载时间 10 → 5 分钟', '审批时间 5 → 2 分钟']],
    ['English', 'en', 'Loading time fell from 10 minutes to 5 minutes. Approval time fell from 5 minutes to 2 minutes.', ['loading time 10 → 5 minutes', 'approval time 5 → 2 minutes']],
    ['English plural', 'en', 'Loading times fell from 10 minutes to 5 minutes. Approval times fell from 5 minutes to 2 minutes.', ['loading time 10 → 5 minutes', 'approval time 5 → 2 minutes']],
    ['English, both only called time', 'en', 'Time fell from 12 minutes to 3 minutes. Time fell from 3 days to 1 day.', ['time 12 → 3 minutes', 'time 3 days → 1 day']],
  ]) test(`${name} (${lang})`, async ({ page }) => {
    await openApp(page);
    const got = await read(page, lang, brief);
    expect(got.stat).toBe(GAP[lang]);
    expect(got.title).toBe(lang === 'zh' ? '[待补] 结果' : '[Needed] What happened');
    expect(got.takeaway).toBe('');
    expect(got.asked).toHaveLength(1);
    for (const x of both) expect(got.asked[0]).toContain(x);
  });
});

test.describe('the story says which one: no question', () => {
  for (const [name, lang, brief, stat] of [
    ['goal names the first metric', 'zh', '目标是缩短加载时间。' + LOAD + APPROVE, '10 → 5 分钟'],
    ['goal names the second metric', 'zh', '目标是缩短审批的时间。' + APPROVE + LOAD, '5 → 2 分钟'],
    ['goal has only the unit', 'zh', '目标是把时间压到几分钟。时间从 12 分钟降到 3 分钟。时间从 3 天降到 1 天。', '12 → 3 分钟'],
    ['goal has only the unit, other order', 'zh', '目标是把时间压到 1 天。时间从 3 天降到 1 天。时间从 12 分钟降到 3 分钟。', '3 → 1 天'],
    ['goal beats a result cue', 'zh', '目标是缩短加载时间。' + LOAD + '最后' + APPROVE, '10 → 5 分钟'],
    ['a result cue', 'zh', '最后' + LOAD + APPROVE, '10 → 5 分钟'],
    ['the problem was about one of them', 'zh', '审批时间太长，客户一直抱怨。' + APPROVE + LOAD, '5 → 2 分钟'],
    ['one got worse', 'zh', LOAD + '审批时间从 2 分钟涨到 5 分钟。', '10 → 5 分钟'],
    ['goal in English', 'en', 'Our goal was to cut approval time. Approval time fell from 5 minutes to 2 minutes. Loading time fell from 10 minutes to 5 minutes.', '5 → 2 minutes'],
  ]) test(`${name} (${lang})`, async ({ page }) => {
    await openApp(page);
    const got = await read(page, lang, brief);
    expect(got).toMatchObject({ stat, asked: [] });
    expect(got.takeaway).not.toBe('');
  });
});

test.describe('one metric said twice is still one', () => {
  for (const [name, lang, brief, stat] of [
    ['it carries on', 'zh', '审批时间从 10 分钟降到 5 分钟。' + APPROVE, '5 → 2 分钟'],
    ['it carries on, name left out', 'zh', '审批时间从 10 分钟降到 5 分钟。最后又从 5 分钟降到 2 分钟。', '5 → 2 分钟'],
    ['a longer and a shorter name', 'zh', '页面加载时间从 10 分钟降到 5 分钟。加载时间从 5 分钟降到 2 分钟。', '5 → 2 分钟'],
    ['same start, later figure, long sentence', 'zh', '试点里，核对时间从 12 分钟降到 3 分钟。全量后，核对时间从 12 分钟降到 2 分钟。', '12 → 2 分钟'],
    ['the same change as a percentage', 'en', 'We cut the review time from 5 days to 2 days. Review time is now 60% shorter.', '60%'],
  ]) test(`${name} (${lang})`, async ({ page }) => {
    await openApp(page);
    expect(await read(page, lang, brief)).toMatchObject({ stat, asked: [] });
  });
});

test('asked on Next, answered in the composer, then used on the slide and in the takeaway', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate((text) => {
    const long = '我一个人决定先放弃自动汇总，因为客户反对，其实问题在交接，下次我会更早问 3 位负责人。';
    Object.assign(state, { lang: 'zh', purpose: 'interview', duration: '10', brief: '我重做了流程。', lessonAll: true });
    state.found = Object.fromEntries(['stake', 'challenge', 'reframe', 'decision', 'wisdom'].map((id) => [id, { text: long }]));
    state.found.outcome = { text };
    go('story');
  }, LOAD + APPROVE);
  await page.locator('#footer .step-next').click();
  const row = page.locator('#content .fu-list li').filter({ hasText: '不止一个「时间」' });
  await expect(row).toHaveCount(1);
  await page.locator('#guideText').fill('审批时间');
  await page.locator('#footer .send-button').click();
  await expect(row).toContainText('审批时间');
  await expect(page.locator('#content .three-list')).toContainText('审批时间从 5 分钟降到 2 分钟');
  await page.evaluate(() => { state.scenes = null; state.page = 'build'; render(); });
  await expect(page.locator('#content .slide .stat')).toHaveText('5 → 2 分钟');
  await expect(page.locator('#content .slide:has(.stat) h2')).toHaveText('审批时间从 5 分钟降到 2 分钟');
  // The choice is not story text, survives a reload, and still counts in the other language.
  expect(await page.evaluate(() => foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text)).toBe(LOAD + APPROVE);
  await page.reload();
  expect(await page.evaluate(() => ['zh', 'en'].map((l) => { state.lang = l; return sceneStat(getScenes().find((s) => s.job === 'outcome')); }))).toEqual(['5 → 2 分钟', '5 → 2 分钟']);
  expect(errors).toEqual([]);
});

test('two metrics in one sentence: the title names the chosen one', async ({ page }) => {
  await openApp(page);
  expect(await read(page, 'zh', '目标是缩短培训时间。核对时间从 12 分钟降到 3 分钟，培训时间从 3 天降到 1 天。')).toMatchObject({ title: '培训时间从 3 天降到 1 天', stat: '3 → 1 天', asked: [] });
});

test('what counts as an answer to the question', async ({ page }) => {
  await openApp(page);
  const answer = (text) => page.evaluate(([outcome, text]) => {
    Object.assign(state, { lang: 'zh', brief: '', found: { outcome: { text: outcome } }, followups: [], scenes: null });
    addFollowups(ruleFollowups());
    state.followups.find((x) => x.q.includes('不止一个')).text = text;
    const kept = foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text !== outcome;
    return [sceneStat(getScenes().find((s) => s.job === 'outcome')), kept];
  }, [LOAD + APPROVE, text]);
  for (const [text, stat, kept] of /** @type {[string, string, boolean][]} */ ([
    ['加载', '10 → 5 分钟', false], ['第一个', '10 → 5 分钟', false], ['后者', '5 → 2 分钟', false], ['2 分钟', '5 → 2 分钟', false],
    ['5 分钟', '10 → 5 分钟', false], ['不是加载时间，是审批时间', '5 → 2 分钟', false],
    // Fits both or neither: still a gap. New facts stay in the story and can become the result.
    ['两个都是', '', true], ['不知道', '', true], ['都不是，错误率从 8% 降到 2%', '8% → 2%', true], ['审批时间从 5 分钟降到 1 分钟', '5 → 1 分钟', true],
  ])) expect(await answer(text), text).toEqual([stat, kept]);
});

test('an open question keeps step 5 from saying ready, and a title the user wrote settles the slide', async ({ page }) => {
  await openApp(page);
  await read(page, 'zh', LOAD + APPROVE);
  expect(await page.evaluate(() => { state.purpose = 'report'; const s = getScenes().find((x) => x.job === 'outcome'), gaps = () => openWork().gaps, before = gaps(); s.zh = '审批时间从 5 分钟降到 2 分钟'; return [sceneStat(s), before - gaps()]; })).toEqual(['5 → 2 分钟', 1]);
});
