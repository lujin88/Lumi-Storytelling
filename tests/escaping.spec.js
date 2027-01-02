// @ts-check
// Output-escaping regression test. Text the user types, text in an imported project file and
// text a (mocked) provider returns must be shown as plain text, never parsed as markup.
// Local server on a random free port; every other request is mocked or aborted.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { test, expect } = require('@playwright/test');
const ROOT = path.resolve(__dirname, '..');

test.describe.configure({ timeout: 120000 }); // each test draws about 200 views

// ---- markers. Field names use letters only: Lumi rewrites digits it can't find in the source.
const TAIL = `<b id=lumi-marker>M</b> "><i id=lumi-marker2> ' onmouseover=' " data-lumi-attr="x`;
const m = (field) => `${field} ${TAIL}`;
const BAD = '#lumi-marker,#lumi-marker2,[onmouseover],[data-lumi-attr]';
const SHORT = ['<b id=lumi-marker>M</b>', '"><i id=lumi-marker2>', `' onmouseover='`]; // audience names: maxlength 24
const IDS = ['stake', 'challenge', 'reframe', 'decision', 'outcome', 'wisdom'];

// ---- server. variant: pristine | noesc (control: esc() disabled)
function pageHTML(variant) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  if (variant === 'pristine') return html;
  const lines = html.split('\n');
  const start = lines.indexOf('<script>');
  const i = lines.findIndex((l, k) => k > start && l.includes(',esc=s=>String('));
  lines[i] = lines[i].replace(/,esc=s=>String\(.*$/, `,esc=s=>String(s??'');`);
  return lines.join('\n');
}
async function serve(variant) {
  const html = pageHTML(variant);
  const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url || '/', 'http://x').pathname);
    if (p === '/') return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
    const f = path.join(ROOT, p);
    if (!f.startsWith(path.join(ROOT, 'assets') + path.sep) || !fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': f.endsWith('.webm') ? 'video/webm' : 'image/webp' }).end(fs.readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(null)));
  return { url: `http://127.0.0.1:${/** @type {any} */ (srv.address()).port}/`, close: () => srv.close() };
}

