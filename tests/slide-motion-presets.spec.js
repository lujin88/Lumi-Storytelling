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
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('id', 'slide-1');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(1);
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveClass(/\bplay\b/);
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(0);

  // Rapid consecutive forward presses while a transition is in flight jump straight to final state without queuing
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('id', 'slide-3');
  await expect(page.locator('#modal .deck-zoom-leaving')).toHaveCount(0);
  await expect(page.locator('#modal .deck-zoom-scale .slide')).not.toHaveClass(/\bplay\b/);

  // Backward navigation immediately shows final state without replaying
  await page.click('#modal [data-action="deckZoom:2"]');
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toHaveAttribute('id', 'slide-2');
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
      await page.evaluate(() => $('#modal').close());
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
  await page.selectOption('#modal [data-deck-anim]', 'story');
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
