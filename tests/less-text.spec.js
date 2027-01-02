// @ts-check
// Regression tests for Item 257 (Lumi less-text: slides first, script on demand)
// and Design System Manager review (P1-1..P1-5, P2-1..P2-5, cleared-answer persistence,
// per-page freshness, general stat extraction, shared export layout).
const { test, expect } = require('@playwright/test');
const { openApp, openWithKeys, CLAUDE } = require('./helpers');

const DAY = new Date(2026, 9, 25, 12, 0, 0);
const NIGHT = new Date(2026, 9, 25, 22, 0, 0);

/** Compute WCAG 2.1 contrast ratio from two "rgb(r, g, b)" strings. */
function contrastRatio(fg, bg) {
  const parse = (s) => (s.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => {
    const t = (v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * t(r) + 0.7152 * t(g) + 0.0722 * t(b);
  };
  const l1 = lum(parse(fg));
  const l2 = lum(parse(bg));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test.describe('cleared-answer persistence (never re-picked from brief)', () => {
  test('clearing a brief-sourced answer marks [待补], persists across reload and ZIP import, and recovers when re-answered', async ({ page, browser }) => {
    const errors = await openApp(page);
    await page.evaluate(() => {
      loadSample();
      // Remove explicit found.stake so it falls back to brief draft first (brief mentions "花三天")
      delete state.found.stake;
      state.cleared = {};
      state.lessonAll = false;
      go('build');
    });
    // Navigate from build to story -> auto-opens "All questions" list view
    await page.click('#sidebar [data-page="story"]');
    // 1. Unanswered question still drafts from brief
    const beforeClear = await page.evaluate(() => foundationValue(FOUNDATION.find((f) => f.id === 'stake')));
    expect(beforeClear.src).toBe('brief');
    expect(beforeClear.text.length).toBeGreaterThan(0);

    // 2. Actively clear via inline edit -> sets state.cleared.stake = true, never re-picks brief
    await page.click('[data-action="focus:stake"]');
    await page.fill('#content .inline-edit', '');
    await page.press('#content .inline-edit', 'Enter');
    const afterClear = await page.evaluate(() => ({
      cleared: !!state.cleared.stake,
      val: foundationValue(FOUNDATION.find((f) => f.id === 'stake')),
    }));
    expect(afterClear.cleared).toBe(true);
    expect(afterClear.val.src).toBe('missing');
    expect(afterClear.val.text).toBe('');

    // Auto slide shows [待补] and "补上这一问"
    await page.click('#sidebar [data-page="build"]');
    await expect(page.locator('.d-slide .slide.is-missing')).toBeVisible();
    await expect(page.locator('[data-action="dFill:stake"]')).toBeVisible();

    // 3. Reloading persists cleared state
    await page.reload();
    await expect(page.locator('#content h1')).toBeVisible();
    const afterReload = await page.evaluate(() => ({
      cleared: !!state.cleared.stake,
      val: foundationValue(FOUNDATION.find((f) => f.id === 'stake')),
    }));
    expect(afterReload.cleared).toBe(true);
    expect(afterReload.val.src).toBe('missing');

    // 4. Exported project ZIP keeps cleared state when imported into a fresh browser context
    const zipBytes = await page.evaluate(async () => {
      const blob = zipBlob({ 'lumi-project.json': JSON.stringify(projectData(), null, 2) });
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    const freshCtx = await browser.newContext();
    const freshPage = await freshCtx.newPage();
    await openApp(freshPage);
    await freshPage.setInputFiles('#fileInput', {
      name: 'lumi-project.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });
    await expect.poll(() => freshPage.evaluate(() => !!state.cleared.stake)).toBe(true);
    const importedVal = await freshPage.evaluate(() => foundationValue(FOUNDATION.find((f) => f.id === 'stake')));
    expect(importedVal.src).toBe('missing');
    expect(importedVal.text).toBe('');
    await freshCtx.close();

    // 5. Re-filling cancels cleared state and updates the slide
    await page.evaluate(() => { state.lessonAll = true; go('story'); });
    await page.click('[data-action="focus:stake"]');
    await page.fill('#content .inline-edit', '工程负责人担心上线风险太大。');
    await page.press('#content .inline-edit', 'Enter');
    const afterRefill = await page.evaluate(() => ({
      cleared: !!state.cleared.stake,
      val: foundationValue(FOUNDATION.find((f) => f.id === 'stake')),
    }));
    expect(afterRefill.cleared).toBe(false);
    expect(afterRefill.val.src).toBe('answer');
    expect(afterRefill.val.text).toContain('工程负责人');
    expect(errors).toEqual([]);
  });
});

test.describe('per-page freshness, hand-edit protection (P1-2) and stale dots (P1-3)', () => {
  test('auto slide updates to rule draft without calling AI; hand-edited slide keeps edits with Secondary Keep + Danger Rewrite + Confirm + Undo; dot only on non-current stale thumbnails', async ({ page }) => {
    const { errors } = await openWithKeys(page, ['claude']);
    let claudeCalls = 0;
    await page.route(CLAUDE, (route) => {
      claudeCalls++;
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: `data: ${JSON.stringify({
          type: 'content_block_delta',
          delta: { type: 'text_delta', text: JSON.stringify({ slides: [{ id: 'decision', title: 'AI重写后的取舍标题', points: ['AI重写正文'], bridge: '', say: 'AI重写讲稿。' }] }) },
        })}\n\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })}\n\n`,
      });
    });

    await page.evaluate(() => {
      loadSample();
      // Snapshot base on all slides and mark slide 3 (decision) as hand-edited
      const sc = getScenes();
      sc.forEach((s) => { s.base = saidAnswer(s.job); delete s.stale; });
      const dec = sc.find((s) => s.job === 'decision');
      dec.zh = '我手改的取舍标题';
      dec.zhp = '我手改的正文内容。';
      dec.zhs = '我手改的讲稿内容。';
      dec.userEdited = true;
      state.slidesDrafted = slidesKey();
      go('build');
    });
    claudeCalls = 0;

    // Change two answers on Step 2: stake (auto) and decision (hand-edited)
    await page.click('#sidebar [data-page="story"]');
    await page.evaluate(() => {
      state.found.stake = { text: '每周损失三家大客户续约机会。' };
      state.found.decision = { text: '我砍掉了全自动导出，改为人工确认后再发。' };
      render();
    });
    await page.click('#sidebar [data-page="build"]');

    // No automatic AI call on returning to build!
    expect(claudeCalls).toBe(0);

    // Jumps to first changed slide (stake, auto) -> shows rule draft + stale='auto' prompt
    await expect(page.locator('.d-note')).toContainText('回答已更新');
    await expect(page.locator('.d-slide .slide h2')).toContainText('每周损失三家大客户');

    // P1-3: .d-dot appears ONLY on non-current stale thumbnails (decision, idx=3), NOT on current slide (stake, idx=0)
    await expect(page.locator('.d-strip button[aria-current="true"] .d-dot')).toHaveCount(0);
    await expect(page.locator('.d-strip button:not([aria-current="true"]) .d-dot')).toHaveCount(1);
    const dotAttrs = await page.locator('.d-strip .d-dot').evaluate((el) => ({
      ariaHidden: el.getAttribute('aria-hidden'),
      bg: getComputedStyle(el).backgroundColor,
    }));
    expect(dotAttrs.ariaHidden).toBe('true');
    expect(dotAttrs.bg).toBe('rgb(184, 107, 0)');

    // Switch to hand-edited stale slide (decision) -> original hand-edited title untouched!
    await page.click('.d-strip button:has(.d-dot)');
    await expect(page.locator('.d-slide .slide h2')).toHaveText('我手改的取舍标题');
    // Now current slide has no dot, while stake thumbnail shows the dot
    await expect(page.locator('.d-strip button[aria-current="true"] .d-dot')).toHaveCount(0);
    await expect(page.locator('.d-strip button:not([aria-current="true"]) .d-dot')).toHaveCount(1);

    // P1-2: Keep my edits is Secondary button; Rewrite is Danger text link
    const keepBtn = page.locator('.d-acts .d-keep');
    const rewriteBtn = page.locator('.d-acts .d-re-danger');
    await expect(keepBtn).toHaveText('保留我改的');
    await expect(rewriteBtn).toHaveText('重写本页和讲稿');
    const [keepStyle, rewriteStyle] = await page.evaluate(() => {
      const k = getComputedStyle(document.querySelector('.d-acts .d-keep'));
      const r = getComputedStyle(document.querySelector('.d-acts .d-re-danger'));
      const danger = getComputedStyle(document.documentElement).getPropertyValue('--danger').trim();
      return [
        { bg: k.backgroundColor, h: parseFloat(k.height) },
        { color: r.color, danger },
      ];
    });
    expect(keepStyle.bg).not.toBe('rgba(0, 0, 0, 0)');
    expect(keepStyle.h).toBeGreaterThanOrEqual(40);
    expect(rewriteStyle.color).toBe('rgb(157, 75, 73)');

    // Clicking Rewrite opens confirmation modal before calling AI
    await rewriteBtn.click();
    await expect(page.locator('#modal')).toBeVisible();
    await expect(page.locator('#modal')).toContainText('覆盖你手改的这一页和讲稿');
    expect(claudeCalls).toBe(0);

    // Confirm rewrite -> calls AI -> updates slide -> offers Undo -> Undo restores exact hand-edited slide
    await page.click('#modal [data-action="dReConfirm:decision"]');
    await expect.poll(() => claudeCalls).toBe(1);
    await expect(page.locator('.d-slide .slide h2')).toHaveText('AI重写后的取舍标题');
    await expect(page.locator('[data-action="dReUndo"]')).toBeVisible();

    await page.click('[data-action="dReUndo"]');
    await expect(page.locator('.d-slide .slide h2')).toHaveText('我手改的取舍标题');

    // Keep my edits clears stale prompt
    await page.click('.d-acts .d-keep');
    await expect(page.locator('.d-note')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('P1-1 dark mode long-slide fade & template coverage', () => {
  test('dark mode long white slide fades to white --slide-bg (no black fog, no mask, hides on focus-within)', async ({ page }) => {
    await page.clock.setFixedTime(NIGHT);
    await page.setViewportSize({ width: 1512, height: 982 });
    const errors = await openApp(page);
    await page.evaluate(() => {
      loadSample();
      const s = getScenes()[1]; // non-cover white slide in tpl-empty
      s.zhp = '这是一段很长的正文用来验证幻灯片溢出时的底部渐隐效果。'.repeat(18);
      state.selected = 1;
      go('build');
    });
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.locator('.d-slide')).toHaveClass(/\bd-long\b/);
    await expect(page.locator('[data-action="dFull"]')).toBeVisible();

    const fadeCheck = await page.evaluate(() => {
      const slideWrap = document.querySelector('.d-slide');
      const scale = slideWrap.querySelector('.deck-scale');
      const wrapCs = getComputedStyle(slideWrap);
      const afterCs = getComputedStyle(slideWrap, '::after');
      const scaleCs = getComputedStyle(scale);
      return {
        slideBgVar: wrapCs.getPropertyValue('--slide-bg').trim(),
        afterBg: afterCs.backgroundImage,
        afterPointer: afterCs.pointerEvents,
        scaleMask: scaleCs.maskImage || scaleCs.webkitMaskImage || 'none',
        wrapMask: wrapCs.maskImage || wrapCs.webkitMaskImage || 'none',
      };
    });
    expect(fadeCheck.slideBgVar).toBe('#ffffff');
    expect(fadeCheck.afterBg).toContain('rgb(255, 255, 255)');
    expect(fadeCheck.afterBg).not.toContain('rgb(23, 25, 31)');
    expect(fadeCheck.afterPointer).toBe('none');
    expect(fadeCheck.scaleMask).toBe('none');
    expect(fadeCheck.wrapMask).toBe('none');

    // Focusing title hides ::after fade so editing isn't obscured
    await page.locator('.d-slide .slide h2').focus();
    const afterWhileFocused = await page.evaluate(() => getComputedStyle(document.querySelector('.d-slide'), '::after').content);
    expect(afterWhileFocused).toBe('none');

    // Verify --slide-bg across dark turn slide, guizang, and zara templates
    const bgByTpl = await page.evaluate(() => {
      const out = {};
      state.selected = 2; render(); // reframe dark turn in tpl-empty
      out.turn = getComputedStyle(document.querySelector('.d-slide')).getPropertyValue('--slide-bg').trim();
      state.visualSource = 'guizang'; state.selected = 1; render();
      out.guizang = getComputedStyle(document.querySelector('.d-slide')).getPropertyValue('--slide-bg').trim();
      state.visualSource = 'zara'; state.selected = 1; render();
      out.zaraEven = getComputedStyle(document.querySelector('.d-slide')).getPropertyValue('--slide-bg').trim();
      return out;
    });
    expect(bgByTpl.turn).toBe('#252a38');
    expect(bgByTpl.guizang).toBe('#202632');
    expect(bgByTpl.zaraEven).toBe('#8ea4c6');
    expect(errors).toEqual([]);
  });
});

test.describe('P1-4 tablet 768x1024 layout & P1-5 full-slide reader dialog', () => {
  test('768x1024 wraps .d-note cleanly onto its own row with zero overflow', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors = await openApp(page);
    await page.evaluate(() => {
      loadSample();
      const s = getScenes()[1];
      s.zhp = '长正文内容用于触发看全文按钮与操作栏测试。'.repeat(18);
      s.userEdited = true;
      s.stale = 'hand';
      state.selected = 1;
      go('build');
    });
    const layout = await page.evaluate(() => {
      const acts = document.querySelector('.d-acts');
      const notes = document.querySelector('.d-notes').getBoundingClientRect();
      const note = document.querySelector('.d-note').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        wrap: getComputedStyle(acts).flexWrap,
        noteTop: note.top,
        notesBottom: notes.bottom,
        noteWidth: note.width,
        actsWidth: acts.getBoundingClientRect().width,
      };
    });
    expect(layout.overflow).toBe(0);
    expect(layout.wrap).toBe('wrap');
    expect(layout.noteTop).toBeGreaterThanOrEqual(layout.notesBottom - 1);
    expect(layout.noteWidth).toBeGreaterThanOrEqual(layout.actsWidth - 2);
    expect(errors).toEqual([]);
  });

  test('#dFull has ARIA dialog, focus trap, Esc restore, responsive >=18px mobile text, no style.zoom, and dark top bar sync', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await openApp(page);
    await page.evaluate(() => {
      loadSample();
      const s = getScenes()[2]; // dark turn slide
      s.zhp = '转折点的长正文内容用于验证深色页的看全文弹窗可读性与无缩放。'.repeat(18);
      state.selected = 2;
      go('build');
    });
    // Type an unsent draft in bottom composer before opening full slide
    await page.fill('#guideText', '没发出去的草稿');
    await page.click('[data-action="dFull"]');

    const dlg = page.locator('#dFull');
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute('role', 'dialog');
    await expect(dlg).toHaveAttribute('aria-modal', 'true');
    await expect(dlg).toHaveAttribute('aria-labelledby', 'dFullT');
    await expect(dlg).toHaveClass(/\bis-dark-slide\b/);

    const metrics = await page.evaluate(() => {
      const p = document.querySelector('#dFull .df-body .slide p');
      const top = document.querySelector('#dFull .df-top');
      const back = document.querySelector('#dFull .df-back');
      const anyZoom = [...document.querySelectorAll('#dFull, #dFull *')].some((el) => el.style.zoom);
      return {
        bodyFontPx: parseFloat(getComputedStyle(p).fontSize),
        topBorderBottom: getComputedStyle(top).borderBottomWidth,
        backIcons: back.querySelectorAll('i, svg').length,
        backH: Math.round(back.getBoundingClientRect().height),
        anyZoom,
      };
    });
    expect(metrics.bodyFontPx).toBeGreaterThanOrEqual(18);
    expect(metrics.topBorderBottom).toBe('1px');
    expect(metrics.backIcons).toBe(0);
    expect(metrics.backH).toBeGreaterThanOrEqual(44);
    expect(metrics.anyZoom).toBe(false);

    // Tab & Shift+Tab stay trapped inside #dFull
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('#dFull').contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.querySelector('#dFull').contains(document.activeElement))).toBe(true);

    // Escape closes dialog, restores focus to [data-action="dFull"], and keeps composer draft intact
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.activeElement?.dataset?.action)).toBe('dFull');
    await expect(page.locator('#guideText')).toHaveValue('没发出去的草稿');
    expect(errors).toEqual([]);
  });
});

test.describe('P2-1..P2-4 design system tokens, touch targets, and contrast', () => {
  test('unfinished CTA secondary styling (P2-1), button specs (P2-4), missing-slide contrast (P2-3), and touch targets (P2-2)', async ({ page }) => {
    await page.clock.setFixedTime(DAY);
    await page.setViewportSize({ width: 1512, height: 982 });
    const errors = await openApp(page);
    await page.evaluate(() => {
      loadSample();
      state.found.challenge = { text: '' };
      state.cleared.challenge = true;
      state.scenes = null;
      state.selected = 1;
      go('build');
    });

    // P2-2 desktop .d-set >= 40px, P2-4 text-only .d-notes 40px/14px/6px, P2-3 missing h2 contrast >= 4.5:1
    const buildChecks = await page.evaluate(() => {
      const dSet = document.querySelector('.d-top .d-set');
      const dNotes = document.querySelector('.d-notes');
      const missH2 = document.querySelector('.d-slide .slide.is-missing h2');
      const missSlide = document.querySelector('.d-slide .slide.is-missing');
      const nCs = getComputedStyle(dNotes);
      const mCs = getComputedStyle(missH2);
      return {
        dSetH: Math.round(dSet.getBoundingClientRect().height),
        notesIcons: dNotes.querySelectorAll('i, svg').length,
        notesH: Math.round(dNotes.getBoundingClientRect().height),
        notesFs: nCs.fontSize,
        notesRadius: nCs.borderTopLeftRadius,
        missOpacity: mCs.opacity,
        missColor: mCs.color,
        missBg: getComputedStyle(missSlide).backgroundColor,
      };
    });
    expect(buildChecks.dSetH).toBeGreaterThanOrEqual(40);
    expect(buildChecks.notesIcons).toBe(0);
    expect(buildChecks.notesH).toBe(40);
    expect(buildChecks.notesFs).toBe('14px');
    expect(buildChecks.notesRadius).toBe('6px');
    expect(buildChecks.missOpacity).toBe('1');
    expect(contrastRatio(buildChecks.missColor, buildChecks.missBg)).toBeGreaterThanOrEqual(4.5);

    // P2-1 unfinished Step 2 CTA (.outside-cta.quiet) uses surface background (not transparent)
    await page.evaluate(() => { state.lessonAll = false; state.page = 'story'; render(); });
    const ctaStyle = await page.evaluate(() => {
      const cta = document.querySelector('#footer .outside-cta.quiet');
      const cs = getComputedStyle(cta);
      return { bg: cs.backgroundColor, border: cs.borderTopWidth };
    });
    expect(ctaStyle.bg).toBe('rgb(255, 255, 255)');
    expect(ctaStyle.border).toBe('1px');

    // P2-2 mobile 390x844 touch targets >= 44px, and short slide keeps "看全文" hidden on mobile
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { state.lessonAll = false; go('build'); });
    await expect(page.locator('[data-action="dFull"]')).toBeHidden();
    const mobileBuildHeights = await page.evaluate(() =>
      ['.d-notes', '[data-action="dGet"]', '#topbar .language-picker button'].map((sel) =>
        Math.round(document.querySelector(sel).getBoundingClientRect().height),
      ),
    );
    for (const h of mobileBuildHeights) expect(h).toBeGreaterThanOrEqual(44);
    expect(errors).toEqual([]);
  });
});

test.describe('general stat extraction and shared presentationHTML() export', () => {
  test('extracts before/after across varied time units and shares title deduplication + dark turn slide with presentationHTML()', async ({ page }) => {
    const errors = await openApp(page);
    const stats = await page.evaluate(() => {
      loadSample();
      const s5Zh = getScenes()[4];
      const zhSample = sceneStat(s5Zh);
      state.lang = 'en';
      state.sample = false;
      loadSample();
      const s5En = getScenes()[4];
      const enSample = sceneStat(s5En);
      state.lang = 'zh';
      const altZh = sceneStat({ zhp: '试用两周后，从两小时缩短到十五分钟。', enp: '' });
      state.lang = 'en';
      const altEn = sceneStat({ zhp: '', enp: 'After two weeks, three hours dropped to 20 minutes.' });
      state.lang = 'zh';
      state.sample = false;
      loadSample();
      return { zhSample, enSample, altZh, altEn };
    });
    expect(stats.zhSample).toBe('三天 → 四小时');
    expect(stats.enSample).toBe('three days → four hours');
    expect(stats.altZh).toBe('两小时 → 十五分钟');
    expect(stats.altEn).toBe('three hours → 20 minutes');

    // Shared export check: title prefix deduplicated, reframe has .turn class, long text uncut
    const exp = await page.evaluate(() => {
      const sc = getScenes();
      sc[1].zh = '研究负责人反对全自动';
      sc[1].zhp = '研究负责人反对全自动。因为客户看不出结论从哪来。' + '补充说明。'.repeat(120);
      const html = presentationHTML();
      return {
        hasTurnClass: /class="slide [^"]*\bturn\b/.test(html),
        dedupedBody: !html.includes('<p>研究负责人反对全自动。因为客户'),
        hasTail: html.includes('因为客户看不出结论从哪来。'),
        longIntact: (html.match(/补充说明。/g) || []).length === 120,
      };
    });
    expect(exp.hasTurnClass).toBe(true);
    expect(exp.dedupedBody).toBe(true);
    expect(exp.hasTail).toBe(true);
    expect(exp.longIntact).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe('GROK review P2 regressions (cross-slide undo, edited full script preservation, clear-then-undo)', () => {
  test('P2-1 & P2-2 (with provider): clicking another thumbnail keeps one-step rewrite undo, and rewrite + undo never clear user-edited full script', async ({ page }) => {
    const { errors } = await openWithKeys(page, ['claude']);
    await page.route(CLAUDE, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: `data: ${JSON.stringify({
          type: 'content_block_delta',
          delta: { type: 'text_delta', text: JSON.stringify({ slides: [{ id: 'decision', title: 'AI重写标题', points: ['AI重写正文'], bridge: '', say: 'AI重写讲稿。' }] }) },
        })}\n\ndata: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })}\n\n`,
      }),
    );

    const CUSTOM_SCRIPT = '## 01 · 我手改过的完整逐字讲稿\n\n绝对不能被单页重写或撤销清掉。';
    await page.evaluate((custom) => {
      loadSample();
      const sc = getScenes();
      sc.forEach((s) => { s.base = saidAnswer(s.job); delete s.stale; });
      const dec = sc.find((s) => s.job === 'decision');
      dec.zh = '手改取舍原稿';
      dec.zhp = '手改正文';
      dec.zhs = '手改单页讲稿';
      dec.userEdited = true;
      dec.stale = 'hand';
      state.script = { zh: custom };
      state.scriptEdited = { zh: true };
      state.slidesDrafted = slidesKey();
      state.selected = sc.indexOf(dec);
      go('build');
    }, CUSTOM_SCRIPT);

    await page.click('.d-acts .d-re-danger');
    await page.click('#modal [data-action="dReConfirm:decision"]');
    await expect(page.locator('.d-slide .slide h2')).toHaveText('AI重写标题');
    await expect(page.locator('[data-action="dReUndo"]')).toBeVisible();

    // User-edited full script and scriptEdited flag stay intact after AI rewrite
    expect(await page.evaluate(() => ({ s: state.script.zh, ed: state.scriptEdited.zh }))).toEqual({ s: CUSTOM_SCRIPT, ed: true });

    // P2-1: Switch to another thumbnail (slide 0), then switch back to slide 3 -> Undo is STILL available!
    await page.click('.d-strip [data-action="storyOpen:0"]');
    await expect(page.locator('[data-action="dReUndo"]')).toHaveCount(0);
    await page.click('.d-strip [data-action="storyOpen:3"]');
    await expect(page.locator('[data-action="dReUndo"]')).toBeVisible();

    // Undo restores hand-edited slide AND still keeps user-edited full script & scriptEdited!
    await page.click('[data-action="dReUndo"]');
    await expect(page.locator('.d-slide .slide h2')).toHaveText('手改取舍原稿');
    expect(await page.evaluate(() => ({ s: state.script.zh, ed: state.scriptEdited.zh }))).toEqual({ s: CUSTOM_SCRIPT, ed: true });
    expect(errors).toEqual([]);
  });

  test('P2-1 & P2-2 (no provider): rule-draft rewrite and undo preserve user-edited full script and keep undo across thumbnail switches', async ({ page }) => {
    const errors = await openApp(page);
    const CUSTOM_SCRIPT = '## 01 · 无服务商模式下我手改过的完整讲稿\n\n不能被规则重写或撤销清掉。';
    await page.evaluate((custom) => {
      loadSample();
      const sc = getScenes();
      sc.forEach((s) => { s.base = saidAnswer(s.job); delete s.stale; });
      const dec = sc.find((s) => s.job === 'decision');
      dec.zh = '无服务商手改标题';
      dec.zhp = '无服务商手改正文';
      dec.zhs = '无服务商手改讲稿';
      dec.userEdited = true;
      dec.stale = 'hand';
      state.found.decision = { text: '我砍掉了自动发布，改为人工逐条审核。' };
      state.script = { zh: custom };
      state.scriptEdited = { zh: true };
      state.selected = sc.indexOf(dec);
      go('build');
    }, CUSTOM_SCRIPT);

    await page.click('.d-acts .d-re-danger');
    await page.click('#modal [data-action="dReConfirm:decision"]');
    await expect(page.locator('.d-slide .slide h2')).toContainText('我砍掉了自动发布');
    await expect(page.locator('[data-action="dReUndo"]')).toBeVisible();
    expect(await page.evaluate(() => ({ s: state.script.zh, ed: state.scriptEdited.zh }))).toEqual({ s: CUSTOM_SCRIPT, ed: true });

    // Switch away via thumbnail and come back -> Undo persists
    await page.click('.d-strip [data-action="storyOpen:0"]');
    await page.click('.d-strip [data-action="storyOpen:3"]');
    await expect(page.locator('[data-action="dReUndo"]')).toBeVisible();

    // Undo restores slide AND preserves user-edited full script & scriptEdited
    await page.click('[data-action="dReUndo"]');
    await expect(page.locator('.d-slide .slide h2')).toHaveText('无服务商手改标题');
    expect(await page.evaluate(() => ({ s: state.script.zh, ed: state.scriptEdited.zh }))).toEqual({ s: CUSTOM_SCRIPT, ed: true });
    expect(errors).toEqual([]);
  });

  test('P2-3: clearing an answer then clicking Undo clears state.cleared and persists clean across reload', async ({ page }) => {
    const errors = await openApp(page);
    await page.evaluate(() => {
      loadSample();
      state.lessonAll = true;
      go('story');
    });

    // Clear stake answer inline -> sets state.cleared.stake = true
    await page.click('[data-action="focus:stake"]');
    await page.fill('#content .inline-edit', '');
    await page.press('#content .inline-edit', 'Enter');
    expect(await page.evaluate(() => ({ cleared: !!state.cleared.stake, found: state.found.stake }))).toEqual({ cleared: true, found: undefined });

    // Click Undo -> restores original answer AND clears state.cleared.stake
    await page.click('[data-action="undoEdit"]');
    const afterUndo = await page.evaluate(() => ({
      cleared: !!state.cleared.stake,
      text: state.found.stake?.text || '',
    }));
    expect(afterUndo.cleared).toBe(false);
    expect(afterUndo.text).toContain('客户每周要等三天');

    // Reload -> state.cleared.stake remains absent/false
    await page.reload();
    await expect(page.locator('#content h1')).toBeVisible();
    expect(await page.evaluate(() => !!state.cleared.stake)).toBe(false);
    expect(errors).toEqual([]);
  });
});
