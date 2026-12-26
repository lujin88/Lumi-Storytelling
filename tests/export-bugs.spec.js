// @ts-check
// Three bugs from the simulated end-to-end run (26 Dec 2026): result number, takeaways, readiness and the project file.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const NOTES = [
  '访谈复盘会上，研究员说每次核对一条引语要翻找录音，平均花 12 分钟。',
  '产品经理希望先做自动摘要，担心逐条标注来源会拖慢研究员整理笔记。',
  '我们起初以为摘要写得慢，跟看 5 位研究员后才发现，时间花在来回拖动进度条找原话。',
  '我决定先让引语自动带上时间戳，点击就能回听，放弃本期自动摘要。',
  '两周试用中，同一组 5 人核对一条引语的平均时间从 12 分钟降到 3 分钟。',
  '下次我会先跟看一次完整的核对过程，再决定要自动化哪一步。',
];
const IDS = ['stake', 'challenge', 'reframe', 'decision', 'outcome', 'wisdom'];

test.describe('result slide number', () => {
  const cases = [
    // [title, body, shown]
    ['核对时间从 12 分钟降到 3 分钟', '同一组 5 位研究员\n两周试用，按每条引语计时', '12 → 3 分钟'],
    ['核对引语快多了', '5 位研究员参与\n从 12 分钟降到 3 分钟', '12 → 3 分钟'],
    ['从三天缩短到四小时', '5 位研究员', '三天 → 四小时'],
    ['完成率由 40% 提升至 65%', '访谈了 8 人', '40% → 65%'],
    ['等待从 4.5 小时减少到 2 小时', '', '4.5 → 2 小时'],
    ['核对时间减少了 40%', '5 位研究员', '40%'],
    ['5 位研究员，时间降到 3 分钟', '', '3 分钟'],
    ['第一版改成两个步骤，耗时少了 20%', '', '20%'],
    ['访谈了 5 到 8 位研究员，效率提升 3 倍', '', '3 倍'],
    ['从 12 分钟降到 [待补]', '', ''],
    ['Checking a quote went from 12 minutes to 3 minutes', '5 researchers\nTwo-week pilot', '12 → 3 minutes'],
    ['Quotes are quick to check', '5 researchers\nCut from 12 to 3 minutes', '12 → 3 minutes'],
    ['Three days became four hours', '5 researchers', 'Three days → four hours'],
    ['Completion rose from 40% to 65%', '8 interviews', '40% → 65%'],
    ['Checking is 40% faster', '5 researchers', '40%'],
    ['Reduced review time by 9 minutes', '5 researchers', '9 minutes'],
    ['Pilot ran from 2023 to 2025 and cut review time by 30%', '', '30%'],
  ];
  test('shows the outcome, not the first number', async ({ page }) => {
    const errors = await openApp(page);
    const got = await page.evaluate((cs) => cs.map(([title, body]) => statFrom(title, body)), cases);
    expect(got).toEqual(cases.map((c) => c[2]));
    expect(errors).toEqual([]);
  });

  for (const lang of ['zh', 'en']) test(`the rendered slide uses it (${lang})`, async ({ page }) => {
    await openApp(page);
    const stat = await page.evaluate((lang) => {
      state.lang = lang;
      const d = document.createElement('div');
      d.innerHTML = slideHTML({ type: 'number', job: 'outcome', ev: 'stated', zh: '核对时间从 12 分钟降到 3 分钟', zhp: '同一组 5 位研究员', en: 'Checking fell from 12 minutes to 3 minutes', enp: '5 researchers' }, 4);
      return d.querySelector('.stat').textContent;
    }, lang);
    expect(stat).toBe(lang === 'zh' ? '12 → 3 分钟' : '12 → 3 minutes');
  });
});

