// @ts-check
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const NIGHT = new Date('2026-10-25T21:00:00');
const DAY = new Date('2026-10-25T10:00:00');

async function openStep3Sample(page, opts = {}) {
  const errors = await openApp(page, opts);
  await page.evaluate(() => {
    if (!state.sample) loadSample();
    state.lessonAll = true;
    go('build');
  });
  await expect(page.locator('#content .motion-bar')).toBeVisible();
  return errors;
}

// Picking a preset opens the preview and plays it once; close it before the next click.
async function pickPreset(page, id) {
  await page.click(`#content [data-action="motionPreset:${id}"]`);
  const reduced = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (id !== 'none' && !reduced) {
    await expect(page.locator('#modal .deck-zoom .slide')).toHaveClass(/\bplay\b/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal')).not.toBeVisible();
  } else {
    await expect(page.locator('#modal')).not.toBeVisible();
  }
}

test('default preset is Calm (A 静雅), switching persists, and invalid stored values fall back to calm', async ({ page }) => {
  const errors = await openStep3Sample(page);
  await expect(page.locator('[data-action="motionPreset:calm"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => state.motionPreset)).toBe('calm');

  // Switch to Story, verify persistence across reload
  await pickPreset(page, 'story');
  await expect(page.locator('[data-action="motionPreset:story"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lumi-workbench-v1')).motionPreset)).toBe('story');

  // Switch to Crisp and None
  await pickPreset(page, 'crisp');
  await expect(page.locator('[data-action="motionPreset:crisp"]')).toHaveAttribute('aria-pressed', 'true');
  await pickPreset(page, 'none');
  await expect(page.locator('[data-action="motionPreset:none"]')).toHaveAttribute('aria-pressed', 'true');

  // Invalid stored value sanitizes to calm
  const cleaned = await page.evaluate(() => cleanProject({ motionPreset: 'bogus-value' }).motionPreset);
  expect(cleaned).toBe('calm');
  expect(errors).toEqual([]);
});

test('all three presets match motion-spec.md timings, curves, stagger cap (5th item), and fill-mode: backwards', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openStep3Sample(page);

  const probe = await page.evaluate(() => {
    const readPreset = (preset) => {
      const host = document.createElement('div');
      host.style.position = 'fixed';
      host.style.left = '-9999px';
      host.innerHTML = `<section class="slide cover play" data-motion="${preset}">
        <img class="slide-bg" src="${ASSETS.mountain}" alt="">
        <h2>Title</h2>
        <p class="slide-sub">Subtitle</p>
        <ul class="slide-points">
          <li>Point 1</li><li>Point 2</li><li>Point 3</li><li>Point 4</li><li>Point 5</li><li>Point 6</li>
        </ul>
      </section>`;
      document.body.appendChild(host);
      const sl = host.querySelector('.slide');
      const pick = (sel) => {
        const el = sl.querySelector(sel);
        const cs = getComputedStyle(el);
        return {
          name: cs.animationName,
          dur: cs.animationDuration,
          delay: cs.animationDelay,
          ease: cs.animationTimingFunction,
          fill: cs.animationFillMode,
        };
      };
      const items = [...sl.querySelectorAll('.slide-points > li')].map((el) => {
        const cs = getComputedStyle(el);
        return { name: cs.animationName, dur: cs.animationDuration, delay: cs.animationDelay, ease: cs.animationTimingFunction, fill: cs.animationFillMode };
      });
      const res = { bg: pick('.slide-bg'), title: pick('h2'), sub: pick('.slide-sub'), items };
      sl.classList.remove('play');
      sl.classList.add('is-leaving');
      res.leaveDur = getComputedStyle(sl).animationDuration;
      sl.classList.remove('is-leaving');
      sl.classList.add('is-entering');
      res.enterDur = getComputedStyle(sl).animationDuration;
      host.remove();
      return res;
    };
    return {
      calm: readPreset('calm'),
      story: readPreset('story'),
      crisp: readPreset('crisp'),
      none: readPreset('none'),
    };
  });

  // A Calm: cubic-bezier(0.23, 1, 0.32, 1), bg static, title 80ms/500ms, sub 180ms/450ms, items 280ms+60ms/400ms (cap 5th), crossfade 240ms
  expect(probe.calm.bg.name).toBe('none');
  expect(probe.calm.title).toMatchObject({ dur: '0.5s', delay: '0.08s', ease: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
  expect(probe.calm.sub).toMatchObject({ dur: '0.45s', delay: '0.18s', ease: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
  expect(probe.calm.items.map((x) => x.delay)).toEqual(['0.28s', '0.34s', '0.4s', '0.46s', '0.52s', '0.52s']);
  expect(probe.calm.items[0]).toMatchObject({ dur: '0.4s', ease: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
  expect(probe.calm.leaveDur).toBe('0.24s');
  expect(probe.calm.enterDur).toBe('0.24s');

  // B Story: cubic-bezier(0.16, 1, 0.3, 1), bg 1000ms, title 150ms/600ms, sub 300ms/450ms, items 420ms+80ms/500ms (cap 5th), out 160ms / in 280ms
  expect(probe.story.bg).toMatchObject({ name: 'lmStoryBg', dur: '1s', delay: '0s', ease: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
  expect(probe.story.title).toMatchObject({ name: 'lmStoryTitle', dur: '0.6s', delay: '0.15s', ease: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
  expect(probe.story.sub).toMatchObject({ name: 'lmFadeIn', dur: '0.45s', delay: '0.3s', ease: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
  expect(probe.story.items.map((x) => x.delay)).toEqual(['0.42s', '0.5s', '0.58s', '0.66s', '0.74s', '0.74s']);
  expect(probe.story.items[0]).toMatchObject({ dur: '0.5s', ease: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' });
  expect(probe.story.leaveDur).toBe('0.16s');
  expect(probe.story.enterDur).toBe('0.28s');

  // C Crisp: cubic-bezier(0.2, 0, 0, 1), bg static, title 0ms/240ms, sub 40ms/220ms, items 80ms+30ms/220ms (cap 5th), fade 120ms
  expect(probe.crisp.bg.name).toBe('none');
  expect(probe.crisp.title).toMatchObject({ dur: '0.24s', delay: '0s', ease: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
  expect(probe.crisp.sub).toMatchObject({ dur: '0.22s', delay: '0.04s', ease: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
  expect(probe.crisp.items.map((x) => x.delay)).toEqual(['0.08s', '0.11s', '0.14s', '0.17s', '0.2s', '0.2s']);
  expect(probe.crisp.items[0]).toMatchObject({ dur: '0.22s', ease: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
  expect(probe.crisp.leaveDur).toBe('0.12s');
  expect(probe.crisp.enterDur).toBe('0.12s');

  // None: no animations
  expect(probe.none.bg.name).toBe('none');
  expect(probe.none.title.name).toBe('none');
  expect(probe.none.sub.name).toBe('none');
  expect(probe.none.items[0].name).toBe('none');
  expect(errors).toEqual([]);
});

test('prefers-reduced-motion: reduce keeps elements static and visible at final state', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openStep3Sample(page);
  await pickPreset(page, 'story');
  await page.click('[data-action="motionPreview"]');
  await expect(page.locator('#modal .deck-zoom .slide')).toBeVisible();

  const res = await page.evaluate(() => {
    const sl = document.querySelector('#modal .deck-zoom .slide');
    sl.classList.add('play');
    const h2 = sl.querySelector('h2');
    const bg = sl.querySelector('.slide-bg');
    return {
      h2Anim: getComputedStyle(h2).animationName,
      h2Opacity: getComputedStyle(h2).opacity,
      bgAnim: bg ? getComputedStyle(bg).animationName : 'none',
    };
  });
  expect(res).toEqual({ h2Anim: 'none', h2Opacity: '1', bgAnim: 'none' });
  expect(errors).toEqual([]);
});

test('thumbnails, inline editing, and print media stay static', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openStep3Sample(page);

  // Thumbnails never get .play and always have animationName === none
  const thumbAnim = await page.evaluate(() => {
    const sl = document.querySelector('#content .deck-thumb .slide');
    sl.classList.add('play');
    return getComputedStyle(sl.querySelector('h2')).animationName;
  });
  expect(thumbAnim).toBe('none');

  // Inline typing does not add .play to any thumbnail
  const titleEl = page.locator('#content .deck-row[data-deck="0"] .deck-title');
  await titleEl.click();
  await page.keyboard.type(' 测试');
  expect(await page.locator('#content .deck-thumb .slide.play').count()).toBe(0);

  // Print media disables all animations
  await page.emulateMedia({ media: 'print' });
  const printAnim = await page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = `<section class="slide play" data-motion="story"><h2>Print</h2></section>`;
    document.body.appendChild(host);
    const cs = getComputedStyle(host.querySelector('h2'));
    const out = { anim: cs.animationName, opacity: cs.opacity };
    host.remove();
    return out;
  });
  expect(printAnim).toEqual({ anim: 'none', opacity: '1' });
  expect(errors).toEqual([]);
});

test('zoom preview: forward enters ~80ms after transition, rapid clicks do not queue, backward shows final state without replay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openStep3Sample(page);
  await page.click('[data-action="motionPreview"]');
  await expect(page.locator('#modal .deck-zoom .slide')).toBeVisible();
  await expect(page.locator('#modal .deck-zoom .slide')).toHaveClass(/\bplay\b/);

  // Forward navigation triggers leaving overlay + entering slide, then adds .play ~80ms later
  await page.click('#modal [data-action="deckZoom:1"]');
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('data-slide', '1');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(1);
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveClass(/\bplay\b/);
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(0);

  // Rapid consecutive forward presses while a transition is in flight jump straight to final state without queuing
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('data-slide', '3');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(0);
  await expect(page.locator('#modal .deck-zoom-scale .slide')).not.toHaveClass(/\bplay\b/);

  // Backward navigation immediately shows final state without replaying
  await page.click('#modal [data-action="deckZoom:2"]');
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('data-slide', '2');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(0);
  await expect(page.locator('#modal .deck-zoom-scale .slide')).not.toHaveClass(/\bplay\b/);
  expect(errors).toEqual([]);
});

test('3-column comparison modal shows same real content (title + subtitle + 4 points), replays, advances, and fits 1440px and 390px in light & dark', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const [theme, time] of [['light', DAY], ['dark', NIGHT]]) {
    await page.clock.install({ time });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const errors = await openStep3Sample(page);
      await page.click('[data-action="motionCompare"]');
      await expect(page.locator('#modal .mp-col')).toHaveCount(3);

      const cols = await page.evaluate(() => [...document.querySelectorAll('#modal .mp-col')].map((col) => ({
        preset: col.dataset.mpCol,
        title: col.querySelector('.slide h2')?.textContent?.trim(),
        sub: col.querySelector('.slide .slide-sub')?.textContent?.trim(),
        points: col.querySelectorAll('.slide .slide-points > li').length,
      })));
      expect(cols.map((c) => c.preset)).toEqual(['calm', 'story', 'crisp']);
      expect(cols[0].title).toBeTruthy();
      expect(cols[0].sub).toBeTruthy();
      expect(cols[0].points).toBe(4);
      expect(cols[1].title).toBe(cols[0].title);
      expect(cols[2].title).toBe(cols[0].title);
      expect(cols[1].points).toBe(4);
      expect(cols[2].points).toBe(4);

      // Zero sideways scroll
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, `${theme} ${width}px overflow`).toBe(0);

      // Nothing inside the dialog is cut off, and every slide is scaled into its stage
      const fit = await page.evaluate(() => ({
        dialog: $('#modal').scrollWidth - $('#modal').clientWidth,
        slides: [...document.querySelectorAll('#modal .mp-stage')].map((st) => Math.round(st.querySelector('.slide').getBoundingClientRect().width - st.clientWidth)),
      }));
      expect(fit, `${theme} ${width}px compare fit`).toEqual({ dialog: 0, slides: [0, 0, 0] });

      // Replay and Next slide buttons work
      await page.click('[data-action="compareReplay"]');
      await expect(page.locator('#modal .mp-stage .slide.play')).toHaveCount(3);
      await page.click('[data-action="compareNext"]');
      await expect(page.locator('#modal .mp-count')).toContainText('2 /');

      // Picking a preset inside compare modal updates state
      await page.click('[data-action="motionPick:crisp"]');
      expect(await page.evaluate(() => state.motionPreset)).toBe('crisp');
      await expect(page.locator('#modal')).not.toBeVisible();
      await expect(page.locator('#content [data-action="motionCompare"]')).toBeFocused();
      expect(errors).toEqual([]);
    }
  }
});

test('exported single-file HTML shares SLIDE_MOTION_CSS and honors forward/backward & reduced-motion rules', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openStep3Sample(page);
  await pickPreset(page, 'story');
  const { html, sharedCss } = await page.evaluate(() => ({ html: presentationHTML(), sharedCss: SLIDE_MOTION_CSS }));
  expect(html).toContain(sharedCss);
  expect(html).toContain('data-motion-preset="story"');

  const exp = await page.context().newPage();
  await exp.emulateMedia({ reducedMotion: 'no-preference' });
  await exp.setViewportSize({ width: 1440, height: 900 });
  await exp.setContent(html, { waitUntil: 'load' });
  await exp.keyboard.press('ArrowRight');
  await expect(exp.locator('section.slide').nth(1)).toHaveClass(/\bplay\b/);
  await exp.keyboard.press('ArrowLeft');
  await expect(exp.locator('section.slide').nth(0)).not.toHaveClass(/\bplay\b/);
  await exp.close();
  expect(errors).toEqual([]);
});

test('opening a slide to edit it stays static; changing the preset there replays once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openStep3Sample(page);
  await page.click('#content [data-action="deckZoom:0"]');
  await expect(page.locator('#modal .deck-zoom .slide')).toBeVisible();
  await expect(page.locator('#modal .deck-zoom .slide')).not.toHaveClass(/\bplay\b/);
  await page.selectOption('#modal [data-deck-anim]', 'rise');
  await expect(page.locator('#modal .deck-zoom .slide')).toHaveClass(/\bplay\b/);
  expect(errors).toEqual([]);
});

test('page turn holds the new slide at its first frame during the 80ms wait, without flashing the final state', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const errors = await openStep3Sample(page);
  await page.click('[data-action="motionPreview"]');
  // Read synchronously right after the page turn, before any timer can run.
  const first = await page.evaluate(() => {
    openZoom(1);
    const h2 = document.querySelector('#modal .deck-zoom-scale .slide h2');
    const cs = getComputedStyle(h2);
    return { opacity: cs.opacity, state: cs.animationPlayState };
  });
  expect(first).toEqual({ opacity: '0', state: 'paused' });
  await expect(page.locator('#modal .deck-zoom-scale .slide')).not.toHaveClass(/\bis-waiting\b/);
  expect(errors).toEqual([]);
});

test('Space on a focused modal button presses that button instead of turning the page', async ({ page }) => {
  const errors = await openStep3Sample(page);
  await page.click('[data-action="motionPreview"]');
  await page.locator('#modal .close').focus();
  await page.keyboard.press(' ');
  await expect(page.locator('#modal')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('print CSS only disables animation and leaves layout opacity and transforms alone', async ({ page }) => {
  const errors = await openStep3Sample(page);
  await page.emulateMedia({ media: 'print' });
  const out = await page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = '<section class="slide"><p style="opacity:.45;transform:translateX(10px)">x</p></section>';
    document.body.appendChild(host);
    const cs = getComputedStyle(host.querySelector('p'));
    const r = { opacity: cs.opacity, transform: cs.transform };
    host.remove();
    return r;
  });
  expect(out).toEqual({ opacity: '0.45', transform: 'matrix(1, 0, 0, 1, 10, 0)' });
  expect(errors).toEqual([]);
});

test('compare view shows only text that exists in the slides', async ({ page }) => {
  const errors = await openStep3Sample(page);
  const invented = await page.evaluate(() => {
    const real = getScenes().flatMap((s) => [s[state.lang], ...deckPoints(s)]).map((x) => x.trim());
    return compareDeck().flatMap((x) => [x.sub, ...x.points]).filter((x) => x && !real.includes(x));
  });
  expect(invented).toEqual([]);
  expect(errors).toEqual([]);
});

test('exported file: a quick second key press shows the final state and does not replay it', async ({ page }) => {
  const errors = await openStep3Sample(page);
  const html = await page.evaluate(() => presentationHTML());
  const exp = await page.context().newPage();
  await exp.emulateMedia({ reducedMotion: 'no-preference' });
  await exp.setViewportSize({ width: 1440, height: 900 });
  await exp.setContent(html, { waitUntil: 'load' });
  await exp.keyboard.press('ArrowRight');
  await exp.keyboard.press('ArrowRight');
  await exp.waitForTimeout(600);
  await expect(exp.locator('section.slide').nth(2)).not.toHaveClass(/\bplay\b/);
  await exp.close();
  expect(errors).toEqual([]);
});

const fs = require('fs');
const path = require('path');

const LONG = Array.from({ length: 12 }, (_, i) => `第 ${i + 1} 条要点：研究员逐步确认结论，并记录原始证据与取舍理由，方便客户追问时回到出处。`);

// The real download button, saved to disk and opened offline over file://.
async function downloadDeck(page, testInfo, preset = 'calm', edit) {
  await openStep3Sample(page);
  await page.evaluate(({ preset, points }) => {
    state.motionPreset = preset;
    if (points) { const last = getScenes().length - 1; for (const i of [0, last]) getScenes()[i].zhp = points.join('\n'); }
    persist();
    go('publish');
  }, { preset, points: edit?.long ? LONG : null });
  if (edit?.run) await page.evaluate(edit.run);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportHTML())]);
  const file = testInfo.outputPath(`deck-${preset}.html`);
  await download.saveAs(file);
  return file;
}

async function openDeck(browser, file, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 700 }, reducedMotion: 'no-preference', ...opts });
  const deck = await context.newPage();
  const errors = [];
  deck.on('pageerror', (e) => errors.push(e.message));
  await deck.route(/^https?:/, (r) => r.abort());
  await deck.goto('file://' + path.resolve(file));
  return { deck, context, errors };
}

const rect = (deck, i) => deck.evaluate((i) => { const r = document.querySelectorAll('section.slide')[i].getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight, height: r.height }; }, i);

test('downloaded deck at 390x700: keys read a tall slide to its end before turning, last slide included, Shift+Space goes back', async ({ page, browser }, testInfo) => {
  const file = await downloadDeck(page, testInfo, 'calm', { long: true });
  const { deck, context, errors } = await openDeck(browser, file);
  const count = await deck.locator('section.slide').count();
  expect((await rect(deck, 0)).height).toBeGreaterThan(1200);
  await expect(deck.locator('section.slide').nth(0).locator('li')).toHaveCount(12);

  // Forward: every press either moves down inside the slide or lands on the next one; no line is skipped.
  await deck.keyboard.press(' ');
  let r = await rect(deck, 0);
  expect(r.top).toBeLessThan(0);
  expect(r.top).toBeGreaterThanOrEqual(-r.h);
  for (let n = 0; n < 40 && (await rect(deck, count - 1)).bottom > 702; n++) await deck.keyboard.press(' ');
  r = await rect(deck, count - 1);
  expect(Math.abs(r.bottom - r.h)).toBeLessThanOrEqual(2);
  await deck.keyboard.press(' ');
  expect((await rect(deck, count - 1)).bottom).toBe(r.bottom);

  // Back: up through the tall last slide first, then to the previous slide.
  await deck.keyboard.press('Shift+Space');
  expect((await rect(deck, count - 1)).top).toBeGreaterThan(r.top);
  for (let n = 0; n < 10 && (await rect(deck, count - 1)).top < 0; n++) await deck.keyboard.press('Shift+Space');
  await deck.keyboard.press('Shift+Space');
  expect((await rect(deck, count - 2)).top).toBe(0);
  await expect(deck.locator('section.slide').nth(count - 2)).not.toHaveClass(/\bplay\b/);
  expect(errors).toEqual([]);
  await context.close();
});

test('downloaded deck leaves browser shortcuts and native controls alone', async ({ page, browser }, testInfo) => {
  const file = await downloadDeck(page, testInfo);
  const { deck, context } = await openDeck(browser, file, { viewport: { width: 1440, height: 900 } });
  const prevented = await deck.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<input id="x"><button id="b">b</button>');
    const fire = (el, init) => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }); el.dispatchEvent(e); return e.defaultPrevented; };
    return [
      fire(document.body, { key: 'ArrowLeft', metaKey: true }),
      fire(document.body, { key: 'ArrowRight', altKey: true }),
      fire(document.body, { key: 'PageDown', ctrlKey: true }),
      fire(document.body, { key: 'ArrowRight', shiftKey: true }),
      fire(document.getElementById('x'), { key: ' ' }),
      fire(document.getElementById('x'), { key: 'ArrowRight' }),
      fire(document.getElementById('b'), { key: ' ' }),
    ];
  });
  expect(prevented).toEqual(Array(7).fill(false));
  await context.close();
});

