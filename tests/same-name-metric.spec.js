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
  return { title: d.querySelector('h2').textContent, stat: storyMetric(getScenes()[i]) || (pickResult(getScenes()[i][lang+'p']).asked.length ? t('[请选择指标]', '[Choose a metric]') : ''), takeaway: threeDraft()[2], asked: ruleFollowups().filter((x) => x.parent === 'outcome' && /结果页要突出哪项变化|Which change should the result slide/.test(x.q)).map((x) => x.q) };
}, [lang, brief]);
const GAP = { zh: '[请选择指标]', en: '[Choose a metric]' };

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
    ['a goal that says 今天, not 天', 'zh', '目标是今天就省时间。加载时间从 10 分钟降到 2 分钟。审批时间从 8 天降到 5 天。', ['加载时间 10 → 2 分钟', '审批时间 8 → 5 天']],
    ['a goal that says today, not days', 'en', 'Our goal was to save time today. Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.', ['loading time 10 → 2 minutes', 'approval time 8 → 5 days']],
    ['a goal with the noun inside another word', 'en', 'Our goal was to save days on the timeline. Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.', ['loading time 10 → 2 minutes', 'approval time 8 → 5 days']],
    ['a goal with only a unit', 'zh', '目标是把时间压到几分钟。时间从 12 分钟降到 3 分钟。时间从 3 天降到 1 天。', ['时间 12 → 3 分钟', '时间 3 → 1 天']],
    ['a goal with only a unit', 'en', 'Our goal was to bring the time down to minutes. Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.', ['loading time 10 → 2 minutes', 'approval time 8 → 5 days']],
    ['three metrics', 'zh', '加载时间从 10 分钟降到 2 分钟。审批时间从 8 天降到 5 天。培训时间从 6 周降到 3 周。', ['加载时间 10 → 2 分钟、审批时间 8 → 5 天，还是培训时间 6 → 3 周？']],
    ['English', 'en', 'Loading time fell from 10 minutes to 5 minutes. Approval time fell from 5 minutes to 2 minutes.', ['loading time 10 → 5 minutes', 'approval time 5 → 2 minutes']],
    ['English plural', 'en', 'Loading times fell from 10 minutes to 5 minutes. Approval times fell from 5 minutes to 2 minutes.', ['loading time 10 → 5 minutes', 'approval time 5 → 2 minutes']],
    ['English, both only called time', 'en', 'Time fell from 12 minutes to 3 minutes. Time fell from 3 days to 1 day.', ['time 12 → 3 minutes', 'time 3 days → 1 day']],
  ]) test(`${name} (${lang})`, async ({ page }) => {
    await openApp(page);
    const got = await read(page, lang, brief);
    expect(got.stat).toBe(GAP[lang]);
    expect(got.title).toBe(lang === 'zh' ? '请在第 2 步选择结果' : 'Choose a result in step 2');
    expect(got.takeaway).toBe('');
    expect(got.asked).toHaveLength(1);
    for (const x of both) expect(got.asked[0].toLowerCase()).toContain(x);
  });
});

test.describe('the story says which one: no question', () => {
  for (const [name, lang, brief, stat] of [
    ['goal names the first metric', 'zh', '目标是缩短加载时间。' + LOAD + APPROVE, '10 → 5 分钟'],
    ['goal names the second metric', 'zh', '目标是缩短审批的时间。' + APPROVE + LOAD, '5 → 2 分钟'],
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
  const row = page.locator('#content .fu-list li').filter({ hasText: '结果页要突出哪项变化' });
  await expect(row).toHaveCount(1);
  await page.locator('#guideText').fill('审批时间');
  await page.locator('#footer .send-button').click();
  await expect(row).toContainText('审批时间');
  await expect(page.locator('#content .three-list')).toContainText('审批时间从 5 分钟降到 2 分钟');
  await page.evaluate(() => { state.scenes = null; state.page = 'build'; render(); });
  await expect(page.locator('#content .slide .stat')).toHaveText('[待补数字]');
  await expect(page.locator('#content .slide:has(.stat) h2')).toHaveText('审批时间从 5 分钟降到 2 分钟');
  // The choice is not story text, survives a reload, and still counts in the other language.
  expect(await page.evaluate(() => foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text)).toBe(LOAD + APPROVE);
  await page.reload();
  expect(await page.evaluate(() => ['zh', 'en'].map((l) => { state.lang = l; return storyMetric(getScenes().find((s) => s.job === 'outcome')); }))).toEqual(['5 → 2 分钟', '5 → 2 分钟']);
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
    state.followups.find((x) => x.q.startsWith('结果页要突出哪项变化')).text = text;
    const kept = foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text !== outcome;
    return [storyMetric(getScenes().find((s) => s.job === 'outcome')), kept];
  }, [LOAD + APPROVE, text]);
  for (const [text, stat, kept] of /** @type {[string, string, boolean][]} */ ([
    ['加载', '10 → 5 分钟', false], ['加载时间', '10 → 5 分钟', false], ['审批时间', '5 → 2 分钟', false], ['2 分钟', '5 → 2 分钟', false], ['5 分钟', '10 → 5 分钟', false],
    // Anything that is not exactly one metric: still a gap. A reply is never story text, even with numbers of its own.
    ['两个都是', '', false], ['不知道', '', false], ['不是加载时间，是审批时间', '', false], ['10 分钟', '', false], ['第一个', '', false],
    ['都不是，错误率从 8% 降到 2%', '', false], ['审批时间从 5 分钟降到 1 分钟', '', false],
  ])) expect(await answer(text), text).toEqual([stat, kept]);
});