test.describe('takeaways', () => {
  const setAnswers = (page, lang, found) => page.evaluate(([lang, found]) => {
    state.lang = lang; state.found = Object.fromEntries(Object.entries(found).map(([k, text]) => [k, { text }])); return threeDraft();
  }, /** @type {const} */ ([lang, found]));

  test('Chinese: 我们 stays whole, a leading 我 goes, and the result keeps the change', async ({ page }) => {
    await openApp(page);
    const d = await setAnswers(page, 'zh', { reframe: NOTES[2], decision: NOTES[3], outcome: NOTES[4] });
    expect(d[0]).toMatch(/^我能看清真正的问题：我们起初以为/);
    expect(d[1]).toMatch(/^我敢取舍：决定先让引语/);
    expect(d[2]).toBe('我能拿到结果：平均时间从 12 分钟降到 3 分钟');
    expect((await setAnswers(page, 'zh', { outcome: '等待从 4.5 小时降到 2 小时。' }))[2]).toBe('我能拿到结果：等待从 4.5 小时降到 2 小时');
  });

  test('English: only the word I goes, and the result keeps the change', async ({ page }) => {
    await openApp(page);
    const d = await setAnswers(page, 'en', { reframe: 'It was hand-offs.', decision: 'I dropped auto-summary.', outcome: 'In a two-week pilot, the same five people went from 12 minutes to 3 minutes per quote.' });
    expect(d).toEqual(['I find the real problem: It was hand-offs', 'I make the trade-off: dropped auto-summary', 'I deliver: from 12 minutes to 3 minutes']);
  });

  test('without Claude, the result draft picks the change, not the first sentence with a number', async ({ page }) => {
    await openApp(page);
    const out = await page.evaluate((notes) => { state.lang = 'zh'; state.brief = notes; return [foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text, threeDraft()[2]]; }, NOTES.join('\n'));
    expect(out).toEqual([NOTES[4], '我能拿到结果：平均时间从 12 分钟降到 3 分钟']);
  });

  test('a drafted takeaway follows its answer; one the user wrote stays, also after a reload', async ({ page }) => {
    await openApp(page);
    const step = (outcome) => page.evaluate((outcome) => { state.found.outcome = { text: outcome }; ensureThreeDraft(); persist(); return [...state.three]; }, outcome);
    await page.evaluate(() => { state.lang = 'zh'; state.found = { decision: { text: '我决定先做回听。' } }; });
    expect((await step('核对要 12 分钟。'))[2]).toBe('我能拿到结果：核对要 12 分钟');
    await page.reload();
    expect((await step(NOTES[4]))[2]).toBe('我能拿到结果：平均时间从 12 分钟降到 3 分钟');
    await page.evaluate(() => { state.three[2] = '我让核对快了四倍'; });
    expect((await step('核对只要 3 分钟。'))[2]).toBe('我让核对快了四倍');
  });
});

/** Every answer, slide and step 4 answer filled, nothing open. */
async function finished(page, lang = 'zh') {
  const errors = await openApp(page);
  await page.evaluate(([notes, ids, lang]) => {
    state.lang = lang; state.purpose = 'interview'; state.duration = '10';
    state.found = Object.fromEntries(ids.map((id, i) => [id, { text: notes[i] }]));
    state.scenes = null;
    getScenes().forEach((s, i) => { s.zhb = s.enb = i ? '所以' : ''; state.defend[i] = '我跟看了 5 位研究员，回答 ' + i; });
    go('publish');
  }, /** @type {const} */ ([NOTES, IDS, lang]));
  return errors;
}
const h1 = (page) => page.locator('#content h1');
const detail = (page) => page.locator('#content .lesson-detail');

