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

for (const id of ['C01', 'C04', 'C05', 'C08']) {
  test(`${id}: a supported turn keeps the user's cause, old direction and own words`, async ({ page }) => {
    const project = PROJECTS[id];
    await open(page, project);
    const text = await downloadedScript(page, 'full');
    for (const fact of facts(project)) expect(text).toContain(fact.replace(/。$/, ''));
    const decision = await page.evaluate(() => state.three[1]);
    expect(decision).toBe('做法：' + project.found.decision.text.split('。')[0]);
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
  expect(await page.evaluate((text) => { state.found = { decision: { text } }; return threeDraft()[1]; }, quoted)).toBe('做法：' + quoted);
});

for (const [id] of [['C01'], ['C07'], ['C08']]) {
  for (const lang of ['zh', 'en']) {
    test(`${id} (${lang} ui): the evaluation project on the page and in both downloads`, async ({ page }) => {
      await open(page, { ...PROJECTS[id], lang });
      await page.evaluate(() => { state.page = 'story'; render(); });
      await showAll(page);
      const row = (await page.locator('.three-list .f-q').allTextContents())[1];
      expect(row).toBe((lang === 'zh' ? '做法：' : 'What was done: ') + PROJECTS[id].found.decision.text.split('。')[0]);
      expect(await downloadedScript(page, 'notes')).toContain(row);
      const full = await downloadedScript(page, 'full');
      for (const fact of facts(PROJECTS[id])) expect(full).toContain(fact.replace(/。$/, ''));
    });
  }
}