// ---- a run: page + detector + record of what was seen where
async function open(page, { variant = 'pristine', storage = {}, mock = null } = {}) {
  const srv = await serve(variant);
  const run = { page, seen: {}, bad: [], errors: [], external: [], dialogs: 0, srv };
  page.on('pageerror', (e) => run.errors.push(e.message));
  page.on('dialog', (d) => { run.dialogs++; d.dismiss(); });
  await page.context().route((u) => !u.href.startsWith(srv.url), async (route) => {
    const u = route.request().url();
    if (/^(data|blob):/.test(u)) return route.continue();
    run.external.push(u.split('?')[0]);
    return mock ? mock(route) : route.abort();
  });
  if (Object.keys(storage).length) await page.addInitScript((s) => {
    if (sessionStorage.seeded) return; sessionStorage.seeded = 1;
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, storage);
  await page.goto(srv.url);
  await page.locator('#content h1').first().waitFor();
  return run;
}
/** Check the live DOM and note which fields are visible as literal text. */
async function check(run, view) {
  const r = await run.page.evaluate(({ BAD, TAIL }) => {
    const vis = (e) => !!e.getClientRects().length;
    const root = document.querySelector('dialog[open]') ? [document.querySelector('dialog[open]'), document.body] : [document.body];
    const text = root.map((x) => /** @type {any} */ (x).innerText).join('\n');
    const vals = [...document.querySelectorAll('textarea,input:not([type=password])')].filter(vis).map((e) => /** @type {any} */ (e).value).join('\n');
    const opts = [...document.querySelectorAll('option')].map((e) => e.textContent).join('\n');
    const find = (s) => [...new Set([...s.matchAll(/([A-Za-z-]+) <b id=lumi-marker>/g)].filter((x) => s.startsWith(x[1] + ' ' + TAIL, x.index)).map((x) => x[1]))];
    return { bad: [...document.querySelectorAll(BAD)].map((e) => `${e.outerHTML.slice(0, 90)} in <${e.parentElement?.tagName.toLowerCase()} class="${e.parentElement?.className}">`), vis: find(text + '\n' + vals + '\n' + opts), all: text + '\n' + vals };
  }, { BAD, TAIL });
  if (r.bad.length) run.bad.push({ view, hits: r.bad });
  for (const f of r.vis) (run.seen[f] ??= []).push(view);
  return r;
}
const finish = (run) => run.srv.close();
/** Draw every view of the app from the current state, in both languages. Returns nothing; results go to run. */
async function sweep(run, tag) {
  const { page } = run;
  const step = async (view, fn, arg) => {
    try { await page.evaluate(fn, arg); } catch (e) { run.errors.push(`${view}: ${String(e).split('\n')[0]}`); return; }
    await check(run, `${tag}/${view}`);
  };
  /* eslint-disable no-undef */
  // @ts-ignore — state, render… are the page's own top-level bindings
  const base = (p) => { document.querySelector('#modal').open && document.querySelector('#modal').close(); Object.assign(state, { page: p.page, editing: null, focus: null, threeFocus: null, restoreOpen: false, dumpBeat: null, ...p }); render(); };
  // Slide views clear the saved script when a slide field loses focus, so put it back before the script view.
  // @ts-ignore
  const script = await page.evaluate(() => JSON.parse(JSON.stringify([state.script, state.scriptEdited])));
  for (const lang of ['zh', 'en']) {
    const L = lang + '/';
    for (const b of ['purpose', 'audience', 'duration', 'notes']) await step(L + 'step1-' + b, base, { page: 'dump', lang, lessonAll: false, dumpBeat: b });
    await step(L + 'step1-all', base, { page: 'dump', lang, lessonAll: true });
    // @ts-ignore
    const [fus, slides] = await page.evaluate(() => [state.followups.length, getScenes().length]);
    const keys = [...IDS.map((id) => [id, { focus: id }]), ...[0, 1, 2].map((i) => ['three' + i, { threeFocus: i }]), ...Array.from({ length: fus }, (_, i) => ['fu' + i, { focus: 'fu' + i }])];
    for (const [k, f] of keys) {
      await step(`${L}step2-one-${k}`, base, { page: 'story', lang, lessonAll: false, ...f });
      await step(`${L}step2-one-${k}-edit`, base, { page: 'story', lang, lessonAll: false, ...f, editing: k });
      await step(`${L}step2-all-${k}-edit`, base, { page: 'story', lang, lessonAll: true, ...f, editing: k });
    }
    await step(L + 'step2-all-score-open', base, { page: 'story', lang, lessonAll: true, scoreOpen: true });
    await step(L + 'step3-style', base, { page: 'build', lang, lessonAll: false, styleAsked: false, sample: false });
    for (const mode of ['outline', 'full']) {
      for (let i = 0; i < slides; i++) await step(`${L}step3-one-${mode}-${i}`, base, { page: 'build', lang, lessonAll: false, styleAsked: true, scriptMode: mode, selected: i });
      await step(`${L}step3-all-${mode}`, base, { page: 'build', lang, lessonAll: true, styleAsked: true, scriptMode: mode });
    }
    // @ts-ignore
    for (let i = 0; i < slides; i++) await step(`${L}step3-zoom-${i}`, (i) => { openZoom(i); }, i);
    for (let i = 0; i < slides; i++) {
      await step(`${L}step4-one-${i}`, base, { page: 'defend', lang, lessonAll: false, defendOpen: i });
      await step(`${L}step4-one-${i}-edit`, base, { page: 'defend', lang, lessonAll: false, defendOpen: i, editing: 'def' + i });
      await step(`${L}step4-all-${i}`, base, { page: 'defend', lang, lessonAll: true, defendOpen: i });
      await step(`${L}step4-all-${i}-edit`, base, { page: 'defend', lang, lessonAll: true, defendOpen: i, editing: 'def' + i });
    }
    await step(L + 'step5', base, { page: 'publish', lang, lessonAll: false });
    for (const p of ['settings', 'support', 'privacy']) await step(L + p, base, { page: p, lang });
    await step(L + 'restore', base, { page: 'dump', lang, restoreOpen: true });
    // Views and dialogs with no route in this version, still in the file.
    // render() redirects these pages, so call the view functions directly.
    await step(L + 'unrouted-map', () => { document.querySelector('#modal').close(); document.querySelector('#content').innerHTML = '<section class="page page-map page-storyboard">' + mapView() + '</section>'; });
    // @ts-ignore
    for (let i = 0; i < slides; i++) await step(`${L}unrouted-editScene-${i}`, (i) => { document.querySelector('#modal').close(); editScene(i); }, i);
    await step(L + 'unrouted-talk', ([script, scriptEdited]) => { document.querySelector('#modal').close(); Object.assign(state, { script, scriptEdited, talkHeadOpen: true }); document.querySelector('#content').innerHTML = '<section class="page page-talk page-script">' + scriptView() + '</section>'; }, script);
    // @ts-ignore
    await step(L + 'unrouted-buildView', () => { state.page = 'build'; document.querySelector('#content').innerHTML = '<section class="page">' + buildView() + '</section>'; });
    // @ts-ignore
    for (const p of ['story', 'defend', 'talk']) await step(`${L}guide-${p}`, (p) => { state.page = p; render(); const b = document.createElement('button'); b.dataset.action = 'guide'; document.body.append(b); b.click(); b.remove(); }, p);
    await step(L + 'end', base, { page: 'dump', lang });
  }
}
/** Stored (uncompressed) ZIP with one file, as Lumi exports it. */
function zip(name, text) {
  const n = Buffer.from(name), d = Buffer.from(text), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
  l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length + d.length, 16);
  return Buffer.concat([l, n, d, c, n, e]);
}
function unzip(buf) {
  const out = {};
  for (let p = 0; buf.readUInt32LE(p) === 0x04034b50;) {
    const size = buf.readUInt32LE(p + 18), nl = buf.readUInt16LE(p + 26), s = p + 30 + nl;
    out[buf.subarray(p + 30, s).toString()] = buf.subarray(s, s + size).toString(); p = s + size;
  }
  return out;
}
async function importProject(run, data, how = 'zip') {
  const { page } = run;
  // @ts-ignore
  await page.evaluate(() => { state.page = 'dump'; state.lessonAll = true; render(); });
  const json = JSON.stringify(data);
  await page.setInputFiles('#fileInput', how === 'zip'
    ? { name: 'project.zip', mimeType: 'application/zip', buffer: zip('lumi-project.json', json) }
    : { name: 'project.lumi.md', mimeType: 'text/markdown', buffer: Buffer.from(`<!-- LUMI_PROJECT\n${json}\nLUMI_PROJECT -->`) });
  await expect(page.locator('.restore-page')).toBeVisible();
}
/** Real Step 5 download, then open the exported slides in a new tab and check them the same way. */
async function exported(run, tag) {
  const { page } = run;
  const seen = {};
  for (const lang of ['zh', 'en']) {
    // @ts-ignore
    await page.evaluate((lang) => { Object.assign(state, { page: 'publish', lang, lessonAll: false, restoreOpen: false }); render(); }, lang);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="downloadPackage"]')]);
    const files = unzip(fs.readFileSync(await dl.path()));
    expect(Object.keys(files)).toContain('index.html');
    const tab = await page.context().newPage();
    tab.on('dialog', (d) => { run.dialogs++; d.dismiss(); });
    await tab.setContent(files['index.html'], { waitUntil: 'load' });
    const r = await tab.evaluate(({ BAD }) => ({ bad: [...document.querySelectorAll(BAD)].map((e) => e.outerHTML.slice(0, 90)), text: document.body.innerText, title: document.title, sections: document.querySelectorAll('section').length, children: [...document.body.children].map((e) => e.tagName).join() }), { BAD });
    if (r.bad.length) run.bad.push({ view: `${tag}/export-${lang}`, hits: r.bad });
    await tab.close();
    seen[lang] = r;
  }
  return seen;
}
const scene = (i, over = {}) => { const w = ['a', 'b', 'c', 'd', 'e', 'f'][i]; return { job: IDS[i], type: ['statement', 'comparison', 'diagram', 'number', 'image', 'statement'][i], ev: ['stated', 'supported', 'inferred', 'stated', 'stated', 'missing'][i], anim: 'fade', zh: m('sc-zh-' + w), en: m('sc-en-' + w), zhp: m('sc-zhp-' + w), enp: m('sc-enp-' + w), zhv: m('sc-zhv-' + w), env: m('sc-env-' + w), zhb: m('sc-zhb-' + w), enb: m('sc-enb-' + w), zhs: m('sc-zhs-' + w), ens: m('sc-ens-' + w), remember: i % 3, ...over }; };
const project = (over = {}) => ({
  version: 2, brief: m('brief'), answers: ['story', 'defend', 'talk', 'build'].map((p) => `[${p}] ` + m('note-' + p)), purpose: 'interview', duration: '10',
  found: Object.fromEntries(IDS.map((id) => [id, { text: m('found-' + id) }])), three: ['a', 'b', 'c'].map((x) => m('three-' + x)), gapsAccepted: true, storyState: 'approved',
  script: { zh: '## 01 · ' + m('script-zh-h') + '\n\n- ' + m('script-zh-li') + '\n\n' + m('script-zh-p'), en: '## 01 · ' + m('script-en-h') + '\n\n- ' + m('script-en-li') + '\n\n' + m('script-en-p') }, scriptEdited: { zh: true, en: true },
  scenes: IDS.map((_, i) => scene(i)), selected: 0, direction: { zh: m('dir-zh'), en: m('dir-en') }, visualSource: 'guizang', generatedImage: null, approved: { map: true },
  followups: [{ parent: 'stake', q: m('fuq-a'), text: m('fut-a') }, { parent: 'decision', q: m('fuq-b'), text: '' }], skippedFollowups: [{ parent: 'outcome', q: m('fuq-skip'), text: m('fut-skip') }],
  defend: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((w, i) => [i, m('def-' + w)])), drafted: null, claudeScore: null, slidesDrafted: null, threeAuto: [], mapStale: true,
  audience: { interview: ['design', 'c:' + m('aud')], report: ['c:' + m('aud')] }, customRoles: { interview: [m('aud')], report: [m('aud')] }, ...over,
});
// Imported text that must be readable on screen (scene bridge and visual text only show in some layouts; see report).
const VISIBLE = ['brief', ...IDS.map((x) => 'found-' + x), 'three-a', 'three-b', 'three-c', 'fuq-a', 'fut-a', 'fuq-b', 'fuq-skip', 'aud',
  ...['a', 'b', 'c', 'd', 'e', 'f'].flatMap((w) => ['def-' + w, ...['sc-zh-', 'sc-en-', 'sc-zhp-', 'sc-enp-', 'sc-zhs-', 'sc-ens-', 'sc-zhv-', 'sc-env-'].map((p) => p + w)]),
  'script-zh-h', 'script-zh-li', 'script-zh-p', 'script-en-h', 'script-en-li', 'script-en-p', 'note-story', 'note-defend'];