test('an open question keeps step 5 from saying ready, and a title alone does not confirm the number', async ({ page }) => {
  await openApp(page);
  await read(page, 'zh', LOAD + APPROVE);
  expect(await page.evaluate(() => { state.purpose = 'report'; const s = getScenes().find((x) => x.job === 'outcome'), gaps = () => openWork().gaps, before = gaps(); s.zh = '审批时间从 5 分钟降到 2 分钟'; return [storyMetric(s), before - gaps()]; })).toEqual(['5 → 2 分钟', 0]);
});

const TWO = {
  zh: '加载时间从 10 分钟降到 2 分钟。审批时间从 8 天降到 5 天。',
  en: 'Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.',
};
const SAME = { zh: '时间从 12 分钟降到 3 分钟。时间从 3 天降到 1 天。', en: 'Time fell from 12 minutes to 3 minutes. Time fell from 3 days to 1 day.' };
/** Opens step 2 with this outcome and the question asked; `reply` answers it the way a user does. */
async function ask(page, lang, outcome) {
  await page.evaluate(([lang, outcome]) => {
    Object.assign(state, { lang, purpose: 'interview', duration: '10', brief: '', followups: [], skippedFollowups: [], scenes: null, feedback: null, editing: null, lessonAll: true, found: { outcome: { text: outcome } } });
    addFollowups(metricFollowup());
    state.focus = 'fu0'; state.page = 'story'; render();
  }, [lang, outcome]);
}
const composer = async (page, text) => { await page.locator('#guideText').fill(text); await page.locator('#footer .send-button').click(); };
const inline = (page, text) => page.evaluate((text) => { state.editing = 'fu0'; render(); /** @type {HTMLTextAreaElement} */ (document.querySelector('#content .inline-edit')).value = text; saveInline('fu0'); }, text);
/** The result slide in the downloaded deck. */
// Step 2 can still resolve a metric for takeaways. The slide waits for step 3.
const storySelection = (page) => page.evaluate(() => {
  state.scenes = null;
  const d = new DOMParser().parseFromString(presentationHTML(), 'text/html');
  if (d.querySelector('.stat')?.textContent !== resultNumbers.needed()) throw Error('Unconfirmed hero in HTML');
  return [storyMetric(getScenes().find(s => s.job === 'outcome')) || t('[请选择指标]', '[Choose a metric]')];
});

test('the question, word for word', async ({ page }) => {
  await openApp(page);
  expect((await read(page, 'en', TWO.en)).asked).toEqual(['Which change should the result slide highlight? Loading time 10 → 2 minutes or approval time 8 → 5 days? Enter the metric name or the final value with its unit.']);
  expect((await read(page, 'zh', TWO.zh)).asked).toEqual(['结果页要突出哪项变化？加载时间 10 → 2 分钟，还是审批时间 8 → 5 天？请填指标名称，或填变化后的数值并注明单位。']);
});

for (const lang of /** @type {const} */ (['zh', 'en'])) {
  test(`a bare number is the value, not the place in the list (${lang})`, async ({ page }) => {
    await openApp(page);
    const min = lang === 'zh' ? '分钟' : 'minutes', day = lang === 'zh' ? '天' : 'days';
    for (const [text, stat] of [['2', `10 → 2 ${min}`], ['5', `8 → 5 ${day}`], ['1', GAP[lang]], [`2 ${day}`, GAP[lang]], [`5 ${day}`, `8 → 5 ${day}`], ['2 min', `10 → 2 ${min}`], ['2 mins', `10 → 2 ${min}`]]) {
      await ask(page, lang, TWO[lang]);
      await composer(page, text);
      expect(await storySelection(page), text).toEqual([stat]);
    }
    // 2 fits both: ask, don't pick.
    await ask(page, lang, lang === 'zh' ? '加载时间从 5 分钟降到 2 分钟。审批时间从 8 天降到 2 天。' : 'Loading time fell from 5 minutes to 2 minutes. Approval time fell from 8 days to 2 days.');
    await composer(page, '2');
    expect(await storySelection(page)).toEqual([GAP[lang]]);
  });

  for (const [way, reply] of /** @type {[string, typeof composer][]} */ ([['composer', composer], ['row editor', inline]])) test(`the feedback says what the answer selected (${lang}, ${way})`, async ({ page }) => {
    await openApp(page);
    const zh = lang === 'zh', fb = page.locator('#content .lumi-fb'), unclear = zh ? '你指的是哪项变化？请填变化后的数值并注明单位。' : 'Which change did you mean? Enter the final value with its unit.';
    for (const [outcome, text, msg] of zh ? [
      [TWO.zh, '审批时间', '已选审批时间作为结果页的指标。'], [TWO.zh, '2', '已选加载时间作为结果页的指标。'],
      [SAME.zh, '分钟', '已选时间 12 → 3 分钟作为结果页的指标。'], [SAME.zh, '天', '已选时间 3 → 1 天作为结果页的指标。'], [SAME.zh, '时间', unclear], [TWO.zh, '今天', unclear],
    ] : [
      [TWO.en, 'loading time', 'Selected loading time for the result slide.'], [TWO.en, '5 days', 'Selected approval time for the result slide.'],
      [SAME.en, 'minutes', 'Selected time 12 → 3 minutes for the result slide.'], [SAME.en, 'time', unclear], [TWO.en, 'today', unclear],
    ]) {
      await ask(page, lang, outcome);
      await reply(page, text);
      await expect(fb.locator('p'), text).toHaveText(msg);
      await expect(fb.locator('.fb-act'), text).toHaveCount(msg === unclear ? 1 : 0);
    }
  });
}

