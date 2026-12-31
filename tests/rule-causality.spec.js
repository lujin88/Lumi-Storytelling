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

for (const [id, traded] of [['C01', true], ['C04', false], ['C05', false], ['C08', true]]) {
  test(`${id}: a supported turn keeps the user's cause and old direction`, async ({ page }) => {
    const project = PROJECTS[id];
    await open(page, project);
    const text = await downloadedScript(page, 'full');
    for (const fact of facts(project)) expect(text).toContain(fact.replace(/。$/, ''));
    const decision = await page.evaluate(() => state.three[1]);
    // C01 and C08 are the speaker's own choice; C04 names no cost; in C05 operations chose.
    expect(decision.startsWith(traded ? '我敢取舍：' : '做法：')).toBe(true);
  });
}

test('takeaway claims follow the words in the answer, in Chinese and English', async ({ page }) => {
  await openApp(page);
  const draft = (lang, reframe, decision) => page.evaluate(([lang, reframe, decision]) => {
    state.lang = lang; state.found = { reframe: { text: reframe }, decision: { text: decision } }; return threeDraft().slice(0, 2);
  }, [lang, reframe, decision]);
  const label = async (...args) => (await draft(...args)).map((x) => x.split(/[：:]/)[0]);
  expect(await label('zh', '后来发现卡点是找订单。', '我放弃了自动摘要。')).toEqual(['我能看清真正的问题', '我敢取舍']);
  expect(await label('zh', '没有发现问题定义改变的记录。', '我没有放弃任何功能。')).toEqual(['问题理解', '做法']);
  expect(await label('zh', '启动时就明确了任务。', '团队推迟了改版。')).toEqual(['问题理解', '做法']);
  expect(await label('en', 'It turned out to be hand-offs.', 'I postponed the redesign.')).toEqual(['I find the real problem', 'I make the trade-off']);
  expect(await label('en', 'We never found a cause.', 'I did not drop it, and nothing was postponed.')).toEqual(['The problem', 'What was done']);
  expect(await label('en', 'The task was clear at kickoff.', 'The team dropped the export.')).toEqual(['The problem', 'What was done']);
});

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

// Who gave something up, not just whether “I” appears in the same sentence.
const SUBJECTS = {
  zh: {
    mine: ['我最终选择可选两小时时段，取消将门卫代收设为默认。', '基于两轮回访，我决定取消默认代收。', '我放弃了自动摘要。', '我决定先做查单入口，推迟表单改版。', '我决定把表单改版推迟。'],
    notMine: ['我记录了最终审批放弃全文搜索，改按团队筛选。', '最终审批放弃全文搜索，改按团队筛选。', '放弃全文搜索，改按团队筛选。', '审批要求我放弃全文搜索。', '我选择接受审批结果，审批取消了全文搜索。', '我负责取消订单功能。', '我把取消按钮移到右边。', '我们放弃了全文搜索。'],
    prefix: ['我敢取舍：', '做法：'],
  },
  en: {
    mine: ['I ultimately chose optional two-hour slots and cancelled doorman pickup as the default.', 'I decided to drop full-text search.', 'I dropped the auto-summary.', 'I chose team filtering instead of full-text search.'],
    notMine: ['I recorded that final approval dropped full-text search and switched to team filtering.', 'Final approval dropped full-text search.', 'Dropped full-text search and switched to team filtering.', 'Approval asked me to drop full-text search.', 'I chose to accept the result and final approval dropped full-text search.', 'We dropped full-text search.'],
    prefix: ['I make the trade-off: ', 'What was done: '],
  },
};
for (const [lang, { mine, notMine, prefix }] of Object.entries(SUBJECTS)) {
  test(`${lang}: the trade-off is claimed only for the speaker's own choice`, async ({ page }) => {
    await openApp(page);
    for (const [sentences, want] of [[mine, prefix[0]], [notMine, prefix[1]]]) {
      for (const sentence of sentences) {
        const got = await page.evaluate(([lang, text]) => { state.lang = lang; state.found = { decision: { text } }; return threeDraft()[1]; }, [lang, sentence]);
        expect(got.startsWith(want), `${sentence} -> ${got}`).toBe(true);
      }
    }
  });
}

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

test('C08 saved data keeps the personal choice in the story and both downloads', async ({ page }) => {
  await open(page, PROJECTS.C08);
  await page.evaluate(() => { state.page = 'story'; render(); });
  await showAll(page);
  await expect(page.locator('.three-list')).toContainText('我敢取舍：最终选择可选两小时时段，取消将门卫代收设为默认');
  expect(await downloadedScript(page, 'notes')).toContain('我敢取舍：最终选择可选两小时时段，取消将门卫代收设为默认');
  expect(await downloadedScript(page, 'full')).toContain('我最终选择可选两小时时段，取消将门卫代收设为默认');
});