const clean = (run) => { expect(run.bad, 'markers parsed as markup').toEqual([]); expect(run.dialogs).toBe(0); };

test('import: every text field of a project file stays text', async ({ page }) => {
  const run = await open(page);
  await importProject(run, project());
  await check(run, 'after-import');
  await sweep(run, 'import');
  const ex = await exported(run, 'import');
  await page.reload(); await page.locator('#content h1').first().waitFor();
  await sweep(run, 'reloaded');
  finish(run);
  clean(run);
  for (const [lang, r] of Object.entries(ex)) {
    expect(r.sections).toBe(6); expect(r.children.replace(/,SCRIPT/, '')).toMatch(/^(SECTION,?)+$/);
    for (const w of ['a', 'b', 'c', 'd', 'f']) for (const k of ['', 'p']) expect(r.text).toContain(m(`sc-${lang}${k}-${w}`)); // e is a pure-image slide
  }
  expect(VISIBLE.filter((f) => !run.seen[f]), 'fields never seen as literal text').toEqual([]);
  expect(run.errors).toEqual([]);
  expect(run.external.filter((u) => !/fonts\.(googleapis|gstatic)/.test(u))).toEqual([]);
});

test('typed: every field on steps 1-5 stays text', async ({ page }) => {
  const run = await open(page);
  const click = (s) => page.locator(s).first().click();
  const inline = async (action, text) => { await click(`#content [data-action="${action}"]`); const ta = page.locator('#content .inline-edit'); await ta.fill(text); await ta.press('Enter'); await expect(ta).toHaveCount(0); };
  // Step 1: audience names, uploaded file name, notes
  await page.evaluate(() => { state.dumpBeat = 'purpose'; render(); });
  await click('[data-action="purpose:interview"]'); await click('[data-action="lessonNext"]');
  for (const s of SHORT) { await page.fill('#audNew', s); await page.press('#audNew', 'Enter'); }
  let r = await check(run, 'step1-audience');
  for (const s of SHORT) expect(r.all).toContain(s);
  await click('[data-action="lessonNext"]'); await click('[data-action="duration:10"]'); await click('[data-action="lessonNext"]');
  await page.setInputFiles('#fileInput', { name: `file <b id=lumi-marker> "><i id=lumi-marker2> ' onmouseover='.md`, mimeType: 'text/markdown', buffer: Buffer.from(m('upload')) });
  await expect(page.locator('.file-chip')).toContainText(`file <b id=lumi-marker> "><i id=lumi-marker2> ' onmouseover='.md`);
  await check(run, 'step1-file');
  await page.fill('#guideText', m('notes')); await page.press('#guideText', 'Enter');
  await check(run, 'step1-notes');
  // Step 2: composer for three questions, inline editor for three, key points, follow-ups
  await click('#footer [data-action="next"]');
  await check(run, 'step2-draft-from-notes');
  await click('[data-action="lessonAll"]');
  for (const id of IDS.slice(0, 3)) await inline('focus:' + id, `我们 ${m('ans-' + id)}`);
  await click('[data-action="lessonOne"]');
  for (const id of IDS.slice(3)) {
    // @ts-ignore
    await page.evaluate((id) => { state.focus = id; state.threeFocus = null; render(); }, id);
    await page.fill('#guideText', m('ans-' + id)); await page.press('#guideText', 'Enter');
    await check(run, 'step2-composer-' + id);
  }
  // @ts-ignore
  await page.evaluate(() => { state.page = 'story'; state.lessonAll = true; state.focus = null; render(); });
  for (const i of [0, 1, 2]) await inline('three:' + i, m('key-' + 'abc'[i]));
  await click('#footer [data-action="next"]');
  // @ts-ignore
  const fu = await page.evaluate(() => state.followups.length);
  expect(fu).toBeGreaterThan(1);
  await inline('fuFocus:0', m('fu-inline'));
  // @ts-ignore
  await page.evaluate(() => { state.focus = 'fu1'; render(); });
  await page.fill('#guideText', m('fu-composer')); await page.press('#guideText', 'Enter');
  await check(run, 'step2-followups');
  // Step 3: custom style, slide title / point / script edited in place, composer
  await click('#sidebar [data-page="build"]');
  // @ts-ignore
  await page.evaluate(() => { styleModal(null); });
  await page.fill('#styleName', m('style-name')); await page.fill('#styleNote', m('style-note'));
  await click('#modal [data-action="saveStyle:"]');
  // @ts-ignore
  await page.evaluate(() => { state.lessonAll = true; state.scriptMode = 'full'; render(); });
  const typeIn = async (loc, text) => { await loc.click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text); await loc.blur(); await page.waitForTimeout(30); };
  await typeIn(page.locator('[data-deck-field="title"][data-i="0"]'), m('deck-title'));
  await typeIn(page.locator('[data-deck-field="pt"][data-i="0"]').first(), m('deck-point'));
  await typeIn(page.locator('[data-deck-field="say"][data-i="0"]'), m('deck-say'));
  await page.fill('#guideText', m('build-draft'));
  await check(run, 'step3-edited');
  // @ts-ignore
  await page.evaluate(() => { styleModal(state.visualSource.slice(6)); });
  await check(run, 'step3-style-dialog');
  await click('#modal .close');
  // Step 4: inline editor and composer
  await click('#sidebar [data-page="defend"]');
  await inline('defEdit:0', m('def-inline'));
  // @ts-ignore
  await page.evaluate(() => { state.defendOpen = 1; render(); });
  await page.fill('#guideText', m('def-composer')); await page.press('#guideText', 'Enter');
  await check(run, 'step4');
  // Settings: key fields (never sent: Connect is not pressed)
  await click('#sidebar [data-page="settings"]');
  for (const id of ['claude', 'openai', 'gemini']) await page.fill('#key-' + id, m('key-field'));
  // @ts-ignore
  await page.evaluate(() => render());
  await check(run, 'settings');
  for (const id of ['claude', 'openai', 'gemini']) { expect(await page.inputValue('#key-' + id)).toBe(m('key-field')); await page.fill('#key-' + id, ''); }
  await click('#sidebar [data-page="publish"]');
  await check(run, 'step5-preview');
  await expect(page.locator('.dl-slide')).toContainText(m('deck-title'));
  await sweep(run, 'typed');
  const ex = await exported(run, 'typed');
  finish(run);
  clean(run);
  expect(ex.zh.text).toContain(m('deck-title')); expect(ex.zh.text).toContain(m('deck-point'));
  const want = ['notes', 'upload', ...IDS.map((x) => 'ans-' + x), 'key-a', 'key-b', 'key-c', 'fu-inline', 'fu-composer', 'style-name', 'style-note', 'deck-title', 'deck-point', 'deck-say', 'build-draft', 'def-inline', 'def-composer'];
  expect(want.filter((f) => !run.seen[f]), 'fields never seen as literal text').toEqual([]);
  expect(run.errors).toEqual([]);
  expect(run.external.filter((u) => !/fonts\.(googleapis|gstatic)/.test(u))).toEqual([]);
});