test('a question saved with the earlier wording is not asked twice, and its answer still counts', async ({ page }) => {
  await openApp(page);
  expect(await page.evaluate((outcome) => {
    const old = '你写了不止一个「时间」：加载时间 10 → 2 分钟；审批时间 8 → 5 天。哪一个是这个项目的结果？写它的名字或数字。';
    Object.assign(state, { lang: 'zh', brief: '', found: { outcome: { text: outcome } }, followups: [{ parent: 'outcome', q: old, text: '' }], skippedFollowups: [], scenes: null });
    const added = addFollowups(metricFollowup());
    state.followups[0].text = '审批时间';
    return [added, storyMetric(getScenes().find((s) => s.job === 'outcome'))];
  }, TWO.zh)).toEqual([0, '8 → 5 天']);
});

test('the title that asks for a choice counts as a gap on any slide type, is never read as a number, and goes once the user chooses', async ({ page }) => {
  await openApp(page);
  await read(page, 'en', TWO.en);
  expect(await page.evaluate(() => {
    state.purpose = 'report';
    const s = getScenes().find((x) => x.job === 'outcome'), out = [];
    const gaps = (type) => { s.type = type; return openWork().gaps; };
    const open = [gaps('number'), gaps('statement')];
    s.zh = s.en = 'Loading time fell'; out.push(open[0] - gaps('number'), open[1] - gaps('statement'));
    s.zh = s.en = 'Choose a result in step 2'; const body = s.enp; s.enp = 'The team liked it.'; out.push(storyMetric(s)); s.enp = body;
    out.push(titleForAI(s, 'en'));
    addFollowups(metricFollowup()); state.followups[0].text = 'loading time';
    out.push(getScenes().find((x) => x.job === 'outcome').en);
    return out;
  })).toEqual([0, 1, '', '[Needed] What happened', 'Loading time fell from 10 minutes to 2 minutes']);
});

test('milliseconds are a unit too', async ({ page }) => {
  await openApp(page);
  for (const [text, msg] of [['80 ms', 'Selected loading time for the result slide.'], ['ms', 'Selected loading time for the result slide.'], ['80 days', 'Which change did you mean? Enter the final value with its unit.']]) {
    await ask(page, 'en', 'Loading time fell from 200 ms to 80 ms. Approval time fell from 8 days to 5 days.');
    await composer(page, text);
    await expect(page.locator('#content .lumi-fb p'), text).toHaveText(msg);
  }
});