for (const preset of ['calm', 'story', 'crisp']) {
  for (const device of ['touch', 'wheel']) {
    test(`downloaded ${preset} deck, ${device} scrolling: an unseen slide never shows its final state before it enters`, async ({ page, browser }, testInfo) => {
      const file = await downloadDeck(page, testInfo, preset);
      const size = device === 'touch' ? { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } };
      const { deck, context, errors } = await openDeck(browser, file, size);
      // Sample every frame: once slide 2's title has been visible it must not go back to hidden.
      await deck.evaluate(() => {
        window.seenOpacity = [];
        const h2 = document.querySelectorAll('section.slide h2')[1];
        const tick = () => {
          const cs = getComputedStyle(h2);
          const hidden = Number(cs.opacity) < 0.05 || /inset\(0(px|%)? 0(px|%)? 100%/.test(cs.clipPath);
          window.seenOpacity.push(hidden ? 0 : 1);
          requestAnimationFrame(tick);
        };
        tick();
      });
      // Scroll with real input until slide 2 is on screen. How far one synthetic swipe travels differs by platform,
      // so the distance is checked, not assumed.
      const cdp = device === 'touch' ? await context.newCDPSession(deck) : null;
      const swipe = async () => {
        if (!cdp) return deck.mouse.wheel(0, 200);
        const at = (y) => ({ touchPoints: [{ x: 190, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', ...at(600) });
        for (let y = 560; y >= 360; y -= 40) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at(y) });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      for (let n = 0; n < 20 && (await rect(deck, 1)).top > size.viewport.height / 2; n++) { await swipe(); await deck.waitForTimeout(150); }
      expect((await rect(deck, 1)).top, `${device} input scrolled slide 2 into view`).toBeLessThanOrEqual(size.viewport.height / 2);
      await expect.poll(() => deck.evaluate(() => window.seenOpacity.at(-1)), { message: 'slide 2 title has entered' }).toBe(1);
      await deck.waitForTimeout(400);
      const frames = await deck.evaluate(() => window.seenOpacity);
      expect(frames[0]).toBe(0);
      expect(frames.join('').replace(/(.)\1+/g, '$1')).toBe('01');
      expect(errors).toEqual([]);
      await context.close();
    });
  }
}

test('downloaded deck with reduced motion shows every slide in its final state', async ({ page, browser }, testInfo) => {
  const file = await downloadDeck(page, testInfo, 'story');
  const { deck, context } = await openDeck(browser, file, { reducedMotion: 'reduce' });
  const state_ = await deck.evaluate(() => [...document.querySelectorAll('section.slide h2')].map((h) => [getComputedStyle(h).opacity, getComputedStyle(h).animationName].join()));
  expect(new Set(state_)).toEqual(new Set(['1,none']));
  await context.close();
});

test('printing a four-slide export keeps every original line', async ({ page, browser }, testInfo) => {
  const file = await downloadDeck(page, testInfo, 'story', { run: () => { state.scenes.length = 4; persist(); render(); } });
  const { deck, context } = await openDeck(browser, file);
  await deck.emulateMedia({ media: 'print' });
  const out = await deck.evaluate(() => [...document.querySelectorAll('section.slide')].map((s) => ({
    text: s.textContent,
    hidden: [...s.querySelectorAll('h2,p,li')].filter((e) => getComputedStyle(e).opacity !== '1' || getComputedStyle(e).clipPath !== 'none').length,
  })));
  const want = await page.evaluate(() => getScenes().map((s) => [s.zh, ...deckPoints(s)]));
  expect(out).toHaveLength(4);
  out.forEach((o, i) => { for (const line of want[i]) expect(o.text).toContain(line); expect(o.hidden).toBe(0); });
  fs.writeFileSync(testInfo.outputPath('four.pdf'), await deck.pdf({ printBackground: true }));
  await context.close();
});

test('a slide with its own saved setting keeps it in preview and export; other slides follow the deck', async ({ page, browser }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const file = await downloadDeck(page, testInfo, 'story', { run: () => { getScenes()[1].anim = 'none'; getScenes()[2].anim = 'zoom'; persist(); render(); } });
  await page.evaluate(() => go('build'));
  await expect(page.locator('#content .motion-bar')).toContainText('2 页有单独设置');
  const names = async (target, sel) => target.evaluate((sel) => getComputedStyle(document.querySelector(sel + ' h2')).animationName, sel);
  for (const [i, want] of [[1, 'none'], [2, 'lmZoom'], [3, 'lmStoryTitle']]) {
    await page.evaluate((i) => { openZoom(i, { play: true }); }, i);
    expect(await names(page, '#modal .deck-zoom-scale')).toBe(want);
    await page.evaluate(() => $('#modal').close());
  }
  const { deck, context } = await openDeck(browser, file);
  await deck.evaluate(() => document.querySelectorAll('section.slide').forEach((s) => s.classList.add('play')));
  for (const [i, want] of [[1, 'none'], [2, 'lmZoom'], [3, 'lmStoryTitle']]) {
    expect(await names(deck, `section.slide[data-slide="${i}"]`)).toBe(want);
  }
  await context.close();
  // Switching the deck preset does not overwrite the saved page settings.
  await pickPreset(page, 'crisp');
  expect(await page.evaluate(() => getScenes().slice(1, 3).map((s) => s.anim))).toEqual(['none', 'zoom']);
});

test('preview keys: Shift+Space goes back, and a tall slide is read before the page turns', async ({ page }) => {
  const errors = await openStep3Sample(page);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.evaluate((points) => { getScenes()[0].zhp = points.join('\n'); render(); openZoom(0); }, LONG.map((x) => x + x + x));
  const slide = page.locator('#modal .deck-zoom-scale .slide');
  const top = () => slide.evaluate((e) => [e.scrollTop, e.scrollHeight - e.clientHeight]);
  expect((await top())[1]).toBeGreaterThan(100);
  await page.keyboard.press(' ');
  expect((await top())[0]).toBeGreaterThan(0);
  await expect(slide).toHaveAttribute('data-slide', '0');
  for (let n = 0; n < 20 && (await slide.getAttribute('data-slide')) === '0'; n++) await page.keyboard.press(' ');
  await expect(slide).toHaveAttribute('data-slide', '1');
  await page.keyboard.press('Shift+Space');
  await expect(slide).toHaveAttribute('data-slide', '0');
  const [at, max] = await top();
  expect(Math.abs(at - max)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('compare: focus moves in, Escape and Use return it to the trigger, names differ, borrowed lines are labelled, ids are unique', async ({ page }) => {
  const errors = await openStep3Sample(page);
  const unique = () => page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); });
  const trigger = page.locator('#content [data-action="motionCompare"]');
  await trigger.click();
  await expect(page.locator('#modal .mp-pick[aria-pressed="true"]')).toBeFocused();
  expect(await unique()).toEqual([]);
  const names = await page.locator('#modal .mp-pick').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(new Set(names).size).toBe(3);
  const borrowed = await page.locator('#modal .mp-col').first().locator('li').evaluateAll((els) => els.map((e) => !!e.querySelector('.mp-from')));
  expect(borrowed).toContain(true);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.click('#modal [data-action="motionPick:story"]');
  await expect(page.locator('#modal')).not.toBeVisible();
  await expect(trigger).toBeFocused();
  // From the enlarged slide, closing compare returns to that slide's Compare button.
  await page.click('#content [data-action="deckZoom:2"]');
  expect(await unique()).toEqual([]);
  await page.click('#modal [data-action="motionCompare"]');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal .mp-grid')).toHaveCount(0);
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('data-slide', '2');
  await expect(page.locator('#modal [data-action="motionCompare"]')).toBeFocused();
  expect(errors).toEqual([]);
});

test('compare never presents an empty placeholder slide as the user text', async ({ page }) => {
  await openStep3Sample(page);
  const texts = await page.evaluate(() => {
    getScenes()[2].ev = 'missing'; getScenes()[2].userEdited = false; getScenes()[2].zh = '占位问题？';
    return compareDeck().flatMap((x) => [x.scene.zh, x.sub, ...x.points]);
  });
  expect(texts).not.toContain('占位问题？');
});

test('390 wide: reduced motion explains itself instead of a dead Replay, and new controls are 44px tall', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStep3Sample(page);
  await page.setViewportSize({ width: 390, height: 700 });
  const small = (sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()));
  expect(await small('#content .motion-bar button')).toEqual([]);
  await page.click('#content [data-action="motionPreview"]');
  await expect(page.locator('#modal [data-action="deckPlay"]')).toHaveCount(0);
  await expect(page.locator('#modal .dz-bar')).toContainText('已开启减少动态效果');
  expect(await small('#modal .dz-bar .text-link, #modal .dz-bar select, #modal .close')).toEqual([]);
  await page.click('#modal [data-action="motionCompare"]');
  await expect(page.locator('#modal [data-action="compareReplay"]')).toBeDisabled();
  expect(await small('#modal .mp-head button, #modal .mp-pick, #modal .close')).toEqual([]);
});

// A scroll that lands on a page while a key-driven turn is still running must not leave that page on its first frame.
for (const delay of [20, 100, 200]) {
  test(`downloaded deck: wheel ${delay}ms after Space still brings the page you land on into view, once`, async ({ page, browser }, testInfo) => {
    const file = await downloadDeck(page, testInfo, 'calm');
    const { deck, context, errors } = await openDeck(browser, file, { viewport: { width: 1512, height: 900 } });
    await deck.evaluate(() => {
      window.seenOpacity = [];
      const h2 = document.querySelectorAll('section.slide h2')[3];
      const tick = () => { window.seenOpacity.push(Number(getComputedStyle(h2).opacity) < 0.05 ? 0 : 1); requestAnimationFrame(tick); };
      tick();
    });
    await deck.keyboard.press(' ');
    await deck.waitForTimeout(delay);
    await deck.mouse.wheel(0, 1800);
    await expect.poll(async () => Math.abs((await rect(deck, 3)).top), { message: 'page 4 is on screen' }).toBeLessThan(450);
    await expect.poll(() => deck.evaluate(() => window.seenOpacity.at(-1)), { message: 'page 4 title has entered', timeout: 3000 }).toBe(1);
    await deck.waitForTimeout(500);
    expect((await deck.evaluate(() => window.seenOpacity.join(''))).replace(/(.)\1+/g, '$1')).toBe('01');
    expect(errors).toEqual([]);
    await context.close();
  });
}

const compareFromSlide = async (page) => {
  await page.click('#modal [data-action="motionCompare"]');
  await page.click('#modal [data-action="motionPick:story"]');
  await expect(page.locator('#modal .mp-grid')).toHaveCount(0);
  await expect(page.locator('#modal [data-action="motionCompare"]')).toBeFocused();
};
for (const [name, opener, inside] of [
  ['Preview, Compare, Use', '#content [data-action="motionPreview"]', compareFromSlide],
  ['thumbnail, Compare, Use', '#content [data-action="deckZoom:2"]', compareFromSlide],
  ['thumbnail, change this slide', '#content [data-action="deckZoom:2"]', (page) => page.selectOption('#modal [data-deck-anim]', 'zoom')],
  ['thumbnail, change layout', '#content [data-action="deckZoom:2"]', (page) => page.selectOption('#modal [data-deck-type]', 'statement')],
]) {
  test(`focus returns to the opener after a redraw: ${name}, Escape`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const errors = await openStep3Sample(page);
    await page.click(opener);
    await inside(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal')).not.toBeVisible();
    await expect(page.locator(opener)).toBeFocused();
    expect(errors).toEqual([]);
  });
}

for (const [lang, marker] of [['en', '[Needed] the result'], ['zh', '[待补] 结果']]) {
  test(`compare never borrows a ${lang} placeholder line`, async ({ page }) => {
    await openStep3Sample(page);
    const lines = await page.evaluate(({ lang, marker }) => {
      state.lang = lang;
      getScenes()[1][lang + 'p'] = marker + '\nA real line';
      return compareDeck()[0].points;
    }, { lang, marker });
    expect(lines).toContain('A real line');
    expect(lines).not.toContain(marker);
  });
}

test('per-slide settings chosen from the dropdown survive a reload and reach the download slide by slide', async ({ page }, testInfo) => {
  await openStep3Sample(page);
  const choose = async (i, value) => {
    await page.click(`#content [data-action="deckZoom:${i}"]`);
    await page.selectOption('#modal [data-deck-anim]', value);
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal')).not.toBeVisible();
  };
  await choose(0, 'none');
  await choose(1, 'zoom');
  await choose(2, 'stagger');
  await choose(3, 'fade');
  await choose(3, ''); // back to following the deck
  const want = ['none', 'zoom', 'stagger', null, null, null];
  await page.reload();
  await page.evaluate(() => { state.lessonAll = true; go('build'); });
  for (let i = 0; i < want.length; i++) {
    await page.click(`#content [data-action="deckZoom:${i}"]`);
    await expect(page.locator('#modal [data-deck-anim]')).toHaveValue(want[i] || '');
    await page.keyboard.press('Escape');
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportHTML())]);
  const file = testInfo.outputPath('per-slide.html');
  await download.saveAs(file);
  await page.goto('file://' + path.resolve(file));
  expect(await page.locator('section.slide').evaluateAll((els) => els.map((e) => e.getAttribute('data-anim')))).toEqual(want);
});