test('import: markers in enum, number, id and image fields are dropped or stay text', async ({ page }) => {
  const run = await open(page);
  const x = `x" id=lumi-marker data-lumi-attr="x`, img = `data:image/png,x"><b id=lumi-marker>M</b><i id=lumi-marker2 onmouseover='`;
  const bad = project({
    purpose: 'interview', duration: '10' + x, visualSource: 'style:a' + x, generatedImage: img, selected: x, storyState: x, mapStale: x, version: x,
    scenes: IDS.map((_, i) => scene(i, { type: i === 5 ? 'image' : x, ev: x, anim: x, job: i ? IDS[i] : x, image: img, video: img, remember: x, zhsd: x, userEdited: x })),
    claudeScore: { key: x, dims: { tension: x, decision: x, pivot: x, signal: x, afterlife: x } }, drafted: { key: x, items: { stake: x } },
    defend: { [x]: x, 0: m('def-a') }, audience: { [x]: [x], interview: [x] }, customRoles: { interview: [x], [x]: [x] }, approved: { [x]: x }, threeAuto: [x, x, x], slidesDrafted: x,
    followups: [{ parent: x, q: x }, { parent: 'stake', q: x, text: x }], skippedFollowups: [{ parent: x, q: x }],
  });
  for (const how of ['zip', 'md']) {
    await importProject(run, bad, how);
    await sweep(run, how);
    await exported(run, how);
  }
  // A purpose outside the three known values only reaches comparisons.
  await importProject(run, { ...bad, purpose: x });
  await sweep(run, 'purpose');
  finish(run);
  clean(run);
  expect(run.errors).toEqual([]);
});