// Replies that must never pick a metric: the number, the unit or the words are not exactly one of the two.
const UNCLEAR = {
  zh: ['2,000 分钟', '2，000 分钟', '2000', '2年', '2 年', '2天', '2 个', '天气', '天空', '今天', '周末', '分钟的那个', '两个都是', '10 分钟', '2 分钟或 5 天', '２，０００分钟', '-2 分钟', '1/2 分钟', '2-3 分钟',
    '不是加载时间从 10 分钟降到 2 分钟', '加载时间从 10 分钟降到 2 分钟，但选审批时间', '10 → 2 分钟或 5 天', '加载时间 10 → 2 分钟', '从 10 分钟降到 2 分钟', '不是 2，3 分钟', '不是 2 分钟', '别选 2 分钟', '不选加载时间', '不要审批时间', '非加载时间', '2s', '2秒', '第一个', '第一项', '第二个', '前者', '后者', '加载时间？', '2？', '①', '2²', '也许加载时间', '加载时间和审批时间', '加载时间 5 天', '时间', '2 分钟吧'],
  en: ['2,000 minutes', '2,000', '2,00 minutes', '2000 minutes', '2 years', '2 days', '2 people', '2nd', 'today', 'daytime', 'minutes or days', 'both', '10 minutes', '2.5 minutes', '2 minutes or 5 days', 'loading time 5 days', 'the 2-minute one', '-2 minutes', '1/2 minutes', '2-3 minutes', '$2',
    'not loading time from 10 minutes to 2 minutes', 'Loading time fell from 10 minutes to 2 minutes, but choose approval time', '10 → 2 minutes or 5 days', 'loading time 10 → 2 minutes', 'from 10 to 2 minutes', 'not 2, 3 minutes', 'not 2', 'no, 2 minutes', "isn't loading time", 'not loading time, approval time', 'not approval', '2s', '2 s', '2m', 'first', 'second', 'the second one', 'loading time?', '2 minutes?', 'but loading time', 'loading time or approval time', 'maybe loading', 'time', 'times'],
};
const CLEAR = {
  zh: [['2', 0], ['2.0 分钟', 0], ['２分钟', 0], ['2分钟。', 0], ['两分钟', 0], ['2 min', 0], ['分钟', 0], ['加载', 0], ['加载时间', 0], [' 加载 时间！', 0], ['5天', 1], ['5', 1], ['天', 1], ['审批时间', 1]],
  en: [['2', 0], ['2.0 minutes', 0], ['2 min', 0], ['2mins', 0], ['Two minutes.', 0], ['minutes', 0], ['Loading time', 0], ['the loading time', 0], ['loading times', 0], ['5 days', 1], ['5天', 1], ['approval', 1]],
};
for (const lang of /** @type {const} */ (['zh', 'en'])) {
  test(`only a reply that is exactly one metric picks it (${lang})`, async ({ page }) => {
    await openApp(page);
    const reply = (text) => page.evaluate(([lang, outcome, text]) => {
      Object.assign(state, { lang, brief: '', found: { outcome: { text: outcome } }, followups: [], skippedFollowups: [], scenes: null });
      addFollowups(metricFollowup()); state.followups[0].text = text;
      const d = new DOMParser().parseFromString(presentationHTML(), 'text/html');
      return { stat: storyMetric(getScenes().find(s => s.job === 'outcome')) || (openItems().followups ? t('[请选择指标]', '[Choose a metric]') : resultNumbers.needed()), takeaway: threeDraft()[2], open: openItems().followups, body: foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text };
    }, [lang, TWO[lang], text]);
    const stats = lang === 'zh' ? ['10 → 2 分钟', '8 → 5 天'] : ['10 → 2 minutes', '8 → 5 days'];
    for (const text of UNCLEAR[lang]) expect(await reply(text), text).toEqual({ stat: GAP[lang], takeaway: '', open: 1, body: TWO[lang] });
    for (const [text, i] of CLEAR[lang]) expect(await reply(text), String(text)).toMatchObject({ stat: stats[i], open: 0, body: TWO[lang] });
  });

  test(`grouped thousands in the metric itself (${lang})`, async ({ page }) => {
    await openApp(page);
    const zh = lang === 'zh', outcome = zh ? '服务器成本从 9,000 元降到 2,000 元。人力成本从 8 天降到 2 天。' : 'Loading time fell from 9,000 ms to 2,000 ms. Approval time fell from 8 days to 2 days.';
    for (const [text, stat] of zh ? [['2000 元', '9,000 → 2,000 元'], ['2,000', '9,000 → 2,000 元'], ['2', '8 → 2 天']] : [['2000ms', '9,000 → 2,000 ms'], ['2,000', '9,000 → 2,000 ms'], ['2', '8 → 2 days']]) {
      await ask(page, lang, outcome); await composer(page, text);
      expect(await storySelection(page), text).toEqual([stat]);
    }
  });

  for (const all of [true, false]) test(`an unclear reply stays open everywhere, then a clear one closes it (${lang}, ${all ? 'list' : 'one question'})`, async ({ page }) => {
    await openApp(page);
    const zh = lang === 'zh', guide = page.locator('#content .lumi-guide');
    await ask(page, lang, TWO[lang]);
    await page.evaluate((all) => { state.lessonAll = all; render(); }, all);
    await composer(page, zh ? '今天' : 'today');
    await expect(guide).toContainText(zh ? '请选择一项变化。' : 'Choose a result.');
    await expect(page.locator('#content [data-action="fuSkip:0"]')).toHaveCount(1);
    // One way to leave it: Skip. The feedback's own "Leave it" would say the same thing.
    await expect(page.locator('#content .lumi-fb [data-action="fbAdd:fu0"]')).toHaveCount(1);
    await expect(page.locator('#content [data-action="fbSkip"]')).toHaveCount(0);
    if (all) {
      await expect(page.locator('#content .fu-head .section-count')).toHaveText(zh ? '1 个待回答' : '1 open');
      await expect(page.locator('#content .fu-list .f-status')).toHaveText(zh ? '待回答' : 'Open');
    }
    expect(await page.evaluate(() => { state.gapsAccepted = true; const done = isDone('story'); state.gapsAccepted = false; return [openItems().followups, publishSignals().ready ?? false, done]; })).toEqual([1, false, false]);
    // The question is still the current one, so the next reply answers it.
    await composer(page, zh ? '审批时间' : 'approval time');
    await expect(guide).toContainText(zh ? 'Lumi 问的都答完了。' : 'No more questions.');
    if (all) await expect(page.locator('#content .fu-head .section-count')).toHaveText(zh ? '0 个待回答' : '0 open');
    expect(await storySelection(page)).toEqual([zh ? '8 → 5 天' : '8 → 5 days']);
  });

  test(`the goal is read from all of the notes, however long (${lang})`, async ({ page }) => {
    await openApp(page);
    const zh = lang === 'zh', goal = zh ? '目标是缩短加载时间。' : 'Our goal was to reduce loading time.';
    const outcome = zh ? TWO.zh.replace('审批', '最终审批') : TWO.en.replace('Approval', 'Finally, approval');
    for (const n of [59999, 60000, 60001, 65000, 1000000]) {
      expect(await page.evaluate(([lang, goal, outcome, n]) => {
        Object.assign(state, { lang, brief: ('x\n'.repeat(14998) + goal + '\n' + 'y\n'.repeat(500000)).slice(0, n), found: { outcome: { text: outcome } }, followups: [], skippedFollowups: [], scenes: null });
        return [storyMetric(getScenes().find((s) => s.job === 'outcome')), threeDraft()[2].includes('10')];
      }, /** @type {[string, string, string, number]} */ ([lang, goal, outcome, n])), String(n)).toEqual([zh ? '10 → 2 分钟' : '10 → 2 minutes', true]);
    }
  });
}