// Type into step 3 the way a person does, then open Compare from the motion bar.
test('compare borrows bracketed user text in full with its page number, never a gap marker; slides, save and export keep both', async ({ page }, testInfo) => {
  await openStep3Sample(page);
  await page.evaluate(() => { state.lang = 'en'; loadSample(); state.lessonAll = true; go('build'); });
  const REAL = '[Need-based pricing] increased adoption.';
  const GAP = '[Needed] the result';
  const points = page.locator('#content .deck-row[data-deck="1"] [data-deck-field="pt"]');
  await points.first().fill(GAP);
  await page.click('#content [data-action="deckPt:1"]');
  await points.last().fill(REAL);
  await points.last().blur();

  await page.click('#content [data-action="motionCompare"]');
  await expect(page.locator('#modal .mp-count')).toContainText('1 /');
  for (const col of await page.locator('#modal .mp-col').all()) {
    const borrowed = col.locator('li', { hasText: 'Need-based' });
    await expect(borrowed).toHaveCount(1);
    expect((await borrowed.innerText()).replace(/\s+/g, ' ')).toBe(`${REAL} Slide 2`);
    await expect(col.locator('li', { hasText: '[Needed]' })).toHaveCount(0);
  }
  await page.keyboard.press('Escape');

  // The source slide, the saved project after a reload, and the download are untouched.
  await expect(points).toHaveText([GAP, REAL]);
  await page.reload();
  expect(await page.evaluate(() => getScenes()[1].enp)).toBe(`${GAP}\n${REAL}`);
  expect(await page.evaluate(() => projectData().scenes[1].enp)).toBe(`${GAP}\n${REAL}`);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportHTML())]);
  const file = testInfo.outputPath('compare-source.html');
  await download.saveAs(file);
  await page.goto('file://' + path.resolve(file));
  await expect(page.locator('section.slide[data-slide="1"] li')).toHaveText([GAP, REAL]);
});

test('every gap marker the app writes is kept out of borrowed lines; other bracketed text stays', async ({ page }) => {
  await openStep3Sample(page);
  const markers = ['[待补]', '[待补数字]', '[待补：结果]', '[Needed]', '[number needed]', '[请选择指标]', '[Choose a metric]'];
  const kept = ['[Need-based pricing] increased adoption.', '[Choose-your-own onboarding] shipped.', '[待办看板] 上线后使用率提升。', '[Number one] complaint was speed.', '[请假系统] 改版完成。'];
  for (const line of [...markers.map((m) => [m + ' the result', false]), ...kept.map((k) => [k, true])]) {
    const borrowed = await page.evaluate((text) => {
      getScenes()[1][state.lang + 'p'] = text;
      return compareDeck()[0].points.includes(text);
    }, line[0]);
    expect(borrowed, line[0]).toBe(line[1]);
  }
});
