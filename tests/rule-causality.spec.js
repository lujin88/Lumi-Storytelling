// @ts-check
// Rule-built scripts and takeaways must not add a cause or a personal trade-off the user did not state.
// Fixtures are projects exported by the 2026-12-31 turning-point evaluation (simulated cases, no real people),
// including the takeaways the old rules had already saved in them.
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { openApp, showAll } = require('./helpers');
const PROJECTS = require('./fixtures/turning-point-projects.json');

const ADDED = /因此|所以|我敢取舍|Therefore|So |I make the trade-off/;
const open = (page, project) => openApp(page, { storage: { 'lumi-workbench-v1': JSON.stringify(project) } });
const downloadedScript = async (page, mode) => {
  await page.evaluate((mode) => { state.page = 'talk'; state.scriptMode = mode; state.pkgSel = ['talk.md']; render(); }, mode);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { downloadPackage(); })]);
  return fs.readFileSync(await download.path(), 'utf8');
};
/** Every sentence the user gave, as saved. */
const whole = (x) => x.replace(/。\s+/g, '。').replace(/。$/, '');
const facts = (project) => Object.values(project.found).flatMap((f) => f.text.split(/(?<=。)\s*/));

for (const id of ['C06', 'C07', 'C09', 'C10']) {
  test(`${id}: a saved project loses the added cause and trade-off, and keeps the facts`, async ({ page }) => {
    const project = PROJECTS[id];
    const errors = await open(page, project);
    const now = await page.evaluate(() => ({ three: state.three, found: state.found, brief: state.brief }));
    expect(now.three.join('\n')).not.toMatch(ADDED);
    expect(now.three.join('\n')).not.toContain('看清真正的问题');
    expect(now.found).toEqual(project.found);
    expect(now.brief).toBe(project.brief);
    for (const mode of ['notes', 'full']) {
      const text = await downloadedScript(page, mode);
      expect(text).not.toMatch(ADDED);
      for (const fact of facts(project)) expect(text).toContain(fact.replace(/。$/, ''));
    }
    expect(errors).toEqual([]);
  });
}

for (const id of ['C01', 'C04', 'C05', 'C08']) {
  test(`${id}: a supported turn keeps the user's cause, old direction and own words`, async ({ page }) => {
    const project = PROJECTS[id];
    await open(page, project);
    const text = await downloadedScript(page, 'full');
    for (const fact of facts(project)) expect(text).toContain(fact.replace(/。$/, ''));
    const decision = await page.evaluate(() => state.three[1]);
    expect(decision).toBe('项目决定：' + whole(project.found.decision.text));
  });
}

test('English rule transitions add no cause', async ({ page }) => {
  await open(page, { ...PROJECTS.C07, lang: 'en' });
  expect(await downloadedScript(page, 'full')).not.toMatch(ADDED);
});

test('hand-edited takeaways, lines and scripts stay as written', async ({ page }) => {
  const scenes = PROJECTS.C07.scenes.map((s) => (s.job === 'decision' ? { ...s, zhs: '因此我手改过这一句。' } : s));
  await open(page, { ...PROJECTS.C07, scenes, three: ['我敢取舍：这是我自己写的', ...PROJECTS.C07.three.slice(1)] });
  expect(await page.evaluate(() => state.three[0])).toBe('我敢取舍：这是我自己写的');
  expect(await downloadedScript(page, 'full')).toContain('因此我手改过这一句。');
  await page.evaluate(() => { state.script.zh = '所以这是我手改的逐字稿'; state.scriptEdited.zh = true; });
  expect(await downloadedScript(page, 'notes')).toContain('所以这是我手改的逐字稿');
});

// A project saved by the old rules, with the approval recorded in the first person.
for (const [lang, text, claim, subject] of [
  ['zh', '我记录了最终审批放弃全文搜索，改按团队筛选。审批没有写明触发因素。', '我敢取舍', '最终审批放弃全文搜索'],
  ['en', 'I recorded that final approval dropped full-text search and switched to team filtering. No trigger was written down.', 'I make the trade-off', 'final approval dropped full-text search'],
]) {
  test(`${lang}: C07 saved data keeps approval as the one who decided`, async ({ page }) => {
    const old = `${claim}：${text.slice(0, 16)}…`;
    await open(page, { ...PROJECTS.C07, lang, found: { ...PROJECTS.C07.found, decision: { text } }, three: ['', old, ''], threeAuto: ['', old, ''], scenes: null });
    await page.evaluate(() => { state.page = 'story'; render(); });
    await showAll(page);
    await expect(page.locator('.three-list')).not.toContainText(claim);
    await expect(page.locator('.three-list')).toContainText(subject);
    for (const mode of ['notes', 'full']) {
      const out = await downloadedScript(page, mode);
      expect(out).not.toContain(claim);
      expect(out).toContain(subject);
    }
  });
}