// An answer belongs to the metric it was given for. Editing the outcome keeps it there or asks again; it never moves.
for (const lang of /** @type {const} */ (['zh', 'en'])) test(`editing the outcome never moves an answer to another metric (${lang})`, async ({ page }) => {
  await openApp(page);
  const zh = lang === 'zh', [a, b] = TWO[lang].split(/(?<=[。.]) ?(?=[A\u5ba1])/), load = zh ? '10 → 2 分钟' : '10 → 2 minutes', two = (x) => x.replace(/5(?= ?(?:天|days))/, '2'), three = (x) => x.replace(/2(?= ?(?:分钟|minutes))/, '3');
  expect(a + b).toContain(zh ? '审批' : 'Approval');
  const edit = async (reply, outcome) => {
    await ask(page, lang, TWO[lang]); await composer(page, reply);
    await page.evaluate((text) => { state.editing = 'outcome'; render(); /** @type {HTMLTextAreaElement} */ (document.querySelector('#content .inline-edit')).value = text; saveInline('outcome'); }, outcome);
    return { stat: (await storySelection(page))[0], open: await page.evaluate(() => openItems().followups) };
  };
  const swapped = b + ' ' + a, name = zh ? '加载时间' : 'loading time', unit = zh ? '分钟' : 'minutes', open = { stat: GAP[lang], open: 1 };
  // Order does not matter.
  for (const reply of [name, '2', '2 ' + unit, unit]) expect(await edit(reply, swapped), reply).toEqual({ stat: load, open: 0 });
  for (const reply of zh ? ['第一项', '第一个'] : ['first', 'the first one']) { expect(await edit(reply, TWO[lang]), reply).toEqual(open); expect(await edit(reply, swapped), reply).toEqual(open); }
  // The number 2 now belongs to the other metric: ask again, with the new numbers in the question.
  const moved = three(a) + ' ' + two(b);
  expect(await edit('2', moved)).toEqual(open);
  await expect(page.locator('#content .fu-list .f-q')).toContainText(zh ? '8 → 2 天' : '8 → 2 days');
  await page.locator('#content .fu-list li').click();
  await composer(page, '3');
  expect(await storySelection(page)).toEqual([zh ? '10 → 3 分钟' : '10 → 3 minutes']);
  // A name still says which one.
  expect(await edit(name, moved)).toEqual({ stat: zh ? '10 → 3 分钟' : '10 → 3 minutes', open: 0 });
  // Both now end at 2, but only loading did when 2 was given: it stays. If the metric is gone, the only one left is the result.
  expect(await edit('2', a + ' ' + two(b))).toEqual({ stat: load, open: 0 });
  expect((await edit(name, b)).stat).toBe(zh ? '8 → 5 天' : '8 → 5 days');
});

// Where the goal sits in a long line must not matter: no cut may fall between the goal word and the metric.
for (const lang of /** @type {const} */ (['zh', 'en'])) test(`a goal counts wherever it is in a long line (${lang})`, async ({ page }) => {
  await openApp(page);
  const zh = lang === 'zh', goal = zh ? ' 目标是缩短加载时间。' : ' Our goal was to reduce loading time.', outcome = zh ? TWO.zh.replace('审批', '最终审批') : TWO.en.replace('Approval', 'Finally, approval');
  const wrong = await page.evaluate(([lang, goal, outcome]) => {
    const out = [], want = /10 → 2/;
    const offsets = [0, 999, 59990, 499996, 999980]; for (let n = 4960; n <= 5010; n++) offsets.push(n);
    for (const n of offsets) for (const tail of ['', 'y'.repeat(6000)]) {
      Object.assign(state, { lang, brief: 'x'.repeat(n) + goal + tail, found: { outcome: { text: outcome } }, followups: [], skippedFollowups: [], scenes: null });
      if (!want.test(storyMetric(getScenes().find((s) => s.job === 'outcome')))) out.push(n);
    }
    // The change itself, too: no cut inside "from 10 minutes to 2 minutes".
    for (const n of offsets) { Object.assign(state, { lang, brief: 'x'.repeat(n) + ' ' + outcome.split(/(?<=。|\.) ?/)[0], found: {}, scenes: null }); if (!want.test(storyMetric(getScenes().find((s) => s.job === 'outcome')))) out.push('change ' + n); }
    return out;
  }, [lang, goal, outcome]);
  expect(wrong).toEqual([]);
});

test('a goal with a negation never picks the metric it rules out', async ({ page }) => {
  await openApp(page);
  for (const [lang, goal, stat] of [
    ['en', 'Our goal was never to reduce loading time.'], ['en', "Our goal didn't include loading time."], ['en', 'Our goal was no longer loading time.'], ['en', 'The target was anything except loading time.'], ['en', 'Our goal was to reduce approval time instead of loading time.'],
    ['zh', '目标从来没有包括加载时间。'], ['zh', '目标不包括加载时间。'], ['zh', '目标是审批时间而非加载时间。'], ['zh', '我们不希望只缩短加载时间。'], ['zh', '目标是除了加载时间以外的。'],
    // The other clause, a limit and words that only look negative still count.
    ['en', 'Our goal was to reduce approval time, not loading time.', '8 → 5 days'], ['en', 'Our goal was an approval time of no more than 5 days.', '8 → 5 days'], ['zh', '目标是缩短审批时间，不是加载时间。', '8 → 5 天'], ['zh', '目标是让审批时间不超过 5 天。', '8 → 5 天'], ['zh', '我们非常希望缩短审批时间。', '8 → 5 天'],
  ]) for (const inOutcome of [false, true]) {
    const got = await page.evaluate(([lang, goal, outcome]) => { Object.assign(state, { lang, brief: goal, found: { outcome: { text: outcome } }, followups: [], skippedFollowups: [], scenes: null }); return storyMetric(getScenes().find((s) => s.job === 'outcome')); }, [lang, goal, inOutcome ? goal + ' ' + TWO[lang] : TWO[lang]]);
    expect(got, goal + (inOutcome ? ' (in the outcome)' : '')).toBe(stat || '');
  }
});

