// @ts-check
// Three bugs from the simulated end-to-end run (26 Dec 2026): result number, takeaways, readiness and the project file.
const { test, expect } = require('@playwright/test');
const { openApp, reachNotes } = require('./helpers');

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
  const exportCases = [
    ['留存从百分之四十升至百分之六十', '百分之四十 → 百分之六十'],
    ['从百分之四十升至百分之五十或百分之六十', ''],
    ['从40%上升至60%-70%', ''],
    ['从40%上升至60%至70%', ''],
    ['从40%上升至60%到70%', ''],
    ['从三天降至一到两天', ''],
    ['Retention rose from 40 percent to 50 percent or 60 percent', ''],
    ['Retention rose from 40% to 60%-70%', ''],
    ['Retention rose from 40% to 60% to 70%', ''],
    ['Retention rose from 40% to 60% – 70%', ''],
    ['Retention rose from 40% to 60% ~ 70%', ''],
    ['Retention rose from 40% to 60% or higher', '40% → 60%'],
    ['没有从三天降到两天', ''],
    ['时间没有从 5 天降到 2 天，反而涨到 6 天', '6 天'],
    ['目标是从 5 天降到 2 天，实际降到 3 天', '3 天'],
    ['本来想从三天降到两天', ''],
    ['预计从三天降到两天', ''],
    ['并未提高了40%', ''],
    ['We failed to cut time from 5 days to 2 days', ''],
    ['Time did not fall from 5 days to 2 days', ''],
    ['Time never fell from 5 days to 2 days', ''],
    ['Our target was 60%', ''],
    ['We planned to cut time from 5 days to 2 days', ''],
    ['我们从 0 到 1 搭建了流程，时间缩短到 2 天', '2 天'],
    ['从 1 到 10 打分', ''],
    ['从 20 到 30 岁', ''],
    ['价格从 10 元到 50 元不等', ''],
    ['价格在 10 元到 50 元之间', ''],
    ['Prices range from $10 to $50', ''],
    ['10% to 20% of users', ''],
    ['从 10% 升到 25%，后来降到 18%', ''],
    ['Retention rose from 10% to 25%, then fell to 18%', ''],
    ['错误率降低 3‰', '3‰'],
    ['错误率千分之五', '千分之五'],
    ['错误率从千分之五降至千分之二', '千分之五 → 千分之二'],
    ['Error rate fell from 5‰ to 2‰', '5‰ → 2‰'],
    ['留存上升至60%-70%', ''],
    ['从 10% 升到 25%，后来又降到 18%', ''],
    ['从40%升至60%或者70%', ''],
    ['同比负百分之十', '负百分之十'],
    ['同比负十%', '负十%'],
    ['留存由负百分之十上升至正百分之二十', '负百分之十 → 正百分之二十'],
    ['利润从负百分之五升至+10%', '负百分之五 → +10%'],
    ['利润从-5%上升至百分之十', '-5% → 百分之十'],
    ['从百分之十到百分之三十', '百分之十 → 百分之三十'],
    ['留存从百分之四十升至', ''],
    ['留存从40%上升至未知', ''],
    ['留存从百分之四十升至[待补]', ''],
    ['从40%上升至60', ''],
    ['存量从120件上升至180件', '120 → 180 件'],
    ['余额从-¥1,000上升至+$100', ''],
    ['Balance rose from -¥1,000 to +$100', ''],
    ['-¥1,000 → +$100', ''],
    ['余额从-¥1,000上升至+¥100', '-¥1,000 → +¥100'],
    ['In 4 weeks, support calls fell to 15 a day', '15'],
    ['审批时间从三天，等待时长从四小时缩短到两小时', '四小时 → 两小时'],
    ['四周以后时间缩短到四小时', '四小时'],
    ['上线四周，时间缩短到四小时', '四小时'],
    ['用了四周时间缩短到四小时', '四小时'],
    ['五天的审批两步缩短到一天', '一天'],
    ['上线九个月，交付周期降至十五天', '十五天'],
    ['由五天缩短至一天', '五天 → 一天'],
    ['处理时间由七小时降到两小时', '七小时 → 两小时'],
    ['留存率提高了百分之四十', '百分之四十'],
    ['Conversion rose by 40 percent', '40 percent'],
    ['In four weeks, setup time fell to four hours', 'four hours'],
    ['Six months in, turnaround dropped to three days', 'three days'],
    ['During eight weeks of testing, latency fell to 120 ms', '120 ms'],
    ['Setup time fell from nine hours to two hours', 'nine → two hours'],
    ['从１，２００元降到３００元', '1,200 → 300 元'],
    ['成本从１，２３４，５６７．５０元降到９００元', '1,234,567.50 → 900 元'],
    ['成本１２，３４元', ''],
    ['审批时间从三天，等待时长四小时，等待时长缩短到两小时', '两小时'],
    ['审批时间从三天，等待时长四小时，审批时间缩短到两小时', '两小时'],
    ['审批时间从三天，等待时长四小时，缩短到两小时', '两小时'],
    ['审批时间从三天，等待时长四小时缩短到两小时', '两小时'],
    ['营收2025.10万元', '2025.10万元'],
    ['成本从2025.10万元降到1000万元', '2025.10 → 1000 万元'],
    ['2025.10 上线', ''],
    ['同比＋１０％', '+10%'],
    ['利润率从-5%提升至+10%', '-5% → +10%'],
    ['+10% to -5%', '+10% → -5%'],
    ['-5% to +10%', '-5% → +10%'],
    ['耗时三天，经一周试点缩短到四小时', '四小时'],
    ['耗时从三天，经两次优化降至一天', '三天 → 一天'],
    ['耗时从3天（经2次优化）降至1天', '3 → 1 天'],
    ['等待时间三天，四周后缩短到四小时', '四小时'],
    ['转化率 12%，两周后提升到 18%', '18%'],
    ['耗时三天或四天缩短到两小时', '两小时'],
    ['同比 -20%', '-20%'],
    ['同比负20%', '-20%'],
    ['耗时从2个半小时缩短到一小时', '2 个半小时 → 一小时'],
    ['等待时间三天，审批时间四天，缩短到两小时', '两小时'],
    ['发布 2.0 版', ''],
    ['利润率从-20%提升至-5%', '-20% → -5%'],
    ['Revenue fell to −20%', '−20%'],
    ['耗时从三点五天缩短到一天半', '三点五天 → 一天半'],
    ['从两小时三十分钟缩短到半小时', '两小时三十分钟 → 半小时'],
    ['从一百零二天缩短到一个半小时', '一百零二天 → 一个半小时'],
    ['耗时从３天降至４小时', '3 天 → 4 小时'],
    ['变化为－２０％', '-20%'],
    ['２０２６年１２月３０日发布 v1.2.3', ''],
    ['2026-12-30 发布版本 2.3', ''],
  ];
  test('exported HTML preserves the complete metric or marks a gap', async ({ page }) => {
    const errors = await openApp(page);
    const stats = await page.evaluate(async cases => {
      state.lang = 'zh';
      loadSample();
      const slide = getScenes()[4];
      const results = [];
      for (const [text] of cases) {
        slide.zh = '结果';
        slide.zhp = text;
        const doc = new DOMParser().parseFromString(await presentationExport(), 'text/html');
        results.push(doc.querySelector('#slide-4 .stat')?.textContent);
      }
      return results;
    }, exportCases);
    expect(stats).toEqual(exportCases.map(([, stat]) => stat || '[待补数字]'));
    expect(errors).toEqual([]);
  });

  test('downloaded presentation retains signs, units and gaps', async ({ page }) => {
    const errors = await openApp(page);
    await page.evaluate(cases => {
      state.lang = 'zh';
      loadSample();
      const outcome = getScenes()[4];
      state.scenes = cases.map(([text]) => ({ ...outcome, zh: '结果', zhp: text }));
    }, exportCases);
    const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportHTML())]);
    const html = require('node:fs').readFileSync(await download.path(), 'utf8');
    const stats = await page.evaluate(html => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      return Array.from(doc.querySelectorAll('section.slide .stat'), el => el.textContent);
    }, html);
    expect(stats).toEqual(exportCases.map(([, stat]) => stat || '[待补数字]'));
    expect(errors).toEqual([]);
  });

  const cases = [
    // [title, body, shown]
    ...exportCases.map(([text, shown]) => [text, '', shown]),
    ['核对时间从 12 分钟降到 3 分钟', '同一组 5 位研究员\n两周试用，按每条引语计时', '12 → 3 分钟'],
    ['核对引语快多了', '5 位研究员参与\n从 12 分钟降到 3 分钟', '12 → 3 分钟'],
    ['试点四周后，从三天缩短到四小时', '', '三天 → 四小时'],
    ['试点四周后，从三小时缩短到一小时', '', '三小时 → 一小时'],
    ['4周后从3天缩短到4小时', '', '3 天 → 4 小时'],
    ['4周后由十二天降至半天', '', '十二天 → 半天'],
    ['两周后三天缩短到4小时', '', '4小时'],
    ['三天进一步缩短到两小时', '', '两小时'],
    ['从三天缩短到四小时', '5 位研究员', '三天 → 四小时'],
    ['完成率由 40% 提升至 65%', '访谈了 8 人', '40% → 65%'],
    ['等待从 4.5 小时减少到 2 小时', '', '4.5 → 2 小时'],
    ['核对时间减少了 40%', '5 位研究员', '40%'],
    ['5 位研究员，时间降到 3 分钟', '', '3 分钟'],
    ['第一版改成两个步骤，耗时少了 20%', '', '20%'],
    ['访谈了 5 到 8 位研究员，效率提升 3 倍', '', '3 倍'],
    ['从 12 分钟降到 [待补]', '', ''],
    ['5 人，耗时从12到3分钟', '', '12 → 3 分钟'],
    ['5 名设计师把时间降到 3 分钟', '', '3 分钟'],
    ['满意度评分从 3.2 提升到 4.6', '5 位研究员', '3.2 → 4.6'],
    ['成本从 ¥1,200 降到 ¥300', '5 位研究员', '¥1,200 → ¥300'],
    ['5 人，耗时从 [待补] 降到 3 分钟', '', ''],
    ['从 12 分钟降到 [待补]，完成率提升了 20%', '', '20%'],
    ['5 users cut cost from $120 to $30', '', '$120 → $30'],
    ['5 teams took spend from $1.2M to $900k', '', '$1.2M → $900k'],
    ['5 users saved $30 each', '', '$30'],
    ['5 users reduced errors from 1,200 to 300', '', '1,200 → 300'],
    ['5 users. Response time fell from 800 ms to 250 ms.', '', '800 → 250 ms'],
    ['We went from 12 handoffs to 3 handoffs', '5 researchers', '12 → 3 handoffs'],
    ['The success rate increased by 20 percentage points', '5 users', '20 percentage points'],
    ['We cut time from 12 minutes to [Needed]', '5 researchers', ''],
    ['5 researchers, time fell from 12 to [Needed] minutes', '', ''],
    ['We cut time from 12.5 minutes to almost nothing', '', ''],
    ['We ran it from 2023 to 2025', '5 researchers', '5'],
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

  test('the exported sample keeps the baseline duration', async ({ page }) => {
    await openApp(page);
    const stat = await page.evaluate(async () => {
      state.lang = 'zh';
      loadSample();
      const doc = new DOMParser().parseFromString(await presentationExport(), 'text/html');
      return doc.querySelector('#slide-4 .stat')?.textContent;
    });
    expect(stat).toBe('三天 → 四小时');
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

  test('without Claude, the result comes from any sentence: a pair, then a single change, then a keyword', async ({ page }) => {
    await openApp(page);
    const read = (lang, brief) => page.evaluate(([lang, brief]) => { state.lang = lang; state.brief = brief; return [foundationValue(FOUNDATION.find((f) => f.id === 'outcome')).text, threeDraft()[2]]; }, [lang, brief]);
    expect(await read('zh', '原来用了 12 分钟。最后节省了 75%。')).toEqual(['最后节省了 75%。', '我能拿到结果：最后节省了 75%']);
    expect(await read('en', 'We interviewed 5 researchers. Checking went from 12 minutes to 3 minutes.')).toEqual(['Checking went from 12 minutes to 3 minutes.', 'I deliver: from 12 minutes to 3 minutes']);
    expect((await read('zh', '投诉从 10 次涨到 40 次。我改了流程。投诉从 40 次降到 5 次。'))[0]).toBe('投诉从 40 次降到 5 次。');
    expect((await read('zh', '上线后客户反馈很好。'))[0]).toBe('上线后客户反馈很好。');
    // The same order inside one answer.
    expect(await page.evaluate(() => { state.found.outcome = { text: '原来用了 12 分钟。最后节省了 75%。' }; return threeDraft()[2]; })).toBe('我能拿到结果：最后节省了 75%');
  });

  // Several changes in the notes: [name, lang, notes, sentence picked, takeaway, slide number].
  for (const [name, lang, notes, sentence, takeaway, stat] of [
    ['time, then headcount: time', 'zh', '核对时间从 12 分钟降到 3 分钟。后来团队从 5 人增加到 8 人。', '核对时间从 12 分钟降到 3 分钟。', '我能拿到结果：核对时间从 12 分钟降到 3 分钟', '12 → 3 分钟'],
    ['time, then headcount: time', 'en', 'Checking fell from 12 minutes to 3 minutes. The team grew from 5 to 8 people.', 'Checking fell from 12 minutes to 3 minutes.', 'I deliver: from 12 minutes to 3 minutes', '12 → 3 minutes'],
    ['a final improvement beats an earlier turn for the worse', 'zh', '原来耗时从 3 分钟升到 12 分钟。最终减少了 75%。', '最终减少了 75%。', '我能拿到结果：最终减少了 75%', '75%'],
    ['a final improvement beats an earlier turn for the worse', 'en', 'Review time rose from 3 minutes to 12 minutes. In the end we cut it by 75%.', 'In the end we cut it by 75%.', 'I deliver: cut it by 75%', '75%'],
    ['an improvement without a cue word still beats it', 'zh', '耗时从 3 分钟升到 12 分钟。改流程减少了 75%。', '改流程减少了 75%。', '我能拿到结果：改流程减少了 75%', '75%'],
    ['worse, then better, in one sentence', 'zh', '投诉从10次涨到40次，最后从40次降到5次。', '投诉从10次涨到40次，最后从40次降到5次。', '我能拿到结果：最后从40次降到5次', '40 → 5 次'],
    ['worse, then better, in one sentence', 'en', 'Complaints rose from 10 to 40, and finally fell from 40 to 5.', 'Complaints rose from 10 to 40, and finally fell from 40 to 5.', 'I deliver: from 40 to 5', '40 → 5'],
    ['a result cue beats a later change', 'zh', '最终核对时间从 12 分钟降到 3 分钟。之后页面从 3 个减到 2 个。', '最终核对时间从 12 分钟降到 3 分钟。', '我能拿到结果：最终核对时间从 12 分钟降到 3 分钟', '12 → 3 分钟'],
    ['the measure the notes started with beats a later one', 'zh', '核对一条要 12 分钟。核对从 12 分钟降到 3 分钟。步骤从 8 个减到 5 个。', '核对从 12 分钟降到 3 分钟。', '我能拿到结果：核对从 12 分钟降到 3 分钟', '12 → 3 分钟'],
    ['a result that ends worse is not hidden', 'zh', '核对时间从 12 分钟降到 3 分钟。最后又从 3 分钟涨到 10 分钟。', '最后又从 3 分钟涨到 10 分钟。', '我能拿到结果：最后又从 3 分钟涨到 10 分钟', '3 → 10 分钟'],
    ['headcount alone is still a result', 'zh', '团队从 5 人增加到 8 人。', '团队从 5 人增加到 8 人。', '我能拿到结果：团队从 5 人增加到 8 人', '5 → 8 人'],
    ['another measure starting at 80% does not replace the result', 'zh', '最终完成率从 40% 提升到 80%。后来留存率从 80% 降到 60%。', '最终完成率从 40% 提升到 80%。', '我能拿到结果：最终完成率从 40% 提升到 80%', '40% → 80%'],
    ['another measure starting at 80% does not replace the result', 'en', 'After launch, completion rose from 40% to 80%. Retention fell from 80% to 60%.', 'After launch, completion rose from 40% to 80%.', 'I deliver: from 40% to 80%', '40% → 80%'],
    ['another measure starting at 80% in the same sentence', 'zh', '完成率从 40% 提升到 80%，后来留存率从 80% 降到 60%。', '完成率从 40% 提升到 80%，后来留存率从 80% 降到 60%。', '我能拿到结果：完成率从 40% 提升到 80%', '40% → 80%'],
    ['another measure starting at 80% in the same sentence', 'en', 'Completion rose from 40% to 80%, then retention fell from 80% to 60%.', 'Completion rose from 40% to 80%, then retention fell from 80% to 60%.', 'I deliver: from 40% to 80%', '40% → 80%'],
    ['another measure starting at 81% does not replace the result', 'zh', '最终完成率从 40% 提升到 80%。后来留存率从 81% 降到 60%。', '最终完成率从 40% 提升到 80%。', '我能拿到结果：最终完成率从 40% 提升到 80%', '40% → 80%'],
    ['another measure starting at 81% does not replace the result', 'en', 'After launch, completion rose from 40% to 80%. Retention fell from 81% to 60%.', 'After launch, completion rose from 40% to 80%.', 'I deliver: from 40% to 80%', '40% → 80%'],
    ['another measure starting at 81% in the same sentence', 'zh', '完成率从 40% 提升到 80%，后来留存率从 81% 降到 60%。', '完成率从 40% 提升到 80%，后来留存率从 81% 降到 60%。', '我能拿到结果：完成率从 40% 提升到 80%', '40% → 80%'],
    ['another measure starting at 81% in the same sentence', 'en', 'Completion rose from 40% to 80%, then retention fell from 81% to 60%.', 'Completion rose from 40% to 80%, then retention fell from 81% to 60%.', 'I deliver: from 40% to 80%', '40% → 80%'],
    ['the same measure carries on', 'zh', '完成率从 40% 提升到 80%。后来完成率从 80% 降到 60%。', '后来完成率从 80% 降到 60%。', '我能拿到结果：后来完成率从 80% 降到 60%', '80% → 60%'],
    ['the same measure carries on, left out', 'en', 'Completion rose from 40% to 80%, then fell from 80% to 60%.', 'Completion rose from 40% to 80%, then fell from 80% to 60%.', 'I deliver: from 80% to 60%', '80% → 60%'],
  ]) test(`several changes: ${name} (${lang}, ${stat})`, async ({ page }) => {
    await openApp(page);
    const got = await page.evaluate(([lang, notes]) => { state.lang = lang; state.brief = notes; state.found = {}; return [fromBrief(FOUNDATION.find((f) => f.id === 'outcome')), threeDraft()[2], statFrom(notes)]; }, [lang, notes]);
    expect(got).toEqual([sentence, takeaway, stat]);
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
    zh: { fu: ['还有 1 个追问没答。', '第 2 步还有 1 个追问没答。现在就能下载，补完再下载一次。', '1 个追问'], gap: ['还有 2 个回答待补。', '第 4 步有 2 个回答标了 [待补]。现在就能下载，补完再下载一次。', '2 个回答待补'], both: '还有 1 个追问没答，2 个回答待补。' },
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

  test('no answers at all: no "answers hold" toast, and not ready', async ({ page }) => {
    for (const purpose of ['interview', 'report']) {
      await finished(page);
      const got = await page.evaluate((purpose) => { state.purpose = purpose; state.defend = {}; state.defReviewPass = false; document.querySelector('#toast').textContent = ''; go('defend'); next(); return [state.page, document.querySelector('#toast').textContent, publishSignals().ready]; }, purpose);
      expect(got, purpose).toEqual(['publish', '', purpose === 'report']);
    }
  });

  test('empty story questions are not ready, even when every slide and step 4 answer is filled', async ({ page }) => {
    await finished(page);
    await page.evaluate(() => { state.found = {}; state.brief = ''; state.drafted = null; render(); });
    await expect(h1(page)).toHaveText('还有 6 个故事问题没答。');
    await expect(detail(page)).toHaveText('六个故事问题答了 0/6。现在就能下载，补完再下载一次。');
    await expect(page.locator('.dl-ready')).toHaveText('6 个问题没答');
    const toast = await page.evaluate(() => { state.gapsAccepted = true; state.storyReviewPass = false; state.three = ['a', 'b', 'c']; document.querySelector('#toast').textContent = ''; go('story'); next(); return document.querySelector('#toast').textContent; });
    expect(toast).not.toContain('站得住');
  });

  test('the gap is named with the marker that is in the answer, whatever the UI language', async ({ page }) => {
    await finished(page, 'en');
    await page.evaluate(() => { state.defend[4] += '[待补]'; render(); });
    await expect(detail(page)).toContainText('Step 4 has 1 answer marked [待补].');
    await page.evaluate(() => { state.defend[5] += '[Needed]'; render(); });
    await expect(detail(page)).toContainText('Step 4 has 2 answers marked [待补] / [Needed].');
  });

  for (const width of [390, 1512, 1905]) test(`the badge has its own row and the score stays on one line at ${width} (en)`, async ({ page }) => {
    await finished(page, 'en');
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => { state.followups = [{ parent: 'outcome', q: 'When?', text: '' }]; state.defend[4] += '[Needed]'; state.defend[5] += '[Needed]'; state.claudeScore = { key: storyKey(), dims: Object.fromEntries(SCORE_IDS.map((k) => [k, 2])) }; render(); });
    await expect(page.locator('.dl-score strong')).toHaveText('Story score 10/10');
    const [score, badge, line] = await page.evaluate(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(); return [box('.dl-score > div').bottom, box('.dl-ready').top, box('.dl-score strong').height]; });
    expect(badge).toBeGreaterThanOrEqual(score);
    expect(line).toBeLessThan(30);
  });

  for (const [lang, mark] of [['zh', '[待补 <b>数量</b>]'], ['en', '[待补 <img src=x onerror="window.hit=1">]'], ['zh', '[待补]'], ['en', '[Needed]']]) test(`the marker is shown as text: ${mark} (${lang})`, async ({ page }) => {
    await finished(page, lang);
    await page.evaluate((mark) => { state.defend[4] += mark; state.found.wisdom.text += mark; render(); }, mark);
    await expect(detail(page)).toContainText(lang === 'zh' ? `第 2 步有 1 个回答标了 ${mark}。第 4 步有 1 个回答标了 ${mark}。` : `Step 2 has 1 answer marked ${mark}. Step 4 has 1 answer marked ${mark}.`);
    expect(await detail(page).locator('*').count()).toBe(0);
    expect(await page.evaluate(() => 'hit' in window)).toBe(false);
  });

  test('a gap inside a step 2 answer counts too', async ({ page }) => {
    await finished(page);
    await page.evaluate(() => { state.found.wisdom.text += '[待补]'; render(); });
    await expect(detail(page)).toContainText('第 2 步有 1 个回答标了 [待补]。');
  });
});

test.describe('skipping a step 2 follow-up', () => {
  const FU = [{ parent: 'outcome', q: '从哪个动作开始计时？', text: '' }, { parent: 'stake', q: '是谁提出的？', text: '' }];
  /** Step 2 with these follow-ups, as a list or one question at a time. */
  const story = async (page, { all = true, fu = FU, lang = 'zh' } = {}) => {
    const errors = await finished(page, lang);
    await page.evaluate(([fu, all]) => { state.followups = structuredClone(fu); state.lessonAll = all; go('story'); state.focus = 'fu0'; render(); }, /** @type {const} */ ([fu, all]));
    return errors;
  };
  const lists = (page) => page.evaluate(() => [state.followups.map((x) => x.q), state.skippedFollowups.map((x) => x.q)]);
  const [Q0, Q1] = FU.map((x) => x.q);

  test('list: skip marks the row, undo brings it back', async ({ page }) => {
    const errors = await story(page);
    await expect(page.locator('[data-action^="fuSkip:"]')).toHaveText(['跳过这题', '跳过这题']);
    await page.click('[data-action="fuSkip:0"]');
    expect(await lists(page)).toEqual([[Q1], [Q0]]);
    expect(await page.evaluate(() => state.focus)).toBe('fu0');
    await expect(page.locator('.fu-head .section-count')).toHaveText('1 个待回答');
    const row = page.locator('.fu-list li').last();
    await expect(row).toContainText(Q0);
    await expect(row.locator('.f-status')).toHaveText('已跳过');
    await row.locator('button').click();
    expect(await lists(page)).toEqual([[Q1, Q0], []]);
    await expect(page.locator('.fu-head .section-count')).toHaveText('2 个待回答');
    expect(errors).toEqual([]);
  });

  test('one question at a time: skip moves on, undo returns to the question', async ({ page }) => {
    await story(page, { all: false });
    await expect(h1(page)).toHaveText(Q0);
    await page.click('[data-action="fuSkip:0"]');
    await expect(h1(page)).toHaveText(Q1);
    await expect(page.locator('.lesson')).toContainText('已跳过 1 个追问。');
    await page.click('[data-action="fuUnskip:0"]');
    await expect(h1(page)).toHaveText(Q0);
    expect(await lists(page)).toEqual([[Q1, Q0], []]);
  });

  test('skipping from an open editor keeps the typed text for undo, and out of the story', async ({ page }) => {
    await story(page);
    await page.click('[data-action="fuFocus:0"]');
    await page.keyboard.type('从打开录音开始。');
    await page.click('[data-action="fuSkip:0"]');
    await page.waitForTimeout(400);
    expect(await lists(page)).toEqual([[Q1], [Q0]]);
    expect(await page.evaluate(() => storyValues().outcome)).not.toContain('打开录音');
    await page.click('[data-action="fuUnskip:0"]');
    expect(await page.evaluate(() => state.followups[1].text)).toBe('从打开录音开始。');
  });

  for (const all of [true, false]) {
    const view = all ? 'list' : 'one question';
    test(`unsent composer text stays with its question: the only follow-up (${view})`, async ({ page }) => {
      await story(page, { all, fu: [FU[0]] });
      await page.fill('#guideText', '从打开录音开始。');
      await page.click('[data-action="fuSkip:0"]');
      expect(await page.evaluate(() => [state.draftFrom, state.drafts.story, document.querySelector('#guideText').value])).toEqual([null, '', '']);
      await page.click('[data-action="fuUnskip:0"]');
      expect(await page.evaluate(() => state.followups)).toEqual([{ ...FU[0], text: '从打开录音开始。' }]);
    });

    test(`unsent composer text does not move to the next question, also after leaving (${view})`, async ({ page }) => {
      await story(page, { all });
      await page.fill('#guideText', '从打开录音开始。');
      await page.click('[data-action="fuSkip:0"]');
      await expect(page.locator('#guideText')).toHaveValue('');
      await page.evaluate(() => { go('publish'); go('story'); });
      expect(await page.evaluate(() => state.followups)).toEqual([FU[1]]);
      // Now a draft for the question that is left, then undo: each text stays with its own question.
      await page.evaluate(() => { state.focus = 'fu0'; render(); });
      await page.fill('#guideText', '研究员。');
      await page.click('[data-action="fuUnskip:0"]');
      await expect(page.locator('#guideText')).toHaveValue('');
      await page.evaluate(() => { go('publish'); go('story'); });
      expect(await page.evaluate(() => state.followups)).toEqual([{ ...FU[1], text: '研究员。' }, { ...FU[0], text: '从打开录音开始。' }]);
    });
  }

  test('unsent text for another question, or for none, is not lost or moved by a skip', async ({ page }) => {
    await story(page);
    await page.evaluate(() => { state.focus = 'fu1'; render(); });
    await page.fill('#guideText', '研究员。');
    await page.click('[data-action="fuSkip:0"]');
    expect(await page.evaluate(() => state.followups)).toEqual([{ ...FU[1], text: '研究员。' }]);
    await page.evaluate((fu) => { state.followups = structuredClone(fu); state.skippedFollowups = []; state.focus = null; render(); }, FU);
    await page.fill('#guideText', '还没想好放哪。');
    await page.click('[data-action="fuSkip:0"]');
    await expect(page.locator('#guideText')).toHaveValue('还没想好放哪。');
    await page.evaluate(() => { go('publish'); go('story'); });
    expect(await page.evaluate(() => state.followups)).toEqual([FU[1]]);
  });

  test('one question at a time with no row selected: the text belongs to the question on screen', async ({ page }) => {
    await story(page, { all: false });
    await page.evaluate(() => { state.three = ['a', 'b', 'c']; state.focus = null; render(); });
    await expect(h1(page)).toHaveText(Q0);
    await page.fill('#guideText', '从打开录音开始。');
    await page.click('[data-action="fuSkip:0"]');
    expect(await page.evaluate(() => [state.followups, state.skippedFollowups])).toEqual([[FU[1]], [{ ...FU[0], text: '从打开录音开始。' }]]);
  });

  test('an answered follow-up has no skip, and a review does not ask a skipped one again', async ({ page }) => {
    await story(page, { fu: [{ ...FU[0], text: '从打开录音开始。' }, FU[1]] });
    await expect(page.locator('[data-action^="fuSkip:"]')).toHaveCount(1);
    await page.click('[data-action="fuSkip:1"]');
    expect(await page.evaluate((x) => addFollowups([{ parent: x.parent, q: x.q }]), FU[1])).toBe(0);
  });

  for (const [lang, want] of Object.entries({
    zh: { ready: ['你的故事，准备好了。', '已跳过 1 个追问。可以下载了。'], open: ['还有 1 个追问没答。', '第 2 步还有 1 个追问没答。已跳过 1 个追问。现在就能下载，补完再下载一次。'], undone: '还有 2 个追问没答。', skip: '跳过这题' },
    en: { ready: ['Your story is ready.', '1 follow-up skipped. Ready to download.'], open: ['Still to do: 1 follow-up.', 'Step 2 has 1 open follow-up. 1 follow-up skipped. Download now, and again when you’re done.'], undone: 'Still to do: 2 follow-ups.', skip: 'Skip this one' },
  })) test(`download page names it once and no longer counts it as missing (${lang})`, async ({ page }) => {
    await story(page, { lang });
    await expect(page.locator('[data-action="fuSkip:0"]')).toHaveText(want.skip);
    const at = async (title, text) => { await page.evaluate(() => go('publish')); await expect(h1(page)).toHaveText(title); if (text) await expect(detail(page)).toHaveText(text); };
    await page.click('[data-action="fuSkip:0"]');
    await at(want.open[0], want.open[1]);
    await page.evaluate(() => { state.followups[0].text = '研究员。'; });
    await at(want.ready[0], want.ready[1]);
    await page.evaluate(() => { state.followups[0].text = ''; go('story'); });
    await page.click('[data-action="fuUnskip:0"]');
    await at(want.undone);
  });

  test('the skip survives a reload', async ({ page }) => {
    await story(page);
    await page.click('[data-action="fuSkip:0"]');
    await page.reload();
    expect(await lists(page)).toEqual([[Q1], [Q0]]);
  });
});

test.describe('project file', () => {
  const KEEP = ['followups', 'skippedFollowups', 'defend', 'drafted', 'claudeScore', 'slidesDrafted', 'three', 'threeAuto', 'scenes', 'audience'];
  const snap = (page) => page.evaluate((keep) => JSON.parse(JSON.stringify(Object.fromEntries(keep.map((k) => [k, state[k]])))), KEEP);

  test('download, then import into a fresh browser: same follow-ups, answers, drafts and score', async ({ page, browser }) => {
    await finished(page);
    await page.evaluate((notes) => {
      state.brief = notes; state.audience = { interview: ['hr'] };
      state.drafted = { key: textKey(notes), items: { stake: notes.split('\n')[0] } };
      state.followups = [{ parent: 'outcome', q: '从哪个动作开始计时？', text: '' }, { parent: 'stake', q: '谁提出的？', text: '研究员。' }];
      state.skippedFollowups = [{ parent: 'decision', q: '你放弃了什么？', text: '' }];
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

  test('importing a project drops the unsent text and review passes of the last one', async ({ page }) => {
    await finished(page);
    await page.evaluate(() => { state.storyReviewPass = state.defReviewPass = true; go('defend'); });
    await page.fill('#guideText', 'PREVIOUS PROJECT');
    await page.evaluate(() => { go('story'); state.focus = 'stake'; render(); });
    await page.fill('#guideText', 'PREVIOUS STORY');
    await page.evaluate(() => go('dump'));
    const json = await page.evaluate(() => JSON.stringify({ ...projectData(), brief: 'NEW', found: {}, defend: {} }));
    await page.evaluate(() => { state.drafts.story = 'PREVIOUS STORY'; state.draftFrom = 'stake'; state.deckUndo = { i: 0, scene: {} }; });
    await reachNotes(page);
    await page.setInputFiles('#fileInput', { name: 'old.lumi.md', mimeType: 'text/markdown', buffer: Buffer.from('<!-- LUMI_PROJECT\n' + json + '\nLUMI_PROJECT -->') });
    await page.click('[data-action="rework:defend"]');
    await expect(page.locator('#guideText')).toHaveValue('');
    expect(await page.evaluate(() => [state.storyReviewPass, state.defReviewPass, state.draftFrom, state.deckUndo, state.found, JSON.stringify(state).includes('PREVIOUS')])).toEqual([false, false, null, null, {}, false]);
  });

  test('an older or damaged file clears these fields instead of keeping the last project', async ({ page }) => {
    await finished(page);
    const got = await page.evaluate(() => {
      const read = () => JSON.stringify([state.followups, state.skippedFollowups, state.defend, state.drafted, state.claudeScore]), out = [];
      state.followups = [{ parent: 'stake', q: 'x', text: '' }]; state.skippedFollowups = [{ parent: 'stake', q: 'y', text: '' }];
      restoreProjectData({ brief: 'a' }, 'old'); out.push(read());
      restoreProjectData({ brief: 'a', followups: [{ parent: 'nope', q: 'x' }, null], skippedFollowups: [{ parent: 'stake', q: 1 }], defend: { a: 'x', 1: {} }, drafted: { items: {} }, claudeScore: { key: 'k', dims: { tension: '<b>' } } }, 'bad'); out.push(read());
      return out;
    });
    expect(got).toEqual(['[[],[],{},null,null]', '[[],[],{},null,null]']);
  });

  test('text in an imported file never becomes markup', async ({ page }) => {
    await finished(page);
    const got = await page.evaluate(() => {
      const bad = '"><img src=x onerror="window.hit=1">', html = [];
      restoreProjectData({ brief: 'a', purpose: 'report', duration: bad, generatedImage: 'data:image/png,' + bad, audience: { report: ['c:' + bad] }, customRoles: { report: ['c:' + bad] },
        scenes: [{ zh: 'a', en: 'a', job: 'outcome', anim: bad, image: 'data:image/png,' + bad }] }, 'bad');
      const kept = [state.duration, state.generatedImage, state.scenes[0].anim, state.scenes[0].image];
      state.restoreOpen = false;
      state.scenes[0].anim = bad;
      html.push(slideHTML(state.scenes[0], 0), defendViewAll());
      const d = document.createElement('div'); d.innerHTML = html.join('');
      return { kept, injected: d.querySelectorAll('[onerror]').length, shown: d.textContent.includes(bad) };
    });
    expect(got).toEqual({ kept: ['', null, undefined, undefined], injected: 0, shown: true });
    expect(await page.evaluate(() => 'hit' in window)).toBe(false);
  });

  test('a normal imported length, image and animation are kept', async ({ page }) => {
    await finished(page);
    const got = await page.evaluate(() => { const image = 'data:image/png;base64,iVBORw0KGgo='; restoreProjectData({ brief: 'a', duration: '15', generatedImage: image, scenes: [{ zh: 'a', en: 'a', anim: 'rise', image }] }, 'ok'); return [state.duration, state.generatedImage === image, state.scenes[0].anim, state.scenes[0].image === image]; });
    expect(got).toEqual(['15', true, 'rise', true]);
  });
});