// Independent re-check of 40c95b0: [id, ui language, speaker's own choice?, decision answer]. The six wrong
// claims and the dropped sentence came from here. No case is claimed now, including the speaker's own choices.
const CLAIMS = require('./fixtures/takeaway-claims.json');
const HELD_OUT = require('./fixtures/takeaway-heldout.json');
const CLAIM = /我敢取舍|我能看清|我能拿到|I make the trade-off|I find the real|I deliver/;
for (const [id, lang, , text] of CLAIMS) {
  test(`${id}: page, notes download and full script keep the words and claim nothing`, async ({ page }) => {
    await open(page, { ...PROJECTS.C07, lang, found: { ...PROJECTS.C07.found, decision: { text } }, three: ['', '', ''], threeAuto: ['', '', ''], scenes: null });
    await page.evaluate(() => { state.page = 'story'; render(); });
    await showAll(page);
    const row = (await page.locator('.three-list .f-q').allTextContents())[1];
    expect(row).not.toMatch(CLAIM);
    const notes = await downloadedScript(page, 'notes');
    expect(notes).toContain(row);
    const full = await downloadedScript(page, 'full');
    // Each sentence as often as it was given, so a repeat inside a quotation cannot stand in for it.
    const sentences = text.split(/(?<=[。！？!?])|(?<=\.)(?=\s)|\n+/).map((x) => x.trim().replace(/[。.]$/, '')).filter(Boolean);
    for (const out of [notes, full]) {
      expect(out).not.toMatch(CLAIM);
      let rest = out.split(/^## 04[^\n]*$/m)[1].split(/^## 05/m)[0];
      for (const sentence of [...sentences].sort((a, b) => b.length - a.length)) {
        expect(rest, `missing: ${sentence}`).toContain(sentence);
        rest = rest.replace(sentence, '');
      }
    }
  });
}

test('sentences the narrow rules misread stay plain, and a quotation is not cut open', async ({ page }) => {
  await openApp(page);
  for (const [, text] of HELD_OUT) {
    const got = await page.evaluate((text) => { state.lang = 'zh'; state.found = { reframe: { text }, decision: { text }, outcome: { text } }; return threeDraft(); }, text);
    for (const line of got) {
      expect(line).not.toMatch(CLAIM);
      if (line) expect(line).toContain(text.replace(/[。.]$/, ''));
    }
  }
  const quoted = '王岚说：「先别急。我取消全文搜索。」';
  expect(await page.evaluate((text) => { state.found = { decision: { text } }; return threeDraft()[1]; }, quoted)).toBe('项目决定：' + quoted);
});

for (const [id] of [['C01'], ['C07'], ['C08']]) {
  for (const lang of ['zh', 'en']) {
    test(`${id} (${lang} ui): the evaluation project on the page and in both downloads`, async ({ page }) => {
      await open(page, { ...PROJECTS[id], lang });
      await page.evaluate(() => { state.page = 'story'; render(); });
      await showAll(page);
      const row = (await page.locator('.three-list .f-q').allTextContents())[1];
      expect(row).toBe((lang === 'zh' ? '项目决定：' : 'Project decision: ') + whole(PROJECTS[id].found.decision.text));
      expect(await downloadedScript(page, 'notes')).toContain(row);
      const full = await downloadedScript(page, 'full');
      for (const fact of facts(PROJECTS[id])) expect(full).toContain(fact.replace(/。$/, ''));
    });
  }
}

// Second independent review (22b5e4b): a summary, title or big number must not say more than the whole answer does.
const NOTE = '运营在周会上逐条整理了各区域反馈，'.repeat(20) + '并写下「我决定取消全文搜索」。这是记录，不代表我决定取消全文搜索。';
const slides = (page, lang, found) => page.evaluate(([lang, found]) => {
  Object.assign(state, { lang, brief: '', scenes: null, three: ['', '', ''], threeAuto: ['', '', ''], found: Object.fromEntries(Object.entries(found).map(([k, text]) => [k, { text }])) });
  const sc = getScenes(), by = (job) => sc.find((s) => s.job === job);
  return { rows: threeDraft(), titles: Object.fromEntries(sc.map((s) => [s.job, s[lang]])), number: sceneStat(by('outcome')), script: fullScriptMD(), deck: presentationHTML() };
}, [lang, found]);

test('a summary is the whole answer or nothing, and a quotation is not split', async ({ page }) => {
  await openApp(page);
  const quote = 'The committee’s note reads ‘I dropped search. I kept filters.’ I only copied it.';
  const quoted = await slides(page, 'en', { decision: quote });
  expect(quoted.rows[1]).toBe('Project decision: ' + quote.replace(/\.$/, ''));
  expect(quoted.titles.decision).toBe('Project decision');
  expect(quoted.script).toContain(quote);
  const long = await slides(page, 'zh', { decision: NOTE });
  expect(long.rows[1]).toBe('');
  expect(long.script).toContain('这是记录，不代表我决定取消全文搜索。');
  expect((await slides(page, 'zh', { decision: '基于两轮回访，我决定取消默认代收。' })).rows[1]).toBe('项目决定：基于两轮回访，我决定取消默认代收');
});

test('the problem title keeps “not verified” and “hypothesis”', async ({ page }) => {
  await openApp(page);
  for (const [lang, text, title] of [
    ['zh', '运营未验证真正的问题是资料缺失，仅在会上提出此假设。', null],
    ['en', 'We did not establish that the real problem was missing records: it was a hypothesis.', null],
    ['zh', '真正的问题是资料缺失。这只是假设。', '对问题的理解'],
    ['en', 'Across three retrospectives we talked about it, but we never established from any record that the real problem was missing files or missing owners at all.', 'How we saw the problem'],
  ]) expect((await slides(page, lang, { reframe: text })).titles.reframe).toBe(title || text.replace(/[。.]$/, ''));
});

test('the big number is a measured one, or none', async ({ page }) => {
  await openApp(page);
  for (const [lang, outcome, number] of [
    ['zh', '目标是 7%，现场实测破损率为 11%。两项采用同一口径。', '11%'],
    ['en', 'We hoped for 7%, but the measured damage rate was 11%. Both use the same denominator.', '11%'],
    ['zh', '退款率实测为 19%。', '19%'], ['en', 'The measured refund rate was 19%.', '19%'],
    ['zh', '两周试用实测，平均时间从 12 分钟降到 3 分钟。', '12 → 3 分钟'], ['en', 'Measured over two weeks, average time went from 12 minutes to 3 minutes.', '12 → 3 minutes'],
    ['zh', '试点四周后，从三天缩短到四小时。', '三天 → 四小时'],
    ['zh', '目标是 12%。实测退款率是 19%。', '19%'], ['en', 'The target was 12%. The measured refund rate was 19%.', '19%'],
    ['zh', '目标是从 12 分钟降到 3 分钟。', ''], ['en', 'The goal was to cut handling time from 12 minutes to 3 minutes.', ''],
    ['zh', '退款率目标为 12%，实测是 19%，口径不同，不能判断变化。', ''], ['en', 'The refund target was 12%; observed rate was 19% under a different definition.', ''],
    ['zh', '培训覆盖 17 人。同期发生 43 次退款，两项指标分属不同系统，未建立因果。', ''], ['zh', '第 2 版上线后收到反馈。', ''],
  ]) {
    const got = await slides(page, lang, { outcome });
    expect(got.number, outcome).toBe(number);
    if (number) expect(got.deck).toContain(number);
    if (/口径不同|different definition|未建立因果/.test(outcome)) {
      const result = got.deck.split('id="slide-4"')[1].split('</section>')[0];
      expect(result).not.toContain('class="stat"');
    }
    expect(got.script).toContain(outcome.replace(/[。.]$/, '').split(/。|\. /)[0]);
  }
});

test('a saved takeaway with no record of being drafted is left as it was', async ({ page }) => {
  await open(page, { ...PROJECTS.C07, three: ['', '我敢取舍：旧稿', ''], threeAuto: [] });
  expect(await page.evaluate(() => state.three[1])).toBe('我敢取舍：旧稿');
});

test('a supplied value qualified by its source or denominator has no emphasis or gap', async ({ page }) => {
  await openApp(page);
  for (const [lang, outcome] of [
    ['zh', '现场实测破损率为 11%。两批的分母取法各异。'],
    ['en', 'The observed damage rate was 11%. Only the first group included returned parcels.'],
    ['zh', '备注摘录：「隔壁组实测破损率 11%。」我们只收集了访谈。'],
    ['en', 'The measured damage rate was 11%. The figure describes a rehearsal, not our deployment.'],
    ['zh', '供应商模拟的处理时间从 12 分钟降到 3 分钟。'],
    ['en', 'In a vendor simulation, processing time fell from 12 minutes to 3 minutes.'],
  ]) {
    const got = await slides(page, lang, { outcome });
    const slide = got.deck.split('id="slide-4"')[1].split('</section>')[0];
    expect(slide, outcome).not.toContain('class="stat"');
    expect(got.number).toBe('');
  }
});

test('result titles and emphasis use the same qualified reading', async ({ page }) => {
  await openApp(page);
  for (const { id, lang, answer, expected } of require('./fixtures/result-rates.json')) {
    const got = await slides(page, lang, { outcome: answer });
    const slide = got.deck.split('id="slide-4"')[1].split('</section>')[0];
    expect(got.number, id).toBe(expected?.startsWith('[') ? '' : expected || '');
    if (expected) expect(slide).toContain('class="stat">' + expected);
    else expect(slide).not.toContain('class="stat"');
    if (!expected || /^(?:mixed|same-|different-|neighbor-|adjacent-)/.test(id)) expect(got.titles.outcome).not.toMatch(/\d/);
  }
});