// Loading time was taken out of the goals, so no slide may show it: with a namesake Lumi asks, without one the number is a gap.
for (const lang of /** @type {const} */ (['zh', 'en'])) test(`a metric excluded from the goals is not highlighted (${lang})`, async ({ page }) => {
  await openApp(page);
  const zh = lang === 'zh', sp = zh ? '' : ' ', [loading, approval] = zh ? TWO.zh.split(/(?<=。)/) : TWO.en.split(/(?<=\.) /);
  const got = (brief, outcome) => page.evaluate(([lang, brief, outcome]) => {
    Object.assign(state, { lang, brief, found: outcome ? { outcome: { text: outcome } } : {}, followups: [], skippedFollowups: [], scenes: null });
    const asked = metricFollowup().length, d = new DOMParser().parseFromString(presentationHTML(), 'text/html');
    return { asked, takeaway: threeDraft()[2], stat: storyMetric(getScenes().find(s => s.job === 'outcome')) || (metricFollowup().length ? t('[请选择指标]', '[Choose a metric]') : resultNumbers.needed()) };
  }, [lang, brief, outcome]);
  for (const goal of zh ? [
    '加载时间已从目标中排除。', '我们把加载时间排除在目标之外。', '目标中剔除了加载时间。', '加载时间不在目标里。', '加载时间不是我们的目标。',
    '我们明确把加载时间从本期目标中移除。', '我们明确把加载速度从本期目标中移除。', '加载时间已从本期目标中移除。', '我们从本期目标中移除了加载时间。',
    '加载时间不计入本期目标。', '加载时间未纳入本期目标。', '我们把加载时间从本期目标中去掉了。', '我们不把加载时间计入本期目标。',
  ] : [
    'Loading time was excluded from our goals.', 'We excluded loading time from our goals.', 'Loading time was out of scope for our goals.', 'Loading time was not part of our goals.', "Loading time wasn't a goal.",
    'We left loading time out of our goals.', 'The team left loading speed out of our goals.', 'We ruled loading time out of our goals.', 'We kept loading time out of our goals.',
    'We removed loading time from our goals.', 'The team dropped loading speed from our pilot goals.', 'We did not count loading time in our goals.', "Loading time wasn't included in our goals.", "Loading time wasn't a pilot goal.",
  ]) {
    const gap = { takeaway: '', stat: GAP[lang] };
    expect(await got([goal, loading, approval].join(sp)), goal).toEqual({ asked: 1, ...gap });
    expect(await got(goal, TWO[lang]), goal + ' (changes in the outcome)').toEqual({ asked: 1, ...gap });
    expect(await got([goal, loading].join(sp)), goal + ' (the only metric)').toEqual({ asked: 0, takeaway: '', stat: zh ? '[待补数字]' : '[number needed]' });
    expect(await got(goal, loading), goal + ' (the only metric in the outcome)').toEqual({ asked: 0, takeaway: '', stat: zh ? '[待补数字]' : '[number needed]' });
    // Another metric that nothing rules out is the result.
    expect((await got([goal, loading, zh ? '错误率从 8% 降到 2%。' : 'Error rate fell from 8% to 2%.'].join(sp))).stat, goal).toBe('8% → 2%');
  }
  // Exact seconds/days phrasing across both Gather notes and outcome answer routes.
  const secLoad = zh ? '加载时间从 16 秒降到 4 秒。' : 'Loading time fell from 16 seconds to 4 seconds.';
  const dayApprove = zh ? '审批时间从 9 天降到 3 天。' : 'Approval time fell from 9 days to 3 days.';
  for (const goal of zh ? ['我们明确把加载时间从本期目标中移除。', '加载时间已从本期目标中剔除。'] : ['We left loading time out of our goals.', 'The team left loading speed out of our goals.']) {
    expect(await got([goal, secLoad, dayApprove].join(sp)), goal + ' (Gather)').toEqual({ asked: 1, takeaway: '', stat: GAP[lang] });
    expect(await got(goal, [secLoad, dayApprove].join(sp)), goal + ' (outcome)').toEqual({ asked: 1, takeaway: '', stat: GAP[lang] });
  }
  // The other metric is the goal; and 排除, exclude in a goal that takes nothing out.
  const picks = zh ? [['加载时间已从目标中排除，目标是缩短审批时间。', TWO.zh, '8 → 5 天'], ['目标是缩短故障排除时间。', '故障排除时间从 10 小时降到 2 小时。', '10 → 2 小时']]
    : [['Loading time was excluded from our goals. Our goal was to cut approval time.', TWO.en, '8 → 5 days'], ['Our goal was to reduce loading time without excluding anyone.', loading, '10 → 2 minutes']];
  for (const [goal, outcome, stat] of picks) expect(await got(goal, outcome), goal).toMatchObject({ asked: 0, stat });
});

