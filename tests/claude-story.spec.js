// @ts-check
// Task 15: Claude drafts the step 2 answers, reviews and scores them on Next, and drafts the
// step 4 answers. Claude is mocked with streamed replies and every other request is blocked,
// so no real key or network call is used.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { KEYS, CLAUDE, openWithKeys, fillStepOne, storyScore, fulfillClaude, clickSample } = require('./helpers');

const ROOT = path.resolve(__dirname, '..');
const prompt = (id) => fs.readFileSync(path.join(ROOT, 'prompts', id + '.md'), 'utf8').trim();
const example = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'prompts', 'examples', id + '.json'), 'utf8'));

/** Answer each Claude call by its system prompt; `outputs` maps prompt id to the reply. */
function claudeByPrompt(page, outputs, seen = []) {
  return page.route(CLAUDE, (route) => {
    const body = route.request().postDataJSON();
    const id = Object.keys(outputs).find((k) => body.system === prompt(k));
    seen.push({ id, body, headers: route.request().headers(), input: JSON.parse(body.messages[0].content) });
    return id ? fulfillClaude(route, outputs[id]) : route.abort();
  });
}

const rows = (page) => page.evaluate(() => Object.fromEntries(FOUNDATION.map((f) => [f.id, foundationValue(f)])));
const busyLine = (page) => page.locator('#footer #aiStatus');

async function openSample(page, ids = ['claude']) {
  const out = await openWithKeys(page, ids);
  await clickSample(page);
  return out;
}

test.describe('step 2 drafts', () => {
  test('Claude drafts from the notes; a quote not in the notes is dropped (example: draft-answers)', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors, logs } = await openWithKeys(page, ['claude']);
    const seen = [];
    await claudeByPrompt(page, { 'draft-answers': ex.modelOutput }, seen);
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(async () => (await rows(page)).stake.text).toBe(ex.expect.drafted.stake);
    const r = await rows(page);
    for (const [id, text] of Object.entries(ex.expect.drafted)) expect(r[id]).toEqual({ text, src: 'brief' });
    for (const id of ex.expect.missing) expect(r[id]).toEqual({ text: '', src: 'missing' });
    await page.click('[data-action="lessonAll"]');
    await expect(page.locator('.foundation-item .f-status.brief').first()).toHaveText('初稿');
    expect(seen).toHaveLength(1);
    const { body, headers, input } = seen[0];
    expect(headers['x-api-key']).toBe(KEYS.claude);
    expect(body.stream).toBe(true);
    expect(body.output_config.format.type).toBe('json_schema');
    expect(input.notes).toBe(ex.notes);
    expect(input.questions.map((q) => q.id)).toEqual(['stake', 'challenge', 'reframe', 'decision', 'outcome', 'wisdom']);
    // Drafts are kept for these notes: coming back doesn't call Claude again.
    await page.click('#sidebar [data-page="dump"]');
    await page.click('#sidebar [data-page="story"]');
    expect(seen).toHaveLength(1);
    expect(logs.join('\n')).not.toContain(KEYS.claude);
    expect(errors).toEqual([]);
  });

  test('a quote matches across whitespace and full-/half-width punctuation, and only then', async ({ page }) => {
    await openWithKeys(page, ['claude']);
    const notes = '研究负责人反对，他担心 AI 写的结论客户不信。以前要花三天：资料散落在「Notion」里。';
    const check = (quote) => page.evaluate(([q, n]) => quoted(q, n), [quote, notes]);
    expect(await check('研究负责人反对, 他担心AI写的结论客户不信.')).toBe(true);
    expect(await check('以前要花三天:资料散落在"Notion"里')).toBe(true);
    expect(await check('研究负责人同意，他担心 AI 写的结论客户不信。')).toBe(false);
    expect(await check('以前要花两天')).toBe(false);
    expect(await check('')).toBe(false);
    // Punctuation alone is in almost any notes; it is not a quote.
    expect(await check('。')).toBe(false);
    expect(await check('，「」')).toBe(false);
    expect(await check('三')).toBe(true);
  });

  test('without Claude, step 2 keeps the rule draft and makes no call', async ({ page }) => {
    const ex = example('draft-answers');
    await openWithKeys(page, []);
    let calls = 0;
    await page.route(CLAUDE, (route) => { calls++; return route.abort(); });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect(page.locator('.page-story')).toBeVisible();
    expect((await rows(page)).challenge.text).toBe('研究负责人反对，他担心 AI 写的结论客户不信。');
    expect(calls).toBe(0);
  });

  test('a failed draft shows one line on step 2 and keeps the rule draft', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors } = await openWithKeys(page, ['claude']);
    await page.route(CLAUDE, (route) => route.fulfill({ status: 529, json: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } }));
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect(page.locator('.connect-prompt[role="alert"]')).toContainText('Claude 暂时没有响应。过一会儿再试。');
    expect((await rows(page)).challenge.src).toBe('brief');
    expect(errors).toEqual([]);
  });
});