test.describe('download readiness', () => {
  test('ready only when nothing is open', async ({ page }) => {
    const errors = await finished(page);
    await expect(h1(page)).toHaveText('你的故事，准备好了。');
    expect(errors).toEqual([]);
  });

  for (const [lang, want] of Object.entries({
    zh: { fu: ['还差 1 个追问。', '第 2 步还有 1 个追问没答。现在就能下载，补完再下载一次。', '1 个追问'], gap: ['还差 2 个待补的回答。', '第 4 步有 2 个回答写着 [待补]。现在就能下载，补完再下载一次。', '2 个回答待补'], both: '还差 1 个追问、2 个待补的回答。' },
    en: { fu: ['Still to do: 1 follow-up.', 'Step 2 has 1 open follow-up. Download now, and again when you’re done.', '1 follow-up'], gap: ['Still to do: 2 answers with gaps.', 'Step 4 has 2 answers marked [Needed]. Download now, and again when you’re done.', '2 answers with gaps'], both: 'Still to do: 1 follow-up, 2 answers with gaps.' },
  })) {
    const gap = lang === 'zh' ? '[待补]' : '[Needed]';
    const open = (page) => page.evaluate(() => { state.followups = [{ parent: 'outcome', q: '从哪个动作开始计时？', text: '' }]; render(); });
    const gaps = (page) => page.evaluate((gap) => { state.defend[4] += gap; state.defend[5] += gap; render(); }, gap);
    const check = async (page, [title, text, badge]) => {
      await expect(h1(page)).toHaveText(title);
      await expect(detail(page)).toHaveText(text);
      await expect(page.locator('.dl-ready')).toHaveText(badge);
      await expect(page.locator('.pkg-download')).toBeEnabled();
    };
    test(`an unanswered step 2 follow-up is named (${lang})`, async ({ page }) => { await finished(page, lang); await open(page); await check(page, want.fu); });
    test(`gaps inside step 4 answers are named (${lang})`, async ({ page }) => { await finished(page, lang); await gaps(page); await check(page, want.gap); });
    test(`both are named, and the page fits at 390 (${lang})`, async ({ page }) => {
      await finished(page, lang); await open(page); await gaps(page);
      await expect(h1(page)).toHaveText(want.both);
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
  }

  test('leaving step 4 does not say every answer holds while one has a gap', async ({ page }) => {
    await finished(page);
    const leave = (gap) => page.evaluate((gap) => { state.defend[4] = '我跟看了 5 位研究员，计时方法是' + gap; state.defReviewPass = false; document.querySelector('#toast').textContent = ''; go('defend'); next(); return [state.page, document.querySelector('#toast').textContent]; }, gap);
    expect(await leave('[待补]')).toEqual(['publish', '']);
    expect(await leave('秒表')).toEqual(['publish', 'Lumi 看过了，回答都站得住。']);
  });

  test('a gap inside a step 2 answer counts too', async ({ page }) => {
    await finished(page);
    await page.evaluate(() => { state.found.wisdom.text += '[待补]'; render(); });
    await expect(detail(page)).toContainText('第 2 步有 1 个回答写着 [待补]。');
  });
});

test.describe('project file', () => {
  const KEEP = ['followups', 'defend', 'drafted', 'claudeScore', 'slidesDrafted', 'three', 'threeAuto', 'scenes', 'audience'];
  const snap = (page) => page.evaluate((keep) => JSON.parse(JSON.stringify(Object.fromEntries(keep.map((k) => [k, state[k]])))), KEEP);

  test('download, then import into a fresh browser: same follow-ups, answers, drafts and score', async ({ page, browser }) => {
    await finished(page);
    await page.evaluate((notes) => {
      state.brief = notes; state.audience = { interview: ['hr'] };
      state.drafted = { key: textKey(notes), items: { stake: notes.split('\n')[0] } };
      state.followups = [{ parent: 'outcome', q: '从哪个动作开始计时？', text: '' }, { parent: 'stake', q: '谁提出的？', text: '研究员。' }];
      state.defend[4] = '具体计时方法是[待补]。';
      state.claudeScore = { key: storyKey(), dims: { tension: 2, decision: 1, pivot: 2, signal: 2, afterlife: 0 } };
      state.slidesDrafted = slidesKey(); ensureThreeDraft(); render();
    }, NOTES.join('\n'));
    const before = await snap(page), title = await h1(page).innerText(), score = await page.evaluate(() => audit());
    expect(score.src).toBe('claude');
    const json = await page.evaluate(async () => { const f = {}; window.saveFile = async (b) => { f.t = await b.text(); }; await buildPackage(['lumi-project.json']); return f.t; });

    const other = await browser.newContext(), p2 = await other.newPage();
    const errors = await openApp(p2);
    await p2.evaluate((json) => { state.defend = { 0: 'previous project' }; importProject('<!-- LUMI_PROJECT\n' + json + '\nLUMI_PROJECT -->', 'x.lumi.md'); state.restoreOpen = false; go('publish'); }, json);
    expect(await snap(p2)).toEqual(before);
    expect(await p2.evaluate(() => audit())).toEqual(score);
    await expect(h1(p2)).toHaveText(title);
    expect(await p2.evaluate(() => storyboardMarkdown())).toContain('仅陈述');
    expect(errors).toEqual([]);
    await other.close();
  });

  test('an older or damaged file clears these fields instead of keeping the last project', async ({ page }) => {
    await finished(page);
    const got = await page.evaluate(() => {
      const read = () => JSON.stringify([state.followups, state.defend, state.drafted, state.claudeScore]), out = [];
      state.followups = [{ parent: 'stake', q: 'x', text: '' }];
      restoreProjectData({ brief: 'a' }, 'old'); out.push(read());
      restoreProjectData({ brief: 'a', followups: [{ parent: 'nope', q: 'x' }, null], defend: { a: 'x', 1: {} }, drafted: { items: {} }, claudeScore: { key: 'k', dims: { tension: '<b>' } } }, 'bad'); out.push(read());
      return out;
    });
    expect(got).toEqual(['[[],{},null,null]', '[[],{},null,null]']);
  });
});