for (const lang of /** @type {const} */ (['zh', 'en'])) test(`the question goes once its metrics are replaced (${lang})`, async ({ page }) => {
  await openApp(page);
  const zh = lang === 'zh', errors = zh ? '错误率从 8% 降到 2%。' : 'Error rate fell from 8% to 2%.', questions = page.locator('#content .fu-list .f-q'), metric = questions.filter({ hasText: zh ? '结果页要突出哪项变化' : 'Which change should the result slide' });
  const edit = (text) => page.evaluate((text) => { state.editing = 'outcome'; render(); /** @type {HTMLTextAreaElement} */ (document.querySelector('#content .inline-edit')).value = text; saveInline('outcome'); }, text);
  const open = () => page.evaluate(() => openItems().followups);
  // Unanswered, answered and skipped: each time the question goes, and another question keeps its answer and the focus.
  for (const how of ['open', 'answered', 'skipped']) {
    await ask(page, lang, TWO[lang]);
    await page.evaluate(() => { state.followups.push({ parent: 'wisdom', q: 'Other?', text: '' }); state.focus = 'fu1'; render(); });
    await expect(metric).toHaveCount(1);
    if (how === 'answered') await page.evaluate((x) => { state.followups[0].text = x; render(); }, zh ? '加载时间' : 'loading time');
    if (how === 'skipped') await page.evaluate(() => { skipFollowup(0); state.focus = 'fu0'; render(); });
    await edit(errors);
    await expect(metric, how).toHaveCount(0);
    await expect(questions, how).toHaveText(['Other?']);
    expect(await page.evaluate(() => [state.focus, state.skippedFollowups.length]), how).toEqual(['fu0', 0]);
    expect(await open(), how).toBe(1);
    expect(await storySelection(page), how).toEqual(['8% → 2%']);
  }
  // Notes changed on another page: step 5 does not count the old question either.
  await ask(page, lang, TWO[lang]);
  expect(await open()).toBe(1);
  await page.evaluate((x) => { state.found = {}; state.brief = x; state.page = 'publish'; render(); }, errors);
  expect(await open()).toBe(0);
});