test.describe('step 2 review and score', () => {
  test('Next asks Claude for follow-ups and a score (examples: review-answers, score-story)', async ({ page }) => {
    const rv = example('review-answers'), sc = example('score-story');
    const { errors } = await openSample(page);
    await page.click('#sidebar [data-page="story"]');
    expect(await storyScore(page)).toBe(sc.expect.ruleTotal);
    const seen = [];
    await claudeByPrompt(page, { 'review-answers': rv.modelOutput, 'score-story': sc.modelOutput }, seen);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => page.evaluate(() => state.followups.map(({ parent, q }) => ({ parent, q })))).toEqual(rv.expect.followups);
    expect(seen.map((x) => x.id).sort()).toEqual(['review-answers', 'score-story']);
    for (const { body, input } of seen) {
      expect(body.stream).toBe(true);
      expect(input.answers).toHaveLength(6);
      expect(input.answers[0]).toEqual({ id: 'stake', question: expect.any(String), answer: expect.stringContaining('三天') });
    }
    // The follow-up is open, so the user stays on step 2 with it focused.
    await expect(page.locator('.page-story')).toBeVisible();
    expect(await page.evaluate(() => state.focus)).toBe('fu0');
    expect(await page.evaluate(() => state.claudeScore.dims)).toEqual(sc.expect.dims);
    expect(await storyScore(page)).toBe(sc.expect.total);
    // The answers themselves are untouched.
    expect(await page.evaluate(() => state.found.outcome.text)).toBe('试点四周后，从三天缩短到四小时；研究团队开始复用我们的模板。');
    // Once the text changes, the card falls back to the rule score until the next review.
    await page.evaluate(() => { state.found.wisdom.text += ' 下次我会先找反对的人聊。'; render(); });
    expect(await storyScore(page)).toBe(await page.evaluate(() => ruleAudit().total));
    expect(seen).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test('a dimension with nothing written scores 0 whatever Claude says; scores are whole numbers 0–2', async ({ page }) => {
    await openWithKeys(page, ['claude']);
    const values = { stake: '客户要等三天。', reframe: '', challenge: '', decision: '我放弃了全自动。', outcome: '', wisdom: '' };
    const dims = (list) => page.evaluate(([out, v]) => checkScore(out, v), [{ dims: list }, values]);
    const all = (score, quote) => ['tension', 'decision', 'pivot', 'signal', 'afterlife'].map((id) => ({ id, score, quote, reason: '' }));
    expect(await dims(all(2, '我放弃了全自动'))).toEqual({ tension: 0, decision: 2, pivot: 0, signal: 2, afterlife: 0 });
    expect(await dims(all(-3, '我放弃了全自动'))).toEqual({ tension: 0, decision: 0, pivot: 0, signal: 0, afterlife: 0 });
    expect(await dims(all(1.6, '我放弃了全自动'))).toEqual({ tension: 0, decision: 2, pivot: 0, signal: 2, afterlife: 0 });
    // A score with a quote that isn't in the answers is 0.
    expect(await dims(all(2, '我们提前两周上线'))).toEqual({ tension: 0, decision: 0, pivot: 0, signal: 0, afterlife: 0 });
    // A reply missing a dimension is not used at all.
    expect(await dims(all(2, '我放弃了全自动').slice(1))).toBeNull();
  });

  test('Lumi does not jump when the card switches from the rule score to a higher Claude score', async ({ page }) => {
    await openSample(page);
    await page.click('#sidebar [data-page="story"]');
    await page.evaluate(() => { state.found.challenge.text = '这件事很难，推进很慢。'; render(); });
    const rule = await storyScore(page);
    expect(rule).toBe(6);
    await expect.poll(() => page.evaluate(() => lumiAnim.state), { timeout: 5000 }).toBe('idle');
    await page.evaluate(() => { const set = lumiAnim.set.bind(lumiAnim); window.__sets = []; lumiAnim.set = (s) => { window.__sets.push(s); return set(s); }; });
    const dims = [['tension', '这件事很难'], ['decision', '代价是比纯自动慢一些'], ['pivot', '其实是步骤之间没人负责交接'], ['signal', '我放弃了全自动生成'], ['afterlife', '从三天缩短到四小时']].map(([id, quote]) => ({ id, score: 2, quote, reason: '' }));
    await claudeByPrompt(page, { 'review-answers': { followups: [{ id: 'challenge', question: '具体是谁觉得难？' }] }, 'score-story': { dims } });
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => storyScore(page)).toBe(10);
    expect(await page.evaluate(() => window.__sets)).not.toContain('jump');
  });

  test('the card says completeness until Claude reviews, and "not specific enough yet" only where the user wrote something', async ({ page }) => {
    const { errors } = await openSample(page);
    await page.click('#sidebar [data-page="story"]');
    const label = () => page.locator('.sc-label').innerText();
    const levels = async () => {
      if ((await page.locator('.score-card.open').count()) === 0) await page.click('.sc-head');
      return page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.sc-dims li')].map((li) => [li.querySelector('.sc-dn').textContent, li.querySelector('.sc-st').textContent])));
    };
    // Before review, a row the user left empty: the rule completeness lists all 6 questions with 已填 / 未填.
    await page.evaluate(() => { state.found.challenge.text = ''; render(); });
    expect(await page.evaluate(() => foundationValue(FOUNDATION.find((f) => f.id === 'challenge')).src)).toBe('missing');
    expect(await label()).toBe('完整度');
    await expect(page.locator('.sc-note')).toHaveText('只看完整度。点「下一步」后 Lumi 会细看');
    expect(await storyScore(page)).toBe(await page.evaluate(() => ruleAudit().total));
    expect(await levels()).toEqual({
      '为什么重要': '已填',
      '真正的问题': '已填',
      '真正的难点': '未填',
      '关键决定': '已填',
      '结果': '已填',
      '学到了什么': '已填',
    });
    // After review: Claude's score. Claude gives decision 0, but the user wrote a decision.
    await page.evaluate(() => { state.found.challenge.text = '这件事很难，推进很慢。'; render(); });
    const dims = [['tension', '这件事很难'], ['decision', ''], ['pivot', '其实是步骤之间没人负责交接'], ['signal', '我放弃了全自动生成'], ['afterlife', '从三天缩短到四小时']].map(([id, quote]) => ({ id, score: quote ? 2 : 0, quote, reason: '' }));
    await claudeByPrompt(page, { 'review-answers': { followups: [{ id: 'decision', question: '你具体放弃了什么？' }] }, 'score-story': { dims } });
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => page.evaluate(() => !!state.claudeScore)).toBe(true);
    await expect(page.locator('.sc-label')).toHaveText('故事评分');
    await expect(page.locator('.sc-note')).toHaveText('Lumi 看过，也看了写得够不够具体');
    expect(await storyScore(page)).toBe(8);
    const reviewed = await levels();
    expect(reviewed['取舍']).toBe('还不够具体');
    expect(reviewed['冲突']).toBe('充足');
    // English copy for the same review.
    await page.evaluate(() => { state.lang = 'en'; render(); });
    expect(await label()).toBe('Story score');
    expect((await levels())['Trade-off']).toBe('Not specific enough yet');
    await page.evaluate(() => { state.lang = 'zh'; render(); });
    // Edited after the review: back to the rule completeness.
    await page.evaluate(() => { state.found.wisdom.text += ' 下次我会先找反对的人聊。'; render(); });
    expect(await label()).toBe('完整度');
    expect(await storyScore(page)).toBe(await page.evaluate(() => ruleAudit().total));
    expect(Object.values(await levels())).toEqual(['已填', '已填', '已填', '已填', '已填', '已填']);
    await page.evaluate(() => { state.lang = 'en'; render(); });
    expect(await label()).toBe('Completeness');
    // A row left empty: Next asks first; after "continue with gaps" Claude reviews, and that row still says missing.
    await page.evaluate(() => { state.lang = 'zh'; state.found.challenge.text = ''; state.storyReviewPass = false; state.threeFocus = null; state.focus = 'challenge'; render(); });
    await page.click('#footer [data-action="next"]');
    await expect(page.locator('#modal h2')).toHaveText('还有 1 项没回答');
    await page.click('#modal [data-action="continueGaps"]');
    await expect.poll(() => page.evaluate(() => state.claudeScore.key === storyKey())).toBe(true);
    expect(await page.evaluate(() => state.page)).toBe('story');
    expect(await label()).toBe('故事评分');
    const empty = await levels();
    expect(empty['冲突']).toBe('缺材料');
    expect(empty['取舍']).toBe('还不够具体');
    expect(errors).toEqual([]);
  });

  test('ruleAudit measures 6-question completeness only (已填/未填), signal checks only decision and challenge for "我", and without key shows "接上 key 才能评内容"', async ({ page }) => {
    await openWithKeys(page, []);
    await clickSample(page);
    await page.click('#sidebar [data-page="story"]');
    await expect(page.locator('.sc-label')).toHaveText('完整度');
    await expect(page.locator('.sc-num')).toContainText('6/6');
    await expect(page.locator('.sc-note')).toHaveText('接上 key 才能评内容');
    // keyboard: the note is a real button outside the toggle (Tab reaches it, Enter opens Settings)
    expect(await page.locator('.sc-note').evaluate((el) => el.tagName)).toBe('BUTTON');
    // no key = max 6: with all six answered the step-2 tip must not name a "weakest" question (threshold follows the max, not 9)
    const tip = await page.evaluate(() => { state.page = 'story'; state.focus = null; return coachTips().join('|'); });
    expect(tip).not.toMatch(/最弱|Weakest/);
    // Research sample 1 (keyword stuffing): must NOT show 10/10 or "充足", shows 6 questions 已填/未填
    const res1 = await page.evaluate(() => {
      const vals = ['客户。', '客户很担心。', '我发现了。', '代价很大。', '有反馈。', '下次。'];
      FOUNDATION.forEach((f, i) => { state.found[f.id] = { text: vals[i] }; });
      state.scoreOpen = true;
      render();
      return {
        au: ruleAudit(),
        head: document.querySelector('.sc-head').innerText,
        rows: [...document.querySelectorAll('.sc-dims li')].map((li) => [li.querySelector('.sc-dn').textContent, li.querySelector('.sc-st').textContent]),
        bars: document.querySelectorAll('.sc-dims .sc-bar').length,
        fixes: document.querySelectorAll('.sc-dims .sc-go').length,
      };
    });
    expect(res1.au.total).toBe(6);
    expect(res1.au.max).toBe(6);
    expect(res1.head).not.toContain('10/10');
    expect(res1.bars).toBe(0);
    expect(res1.fixes).toBe(0);
    expect(res1.rows).toEqual([
      ['为什么重要', '已填'],
      ['真正的难点', '已填'],
      ['真正的问题', '已填'],
      ['关键决定', '已填'],
      ['结果', '已填'],
      ['学到了什么', '已填'],
    ]);
    // In sample 1, "我" is only in reframe ("我发现了。"), not in decision or challenge -> signal is 1, not 2
    expect(res1.au.signal).toBe(1);
    // Only stake filled -> 1/6, gaps (未填) are ordered first before 已填 (bar.md #4)
    const resStakeOnly = await page.evaluate(() => {
      state.found = { stake: { text: '两个大客户因此推迟了续约讨论。' } };
      state.brief = '';
      render();
      return {
        au: ruleAudit(),
        rows: [...document.querySelectorAll('.sc-dims li')].map((li) => [li.querySelector('.sc-dn').textContent, li.querySelector('.sc-st').textContent]),
      };
    });
    expect(resStakeOnly.au.total).toBe(1);
    expect(resStakeOnly.rows.slice(0, 5).map((r) => r[1])).toEqual(['未填', '未填', '未填', '未填', '未填']);
    expect(resStakeOnly.rows[5]).toEqual(['为什么重要', '已填']);
    // "接上 key" text meets 4.5:1 against its background in light and dark (visualqa #24778)
    const ratios = await page.evaluate(() => {
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const measure = () => { const el = document.querySelector('.sc-connect'); const fg = getComputedStyle(el).color; const bg = getComputedStyle(document.body).backgroundColor; const [l1, l2] = [lum(fg), lum(bg)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
      const light = measure(); document.documentElement.classList.add('dark'); const dark = measure(); document.documentElement.classList.remove('dark');
      return { light, dark };
    });
    expect(ratios.light).toBeGreaterThanOrEqual(4.5);
    expect(ratios.dark).toBeGreaterThanOrEqual(4.5);
    // Clicking "接上 key 才能评内容" navigates to Settings and focuses #key-claude (Interaction rule 11)
    await page.click('.sc-note');
    await expect(page.locator('.page-settings')).toBeVisible();
    await expect(page.locator('#key-claude')).toBeFocused();
    // The Claude row is highlighted and explains why the user landed here
    await expect(page.locator('#key-claude').locator('xpath=ancestor::div[contains(@class,"prov-row")]')).toHaveClass(/prov-hl/);
    await expect(page.locator('#hint-claude')).toBeVisible();
    await expect(page.locator('#key-claude')).toHaveAttribute('aria-describedby', 'hint-claude');
    await page.click('#sidebar [data-page="story"]');
    // Research sample 2 (concrete story without old keywords): signal has "我" in decision (2), completeness 6/6
    const res2 = await page.evaluate(() => {
      FOUNDATION.forEach((f) => { state.found[f.id] = { text: '已填写内容。' }; });
      state.found.challenge = { text: '研究负责人不愿意让 AI 写结论' };
      state.found.decision = { text: '我选了每一步让研究员复核，没有做全自动' };
      render();
      return ruleAudit();
    });
    expect(res2.total).toBe(6);
    expect(res2.signal).toBe(2);
    // checkScore for signal also checks only decision and challenge for quotes, and rejects a 1-char quote like "我"
    const sigChecks = await page.evaluate(() => {
      const v = { stake: '我负责研究工作。', reframe: '', challenge: '负责人不同意。', decision: '我选了分步复核。', outcome: '', wisdom: '' };
      const all = (q) => ['tension', 'decision', 'pivot', 'signal', 'afterlife'].map((id) => ({ id, score: 2, quote: q, reason: '' }));
      return {
        fromStake: checkScore({ dims: all('我负责研究工作') }, v).signal,
        tooShort: checkScore({ dims: all('我') }, v).signal,
        fromDecision: checkScore({ dims: all('我选了分步复核') }, v).signal,
      };
    });
    expect(sigChecks).toEqual({ fromStake: 0, tooShort: 0, fromDecision: 2 });
  });

  test('if the Claude review fails, the rules review and the error shows on step 2', async ({ page }) => {
    const { errors } = await openSample(page);
    await page.click('#sidebar [data-page="story"]');
    await page.evaluate(() => { state.found.challenge.text = '这件事很难，推进很慢。'; render(); });
    await page.route(CLAUDE, (route) => route.abort('internetdisconnected'));
    await page.click('#footer [data-action="next"]');
    await expect(page.locator('.connect-prompt[role="alert"]')).toContainText('连不上 Claude。检查网络后再试。');
    // Same follow-ups the rules give without Claude.
    await expect.poll(() => page.evaluate(() => state.followups.map((x) => x.parent))).toContain('challenge');
    expect(await page.evaluate(() => state.followups.map(({ parent, q }) => ({ parent, q })))).toEqual(await page.evaluate(() => ruleFollowups()));
    expect(await page.evaluate(() => state.claudeScore)).toBeNull();
    expect(errors).toEqual([]);
  });
});

test.describe('step 4 drafts', () => {
  test('Claude drafts from step 2; a number not in step 2 becomes [待补] (example: draft-defend)', async ({ page }) => {
    const ex = example('draft-defend');
    const { errors } = await openSample(page);
    const seen = [];
    await claudeByPrompt(page, { 'draft-defend': ex.modelOutput }, seen);
    await page.click('#sidebar [data-page="defend"]');
    await expect.poll(() => page.evaluate(() => state.defend[4])).toBe(ex.expect.answers['4']);
    expect(await page.evaluate(() => state.defend[0])).toBe(ex.expect.answers['0']);
    // Questions Claude didn't answer stay empty: the step 2 answer is not a reply to the follow-up (research #25525).
    expect(await page.evaluate(() => (state.defend[1] || '').trim())).toBe('');
    expect(await page.evaluate(() => [0, 4].map((i) => state.defIsDraft[i]))).toEqual([true, true]);
    await page.evaluate(() => { state.defendOpen = 4; render(); });
    await expect(page.locator('.q-card[data-def="4"] .def-ans')).toContainText('效率提升了 [待补]%');
    expect(seen).toHaveLength(1);
    const { body, input } = seen[0];
    expect(body.stream).toBe(true);
    expect(input.language).toBe('zh');
    expect(input.questions.map((q) => q.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(input.questions[4]).toEqual({ index: 4, question: expect.any(String), evidence: 'stated', answer: expect.stringContaining('四小时') });
    expect(input.story.map((x) => x.id)).toEqual(['stake', 'challenge', 'reframe', 'decision', 'outcome', 'wisdom']);
    expect(errors).toEqual([]);
  });

  test('the number check keeps numbers from step 2 and replaces the rest', async ({ page }) => {
    await openWithKeys(page, []);
    const source = '试点四周后，从三天缩短到四小时；两个大客户推迟了续约。覆盖 12 个项目，提升 3.5 倍。';
    const guard = (text, L = 'zh') => page.evaluate(([x, s, l]) => guardNumbers(x, s, l), [text, source, L]);
    expect(await guard('从三天缩短到四小时，覆盖 12 个项目。')).toBe('从三天缩短到四小时，覆盖 12 个项目。');
    expect(await guard('覆盖 15 个项目，提升 3.5 倍。')).toBe('覆盖 [待补] 个项目，提升 3.5 倍。');
    expect(await guard('覆盖 １２ 个项目')).toBe('覆盖 １２ 个项目');
    expect(await guard('Saved 40% of the time.', 'en')).toBe('Saved [Needed]% of the time.');
    // Chinese numerals with 十/百/千/万/亿, or before %, are checked.
    expect(await guard('省了三十个小时，覆盖两百人，节省一万元，提升三十%。')).toBe('省了[待补]个小时，覆盖[待补]人，节省[待补]元，提升[待补]%。');
  });

  test('the number check leaves 一个, 第一次, 这一年 and 两位 alone', async ({ page }) => {
    await openWithKeys(page, []);
    const source = '我放弃了全自动生成。从三天缩短到四小时。';
    const guard = (text) => page.evaluate(([x, s]) => guardNumbers(x, s, 'zh'), [text, source]);
    for (const text of ['这是一个取舍，我一个人定的。', '第一次试点时，两位研究员先用。', '这一年里我们每天都在用。', '十分重要，万一出错就要重来。'])
      expect(await guard(text)).toBe(text);
    // Known gap: a single Chinese numeral before a unit is not checked, so a made-up 两小时 or 三位 gets through.
    expect(await guard('从三天缩短到两小时，三位研究员先用。')).toBe('从三天缩短到两小时，三位研究员先用。');
  });
});

test.describe('busy line and cancel', () => {
  test('the busy line names the request, can be cancelled from the keyboard, and a late reply writes nothing', async ({ page }) => {
    const { errors } = await openSample(page);
    await page.click('#sidebar [data-page="build"]');
    await page.click('[data-action="lessonAll"]');
    const before = await page.locator('#slide-0 h2').innerText();
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await page.fill('#guideText', '把第 1 页标题改短一点');
    await page.click('#footer [data-action="send"]');
    await expect(busyLine(page)).toContainText('Lumi 正在改你的页面和讲稿…');
    await expect(busyLine(page)).toHaveAttribute('aria-live', 'polite');
    const cancel = busyLine(page).getByRole('button', { name: '取消' });
    await expect(cancel).toBeVisible();
    // Appearing doesn't take focus; the cancel link is reachable and works from the keyboard.
    expect(await page.evaluate(() => document.activeElement?.dataset.action)).not.toBe('cancelAi');
    await cancel.focus();
    await page.keyboard.press('Enter');
    await expect(busyLine(page)).toContainText('已取消，没有改动。');
    await expect(busyLine(page).getByRole('button')).toHaveCount(0);
    await expect(page.locator('#guideText')).toHaveValue('把第 1 页标题改短一点');
    expect(await page.evaluate(() => state.aiBusy)).toBe(false);
    // The reply arrives after the cancel: nothing is written.
    await expect.poll(() => pending !== null).toBe(true);
    await fulfillClaude(pending, example('step3-edit').modelOutput).catch(() => {});
    await page.waitForTimeout(300);
    await expect(page.locator('#slide-0 h2')).toHaveText(before);
    expect(await page.evaluate(() => state.answers.some((x) => x.startsWith('[build]')))).toBe(false);
    await expect(page.locator('.connect-prompt[role="alert"]')).toHaveCount(0);
    // Sending again works.
    await page.unroute(CLAUDE);
    await claudeByPrompt(page, { 'step3-edit': example('step3-edit').modelOutput });
    await page.click('#footer [data-action="send"]');
    await expect(page.locator('#slide-0 h2')).toHaveText(example('step3-edit').expect.title);
    await expect(busyLine(page)).toBeEmpty();
    expect(errors).toEqual([]);
  });

  test('step 2 answers can still be sent while Claude drafts', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors } = await openWithKeys(page, ['claude']);
    await page.route(CLAUDE, () => {}); // never answers
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect(busyLine(page)).toContainText('Lumi 正在起草你的回答…');
    await page.fill('#guideText', '我自己定了先做研究员确认这一步。');
    await page.click('#footer [data-action="send"]');
    await expect.poll(() => page.evaluate(() => Object.values(state.found).map((x) => x.text))).toContain('我自己定了先做研究员确认这一步。');
    await expect(busyLine(page)).toContainText('Lumi 正在起草你的回答…');
    expect(errors).toEqual([]);
  });

  // Claude's reply also drafts the row the user is answering, with a quote that is in the notes.
  const draftWithReframe = (ex) => {
    const out = JSON.parse(JSON.stringify(ex.modelOutput));
    out.answers[out.answers.findIndex((a) => a.id === 'reframe')] = { id: 'reframe', text: 'Claude 起草的 reframe。', quote: '研究负责人反对' };
    return out;
  };

  test('a draft that arrives after the user answered a row leaves that row alone', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors } = await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    expect(await page.evaluate(() => openFoundations()[0].id)).toBe('reframe');
    await page.fill('#guideText', '我自己的 reframe 回答。');
    await page.click('#footer [data-action="send"]');
    await expect.poll(() => page.evaluate(() => state.found.reframe?.text)).toBe('我自己的 reframe 回答。');
    await fulfillClaude(pending, draftWithReframe(ex));
    await expect.poll(() => page.evaluate(() => !!state.drafted)).toBe(true);
    const r = await rows(page);
    expect(r.reframe).toEqual({ text: '我自己的 reframe 回答。', src: 'answer', base: '我自己的 reframe 回答。' });
    expect(r.stake).toEqual({ text: ex.expect.drafted.stake, src: 'brief' });
    expect(await page.evaluate(() => Object.keys(state.found))).toEqual(['reframe']);
    expect(errors).toEqual([]);
  });

  test('an answer typed while Claude drafts is saved to the row the user was answering', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors } = await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    expect(await page.evaluate(() => openFoundations()[0].id)).toBe('reframe');
    await page.fill('#guideText', '我自己的 reframe 回答。');
    // The draft fills reframe before Send, so the next open row is now decision.
    await fulfillClaude(pending, draftWithReframe(ex));
    await expect.poll(() => page.evaluate(() => !!state.drafted)).toBe(true);
    await expect(page.locator('#guideText')).toHaveValue('我自己的 reframe 回答。');
    await page.click('#footer [data-action="send"]');
    await expect.poll(() => page.evaluate(() => state.found)).toEqual({ reframe: { text: '我自己的 reframe 回答。' } });
    expect((await rows(page)).decision.src).toBe('missing');
    expect(errors).toEqual([]);
  });

  // The composer is not rebuilt under the user: focus, caret and typed text stay, and typing goes on after it.
  const composerKept = async (page) => {
    expect(await page.evaluate(() => document.activeElement === window.__composer && document.activeElement.isConnected)).toBe(true);
  };
  const markComposer = (page) => page.evaluate(() => { window.__composer = document.querySelector('#guideText'); });

  test('typing in the composer goes on after a step 2 draft lands', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors } = await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    await page.click('#guideText');
    await page.keyboard.type('我在打字');
    await markComposer(page);
    await fulfillClaude(pending, draftWithReframe(ex));
    await expect.poll(() => page.evaluate(() => !!state.drafted)).toBe(true);
    // The draft is on the page; only the composer was left alone.
    expect((await rows(page)).stake).toEqual({ text: ex.expect.drafted.stake, src: 'brief' });
    await composerKept(page);
    await page.keyboard.type('继续');
    await expect(page.locator('#guideText')).toHaveValue('我在打字继续');
    await page.click('#footer [data-action="send"]');
    await expect.poll(() => page.evaluate(() => state.found)).toEqual({ reframe: { text: '我在打字继续' } });
    expect(errors).toEqual([]);
  });

  test('an IME composition in progress is not interrupted when a step 2 draft lands', async ({ page }) => {
    const ex = example('draft-answers');
    await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    await page.click('#guideText');
    await page.keyboard.type('我在');
    await markComposer(page);
    await page.evaluate(() => { window.__ime = []; for (const t of ['compositionstart', 'compositionend']) window.__composer.addEventListener(t, () => window.__ime.push(t)); });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition', { text: 'da', selectionStart: 2, selectionEnd: 2 });
    expect(await page.evaluate(() => window.__ime)).toEqual(['compositionstart']);
    await fulfillClaude(pending, ex.modelOutput);
    await expect.poll(() => page.evaluate(() => !!state.drafted)).toBe(true);
    // Still composing, in the same field.
    expect(await page.evaluate(() => window.__ime)).toEqual(['compositionstart']);
    await composerKept(page);
    await cdp.send('Input.insertText', { text: '打' });
    expect(await page.evaluate(() => window.__ime)).toEqual(['compositionstart', 'compositionend']);
    await expect(page.locator('#guideText')).toHaveValue('我在打');
  });

  test('typing in the composer goes on after a step 4 draft lands', async ({ page }) => {
    const ex = example('draft-defend');
    const { errors } = await openSample(page);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await page.click('#sidebar [data-page="defend"]');
    await expect.poll(() => pending !== null).toBe(true);
    await page.click('#guideText');
    await page.keyboard.type('先回答第一问');
    await markComposer(page);
    await fulfillClaude(pending, ex.modelOutput);
    await expect.poll(() => page.evaluate(() => state.defend[4])).toBe(ex.expect.answers['4']);
    await composerKept(page);
    await page.keyboard.type('，接着写');
    await expect(page.locator('#guideText')).toHaveValue('先回答第一问，接着写');
    await page.evaluate(() => { state.defendOpen = 4; render(); });
    await expect(page.locator('.q-card[data-def="4"] .def-ans')).toContainText('效率提升了 [待补]%');
    expect(errors).toEqual([]);
  });

  /** Holds each Claude call until `answer` fulfils it by prompt id. */
  async function holdClaude(page) {
    const held = [];
    await page.route(CLAUDE, (route) => { held.push(route); });
    const answer = async (outputs) => {
      for (const route of held.splice(0)) {
        const id = Object.keys(outputs).find((k) => route.request().postDataJSON().system === prompt(k));
        await (id ? fulfillClaude(route, outputs[id]) : route.abort());
      }
    };
    return { held, answer };
  }
  const REVIEWED = {
    'review-answers': { followups: [{ id: 'decision', question: '你具体放弃了什么？' }] },
    'score-story': { dims: ['tension', 'decision', 'pivot', 'signal', 'afterlife'].map((id) => ({ id, score: 0, quote: '', reason: '' })) },
  };

  test('typing goes on after the Next review lands, and is saved to the row being answered, not the follow-up', async ({ page }) => {
    const { errors } = await openSample(page);
    await page.click('#sidebar [data-page="story"]');
    await page.evaluate(() => { state.found.challenge.text = ''; render(); });
    const { held, answer } = await holdClaude(page);
    await page.click('#footer [data-action="next"]');
    await page.click('#modal [data-action="continueGaps"]');
    await expect.poll(() => held.length).toBe(2);
    await page.click('#guideText');
    await page.keyboard.type('我在打字');
    await markComposer(page);
    await answer(REVIEWED);
    await expect.poll(() => page.evaluate(() => state.storyReviewPass)).toBe(true);
    // The follow-up is on the page; the composer was left alone and still answers the open row.
    await expect(page.locator('#content .guide-label')).toContainText(/追问|故事问题/);
    expect(await page.evaluate(() => state.focus)).toBe('challenge');
    await composerKept(page);
    await page.keyboard.type('继续');
    await expect(page.locator('#guideText')).toHaveValue('我在打字继续');
    await page.click('#footer [data-action="send"]');
    await expect.poll(() => page.evaluate(() => state.found.challenge)).toEqual({ text: '我在打字继续' });
    expect(await page.evaluate(() => state.followups.map((x) => x.text))).toEqual(['']);
    expect(errors).toEqual([]);
  });

  test('with every row answered, typing goes on after the Next review lands and is not taken as the follow-up answer', async ({ page }) => {
    const { errors } = await openSample(page);
    await page.click('#sidebar [data-page="story"]');
    const { held, answer } = await holdClaude(page);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => held.length).toBe(2);
    await page.click('#guideText');
    await page.keyboard.type('我在打字');
    await markComposer(page);
    await answer(REVIEWED);
    await expect.poll(() => page.evaluate(() => state.storyReviewPass)).toBe(true);
    expect(await page.evaluate(() => (state.followups || []).length)).toBeGreaterThan(0);
    expect(await page.evaluate(() => state.focus)).toBe(null);
    await composerKept(page);
    await page.keyboard.type('继续');
    await expect(page.locator('#guideText')).toHaveValue('我在打字继续');
    await page.click('#footer [data-action="send"]');
    await expect.poll(() => page.evaluate(() => state.answers.at(-1))).toBe('[story] 我在打字继续');
    expect(await page.evaluate(() => state.followups.map((x) => x.text))).toEqual(['']);
    expect(errors).toEqual([]);
  });

  test('when a draft fills every row, the kept composer says to click a row, not the first-row prompt', async ({ page }) => {
    const ex = example('draft-answers');
    await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    await page.click('#guideText');
    await markComposer(page);
    await expect(page.locator('#guideText')).toHaveAttribute('placeholder', '当时的情况是…');
    const quote = ex.notes.trim().slice(0, 8);
    const answers = ['stake', 'reframe', 'challenge', 'decision', 'outcome', 'wisdom'].map((id) => ({ id, text: id + ' 初稿', quote }));
    await fulfillClaude(pending, { answers });
    await expect.poll(() => page.evaluate(() => storyComplete())).toBe(true);
    await composerKept(page);
    await expect(page.locator('#guideText')).toHaveAttribute('placeholder', '点任意一行直接修改');
    await expect(page.locator('#guideText')).toHaveAttribute('data-ghost', '');
  });

  test('the kept composer is rebuilt once focus leaves the footer', async ({ page }) => {
    const ex = example('draft-answers');
    await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    await page.click('#guideText');
    await page.keyboard.type('草稿');
    await markComposer(page);
    await fulfillClaude(pending, ex.modelOutput);
    await expect.poll(() => page.evaluate(() => !!state.drafted)).toBe(true);
    await page.click('#content h1');
    await expect.poll(() => page.evaluate(() => window.__composer.isConnected)).toBe(false);
    await expect(page.locator('#guideText')).toHaveValue('草稿');
  });

  test('without focus in the composer, a landing draft rebuilds the footer at once', async ({ page }) => {
    const ex = example('draft-answers');
    await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => pending !== null).toBe(true);
    await markComposer(page);
    await fulfillClaude(pending, ex.modelOutput);
    await expect.poll(() => page.evaluate(() => !!state.drafted)).toBe(true);
    expect(await page.evaluate(() => window.__composer.isConnected)).toBe(false);
  });

  test('a step 2 draft cancelled before Claude answers writes nothing and leaves the rule draft', async ({ page }) => {
    const ex = example('draft-answers');
    const { errors } = await openWithKeys(page, ['claude']);
    let pending = null;
    await page.route(CLAUDE, (route) => { pending = route; });
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect(busyLine(page)).toContainText('Lumi 正在起草你的回答…');
    // The busy line doesn't move focus from the page title.
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('H1');
    await busyLine(page).getByRole('button', { name: '取消' }).click();
    await expect(busyLine(page)).toContainText('已取消，没有改动。');
    await expect(busyLine(page).getByRole('button')).toHaveCount(0);
    await expect.poll(() => pending !== null).toBe(true);
    await fulfillClaude(pending, ex.modelOutput).catch(() => {});
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => state.drafted)).toBeNull();
    expect((await rows(page)).challenge.text).toBe('研究负责人反对，他担心 AI 写的结论客户不信。');
    expect(errors).toEqual([]);
  });

  test('a cancelled step 2 draft is not retried at once, but is the next time step 2 opens', async ({ page }) => {
    const ex = example('draft-answers');
    await openWithKeys(page, ['claude']);
    let calls = 0;
    await page.route(CLAUDE, () => { calls++; }); // never answers
    await fillStepOne(page, ex.notes);
    await page.click('#footer [data-action="next"]');
    await expect.poll(() => calls).toBe(1);
    await busyLine(page).getByRole('button', { name: '取消' }).click();
    await expect(busyLine(page)).toContainText('已取消，没有改动。');
    // Clicking step 2 while on it is not opening it again.
    await page.click('#sidebar [data-page="story"]');
    await page.waitForTimeout(300);
    expect(calls).toBe(1);
    await page.click('#sidebar [data-page="dump"]');
    await page.click('#sidebar [data-page="story"]');
    await expect(busyLine(page)).toContainText('Lumi 正在起草你的回答…');
    expect(calls).toBe(2);
  });

  test('the busy text follows the request: review on step 2, drafting on step 4', async ({ page }) => {
    await openSample(page);
    await page.route(CLAUDE, () => {}); // never answers
    await page.click('#sidebar [data-page="story"]');
    await page.click('#footer [data-action="next"]');
    await expect(busyLine(page)).toContainText('Lumi 正在看你的故事…');
    await busyLine(page).getByRole('button', { name: '取消' }).click();
    await page.click('#sidebar [data-page="defend"]');
    await expect(busyLine(page)).toContainText('Lumi 正在起草追问的回答…');
    await page.click('[data-action="lang:en"]');
    await expect(busyLine(page)).toContainText('Lumi is drafting your follow-up answers…');
  });

  test('with reduced motion the busy icon does not spin', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSample(page);
    await page.route(CLAUDE, () => {});
    await page.click('#sidebar [data-page="story"]');
    await page.click('#footer [data-action="next"]');
    await expect(busyLine(page).locator('.ai-spin')).toHaveCSS('animation-name', 'none');
  });

  test('without reduced motion the busy icon spins', async ({ page }) => {
    await openSample(page);
    await page.route(CLAUDE, () => {});
    await page.click('#sidebar [data-page="story"]');
    await page.click('#footer [data-action="next"]');
    await expect(busyLine(page).locator('.ai-spin')).toHaveCSS('animation-name', 'aiSpin');
  });
});

test('a streamed reply split across chunks is joined before it is parsed', async ({ page }) => {
  await openWithKeys(page, []);
  const out = await page.evaluate(async () => {
    const text = JSON.stringify({ ok: '三天变四小时' });
    const sse = `event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(0, 7) } })}\n\nevent: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: text.slice(7) } })}\n\nevent: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n`;
    const bytes = new TextEncoder().encode(sse), cuts = [5, 31, 60, 61, 62, bytes.length];
    let at = 0;
    const body = new ReadableStream({ pull(c) { const end = cuts.shift(); if (end === undefined) return c.close(); c.enqueue(bytes.slice(at, end)); at = end; } });
    const r = await readClaudeStream('claude', new Response(body, { headers: { 'content-type': 'text/event-stream' } }));
    return { text: r.content[0].text, stop: r.stop_reason };
  });
  expect(JSON.parse(out.text)).toEqual({ ok: '三天变四小时' });
  expect(out.stop).toBe('end_turn');
});