test('mock Claude: text in every reply field, and in an error, stays text', async ({ page }) => {
  const KEYS = JSON.stringify({ claude: 'FAKE-CLAUDE-KEY-FOR-TEST-ONLY' });
  let fail = false;
  const src = m('src');
  const sse = (o) => { const ev = (type, d) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`; return ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: JSON.stringify(o) } }) + ev('message_delta', { delta: { stop_reason: 'end_turn' } }) + ev('message_stop', {}); };
  const mock = async (route) => {
    const u = route.request().url();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (/anthropic\.com\/v1\/models/.test(u)) return route.fulfill({ json: { data: [] }, headers: cors });
    if (!/anthropic\.com\/v1\/messages/.test(u)) return route.abort();
    if (fail) return route.fulfill({ status: 400, headers: cors, json: { type: 'error', error: { type: 'invalid_request_error', message: m('ai-error') } } });
    const body = route.request().postDataJSON(), p = body.output_config.format.schema.properties;
    const each = (k, f) => ({ [k]: IDS.map(f) });
    const out = p.prompt ? { prompt: m('ai-video') } : p.target ? { target: 'text', reply: m('ai-reply'), image_instruction: '', slides: [{ index: 0, title: m('ai-edit-title'), body: m('ai-edit-body') }], script: m('ai-script') }
      : p.followups ? each('followups', (id) => ({ id, question: m('ai-q-' + id) })) : p.dims ? { dims: ['tension', 'decision', 'pivot', 'signal', 'afterlife'].map((id) => ({ id, score: 1, quote: src, reason: m('ai-reason') })) }
        : p.slides ? each('slides', (id) => ({ id, title: m('ai-t-' + id), points: [m('ai-p-' + id)], bridge: m('ai-b-' + id), say: m('ai-s-' + id) }))
          : p.answers.items.properties.id ? each('answers', (id) => ({ id, text: m('ai-draft-' + id), quote: src })) : { answers: IDS.map((id, index) => ({ index, text: m('ai-def-' + id) })) };
    const json = !body.stream;
    return json ? route.fulfill({ headers: cors, json: { content: [{ type: 'text', text: JSON.stringify(out) }], stop_reason: 'end_turn' } }) : route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: sse(out) });
  };
  const run = await open(page, { storage: { 'lumi-api-keys-v1': KEYS }, mock });
  const st = (f) => page.evaluate(f);
  // @ts-ignore
  await expect.poll(() => st(() => state.providerStatus.claude)).toBe('connected');
  // @ts-ignore
  await st(() => { state.purpose = 'interview'; state.duration = '10'; render(); });
  await page.evaluate((b) => { /* @ts-ignore */ state.brief = b; go('story'); }, src);
  // @ts-ignore
  await expect.poll(() => st(() => !!state.drafted && !aiTask)).toBe(true);
  // @ts-ignore
  await st(() => { runReview(); }); await expect.poll(() => st(() => state.followups.length)).toBe(6);
  // @ts-ignore
  await st(() => { state.followups.forEach((x) => { x.text = ''; }); go('build'); }); await expect.poll(() => st(() => !!state.slidesDrafted && !aiTask)).toBe(true);
  // @ts-ignore
  await st(() => { go('defend'); }); await expect.poll(() => st(() => Object.keys(state.defend).length)).toBe(6);
  await sweep(run, 'drafts');
  // @ts-ignore
  await st(() => { state.lang = 'zh'; go('build'); state.styleAsked = true; state.lessonAll = true; render(); }); await expect.poll(() => st(() => !aiTask)).toBe(true);
  await page.fill('#guideText', 'x'); await page.press('#guideText', 'Enter');
  await expect(page.locator('#toast')).toHaveText(m('ai-reply'));
  await check(run, 'edit-reply');
  // @ts-ignore
  await st(() => { openZoom(0); videoPrompt(0); });
  await expect(page.locator('#modal .vp-text')).toHaveText(m('ai-video'));
  await check(run, 'video-prompt');
  await page.locator('#modal .close').click();
  fail = true;
  await page.fill('#guideText', 'x'); await page.press('#guideText', 'Enter');
  await expect(page.locator('.connect-prompt[role="alert"]')).toBeVisible();
  await check(run, 'provider-error');
  finish(run);
  clean(run);
  const want = [...IDS.flatMap((x) => ['ai-draft-' + x, 'ai-q-' + x, 'ai-p-' + x, 'ai-def-' + x, 'ai-s-' + x]), 'ai-edit-title', 'ai-edit-body', 'ai-reply', 'ai-video'];
  expect(want.filter((f) => !run.seen[f]), 'fields never seen as literal text').toEqual([]);
  expect(run.errors).toEqual([]);
});

// Fields that are cut short or only shown in one state.
test('short and conditional fields: page title, gap mark, report audience, script heading', async ({ page }) => {
  const run = await open(page);
  const gap = '[待补<b id=lumi-marker>M</b>]', title = '</title><b>x</b>'; // project name is cut to 16 characters
  expect(title.length).toBe(16);
  await importProject(run, project({ brief: title, purpose: 'report', audience: { report: ['c:' + m('aud')] }, found: { ...project().found, stake: { text: '我 ' + gap } }, script: { zh: '## ' + m('script-sec') } }));
  // @ts-ignore
  const show = (p) => page.evaluate((p) => { Object.assign(state, { restoreOpen: false, ...p }); render(); }, p);
  await show({ page: 'defend', lessonAll: true, lang: 'zh' });
  let r = await check(run, 'step4-report-audience');
  expect(r.all).toContain(m('aud'));
  await show({ page: 'publish', lessonAll: false });
  r = await check(run, 'step5-gap-mark');
  expect(r.all).toContain(gap);
  // @ts-ignore
  await page.evaluate(() => { state.script = { zh: '## ' + state.scenes[0].zh }; state.scriptEdited = { zh: true }; document.querySelector('#content').innerHTML = scriptView(); });
  r = await check(run, 'unrouted-script-heading');
  expect(r.all).toContain(m('sc-zh-a')); expect(r.all).toContain(title);
  const ex = await exported(run, 'conditional');
  for (const e of Object.values(ex)) { expect(e.title).toBe(title); expect(e.children.replace(/,SCRIPT/, '')).toMatch(/^(SECTION,?)+$/); }
  finish(run);
  clean(run);
  expect(run.errors).toEqual([]);
});

// State saved in this browser is read at load without the checks an import gets. A version before this PR
// accepted a quote in generatedImage and any duration, so an old import can already be sitting there.
test('saved state from before this PR stays text after the update', async ({ page }) => {
  const old = { ...project({ generatedImage: `data:image/png,x"><b id=lumi-marker>M</b><i id=lumi-marker2 title="`, visualSource: 'empty', duration: '10' }), lang: 'zh', styleAsked: true };
  const run = await open(page, { storage: { 'lumi-workbench-v1': JSON.stringify(old) } });
  // @ts-ignore
  await page.evaluate(() => { state.page = 'build'; state.lessonAll = true; render(); });
  await check(run, 'step3-all');
  // @ts-ignore
  await page.evaluate(() => { state.page = 'publish'; state.lessonAll = false; render(); });
  await check(run, 'step5');
  await exported(run, 'saved');
  finish(run);
  clean(run);
});

// Control: with esc() switched off the same sweep must report markers, or a green run means nothing.
test('control: the check fails when esc() is disabled', async ({ page }) => {
  const run = await open(page, { variant: 'noesc' });
  await importProject(run, project());
  await sweep(run, 'control');
  await exported(run, 'control');
  finish(run);
  const views = run.bad.map((b) => b.view).join('\n');
  for (const v of ['step1-notes', 'step1-audience', 'step2-one-stake', 'step2-all', 'step3-one', 'step3-all', 'step3-zoom', 'step4-one', 'step4-all', 'step5', 'export-zh', 'export-en']) expect(views, v).toContain(v);
});

/* Wrong types. The value is saved during the import, so a view that cannot draw it stays blank on every later visit. */
const WRONG = { brief: { a: 1 }, answers: [1, { a: 1 }, null, '[story] ok'], purpose: 'constructor', duration: { a: 1 }, found: { stake: { text: { a: 1 } }, challenge: 'x', reframe: null, decision: { text: 'kept' } }, three: [{ a: 1 }, 2, null],
  script: { zh: { a: 1 } }, scriptEdited: 'x', direction: { zh: [1] }, approved: { map: { a: 1 } }, selected: -3, visualSource: { a: 1 }, generatedImage: { a: 1 }, defend: { 0: { a: 1 } }, followups: { a: 1 }, audience: { interview: 'x' }, customRoles: 1,
  scenes: [null, 'x', [], { zh: { a: 1 }, en: 5, zhp: ['x'], enp: null, zhv: {}, zhb: 1, zhs: {}, job: {}, remember: {}, video: {}, ev: {}, type: {}, anim: {} }] };
const wrongFile = (value) => Object.fromEntries(Object.keys(WRONG).map((k) => [k, value]));
for (const [name, data] of /** @type {[string, any][]} */ ([['mixed', WRONG], ['objects', wrongFile({ a: 1 })], ['numbers', wrongFile(7)], ['lists', wrongFile([[1]])], ['null', wrongFile(null)]])) {
  test(`wrong field types in a project file are dropped, also after a reload (${name})`, async ({ page }) => {
    const run = await open(page);
    await importProject(run, data);
    if (name === 'mixed') {
      // @ts-ignore
      const got = await page.evaluate(() => { const { brief, answers, purpose, duration, found, three, script, approved, selected, visualSource, generatedImage, scenes: [s] } = state; return { brief, answers, purpose, duration, found, three, script, approved, selected, visualSource, generatedImage, n: state.scenes.length, zh: s.zh, en: s.en, zhp: s.zhp, job: s.job, ev: s.ev }; });
      expect(got).toEqual({ brief: '', answers: ['[story] ok'], purpose: '', duration: '', found: { decision: { text: 'kept' } }, three: ['', '2', ''], script: {}, approved: {}, selected: 0, visualSource: 'empty', generatedImage: null, n: 1, zh: '', en: '5', zhp: '', job: '', ev: 'stated' });
    }
    await sweep(run, 'imported');
    await page.reload();
    await page.locator('#content h1').first().waitFor();
    await sweep(run, 'reloaded');
    finish(run);
    expect(run.errors).toEqual([]);
  });
}

test('saved state with wrong types or an unsafe image opens clean', async ({ page }) => {
  const run = await open(page, { storage: { 'lumi-workbench-v1': JSON.stringify({ ...WRONG, defend: {}, followups: [], audience: {}, customRoles: {}, generatedImage: 'javascript:1' }) } });
  // @ts-ignore
  expect(await page.evaluate(() => [state.brief, state.generatedImage])).toEqual(['', null]);
  await sweep(run, 'saved');
  finish(run);
  expect(run.errors).toEqual([]);
});

test('images: saved state keeps data, blob and https addresses; a project file only image data', async ({ page }) => {
  const run = await open(page);
  const png = 'data:image/png;base64,iVBORw0KGgo=', urls = [png, 'https://x.test/a.png?a=1&b=2', 'blob:http://x.test/1', 'http://x.test/a.png', 'javascript:1', 'data:text/html,x', png + '" x="'];
  const kept = [];
  for (const url of urls) {
    // @ts-ignore
    await page.evaluate((url) => { state.generatedImage = url; persist(); }, url);
    await page.reload();
    // @ts-ignore
    kept.push(await page.evaluate(() => state.generatedImage));
  }
  // @ts-ignore
  const imported = await page.evaluate((urls) => urls.map((generatedImage) => { restoreProjectData({ generatedImage }, 'x'); return state.generatedImage; }), urls);
  finish(run);
  expect(kept).toEqual([...urls.slice(0, 3), null, null, null, null]);
  expect(imported).toEqual([png, null, null, null, null, null, null]);
});