// An exclusion only concerns what it excludes: weekends, holidays, outliers or test users left out of a measure say nothing against the measure.
for (const lang of /** @type {const} */ (['zh', 'en'])) test(`an exclusion of a period, a group or a condition leaves the goal as it is (${lang})`, async ({ page }) => {
  await openApp(page);
  const zh = lang === 'zh', sp = zh ? '' : ' ', [loading, approval] = zh ? TWO.zh.split(/(?<=。)/) : TWO.en.split(/(?<=\.) /), errors = zh ? '错误率从 8% 降到 2%。' : 'Error rate fell from 8% to 2%.';
  const load = zh ? '10 → 2 分钟' : '10 → 2 minutes', approve = zh ? '8 → 5 天' : '8 → 5 days';
  const got = (...lines) => page.evaluate(([lang, brief]) => {
    Object.assign(state, { lang, brief, found: {}, followups: [], skippedFollowups: [], scenes: null });
    const asked = metricFollowup().length, d = new DOMParser().parseFromString(presentationHTML(), 'text/html');
    return { asked, takeaway: !!threeDraft()[2], stat: storyMetric(getScenes().find(s => s.job === 'outcome')) || (metricFollowup().length ? t('[请选择指标]', '[Choose a metric]') : resultNumbers.needed()) };
  }, [lang, lines.join(sp)]);
  const gotOutcome = (brief, ...lines) => page.evaluate(([lang, brief, outcome]) => {
    Object.assign(state, { lang, brief, found: { outcome: { text: outcome } }, followups: [], skippedFollowups: [], scenes: null });
    const asked = metricFollowup().length, d = new DOMParser().parseFromString(presentationHTML(), 'text/html');
    return { asked, takeaway: !!threeDraft()[2], stat: storyMetric(getScenes().find(s => s.job === 'outcome')) || (metricFollowup().length ? t('[请选择指标]', '[Choose a metric]') : resultNumbers.needed()) };
  }, [lang, brief, lines.join(sp)]);
  const picked = (stat) => ({ asked: 0, takeaway: true, stat });
  for (const goal of zh ? [
    '目标是缩短审批时间（不含周末）。', '目标是缩短审批时间（不计周末）。', '目标是缩短审批时间（不计入周末）。', '目标是缩短审批时间（不计算周末）。',
    '目标是缩短审批时间（未计周末）。', '目标是缩短审批时间（不统计周末）。', '目标是缩短审批时间（不考虑周末）。', '目标是缩短审批时间（周末不计）。', '目标是缩短审批时间（非周末）。',
    '目标是缩短审批时间，不包括节假日。', '目标是缩短审批时间（排除测试用户）。', '目标是缩短审批时间，周末不算在内。', '目标是缩短审批时间，把节假日排除在外。', '目标是缩短审批时间，除周末以外。',
    '除了周末，目标是缩短审批时间。', '目标是剔除异常值后缩短审批时间。', '目标是缩短不含周末的审批时间。', '目标是缩短不计周末的审批时间。', '周末不在目标范围内，目标是缩短审批时间。',
    '目标是缩短审批时间，不包含加载时间的异常值。', '目标是缩短审批时间，不含周末审批时间。', '我们把周末从审批时间目标中移除。',
  ] : [
    'Our goal was to reduce approval time excluding weekends.', 'Our goal was to reduce approval time (excluding weekends and holidays).', 'Our goal was to reduce approval time, not including test users.', 'Our goal was to reduce approval time, not counting holidays.', 'Our goal was approval time with weekends excluded.',
    'Our goal was to reduce approval time (without weekends).', 'Our goal was to reduce approval time, without counting weekends.', 'Our goal was to reduce approval time (weekends not counted).', 'Our goal was to reduce approval time (no weekends).', 'Our goal was to reduce approval time, leaving weekends out.',
    'We left weekends out of our approval time goal.', 'We removed weekends from our approval time goal.', 'We excluded weekends from our approval time goal.', 'We did not include weekends in our approval time goal.',
    'Our goal was to cut approval time for all users except test users.', 'Excluding outliers, our goal was to reduce approval time.', 'Our goal was to exclude outliers and reduce approval time.', 'Weekends were excluded from our approval time goal.', 'Our goal was to reduce approval time without excluding anyone.',
    'Our goal was to reduce approval time excluding loading time outliers.', 'Our goal was to reduce approval time excluding approval time on weekends.',
  ]) {
    expect(await got(goal, approval), goal).toEqual(picked(approve));
    expect(await got(goal, approval, errors), goal + ' (with an error rate)').toEqual(picked(approve));
    expect(await got(goal, loading, approval), goal + ' (with another time)').toEqual(picked(approve));
    expect(await got(goal, approval, loading), goal + ' (the other order)').toEqual(picked(approve));
    expect(await got(goal, loading), goal + ' (only another time)').toEqual(picked(load));
    expect(await gotOutcome(goal, approval, errors), goal + ' (outcome, with an error rate)').toEqual(picked(approve));
    expect(await gotOutcome(goal, loading, approval), goal + ' (outcome, with another time)').toEqual(picked(approve));
  }
  // Weekend qualifiers next to the exact 9 -> 3 / 7% -> 1% / 16 -> 4 figures, across Gather and outcome routes.
  const goalW = zh ? '目标是缩短审批时间（不计周末）。' : 'Our goal was to reduce approval time (without weekends).';
  const approveW = zh ? '审批时间从 9 天降到 3 天。' : 'Approval time fell from 9 days to 3 days.';
  const errW = zh ? '错误率从 7% 降到 1%。' : 'Error rate fell from 7% to 1%.';
  const loadW = zh ? '加载时间从 16 秒降到 4 秒。' : 'Loading time fell from 16 seconds to 4 seconds.';
  const statW = zh ? '9 → 3 天' : '9 → 3 days';
  for (const run of [(...a) => got(goalW, ...a), (...a) => gotOutcome(goalW, ...a)]) {
    expect(await run(approveW, errW)).toEqual(picked(statW));
    expect(await run(loadW, approveW)).toEqual(picked(statW));
    expect(await run(approveW)).toEqual(picked(statW));
  }
  // The qualifier next to the numbers is no part of the metric's name either.
  for (const metric of zh ? ['审批时间（不含周末）从 8 天降到 5 天。', '审批时间（不计周末）从 8 天降到 5 天。'] : ['Approval time excluding weekends fell from 8 days to 5 days.', 'Approval time (without weekends) fell from 8 days to 5 days.']) {
    expect(await got(zh ? '目标是缩短审批时间。' : 'Our goal was to reduce approval time.', loading, metric), metric).toEqual(picked(approve));
  }
  // Part of a metric left out is not the metric left out.
  for (const goal of zh ? ['周末的加载时间已从目标中排除。', '目标不包括加载时间的异常值。', '目标不包括周末。', '周末的加载时间已从本期目标中移除。', '我们把加载时间的异常值从本期目标中移除。', '我们把游客从加载时间目标中移除。']
    : ['Loading time on weekends was excluded from our goals.', 'Our goals excluded loading time outliers.', 'Our goals excluded weekends.', 'We left loading time on weekends out of our goals.', 'We left loading time outliers out of our goals.', 'We left guest users out of our loading time goal.']) {
    expect(await got(goal, loading), goal).toEqual(picked(load));
    expect(await gotOutcome(goal, loading), goal + ' (outcome)').toEqual(picked(load));
  }
  // The metric itself, under its name or a clear synonym, alone or in a list: ruled out, while the goal beside it stands.
  for (const goal of zh ? ['加载速度已从目标中排除。', '目标不包括周末和加载时间。', '加载时间和审批时间已从目标中排除。', '目标是提高速度，加载时间除外。'] : ['Loading speed was excluded from our goals.', 'Our goals excluded weekends and loading time.', 'Loading time, approval time and cost were excluded from our goals.', 'Our goals were set with loading time excluded.']) {
    expect(await got(goal, loading), goal).toEqual({ asked: 0, takeaway: false, stat: zh ? '[待补数字]' : '[number needed]' });
    expect((await got(goal, loading, approval)).asked, goal).toBe(1);
  }
  expect(await got(zh ? '目标是缩短审批时间，不包括加载时间。' : 'Our goal was to reduce approval time, excluding loading time.', approval, loading)).toEqual(picked(approve));
});

test('exclusion words in very long notes are read quickly', async ({ page }) => {
  await openApp(page);
  const slow = await page.evaluate(() => ['从', '不含', '不计', '排除', '移除', '时间', '目标是', '除了时间', 'excluding ', 'was excluded ', 'left ', 'removed ', 'without ', 'time ', 'quickly ', 'goal was ', 'except time and '].map((x) => {
    const brief = 'goal 目标 ' + x.repeat(Math.ceil(300000 / x.length)) + ' excluded 排除'; Object.assign(state, { lang: 'en', brief, found: {}, followups: [], skippedFollowups: [], scenes: null });
    const start = performance.now(); getScenes(); return [x, Math.round(performance.now() - start)];
  }).filter(([, ms]) => ms > 3000));
  expect(slow).toEqual([]);
});
