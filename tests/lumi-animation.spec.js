// @ts-check
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { openApp, fillStepOne, clickSample, reachNotes } = require('./helpers');

const NOTES = '我重新设计了团队的研究流程。产品经理反对，我放弃了自动生成，结果交付时间从两周降到三天。';

/** Animation state shown on the first Lumi image on screen. */
const lumiState = (page) => page.locator('img[data-lumi]').first().getAttribute('data-lumi-state');

/** The wave clip; step 1 also keeps the think clip loaded (hidden) so typing shows it at once. */
const WAVE = 'video[data-lumi-video][src="assets/lumi/wave.webm"]';

const animationName = (locator) => locator.evaluate((el) => getComputedStyle(el).animationName);

test('Lumi keeps waving on step 1 with a looping transparent WebM', async ({ page }) => {
  const errors = await openApp(page);
  const still = page.locator('img.intro-lumi[data-lumi]');
  const video = page.locator(WAVE);
  expect(await lumiState(page)).toBe('wave');
  const greeting = page.locator('video[src="assets/lumi/lumi-speak.webm"]');
  await expect(greeting).toBeVisible();
  expect(await greeting.evaluate(v=>v.loop)).toBe(false);
  await expect(greeting).toHaveCount(0,{timeout:8000});
  // The clip replaces the CSS placeholder: the <video> takes the still's place, the <img> is hidden.
  await expect(video).toHaveAttribute('src', 'assets/lumi/wave.webm');
  await expect(video).toBeVisible();
  await expect(still).toBeHidden();
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThan(0);
  expect(await video.evaluate((v) => v.duration)).toBeCloseTo(4, 0);
  expect(await video.evaluate((v) => v.loop)).toBe(true);
  // Past the 4 s clip it is still waving and still playing, not frozen on the last frame.
  await page.waitForTimeout(5000);
  expect(await lumiState(page)).toBe('wave');
  await expect(video).toBeVisible();
  expect(await video.evaluate((v) => v.ended)).toBe(false);
  expect(errors).toEqual([]);
});

test('leaving step 1 stops the wave; coming back starts it again', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible();
  await page.click('#sidebar [data-page="settings"]');
  expect(await page.evaluate(() => lumiAnim.state)).toBe('idle');
  await expect(page.locator('video[data-lumi-video]')).toHaveCount(0);
  await page.click('#sidebar [data-page="dump"]');
  expect(await lumiState(page)).toBe('wave');
  await expect(page.locator(WAVE)).toBeVisible();
});

test('a wave clip made after the loop began joins it at the right place', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible({timeout:8000});
  // Wait for the initial wave handover to settle (img hidden via display:none and lumiAnim.pending cleared)
  // before removing the <video>; removing it while a handover for the same clip is pending makes apply() return early.
  await expect.poll(() => page.evaluate(() => {
    const img = document.querySelector('img.intro-lumi');
    return !!img && img.style.display === 'none' && !lumiAnim.pending.has(img);
  })).toBe(true);
  // Pretend the wave started 9.5 s ago and its <video> is gone, so the next apply() makes a new one.
  await page.evaluate(() => { document.querySelectorAll('video[data-lumi-video]').forEach((v) => v.remove()); document.querySelector('img.intro-lumi').style.display = ''; lumiAnim.starts.wave = performance.now() - 9500; lumiAnim.apply(); });
  const video = page.locator(WAVE);
  await expect.poll(() => video.evaluate((v) => v.readyState)).toBeGreaterThan(0);
  const t = await video.evaluate((v) => v.currentTime);
  expect(t).toBeGreaterThan(1);
  expect(t).toBeLessThan(2.5);
});

test('a failed home WebM restores the static image', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible({timeout:8000});
  await page.evaluate(() => {
    LUMI_CLIPS.wave = { webm: 'assets/lumi/missing.webm', webp: 'assets/lumi/wave.webp' };
    lumiAnim.set('wave');
  });
  const still = page.locator('img.intro-lumi[data-lumi]');
  await expect(still).toHaveAttribute('src', /^data:image\/webp/);
  await expect(still).toBeVisible();
  await expect(page.locator('video[data-lumi-video]')).toHaveCount(0);
});

// Safari, every iOS browser and in-app WebKit browsers (no "Safari" in the UA) cannot show
// WebM alpha, so the homepage keeps its still.
const WEBP_USER_AGENTS = {
  'Mac Safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  'iOS Chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1',
  'iOS WeChat': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322c) NetType/WIFI Language/zh_CN',
  'iPad Instagram': 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22A3354 Instagram 350.0.0.0.0',
  'Mac in-app WebKit': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
};

for (const [name, userAgent] of Object.entries(WEBP_USER_AGENTS)) {
  test.describe(name, () => {
    test.use({ userAgent });

    test('gets a static home image', async ({ page }) => {
      await openApp(page);
      const still = page.locator('img.intro-lumi[data-lumi]');
      expect(await lumiState(page)).toBe('wave');
      await expect(still).toHaveAttribute('src', /^data:image\/webp/);
      await expect(still).toBeVisible();
      await expect(page.locator('video[data-lumi-video]')).toHaveCount(0);
    });
  });
}

test.describe('phone width', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Lumi stays visible and waves on a phone', async ({ page }) => {
    await openApp(page);
    const still = page.locator('img.intro-lumi[data-lumi]');
    const video = page.locator(WAVE);
    expect(await lumiState(page)).toBe('wave');
    await expect(video).toBeVisible();
    await expect(still).toBeHidden();
    const box = await video.boundingBox();
    // The figure is 96px tall on a phone; the clip's box, with its transparent margins, is a little larger.
    expect(box.width).toBeGreaterThan(96);
  });
});

const LUMI_FILES = ['lumi-speak.webm', 'wave.webm', 'wave.webp', 'cheer.webm', 'cheer.webp'];

test('each approved clip file stays under 1 MB', () => {
  // 1 MB = 1024 × 1024 bytes, the same limit scripts/lumi-clip.sh checks.
  for (const file of LUMI_FILES) {
    const size = fs.statSync(path.resolve(__dirname, '..', 'assets', 'lumi', file)).size;
    expect(size, file).toBeLessThan(1024 * 1024);
  }
});

test('the looping WebP fallbacks repeat forever', () => {
  // WebP container: the ANIM chunk holds a 4-byte background colour, then a 2-byte loop count (0 = forever).
  for (const file of ['wave.webp', 'cheer.webp']) {
    const buf = fs.readFileSync(path.resolve(__dirname, '..', 'assets', 'lumi', file));
    const anim = buf.indexOf('ANIM');
    expect(anim, file).toBeGreaterThan(0);
    expect(buf.readUInt16LE(anim + 8 + 4), file).toBe(0);
  }
});

test('the download page plays the cheer clip once, holds frame 0 for 4 s, then plays it again', async ({ page }) => {
  // design-system/motion.md, "Download-page cheer rhythm": WebM plays once, holds on frame 0 for
  // motion-delay-cheer-replay (4000ms), then replays. Two full cycles at 4x speed.
  test.setTimeout(60_000);
  const errors = await openApp(page);
  await clickSample(page);
  await page.click('#sidebar [data-page="publish"]');
  const video = page.locator('video[data-lumi-video]');
  await expect(video).toHaveAttribute('src', 'assets/lumi/cheer.webm');
  await expect(video).toBeVisible();
  expect(await video.evaluate((v) => v.loop)).toBe(false);
  const holds = await video.evaluate(async (v) => {
    if (v.readyState < 1) await new Promise((res) => v.addEventListener('loadedmetadata', res, { once: true }));
    v.playbackRate = 4;
    const out = [];
    for (let i = 0; i < 2; i++) {
      await new Promise((res) => v.addEventListener('ended', res, { once: true }));
      await new Promise((res) => v.addEventListener('seeked', res, { once: true }));
      const from = performance.now(), at = { t: v.currentTime, paused: v.paused, shown: v.getClientRects().length > 0 };
      await new Promise((res) => v.addEventListener('play', res, { once: true }));
      out.push({ ...at, ms: performance.now() - from });
    }
    return out;
  });
  for (const h of holds) {
    expect(h).toMatchObject({ t: 0, paused: true, shown: true });
    expect(h.ms).toBeGreaterThanOrEqual(3990);
    expect(h.ms).toBeLessThan(4400);
  }
  expect(await page.evaluate(() => lumiAnim.state)).toBe('cheer');
  expect(errors).toEqual([]);
});

test('a hidden tab stops the cheer replay and waits a full hold after it comes back', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
  const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0);
  const setHidden = (hidden) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await setHidden(true);
  await expect.poll(() => video.evaluate((v) => [v.paused, v.currentTime])).toEqual([true, 0]);
  // Hidden for longer than the hold: still no replay.
  await page.waitForTimeout(4500);
  expect(await video.evaluate((v) => v.paused)).toBe(true);
  const back = await page.evaluate(() => performance.now());
  await setHidden(false);
  const played = await video.evaluate((v) => new Promise((res) => v.addEventListener('play', () => res(performance.now()), { once: true })));
  expect(played - back).toBeGreaterThanOrEqual(3990);
});

test('the cheer hold reads its token; coming back to the page waits a full hold first', async ({ page }) => {
  await openApp(page);
  // A shorter token proves the hold is read from --motion-delay-cheer-replay, not a fixed 4 s.
  await page.evaluate(() => document.documentElement.style.setProperty('--motion-delay-cheer-replay', '1000ms'));
  await clickSample(page);
  await page.click('#sidebar [data-page="publish"]');
  const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
  await expect(video).toBeVisible();
  const ms = await video.evaluate(async (v) => {
    if (v.readyState < 1) await new Promise((res) => v.addEventListener('loadedmetadata', res, { once: true }));
    v.playbackRate = 4;
    await new Promise((res) => v.addEventListener('ended', res, { once: true }));
    const from = performance.now();
    await new Promise((res) => v.addEventListener('play', res, { once: true }));
    return performance.now() - from;
  });
  expect(ms).toBeGreaterThanOrEqual(990);
  expect(ms).toBeLessThan(2500);
  // Leave mid-play: the clip goes with the page and its old hold timer starts nothing.
  await page.click('#sidebar [data-page="settings"]');
  await expect(video).toHaveCount(0);
  await page.waitForTimeout(1500);
  // Coming back after the first visit: frame 0 for one full hold, then it plays (motion.md).
  // Catch the new clip's first play from the moment it is added.
  const back = await page.evaluate(() => {
    window.__cheerPlay = null;
    new MutationObserver((_, mo) => {
      const v = document.querySelector('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
      if (!v) return;
      mo.disconnect();
      v.addEventListener('play', () => { window.__cheerPlay = [performance.now(), v.currentTime]; }, { once: true });
    }).observe(document.body, { subtree: true, childList: true });
    return performance.now();
  });
  await page.click('#sidebar [data-page="publish"]');
  await expect(video).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__cheerPlay), { timeout: 5000 }).not.toBeNull();
  const [at, t] = await page.evaluate(() => window.__cheerPlay);
  expect(at - back).toBeGreaterThanOrEqual(990);
  expect(at - back).toBeLessThan(2500);
  // 'play' is dispatched after playback starts, so allow a few frames past 0.
  expect(t).toBeLessThan(0.05);
  await expect(video).toHaveCount(1);
});

test('the cheer clip pauses on frame 0 out of view and waits a full hold when it scrolls back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.evaluate(() => document.documentElement.style.setProperty('--motion-delay-cheer-replay', '1000ms'));
  await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
  const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((v) => !v.paused && v.currentTime > 0)).toBe(true);
  // Move the clip out of view (a transform, so the test does not depend on how long the page is).
  await video.evaluate((v) => { v.style.transform = 'translateY(-200vh)'; });
  await expect.poll(() => video.evaluate((v) => [v.paused, v.currentTime])).toEqual([true, 0]);
  await page.waitForTimeout(1500);
  expect(await video.evaluate((v) => v.paused)).toBe(true);
  const back = await page.evaluate(() => performance.now());
  await video.evaluate((v) => { v.style.transform = ''; });
  const played = await video.evaluate((v) => new Promise((res) => v.addEventListener('play', () => res(performance.now()), { once: true })));
  expect(played - back).toBeGreaterThanOrEqual(990);
});

test('reduced motion switched on during the cheer hold shows the still and never replays', async ({ page }) => {
  // motion.md, cheer-reduced: no timer or replay, and react live when the media query changes.
  test.setTimeout(60_000);
  await openApp(page);
  await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
  const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
  const still = page.locator('img[data-lumi="clip"]').first();
  await expect(video).toBeVisible();
  // Wait for the first play to end and the hold on frame 0 to begin.
  await video.evaluate(async (v) => {
    if (v.readyState < 1) await new Promise((res) => v.addEventListener('loadedmetadata', res, { once: true }));
    v.playbackRate = 4;
    await new Promise((res) => v.addEventListener('ended', res, { once: true }));
    await new Promise((res) => v.addEventListener('seeked', res, { once: true }));
  });
  await video.evaluate((v) => { window.__cheerPlays = 0; v.addEventListener('play', () => window.__cheerPlays++); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(video).toBeHidden();
  await expect(still).toBeVisible();
  await expect(still).not.toHaveAttribute('src', /assets\/lumi\/cheer\./);
  // Longer than the 4 s hold: the timer that was running when reduce came on starts nothing.
  await page.waitForTimeout(4500);
  expect(await video.evaluate((v) => v.paused)).toBe(true);
  expect(await page.evaluate(() => window.__cheerPlays)).toBe(0);
  await expect(video).toBeHidden();
  await expect(still).toBeVisible();
  // Reduce off again: the clip comes back on frame 0 and waits one full hold before it plays.
  await page.evaluate(() => document.documentElement.style.setProperty('--motion-delay-cheer-replay', '1000ms'));
  const back = await page.evaluate(() => performance.now());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(video).toBeVisible();
  const played = await video.evaluate((v) => new Promise((res) => v.addEventListener('play', () => res(performance.now()), { once: true })));
  expect(played - back).toBeGreaterThanOrEqual(990);
  expect(await page.evaluate(() => window.__cheerPlays)).toBe(1);
});

test('reduced motion switched on while the cheer plays stops it at once', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
  const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
  await expect.poll(() => video.evaluate((v) => !v.paused && v.currentTime > 0)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(video).toBeHidden();
  expect(await video.evaluate((v) => v.paused)).toBe(true);
  await expect(page.locator('img[data-lumi="clip"]').first()).toBeVisible();
});

for (const when of ['hold', 'play']) {
  test(`reduced motion switched off (on during the ${when}) shows the clip's frame 0 before the hold starts`, async ({ page }) => {
    // The still must not stand in for the hold: frame 0 is on screen first, then one full hold.
    test.setTimeout(60_000);
    await openApp(page);
    await page.evaluate(() => document.documentElement.style.setProperty('--motion-delay-cheer-replay', '2000ms'));
    await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
    const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
    const still = page.locator('img[data-lumi="clip"]').first();
    await expect.poll(() => video.evaluate((v) => !v.paused && v.currentTime > 0)).toBe(true);
    if (when === 'hold') {
      await video.evaluate(async (v) => {
        v.playbackRate = 4;
        await new Promise((res) => v.addEventListener('ended', res, { once: true }));
        await new Promise((res) => v.addEventListener('seeked', res, { once: true }));
      });
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(video).toBeHidden();
    await expect(still).toBeVisible();
    await video.evaluate((v) => {
      window.__cheerPlay = null;
      window.__handed = null;
      v.addEventListener('play', () => { window.__cheerPlay = performance.now(); }, { once: true });
      const el = document.querySelector('img[data-lumi="clip"]');
      new MutationObserver((_, mo) => {
        if (el.style.display !== 'none') return;
        window.__handed = performance.now();
        mo.disconnect();
      }).observe(el, { attributes: true, attributeFilter: ['style'] });
    });
    const off = await page.evaluate(() => performance.now());
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Well inside the 2 s hold: the handover is done and nothing has played yet.
    await expect.poll(() => page.evaluate(() => window.__handed), { timeout: 1000 }).not.toBeNull();
    await expect(still).toBeHidden();
    const handed = await page.evaluate(() => window.__handed);
    const shown = await video.evaluate((v) => ({
      opacity: getComputedStyle(v).opacity,
      paused: v.paused,
      t: v.currentTime,
      pending: lumiAnim.pending.has(document.querySelector('img[data-lumi="clip"]')),
    }));
    expect(shown).toEqual({ opacity: '1', paused: true, t: 0, pending: false });
    expect(handed - off).toBeLessThan(1500);
    expect(await page.evaluate(() => window.__cheerPlay)).toBeNull();
    // The hold is counted from the handover, not from the switch.
    await expect.poll(() => page.evaluate(() => window.__cheerPlay), { timeout: 5000 }).not.toBeNull();
    expect(await page.evaluate(() => window.__cheerPlay) - handed).toBeGreaterThanOrEqual(1990);
  });
}

test('the cheer hold token is read in ms or s', async ({ page }) => {
  await openApp(page);
  const ms = (value) => page.evaluate((v) => {
    document.documentElement.style.setProperty('--motion-delay-cheer-replay', v);
    return lumiAnim.holdMs('assets/lumi/cheer.webm');
  }, value);
  expect(await ms('4000ms')).toBe(4000);
  expect(await ms('4s')).toBe(4000);
  expect(await ms('1.5s')).toBe(1500);
  expect(await page.evaluate(() => lumiAnim.holdMs('assets/lumi/wave.webm'))).toBe(0);
});

test('leaving the download page clears the cheer hold timer', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
  const video = page.locator('video[data-lumi-video][src="assets/lumi/cheer.webm"]');
  await expect(video).toBeVisible();
  await video.evaluate(async (v) => {
    if (v.readyState < 1) await new Promise((res) => v.addEventListener('loadedmetadata', res, { once: true }));
    v.playbackRate = 4;
    await new Promise((res) => v.addEventListener('ended', res, { once: true }));
    await new Promise((res) => v.addEventListener('seeked', res, { once: true }));
  });
  // In the hold: a timer is pending. Record which timers get cleared while leaving.
  const timer = await page.evaluate(() => {
    window.__cleared = [];
    const clear = window.clearTimeout;
    window.clearTimeout = (id) => { window.__cleared.push(id); return clear(id); };
    return lumiAnim.holdTimer;
  });
  expect(timer).toBeTruthy();
  await page.click('#sidebar [data-page="settings"]');
  await expect(video).toHaveCount(0);
  expect(await page.evaluate(() => window.__cleared)).toContain(timer);
});

test('Lumi thinks while the user types, then goes back to waving on step 1', async ({ page }) => {
  await openApp(page);
  expect(await lumiState(page)).toBe('wave');
  await reachNotes(page);
  await page.locator('#guideText').pressSequentially('我重新设计了');
  expect(await lumiState(page)).toBe('think');
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
});

/** Reads a <video> handle: still in the page, shown, and where it is in the clip. */
const videoInfo = (handle) => handle.evaluate((v) => ({
  connected: v.isConnected, shown: v.getClientRects().length > 0, paused: v.paused, t: v.currentTime, src: v.getAttribute('src'),
}));

/** Where a clip is and what the page clock says, read in the same moment. */
const clock = (handle) => handle.evaluate((v) => ({ t: v.currentTime, now: performance.now() / 1000, d: v.duration }));

/** How far the clip got between two clock readings, counting a pass through the loop's end. */
const played = (a, b) => (b.t - a.t + a.d) % a.d;

test('without a think clip, typing keeps the same wave playing', async ({ page }) => {
  await openApp(page);
  await reachNotes(page);
  await page.evaluate(() => { LUMI_CLIPS.think = null; });
  const video = page.locator(WAVE);
  await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(1);
  const wave = await video.elementHandle();
  const before = await clock(wave);
  await page.locator('#guideText').pressSequentially('我重新设计了');
  expect(await lumiState(page)).toBe('think');
  // While typing: the wave is the only Lumi on screen, still playing, the still stays hidden.
  expect(await videoInfo(wave)).toMatchObject({ connected: true, shown: true, paused: false, src: 'assets/lumi/wave.webm' });
  await expect(page.locator('img.intro-lumi[data-lumi]')).toBeHidden();
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
  // After typing: the same element, and it played on with the clock the whole time.
  const after = await clock(wave);
  expect(await videoInfo(wave)).toMatchObject({ connected: true, shown: true, paused: false });
  await expect(page.locator('video[data-lumi-video]')).toHaveCount(1);
  expect(after.now - before.now).toBeLessThan(before.d - 0.5);
  expect(Math.abs(played(before, after) - (after.now - before.now))).toBeLessThan(0.3);
});

test('typing shows the think clip; the wave comes back where it stopped', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible({timeout:8000});
  await reachNotes(page);
  const videos = page.locator('video[data-lumi-video]');
  const wave = await page.locator(WAVE).elementHandle();
  await expect.poll(() => wave.evaluate((v) => v.currentTime)).toBeGreaterThan(1);
  const before = await clock(wave);
  await page.locator('#guideText').pressSequentially('我重新设计了');
  const think = page.locator('video[data-lumi-video][src="assets/lumi/think.webm"]');
  await expect(think).toBeVisible();
  // The wave is hidden (once the think clip has a frame on screen), not removed; the think clip plays from its start.
  await expect.poll(() => videoInfo(wave)).toMatchObject({ connected: true, shown: false });
  await expect.poll(() => think.evaluate((v) => v.currentTime)).toBeGreaterThan(0.2);
  expect(await think.evaluate((v) => v.loop)).toBe(true);
  const thinkEl = await think.elementHandle();
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
  const after = await clock(wave);
  expect(await videoInfo(wave)).toMatchObject({ connected: true, shown: true, paused: false });
  await expect(think).toBeHidden();
  await expect(videos).toHaveCount(2);
  // The wave went on from where it was: it moved forward, by no more than the time that
  // passed. Restarting from frame 0 would read as nearly a whole loop ahead.
  const wall = after.now - before.now;
  expect(wall).toBeLessThan(before.d - 1);
  expect(played(before, after)).toBeLessThan(wall + 0.25);
  // Typing again reuses the same think clip and starts it over from its first frame.
  await page.locator('#guideText').pressSequentially('团队');
  await expect(think).toBeVisible();
  expect(await thinkEl.evaluate((v) => v.isConnected)).toBe(true);
  expect(await thinkEl.evaluate((v) => v.currentTime)).toBeLessThan(0.5);
  await expect(videos).toHaveCount(2);
});

test('after a few rounds of typing, a re-render keeps the wave on the same frame', async ({ page }) => {
  await openApp(page);
  await reachNotes(page);
  const videos = page.locator('video[data-lumi-video]');
  await expect.poll(() => videos.first().evaluate((v) => v.currentTime)).toBeGreaterThan(0.5);
  // Each round hides the wave behind the think clip; Chrome pauses it while it is hidden,
  // so the wall-clock start time would drift by the length of every round.
  for (const word of ['我重新', '设计了', '团队的']) {
    await page.locator('#guideText').pressSequentially(word);
    await expect.poll(() => lumiState(page)).toBe('think');
    await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
    await page.waitForTimeout(300);
  }
  // Rebuild the page as render() does after any edit (e.g. sending the brief). The same
  // <video> goes back into the new page, still playing: a new one would show nothing until
  // its first frame loads, which is the flash Lu saw.
  const result = await page.evaluate(async () => {
    const shown = () => [...document.querySelectorAll('video[data-lumi-video]')].find((v) => v.getClientRects().length && v.getAttribute('src') === 'assets/lumi/wave.webm');
    const old = shown(), t0 = old.currentTime, d = old.duration, n0 = performance.now();
    render();
    const v = shown();
    await new Promise((ok) => setTimeout(ok, 300));
    const want = (t0 + (performance.now() - n0) / 1000) % d, diff = Math.abs(v.currentTime - want);
    return { same: v === old, paused: v.paused, inPage: !!v.closest('#content .page'), gap: Math.min(diff, d - diff) };
  });
  expect(result).toMatchObject({ same: true, paused: false, inPage: true });
  expect(result.gap).toBeLessThan(0.3);
});

test('a re-render on the same page keeps Lumi and does not fade the page in again', async ({ page }) => {
  await openApp(page);
  await reachNotes(page);
  await expect(page.locator(WAVE)).toBeVisible();
  const before = await page.evaluate(() => {
    const img = document.querySelector('img.intro-lumi'), vs = [...document.querySelectorAll('video[data-lumi-video]')];
    window.__lumiNodes = [img, ...vs];
    return vs.length;
  });
  // Sending the brief rebuilds the page with render().
  await page.fill('#guideText', '我重新设计了团队的研究流程。');
  await page.press('#guideText', 'Enter');
  const after = await page.evaluate(() => ({
    same: window.__lumiNodes.every((n) => n.isConnected && n.closest('#content .page')),
    img: document.querySelector('img.intro-lumi') === window.__lumiNodes[0],
    count: document.querySelectorAll('video[data-lumi-video]').length,
    pageAnimation: getComputedStyle(document.querySelector('#content .page')).animationName,
  }));
  expect(after).toEqual({ same: true, img: true, count: before, pageAnimation: 'none' });
  // Changing page still fades the new page in.
  await page.click('#sidebar [data-page="settings"]');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#content .page')).animationName)).toBe('arrive');
  await page.click('#sidebar [data-page="dump"]');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#content .page')).animationName)).toBe('arrive');
});

test('step 1 loads the think clip before the first keystroke', async ({ page }) => {
  await openApp(page);
  const think = page.locator('video[data-lumi-video][src="assets/lumi/think.webm"]');
  await expect(think).toHaveCount(1);
  await expect(think).toBeHidden();
  await expect.poll(() => think.evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(2);
  expect(await think.evaluate((v) => v.paused)).toBe(true);
});

test('a clip switch keeps the old clip in place until the new one has a frame', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible();
  await handedOver(page);
  // Hold back the "frame drawn" callbacks so the switch stays half-way until we release it.
  const r = await page.evaluate(async () => {
    const held = [];
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (cb) { held.push(cb); return held.length; };
    const box = (v) => { const b = v.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(','); };
    const wave = document.querySelector('video[src="assets/lumi/wave.webm"]'), think = document.querySelector('video[src="assets/lumi/think.webm"]');
    const before = box(wave), css = wave.style.cssText;
    lumiAnim.think();
    lumiAnim.think(); // the next keystroke must not force the switch through
    const during = { wave: wave.getClientRects().length > 0, waveBox: box(wave), thinkBox: box(think), thinkOpacity: think.style.opacity };
    // Release the held callbacks once the think clip has finished seeking to its first frame.
    await new Promise((ok) => (think.seeking ? think.addEventListener('seeked', ok, { once: true }) : ok()));
    held.splice(0).forEach((cb) => cb(performance.now(), {}));
    const after = { wave: wave.getClientRects().length > 0, think: think.getClientRects().length > 0, thinkOpacity: think.style.opacity, css: wave.style.cssText.replace(/display: none;?\s*/, '') };
    return { before, css: css.replace(/display: block;?\s*/, ''), during, after };
  });
  expect(r.during).toEqual({ wave: true, waveBox: r.before, thinkBox: r.before, thinkOpacity: '0.01' });
  expect(r.after).toMatchObject({ wave: false, think: true, thinkOpacity: '' });
  // The pin (position, size, offsets) is gone again once the wave is hidden.
  expect(r.after.css).toBe(r.css);
});

/** The first still-to-clip handover is done (the still is hidden, nothing pending). The tests below stub the frame callbacks, so they start from here. */
const handedOver = (page) => expect.poll(() => page.evaluate(() => {
  const img = document.querySelector('img.intro-lumi');
  return !!img && img.style.display === 'none' && !lumiAnim.pending.has(img);
})).toBe(true);

/**
 * Hold back every "frame drawn" callback, as on a slow network where the new clip has no frame yet.
 * `window.__held.splice(0).forEach(...)` releases them; `window.__rvfc` is the browser's own method.
 */
const holdFrames = (page) => page.evaluate(() => {
  window.__held = [];
  window.__rvfc = HTMLVideoElement.prototype.requestVideoFrameCallback;
  HTMLVideoElement.prototype.requestVideoFrameCallback = function (cb) { window.__held.push(cb); return window.__held.length; };
});
/** Visibility, pin and size of the step 1 wave and think clips. */
const clipInfo = (page) => page.evaluate(() => {
  const one = (src) => {
    const v = document.querySelector(`video[data-lumi-video][src="assets/lumi/${src}.webm"]`), b = v.getBoundingClientRect();
    return { shown: v.getClientRects().length > 0, opacity: v.style.opacity, paused: v.paused, pinned: v.style.position === 'absolute', w: Math.round(b.width), h: Math.round(b.height), sw: v.style.width, sh: v.style.height };
  };
  return { wave: one('wave'), think: one('think'), art: Math.round(document.querySelector('.lumi-guide, .voice-hero').getBoundingClientRect().height) };
});

test('a new clip with no frame after 1.5 s leaves the old clip on screen; it switches once the frame comes', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible();
  await handedOver(page);
  const before = await clipInfo(page);
  await holdFrames(page);
  // Typing for 1.5 s: each keystroke asks for the think clip again, which must not force the switch through.
  await page.evaluate(() => { lumiAnim.think(); });
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(300); await page.evaluate(() => lumiAnim.think()); }
  const during = await clipInfo(page);
  expect(during.wave).toMatchObject({ shown: true, paused: false, pinned: true });
  expect(during.think).toMatchObject({ shown: true, opacity: '0.01' });
  // The frame arrives: the think clip shows and takes back its own size; the wave is hidden and unpinned.
  await page.evaluate(() => window.__held.splice(0).forEach((cb) => cb(performance.now(), {})));
  const after = await clipInfo(page);
  expect(after.wave).toMatchObject({ shown: false, pinned: false });
  expect(after.think).toMatchObject({ shown: true, opacity: '', sw: before.think.sw, sh: before.think.sh });
});

test('going back to the old clip while the new one has no frame cancels the switch', async ({ page }) => {
  await openApp(page);
  const wave = page.locator(WAVE);
  await expect(wave).toBeVisible();
  await handedOver(page);
  const before = await page.evaluate(() => {
    const v = document.querySelector('video[src="assets/lumi/wave.webm"]');
    window.__wave = v;
    return { css: v.style.cssText, think: document.querySelector('video[src="assets/lumi/think.webm"]').style.cssText };
  });
  await holdFrames(page);
  await page.evaluate(() => lumiAnim.think());
  // The think time runs out (1.2 s) before the think clip has a frame: Lumi goes back to waving.
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
  const r = await clipInfo(page);
  expect(r.wave).toMatchObject({ shown: true, paused: false, pinned: false });
  expect(r.think).toMatchObject({ shown: false, opacity: '', paused: true });
  // The same wave element, back to its own styles; the think clip has its size back too.
  expect(await page.evaluate(() => document.querySelector('video[src="assets/lumi/wave.webm"]') === window.__wave)).toBe(true);
  expect(await wave.evaluate((v) => v.style.cssText)).toBe(before.css);
  expect(await page.evaluate(() => document.querySelector('video[src="assets/lumi/think.webm"]').style.cssText)).toBe(before.think);
  // A frame that arrives late for the cancelled switch changes nothing.
  await page.evaluate(() => window.__held.splice(0).forEach((cb) => cb(performance.now(), {})));
  expect(await clipInfo(page)).toMatchObject({ wave: { shown: true }, think: { shown: false } });
});

test('after a cancelled switch, typing again shows the think clip once it has a frame', async ({ page }) => {
  await openApp(page);
  await reachNotes(page);
  await expect(page.locator(WAVE)).toBeVisible();
  await handedOver(page);
  await holdFrames(page);
  await page.evaluate(() => lumiAnim.think());
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
  expect(await clipInfo(page)).toMatchObject({ wave: { shown: true }, think: { shown: false } });
  // The think clip has loaded by now; the next keystroke switches as usual.
  await page.evaluate(() => { HTMLVideoElement.prototype.requestVideoFrameCallback = window.__rvfc; });
  await page.locator('#guideText').pressSequentially('我');
  await expect.poll(async () => (await clipInfo(page)).think).toMatchObject({ shown: true, opacity: '' });
  expect((await clipInfo(page)).wave.shown).toBe(false);
});

test('while the preloaded think clip has no metadata yet, Lumi keeps her box size', async ({ page }) => {
  // The think file never arrives, so the clip step 1 preloads stays at readyState 0, with no size of its own.
  await page.route(/assets\/lumi\/think\.webm/, () => {});
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible();
  await expect.poll(() => page.locator(WAVE).evaluate((v) => v.readyState)).toBeGreaterThanOrEqual(1);
  const box = () => page.evaluate(() => {
    const w = document.querySelector('video[src="assets/lumi/wave.webm"]'), t = document.querySelector('video[src="assets/lumi/think.webm"]'), h = (x) => Math.round(x.getBoundingClientRect().height);
    return { wave: h(w), think: t.getClientRects().length ? h(t) : null, thinkState: t.readyState, thinkCss: t.style.cssText, art: h(document.querySelector('.lumi-guide, .voice-hero')) };
  });
  const before = await box();
  expect(before).toMatchObject({ think: null, thinkState: 0 });
  await page.evaluate(() => lumiAnim.think());
  const during = await box();
  expect(during).toMatchObject({ wave: before.wave, think: before.wave, thinkState: 0, art: before.art });
  // The think time runs out with still no frame: the switch is cancelled and the think clip loses the borrowed size.
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('wave');
  expect(await box()).toEqual(before);
});

test('a think clip that fails to preload leaves the wave WebM alone', async ({ page }) => {
  await openApp(page);
  await expect(page.locator(WAVE)).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('video[src="assets/lumi/think.webm"]').remove();
    LUMI_CLIPS.think = { webm: 'assets/lumi/missing.webm', webp: 'assets/lumi/think.webp' };
    lumiAnim.apply();
  });
  await expect(page.locator('video[src="assets/lumi/missing.webm"]')).toHaveCount(0);
  await expect(page.locator(WAVE)).toBeVisible();
  expect(await page.locator('img.intro-lumi').getAttribute('data-lumi-webm')).toBeNull();
});

test('typing an API key does not trigger thinking', async ({ page }) => {
  await openApp(page);
  await page.click('#sidebar [data-page="settings"]');
  // Settings shows no Lumi image, so read the controller state directly.
  await expect.poll(() => page.evaluate(() => lumiAnim.state), { timeout: 5000 }).toBe('idle');
  await page.locator('#key-claude').pressSequentially('abc');
  expect(await page.evaluate(() => lumiAnim.state)).toBe('idle');
});

test('Lumi jumps when the story score rises', async ({ page }) => {
  await openApp(page);
  await fillStepOne(page, NOTES);
  await page.click('#footer [data-action="next"]');
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('idle');
  await page.click('[data-action="lessonAll"]');
  await page.click('[data-action="focus:reframe"]');
  await page.fill('#guideText', '大家以为是效率问题，其实是团队不信任自动生成的结论。');
  await page.press('#guideText', 'Enter');
  await expect.poll(() => lumiState(page)).toBe('jump');
  await expect.poll(() => lumiState(page), { timeout: 5000 }).toBe('idle');
});

test('Lumi cheers on the download page', async ({ page }) => {
  await openApp(page);
  await clickSample(page);
  await page.click('#sidebar [data-page="publish"]');
  await expect.poll(() => page.evaluate(() => lumiAnim.state)).toBe('cheer');
  // It stays until the user leaves the page.
  await page.click('#sidebar [data-page="settings"]');
  expect(await page.evaluate(() => lumiAnim.state)).toBe('idle');
});

test('an approved clip replaces only the full-body renders', async ({ page }) => {
  await openApp(page);
  const clipSrc = 'assets/lumi/wave.webp';
  await page.evaluate((src) => {
    LUMI_CLIPS.wave = { webp: src };
    lumiAnim.set('wave');
  }, clipSrc);
  const clipImgs = page.locator('img[data-lumi="clip"]');
  await expect(clipImgs.first()).toHaveAttribute('src', clipSrc);
  await expect(clipImgs.first()).toHaveAttribute('data-lumi-clip', 'wave');
  for (const src of await page.locator('img[data-lumi]:not([data-lumi="clip"])').evaluateAll((els) => els.map((e) => e.getAttribute('src')))) {
    expect(src).not.toBe(clipSrc);
  }
  // Back to idle (no clip), the original still comes back.
  await page.evaluate(() => lumiAnim.set('idle'));
  await expect(clipImgs.first()).not.toHaveAttribute('src', clipSrc);
  await expect(clipImgs.first()).not.toHaveAttribute('data-lumi-clip', /./);
});

test('reduced motion turns the placeholder animations off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);
  const name = await page.locator('img[data-lumi]').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe('none');
});

test('reduced motion keeps the still even when a clip is approved', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);
  const clipSrc = 'assets/lumi/wave.webp';
  await page.evaluate((src) => {
    LUMI_CLIPS.wave = { webp: src };
    lumiAnim.set('wave');
  }, clipSrc);
  await expect(page.locator('img[data-lumi="clip"]').first()).not.toHaveAttribute('src', clipSrc);
});

test('reduced motion keeps the still on the download page and loads no cheer clip', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const clipRequests = [];
  page.on('request', (r) => { if (/assets\/lumi\/cheer\.(webm|webp)/.test(r.url())) clipRequests.push(r.url()); });
  await openApp(page);
  await clickSample(page);
  await page.click('#sidebar [data-page="publish"]');
  expect(await page.evaluate(() => lumiAnim.state)).toBe('cheer');
  await page.waitForTimeout(500);
  await expect(page.locator('video[data-lumi-video]')).toHaveCount(0);
  expect(clipRequests).toEqual([]);
});

test('reduced motion keeps the still with the shipped clips', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const clipRequests = [];
  page.on('request', (r) => { if (/assets\/lumi\/wave\.(webm|webp)/.test(r.url())) clipRequests.push(r.url()); });
  await openApp(page);
  expect(await lumiState(page)).toBe('wave');
  await page.waitForTimeout(500);
  await expect(page.locator('video[data-lumi-video]')).toHaveCount(0);
  const still = page.locator('img.intro-lumi[data-lumi]');
  await expect(still).toBeVisible();
  expect(await still.getAttribute('src')).not.toMatch(/assets\/lumi\/wave\./);
  expect(clipRequests).toEqual([]);
});

/** Every Lumi <img> the user can see has loaded pixels (no alt text in its place). */
const visibleLumiWidths = (page) => page.$$eval('img[data-lumi]', (els) =>
  els.filter((el) => el.getClientRects().length).map((el) => el.naturalWidth));

test('every step shows a loaded Lumi image, not its alt text', async ({ page }) => {
  await openApp(page);
  await clickSample(page);
  for (const step of ['dump', 'story', 'build', 'defend', 'publish']) {
    await page.click(`#sidebar [data-page="${step}"]`);
    await expect.poll(() => visibleLumiWidths(page), { message: step }).not.toContainEqual(0);
  }
});

test('a clip whose files do not load falls back to the still, on step 1 and the download page', async ({ page }) => {
  // Same as opening index.html without assets/lumi/ next to it.
  await page.context().route(/assets\/lumi\//, (route) => route.abort());
  const webpFailed = (name) => page.waitForEvent('requestfailed', (r) => r.url().endsWith(`assets/lumi/${name}.webp`));
  const greetingFailed = page.waitForEvent('requestfailed', r => r.url().endsWith('assets/lumi/lumi-speak.webm'));
  await openApp(page);
  await greetingFailed;
  await expect(page.locator('img.voice-lumi')).toBeVisible();
  await expect(page.locator('.voice-hero video')).toHaveCount(0);
  let failed = webpFailed('wave');
  await clickSample(page);
  for (const [step, clip] of [['dump', 'wave'], ['publish', 'cheer']]) {
    if (step === 'publish') failed = webpFailed(clip);
    await page.click(`#sidebar [data-page="${step}"]`);
    await failed;
    const lumi = page.locator('#content img[data-lumi="clip"]');
    await expect(lumi, step).toBeVisible();
    await expect.poll(() => lumi.evaluate((el) => el.naturalWidth), { message: step }).toBeGreaterThan(0);
    await expect(page.locator('video[data-lumi-video]')).toHaveCount(0);
  }
});

test('the download page shows the preview card and Lumi in the guide row, same box for the still and the clip', async ({ page }) => {
  let clipBox;
  for (const [w, h, stage] of [[1900, 1000, [128, 128]], [1280, 900, [128, 128]], [390, 844, [96, 96]]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const reduce of [false, true]) {
      await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
      await openApp(page);
      // The sample stays loaded after a reload, so only load it once.
      await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
      if (!reduce) {
        await expect(page.locator('.guide-lumi video[data-lumi-video]')).toBeVisible();
        await expect(page.locator('.guide-lumi img[data-lumi]')).toBeHidden();
      }
      const title = await page.evaluate(() => getScenes()[0][state.lang]);
      await expect(page.locator('.dl-preview .dl-slide .slide.cover h2')).toHaveText(title);
      await expect(page.locator('.dl-preview .dl-score strong')).toContainText('/6');
      // Measure after the page's arrive slide-in (translateY 5px to 0) has ended. Mid-slide both rects carry a
      // fractional translate, and the media top is a fraction of a px from the stage, so the float noise left
      // after subtracting them rounded to -13 one run and -14 the next. Settled values are exact, so no rounding.
      // Waits for children too, so an entrance added later inside the page is covered; looping animations never finish.
      await page.evaluate(() => Promise.all(document.querySelector('#content .page').getAnimations({ subtree: true })
        .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))));
      const [st, media] = await page.evaluate(() => {
        const st = document.querySelector('.guide-lumi').getBoundingClientRect();
        const m = [...document.querySelectorAll('.guide-lumi > *')].find((el) => getComputedStyle(el).display !== 'none').getBoundingClientRect();
        return [[st.width, st.height], [m.x - st.x, m.y - st.y, m.width, m.height]];
      });
      expect(st, `${w} stage`).toEqual(stage);
      if (reduce) expect(media, `${w} still vs clip`).toEqual(clipBox);
      else clipBox = media;
    }
  }
});

/** Sideways overflow of the whole page, in px. */
const sidewaysScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('without assets/lumi/ the download page still bounces in place and never scrolls sideways', async ({ page }) => {
  // Same as opening index.html without assets/lumi/ next to it; motion is on, so the CSS placeholder runs.
  await page.context().route(/assets\/lumi\//, (route) => route.abort());
  for (const w of [1900, 1512, 1280]) {
    await page.setViewportSize({ width: w, height: 1000 });
    await openApp(page);
    const failed = page.waitForEvent('requestfailed', (r) => r.url().endsWith('assets/lumi/cheer.webp'));
    await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
    await failed;
    const still = page.locator('.guide-lumi img[data-lumi]');
    await expect(still).toBeVisible();
    await expect.poll(() => animationName(still), { message: `${w}` }).toBe('lumiCheer');
    // lumiCheer lifts by 10px and scales from the bottom centre: while it runs (4 x 0.6 s) the centre stays put
    // and the bottom moves at most 10px up. Centring with transform let the animation throw Lumi off the stage.
    const anchor = () => still.evaluate((el) => {
      const st = el.parentElement.getBoundingClientRect(), b = el.getBoundingClientRect();
      return [b.x + b.width / 2 - st.x, b.bottom - st.y];
    });
    const samples = [];
    for (let i = 0; i < 8; i++) {
      samples.push({ at: await anchor(), overflow: await sidewaysScroll(page) });
      await page.waitForTimeout(170);
    }
    await expect.poll(() => animationName(still), { timeout: 4000 }).toBe('lumiCheer');
    await page.waitForTimeout(2600);
    const rest = await anchor();
    for (const { at, overflow } of samples) {
      expect(at[0], `${w} centre`).toBeCloseTo(rest[0], 0);
      expect(at[1], `${w} bottom`).toBeGreaterThanOrEqual(rest[1] - 10.5);
      expect(at[1], `${w} bottom`).toBeLessThanOrEqual(rest[1] + 0.5);
      expect(overflow, `${w} sideways scroll`).toBe(0);
    }
  }
});

test('the cheer clip on the download page stays inside the viewport and the page does not scroll sideways', async ({ page }) => {
  // Five widths, stepping through every 24 fps frame from frame 0 to the end.
  test.setTimeout(120_000);
  // Served over http (with byte-range support) so the clip can be seeked and read back from a canvas.
  // 1500-1599 has the big stage with a 40px gutter, 1600 and up a 64px one.
  for (const w of [1500, 1512, 1599, 1600, 1900]) {
    await page.setViewportSize({ width: w, height: 1000 });
    await openApp(page, { http: true });
    await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
    const video = page.locator('.guide-lumi video[data-lumi-video]');
    await expect(video).toBeVisible();
    expect(await sidewaysScroll(page), `${w} sideways scroll`).toBe(0);
    // Rightmost opaque pixel over one whole play, stepped frame by frame while paused.
    // The star is raised furthest in a single frame (frame 71 of 90, 2.958 s of 3.75 s), so
    // sampling on a timer misses it, and real-time playback drops frames under headless Chromium's
    // throttled compositor cadence. Seeking each 24 fps slot and confirming meta.mediaTime via
    // requestVideoFrameCallback reads every decoded frame deterministically.
    const { right, frames } = await video.evaluate(async (v) => {
      if (v.readyState < 2) await new Promise((res) => v.addEventListener('loadeddata', res, { once: true }));
      const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
      c.width = v.videoWidth; c.height = v.videoHeight;
      v.pause();
      const fps = 24;
      const total = Math.round(v.duration * fps);
      const seen = new Set();
      let max = -1;
      for (let f = 0; f < total; f++) {
        // +0.25 frame avoids landing right before WebM's 1 ms-rounded frame PTS (e.g. 0.042 s).
        const target = Math.min((f + 0.25) / fps, v.duration - 0.001);
        let mt = v.currentTime;
        if (Math.abs(v.currentTime - target) > 0.001) {
          const gotFrame = new Promise((res) => v.requestVideoFrameCallback((_, meta) => res(meta.mediaTime)));
          v.currentTime = target;
          await new Promise((res) => v.addEventListener('seeked', res, { once: true }));
          mt = await Promise.race([gotFrame, new Promise((res) => setTimeout(() => res(null), 500))]);
        }
        if (mt !== null) seen.add(Math.round(mt * fps));
        x.clearRect(0, 0, c.width, c.height); x.drawImage(v, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 128) max = Math.max(max, ((i - 3) / 4) % c.width);
      }
      // object-fit: contain, and the box has the clip's aspect ratio.
      const b = v.getBoundingClientRect();
      return { right: b.x + (max + 1) * (b.width / c.width), frames: seen.size };
    });
    // cheer.webm has 90 frames at 24 fps (trimmed source frames 3–92).
    expect(frames, `${w} frames read in one play`).toBeGreaterThanOrEqual(88);
    expect(right, `${w} Lumi's right edge`).toBeLessThanOrEqual(w - 4);
  }
});

// Visual review of de57eae (D1): the "first slide" preview is the step 3 first slide, not a separate mock-up.
test('the download preview shows the same first slide as step 3, scaled to fit at every width', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { if (!state.sample) loadSample(); state.lessonAll = true; go('build'); });
  const deckFirst = await page.locator('#content .deck-row[data-deck="0"] .deck-scale').innerHTML();
  await page.evaluate(() => go('publish'));
  expect(await page.locator('.dl-slide .deck-scale').innerHTML()).toBe(deckFirst);
  expect(await page.locator('.dl-slide').getAttribute('class')).toBe(await page.evaluate(() => `dl-slide tpl-${deckSrc()}`));
  for (const w of [390, 1000, 1280, 1499, 1512, 1700, 1900]) {
    await page.setViewportSize({ width: w, height: 900 });
    // The whole 960x540 slide is shown inside the 1px border: nothing cut, nothing left over.
    // The scale is set on resize, so wait for it to catch up with the new width.
    await expect.poll(() => page.evaluate(() => {
      const box = document.querySelector('.dl-slide'), slide = box.querySelector('.slide').getBoundingClientRect();
      return Math.round(Math.abs(slide.width - box.clientWidth)) <= 1 && slide.height <= box.clientHeight + 0.5;
    }), { message: `${w} slide fits the box` }).toBe(true);
  }
});

// Visual recheck of 1b8a7d8 (D1): same HTML is not the same slide if the step 3 text rules do not reach step 5.
// Visual recheck of d292c30: the sample cover has no body text or number, so a second case adds both; the step 3
// zoom modal has to match too.
test('the step 3 thumbnail, zoom modal and download preview show the first slide with the same text styles and line breaks', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { if (!state.sample) loadSample(); });
  // Computed styles and offset sizes are the unscaled 960x540 slide, before the scale transform.
  const read = (root) => page.evaluate((root) => {
    const slide = document.querySelector(root + ' .slide');
    return ['h2', 'p', '.stat'].map((sel) => {
      const el = slide.querySelector(sel);
      if (!el) return null;
      const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight);
      return { sel, fontSize: cs.fontSize, lineHeight: cs.lineHeight, marginTop: cs.marginTop, marginBottom: cs.marginBottom, width: el.offsetWidth, lines: Math.round(el.offsetHeight / lh) };
    });
  }, root);
  const cases = [
    ['sample cover', () => {}],
    // Same slideHTML path, with a number layout and body text long enough to wrap.
    ['cover with body text and a number', () => {
      const s = getScenes()[0];
      s.type = 'number';
      s.zhp = s.enp = '交付时间从两周降到三天，评审轮次从五轮减到两轮，产品经理和研究员第一次在同一份文档里对齐了优先级。';
    }],
  ];
  for (const [name, setup] of cases) {
    await page.evaluate(setup);
    for (const w of [390, 1000, 1512, 1905]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.evaluate(() => { state.lessonAll = true; go('build'); });
      const build = await read('#content .deck-row[data-deck="0"] .deck-scale');
      await page.click('[data-action="deckZoom:0"]');
      await expect(page.locator('#modal .deck-zoom-scale .slide')).toBeVisible();
      const zoom = await read('#modal .deck-zoom-scale');
      await page.evaluate(() => $('#modal').close());
      await page.evaluate(() => go('publish'));
      const publish = await read('.dl-slide .deck-scale');
      expect(build[0], `${name} ${w} step 3 first slide has a title`).not.toBeNull();
      if (name !== 'sample cover') {
        expect(build[1], `${name} ${w} body text`).not.toBeNull();
        expect(build[2], `${name} ${w} number`).not.toBeNull();
        expect(build[1].lines, `${name} ${w} body text wraps`).toBeGreaterThan(1);
      }
      expect(zoom, `${name} ${w} zoom modal`).toEqual(build);
      expect(publish, `${name} ${w} download preview`).toEqual(build);
    }
  }
});

// QA of 4b63fac: `.modal h2` / `.modal p` were scoped with :not(:where(.slide *)) so they stop reaching the zoomed
// slide. Dialog text outside the slide must keep exactly the dialog styles every other modal uses.
test('text outside the slide in the zoom modal keeps the dialog styles of other modals', async ({ page }) => {
  // Direct and nested h2, p and p.small, as dialogs use them.
  const probe = () => page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = '<h2 data-probe>Title</h2><p data-probe>Body</p><p class="small" data-probe>Note</p><div><h2 data-probe>Nested title</h2><p data-probe>Nested body</p></div>';
    const m = document.querySelector('#modal');
    m.append(...host.childNodes);
    const keys = ['fontSize', 'fontWeight', 'lineHeight', 'color', 'marginTop', 'marginBottom', 'paddingRight'];
    return [...m.querySelectorAll('[data-probe]')].map((el) => { const cs = getComputedStyle(el); return [el.textContent, ...keys.map((k) => cs[k])]; });
  });
  for (const w of [390, 1512]) {
    await page.setViewportSize({ width: w, height: 900 });
    // Fresh page, plain modal first, so this compares against a modal that has never been wide.
    await openApp(page);
    await page.evaluate(() => { if (!state.sample) loadSample(); state.lessonAll = true; go('build'); micGuide(); });
    await expect(page.locator('#modal h2')).toBeVisible();
    const plain = await probe();
    await page.evaluate(() => $('#modal').close());
    await page.click('[data-action="deckZoom:0"]');
    await expect(page.locator('#modal .deck-zoom-scale .slide')).toBeVisible();
    const zoom = await probe();
    await page.evaluate(() => $('#modal').close());
    expect(zoom.length, `${w} probes found`).toBe(5);
    // The dialog title rule really applies (semibold), so the comparison is not two unstyled copies.
    expect(plain[0][2], `${w} dialog h2 weight`).toBe('600');
    expect(zoom, `${w} zoom modal vs microphone guide modal`).toEqual(plain);
  }
});

// The zoom modal adds `wide` (960px). It used to stay on #modal, so every later dialog opened 960px wide.
test('a dialog opened after the zoom modal is back to its normal width', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 900 });
  await openApp(page);
  const width = () => page.evaluate(() => Math.round(document.querySelector('#modal').getBoundingClientRect().width));
  await page.evaluate(() => { if (!state.sample) loadSample(); state.lessonAll = true; go('build'); micGuide(); });
  await expect(page.locator('#modal h2')).toBeVisible();
  const normal = await width();
  expect(normal, 'microphone guide before any zoom').toBe(540);
  await page.evaluate(() => $('#modal').close());
  await page.click('[data-action="deckZoom:0"]');
  await expect(page.locator('#modal .deck-zoom-scale .slide')).toBeVisible();
  expect(await width(), 'zoom modal').toBe(960);
  // Paging inside the zoom modal re-renders it and must stay wide.
  await page.click('#modal [data-action="deckZoom:1"]');
  expect(await width(), 'zoom modal, slide 2').toBe(960);
  await page.evaluate(() => { $('#modal').close(); micGuide(); });
  await expect(page.locator('#modal h2')).toBeVisible();
  expect(await width(), 'microphone guide after zoom').toBe(normal);
  await expect(page.locator('#modal')).not.toHaveClass(/\bwide\b/);
});

test('the download page Lumi takes the same box whether the clip plays or the still falls back', async ({ browser }) => {
  const box = async (w, h, blocked) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    if (blocked) await page.context().route(/assets\/lumi\//, (route) => route.abort());
    await openApp(page);
    await page.evaluate(() => go('publish'));
    const media = page.locator(blocked ? '.guide-lumi img[data-lumi="clip"]' : '.guide-lumi video[data-lumi-video][src="assets/lumi/cheer.webm"]');
    await expect(media).toBeVisible();
    if (blocked) await expect.poll(() => media.evaluate((el) => el.getAttribute('src').startsWith('data:'))).toBe(true);
    // Layout box, not the bounding rect: the fallback still runs the lumiCheer transform.
    const size = await media.evaluate((el) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, el.parentElement.offsetWidth, el.parentElement.offsetHeight]);
    await page.close();
    return size;
  };
  for (const [w, h] of [[1900, 1000], [1280, 900], [390, 844]]) {
    expect(await box(w, h, true), `${w}`).toEqual(await box(w, h, false));
  }
});

// Lu #27100: on step 5, top-align the preview card with the file checklist and let the bottom copy span the full card width.
test('step 5 aligns the preview card to the top of the file list and spans bottom text across the full card width', async ({ page }) => {
  for (const w of [1905, 1512, 1280]) {
    await page.setViewportSize({ width: w, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
    const list = await page.locator('.dl-card .pkg-list').boundingBox();
    const body = await page.locator('.dl-card .pub-body').boundingBox();
    const preview = await page.locator('.dl-card .dl-preview').boundingBox();
    const gh = await page.locator('.dl-card .gh-link').boundingBox();
    const card = await page.locator('.dl-card').boundingBox();
    const stage = await page.locator('.guide-lumi').boundingBox();
    expect(Math.abs(preview.y - list.y), `${w}px preview top aligns with checklist top`).toBeLessThanOrEqual(1);
    expect(gh.width, `${w}px gh-link wider than left column`).toBeGreaterThan(body.width + 100);
    expect(Math.abs((gh.x + gh.width) - (preview.x + preview.width)), `${w}px gh-link right aligns with preview right`).toBeLessThanOrEqual(1);
    const inner = await page.locator('.dl-card').evaluate((el) => {
      const s = getComputedStyle(el);
      return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    });
    expect(Math.abs(gh.width - inner), `${w}px bottom copy spans the card`).toBeLessThanOrEqual(1);
    expect(stage.y + stage.height, `${w}px Lumi sits above the download card`).toBeLessThanOrEqual(card.y + 1);
    const sizes = await page.evaluate(() => [
      parseFloat(getComputedStyle(document.querySelector('.dl-card .gh-link')).fontSize),
      parseFloat(getComputedStyle(document.querySelector('.dl-card .pkg-note')).fontSize),
    ]);
    for (const s of sizes) expect(s % 2, `${w}px even font-size (${s}px)`).toBe(0);
    expect(await sidewaysScroll(page), `${w}px sideways scroll`).toBe(0);
  }
  for (const w of [1000, 900, 721, 390]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await page.evaluate(() => { if (!state.sample) loadSample(); go('publish'); });
    const gh = await page.locator('.dl-card .gh-link').boundingBox();
    const card = await page.locator('.dl-card').boundingBox();
    expect(gh.x, `${w}px gh-link inside card left`).toBeGreaterThanOrEqual(card.x);
    expect(gh.x + gh.width, `${w}px gh-link inside card right`).toBeLessThanOrEqual(card.x + card.width + 1);
    expect(await sidewaysScroll(page), `${w}px sideways scroll`).toBe(0);
  }
});

// Lumi guide (Lu 2026-12-26, option F): Lumi on the left, the progress label and bar in her speech bubble, replies in the same bubble.
const STEPS = ['dump', 'story', 'build', 'defend', 'publish'];
const VIEWS = [['one-question view', false], ['list view', true]];
const visibleLumis = (page) => page.locator('#content [data-lumi]:not(.sc-face):visible, #content video[data-lumi-video]:visible');
/** Open a step in the one-question view or in the list view. */
const openStep = (page, step, all) => page.evaluate(([p, a]) => { state.lessonAll = a; if (p === 'dump' && !a && !state.brief.trim()) state.dumpBeat = 'purpose'; go(p); }, [step, all]);
/** Every reply a step can show, at its longest. */
const REPLIES = {
  dump: [['purpose', 'interview'], ['purpose', 'report'], ['purpose', 'portfolio'], ['duration', '30'], ['saved']],
  story: [['story', 1, 6], ['story', 5, 6], ['story', 6, 6], ['three', 2, 3], ['three', 3, 3], ['fu', 1, 2], ['fu', 2, 2]],
  build: [['script', 'full'], ['script', 'outline'], ['template']],
  defend: [['defend', 1], ['defend', 10]],
  publish: [['packed', 1], ['packed', 99]],
};

for (const [view, all] of VIEWS) {
  test(`${view}: Lumi stands left of her bubble with the progress in it, same size and place on every step`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const w of [1905, 1512, 1280, 1001, 721, 720, 390, 320]) {
      await page.setViewportSize({ width: w, height: 900 });
      const errors = await openApp(page);
      await page.evaluate(() => { if (!state.sample) loadSample(); });
      const size = w > 720 ? 128 : 96;
      let ref = null;
      for (const step of (all ? STEPS : ['dump', 'story', 'defend', 'publish'])) {
        await openStep(page, step, all);
        const at = `${w}px ${step}`;
        await expect(page.locator('#content .lumi-guide'), at).toHaveCount(1);
        await expect(page.locator('#content h1'), `${at} one title`).toHaveCount(1);
        expect(await visibleLumis(page).count(), `${at} one Lumi`).toBe(1);
        await expect(page.locator('.guide-bubble .guide-label'), at).toHaveText(/\S/);
        await expect(page.locator('.guide-bubble .lesson-bar'), at).toBeVisible();
        const list = all && step !== 'publish';
        await expect(page.locator('.guide-bubble h1'), `${at} title in the bubble only in the list view`).toHaveCount(list ? 1 : 0);
        if (await page.locator('#content .lesson').count()) expect((await page.locator('#content .lesson').boundingBox()).width, `${at} column`).toBeLessThanOrEqual(720);
        const m = await page.evaluate(() => {
          const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, w: b.width, h: b.height, r: b.right, b: b.bottom + scrollY }; };
          // The drawn figure inside the still, from its own pixels.
          const img = document.querySelector('.guide-lumi img'), c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data; let top = 1e9, bottom = -1, left = 1e9;
          for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 40) { const px = n % c.width, py = (n / c.width) | 0; if (py < top) top = py; if (py > bottom) bottom = py; if (px < left) left = px; }
          const k = img.getBoundingClientRect().height / c.height;
          return { lumi: r('.guide-lumi'), bubble: r('.guide-bubble'), guide: r('.lumi-guide'), figure: { h: (bottom - top + 1) * k, x: img.getBoundingClientRect().x + left * k }, coach: document.querySelector('.lesson-coach') && r('.lesson-coach') };
        });
        expect([m.lumi.w, m.lumi.h], `${at} box`).toEqual([size, size]);
        expect(Math.abs(m.figure.h - size), `${at} visible figure height`).toBeLessThanOrEqual(3);
        expect(Math.abs(m.figure.x - m.guide.x), `${at} figure starts on the content edge`).toBeLessThanOrEqual(3);
        expect(m.bubble.x, `${at} bubble right of Lumi`).toBeGreaterThanOrEqual(m.lumi.r + 11);
        if (m.coach) expect(m.coach.y, `${at} question below the guide`).toBeGreaterThanOrEqual(Math.max(m.bubble.b, m.lumi.b) + 11);
        if (!ref) ref = m;
        // Step 5 has one view, in the centred column.
        if (!all || list) expect(Math.abs(m.lumi.x - ref.lumi.x), `${at} Lumi x`).toBeLessThanOrEqual(0.5);
        // The list view has different title lengths and Lumi lines up with the top of the bubble; the step 2 score card can stack above it below 1280px.
        if (!all) expect(Math.abs(m.lumi.y - ref.lumi.y), `${at} Lumi y`).toBeLessThanOrEqual(0.5);
        else if (list && (step !== 'story' || w >= 1280)) expect(Math.abs(m.guide.y - ref.guide.y), `${at} guide y`).toBeLessThanOrEqual(0.5);
        expect(await sidewaysScroll(page), `${at} sideways scroll`).toBe(0);
      }
      expect(errors).toEqual([]);
    }
  });

  test(`${view}: a choice gets a reply in place of the progress label; nothing moves and the label comes back`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await openStep(page, 'dump', all);
    const say = page.locator('.guide-bubble .guide-say'), label = page.locator('.guide-bubble .guide-label');
    const title = await page.locator('#content h1').innerText();
    const box = async () => {
      const l = await visibleLumis(page).first().boundingBox(), b = await page.locator('.guide-bubble').boundingBox(), c = await page.locator('.choice-row').first().boundingBox();
      return [l.x, l.y, b.x, b.y, b.height, c.y].map((n) => Math.round(n));
    };
    const before = await box();
    await expect(label).toBeVisible();
    await page.locator('[data-action="purpose:interview"]').click();
    await expect(say).toHaveText('好，先讲最强的案例。');
    await expect(label).toBeHidden();
    await expect(page.locator('#content h1'), 'the title stays readable').toHaveText(title);
    await expect(page.locator('.guide-bubble .lesson-bar'), 'the bar stays').toBeVisible();
    expect(await box(), 'Lumi, bubble and choices stay put').toEqual(before);
    await expect(say, 'gone after 7 s').toBeEmpty({ timeout: 9000 });
    await expect(label).toBeVisible();
    // The reply belongs to its step: it is gone after leaving.
    await page.evaluate(() => lumiSay('saved'));
    await page.evaluate(() => go('story'));
    await expect(say).toBeEmpty();
  });

  test(`${view}: an answer sent from the bottom box gets a reply, on steps 2 and 4`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors = await openApp(page);
    await page.evaluate(() => { state.found = {}; state.brief = ''; state.focus = null; });
    await openStep(page, 'story', all);
    const say = page.locator('.guide-bubble .guide-say'), h1 = page.locator('#content h1');
    const first = await h1.innerText();
    const answer = async (text) => { await page.fill('#guideText', text); await page.press('#guideText', 'Enter'); };
    await answer('客户每周要等三天才能看到研究结论。');
    await expect(say).toHaveText('已答 1/6，还差 5 个。');
    // The next question is already open under the bubble, not covered by the reply.
    if (!all) { await expect(h1).not.toHaveText(first); await expect(h1).toBeVisible(); }
    await answer('我负责研究和设计，和两位工程师一起做。');
    await expect(say).toHaveText('已答 2/6，还差 4 个。');
    await page.evaluate(() => { loadSample(); state.defend = {}; });
    await openStep(page, 'defend', all);
    const had = await page.evaluate(() => Object.values(state.defend).filter((x) => (x || '').trim()).length);
    await answer('因为访谈里八个人有六个提到同一个问题。');
    await expect(say).toHaveText(/^已答 \d+ 个追问。$/);
    expect(await page.evaluate(() => Object.values(state.defend).filter((x) => (x || '').trim()).length)).toBeGreaterThanOrEqual(Math.max(had, 1));
    expect(errors).toEqual([]);
  });

  for (const lang of ['zh', 'en']) {
    test(`${view}, ${lang}: no reply moves anything on any step from 320 to 1512`, async ({ page }) => {
      test.slow();
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const w of [320, 360, 390, 600, 720, 721, 1001, 1280, 1512]) {
        await page.setViewportSize({ width: w, height: 900 });
        await openApp(page);
        await page.evaluate((l) => { state.lang = l; state.sample = false; loadSample(); }, lang);
        for (const step of (all ? STEPS : ['dump', 'story', 'defend', 'publish'])) {
          await openStep(page, step, all);
          const rows = await page.evaluate((keys) => {
            const g = document.querySelector('#content .lumi-guide'), b = g.querySelector('.guide-bubble'), next = document.querySelector('.lesson-coach') || g.parentElement.nextElementSibling;
            const at = () => [b.getBoundingClientRect().height, g.getBoundingClientRect().height, next.getBoundingClientRect().top + scrollY];
            state.say = null; paintGuide();
            const rest = at();
            const out = keys.map((k) => { const text = lumiReply(...k); lumiSay(...k); return { text, shown: g.querySelector('.guide-say').textContent, d: at().map((n, i) => Math.abs(n - rest[i])) }; });
            state.say = null; paintGuide();
            return out;
          }, REPLIES[step]);
          for (const r of rows) {
            const at = `${w}px ${step}: ${r.text}`;
            expect.soft(r.shown, at).toBe(r.text);
            expect.soft(r.text, at).not.toBe('');
            expect.soft(r.d[2], `${at}, content below`).toBeLessThanOrEqual(0.5);
            expect.soft(r.d[1], `${at}, guide row`).toBeLessThanOrEqual(0.5);
            expect.soft(r.d[0], `${at}, bubble`).toBeLessThanOrEqual(0.5);
          }
          expect(await sidewaysScroll(page), `${w}px ${step} sideways scroll`).toBe(0);
        }
      }
    });
  }
}

/* QA on 8d1bd29 (~/orca-artifacts/Lumi/pr111-qa2/REPORT.md). */
const answerBelow = async (page, text) => { await page.fill('#guideText', text); await page.press('#guideText', 'Enter'); };

for (const [view, all] of VIEWS) {
  test(`${view}: key points and Lumi's extra questions sent from the bottom box get a reply too`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await page.evaluate(() => { loadSample(); state.three = ['甲', '', '']; state.threeIsDraft = [false, false, false]; window.threeDraft = () => ['', '', '']; state.threeFocus = 1; });
    await openStep(page, 'story', all);
    const say = page.locator('.guide-bubble .guide-say');
    await answerBelow(page, '我能把模糊的问题拆清楚');
    await expect(say).toHaveText('已答 2/3，还差 1 个。');
    await page.evaluate(() => { state.threeFocus = 2; render(); });
    await answerBelow(page, '我能推动事情落地');
    await expect(say).toHaveText('要记住的事写好了。');
    await page.evaluate(() => { state.followups = [{ q: '你做了什么？', text: '' }, { q: '谁反对？', text: '' }]; state.focus = 'fu0'; render(); });
    await answerBelow(page, '我做了访谈');
    await expect(say).toHaveText('已答 1/2，还差 1 个。');
    await answerBelow(page, '研究负责人');
    await expect(say).toHaveText('Lumi 问的都答完了。');
    expect(await page.evaluate(() => [state.three, state.followups.map((x) => x.text)])).toEqual([['甲', '我能把模糊的问题拆清楚', '我能推动事情落地'], ['我做了访谈', '研究负责人']]);
  });
}

test('one-question view: answers sent one after another each go to the question on screen, through key points and extra questions', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { loadSample(); window.threeDraft = () => ['', '', '']; state.three = ['', '', '']; state.followups = [{ q: '谁反对？', text: '' }]; delete state.found.wisdom; state.brief = ''; state.focus = 'wisdom'; });
  await openStep(page, 'story', false);
  for (const [label, text] of [['故事问题 6/6', '学到的事'], ['要记住的事 1/3', '甲'], ['要记住的事 2/3', '乙'], ['要记住的事 3/3', '丙'], ['Lumi 想再问 1/1', '研究负责人']]) {
    // The label is hidden while Lumi speaks, but it is always the question on screen.
    await expect(page.locator('.guide-label')).toHaveText(label);
    await answerBelow(page, text);
  }
  expect(await page.evaluate(() => [state.found.wisdom.text, state.three, state.followups[0].text])).toEqual(['学到的事', ['甲', '乙', '丙'], '研究负责人']);
});

test('the spoken reply is written to one live region that rendering never replaces', async ({ page }) => {
  await openApp(page);
  const live = page.locator('#lumiLive');
  await expect(live).toHaveAttribute('role', 'status');
  expect(await page.evaluate(() => !document.querySelector('#content').contains(document.querySelector('#lumiLive')) && !document.querySelector('#content .guide [role="status"], #content .lumi-guide [role="status"]'))).toBe(true);
  await page.evaluate(() => {
    state.dumpBeat = 'purpose'; render();
    window.__live = document.querySelector('#lumiLive'); window.__log = [];
    new MutationObserver(() => window.__log.push(window.__live.textContent)).observe(window.__live, { childList: true, characterData: true, subtree: true });
  });
  await page.locator('[data-action="purpose:interview"]').press('Enter');
  await expect(live).toHaveText('好，先讲最强的案例。');
  // The same reply again is still announced: emptied, then filled.
  await page.locator('[data-action="purpose:interview"]').press('Enter');
  await expect.poll(() => page.evaluate(() => window.__log)).toEqual(['好，先讲最强的案例。', '', '好，先讲最强的案例。']);
  await page.evaluate(() => { loadSample(); state.found = {}; state.brief = ''; state.focus = null; go('story'); });
  await expect(live, 'leaving the step clears it').toBeEmpty();
  await answerBelow(page, '客户每周要等三天。');
  await expect(live).toHaveText('已答 1/6，还差 5 个。');
  expect(await page.evaluate(() => window.__live.isConnected && window.__live === document.querySelector('#lumiLive'))).toBe(true);
});

test('switching language while Lumi speaks switches the reply too, and leaves nothing in the old language', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { state.lang = 'en'; state.dumpBeat = 'purpose'; render(); });
  await page.locator('[data-action="purpose:portfolio"]').press('Enter');
  await expect(page.locator('.guide-say')).toHaveText('Easy to scan.');
  await page.evaluate(() => notify('Saved.'));
  await page.locator('[data-action="lang:zh"]:visible').first().click();
  await expect(page.locator('.guide-say')).toHaveText('好，让人一眼看懂。');
  await expect(page.locator('#toast')).toBeHidden();
  await page.waitForTimeout(300);
  await expect(page.locator('#lumiLive')).toBeEmpty();
});

test('step 1 progress counts only the questions that apply, and a skipped one is done', async ({ page }) => {
  await openApp(page);
  const label = page.locator('.guide-label'), bar = page.locator('.guide-bubble .lesson-bar');
  await page.evaluate(() => { state.purpose = 'portfolio'; state.duration = '3'; state.brief = '我的项目'; });
  await openStep(page, 'dump', true);
  await expect(label).toHaveText('收集素材 3/3');
  await expect(bar).toHaveAttribute('aria-valuenow', '3');
  await expect(bar).toHaveAttribute('aria-valuemax', '3');
  await page.evaluate(() => { state.lang = 'en'; state.dumpBeat = 'duration'; });
  await openStep(page, 'dump', false);
  await expect(label).toHaveText('Materials · 2 of 3');
  await page.evaluate(() => { state.purpose = 'interview'; state.audience = {}; state.audAsked = false; state.duration = '10'; state.dumpBeat = 'audience'; });
  await openStep(page, 'dump', true);
  await expect(label).toHaveText('Materials · 3 of 4');
  await openStep(page, 'dump', false);
  await page.locator('[data-action="lessonSkip"]').click();
  await openStep(page, 'dump', true);
  await expect(label).toHaveText('Materials · 4 of 4');
  // Another purpose asks about another audience, so that skip no longer counts.
  await page.locator('[data-action="purpose:report"]').click();
  await expect(label).toHaveText('Materials · 3 of 4');
});

test('the follow-up reply counts the same cards as the label', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { loadSample(); state.defend = { 99: '这一页已经不在了' }; window.ensureDefDraft = () => {}; });
  await openStep(page, 'defend', true);
  await expect(page.locator('.guide-label')).toHaveText(/已答 0\//);
  await page.evaluate(() => { const i = defendCards()[0].i; state.defendOpen = i; state.defend[i] = '有访谈记录'; answerSay('def' + i); render(); });
  await expect(page.locator('.guide-say')).toHaveText('已答 1 个追问。');
  await expect(page.locator('.guide-label')).toHaveText(/已答 1\//);
});

test('Enter and Space open the answer card on screen for editing, on every kind of step 2 and 4 card', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { loadSample(); state.followups = [{ q: '谁反对？', text: '研究负责人' }]; state.defend = { 0: 'a', 1: 'b', 2: 'c', 3: 'd', 4: 'e', 5: 'f', 6: 'g' }; });
  const cards = [['story', "state.threeFocus=null;state.focus=FOUNDATION[1].id", '.foundation-item'], ['story', 'state.focus=null;state.threeFocus=0', '.foundation-item'], ['story', "state.threeFocus=null;state.focus='fu0'", '.foundation-item'], ['defend', '', '.def-ans']];
  for (const all of [false, true]) for (const [step, setup, sel] of cards) for (const key of ['Enter', 'Space']) {
    const at = `${all ? 'list' : 'one question'} ${step} ${setup} ${key}`;
    await page.evaluate(([c]) => { state.editing = null; (0, eval)(c); }, [setup]);
    await openStep(page, step, all);
    await page.locator(`#content ${sel}[role="button"]:visible`).first().press(key);
    await expect(page.locator('#content .inline-edit'), at).toBeFocused();
    // A text field inside a button role is hidden from screen readers, so the card is no button while it is edited.
    expect(await page.locator('#content .inline-edit').evaluate((el) => !!el.closest('[role="button"]')), at).toBe(false);
    expect((await page.locator('#content .inline-edit').inputValue()).endsWith(' '), `${at} types no stray space`).toBe(false);
    await page.keyboard.press('Escape');
    await expect(page.locator('#content .inline-edit'), at).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement !== document.body), `${at} focus kept after Esc`).toBe(true);
  }
});

test('keyboard focus stays where it was after a choice and after sending an answer', async ({ page }) => {
  await openApp(page);
  for (const all of [false, true]) {
    await openStep(page, 'dump', all);
    await page.locator('[data-action="purpose:interview"]').press('Enter');
    await expect(page.locator('[data-action="purpose:interview"]')).toBeFocused();
  }
  await page.evaluate(() => loadSample());
  for (const step of ['dump', 'story', 'defend']) for (const all of [false, true]) {
    await openStep(page, step, all);
    await answerBelow(page, '一句回答。');
    await expect(page.locator('#guideText'), `${step} ${all}`).toBeFocused();
  }
});

test('a control reached with Tab is never behind the fixed footer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [w, h] of [[320, 568], [390, 844], [1024, 600]]) for (const lang of ['zh', 'en']) {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page);
    await page.evaluate((l) => { state.lang = l; state.sample = false; loadSample(); state.focus = FOUNDATION[1].id; }, lang);
    for (const step of ['dump', 'story', 'build', 'defend']) {
      await openStep(page, step, false);
      let seen = 0;
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press('Tab');
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const m = await page.evaluate(() => { const el = document.activeElement, r = el.getBoundingClientRect(), top = document.querySelector('#footer').getBoundingClientRect().top; return { inside: !!el.closest('#content'), name: el.dataset.action || el.className, h: r.height, top: r.top, bottom: r.bottom, limit: top }; });
        if (!m.inside) { if (seen) break; continue; }
        seen++;
        const at = `${w}px ${lang} ${step} ${m.name}`;
        // A block taller than the free space shows its top instead.
        if (m.h < m.limit - 24) expect.soft(m.bottom, at).toBeLessThanOrEqual(m.limit + 0.5);
        else expect.soft(m.top, at).toBeLessThan(m.limit);
      }
      expect(seen, `${w}px ${lang} ${step} reached controls`).toBeGreaterThan(2);
    }
  }
});

test('the question has normal letter spacing at every width', async ({ page }) => {
  for (const w of [320, 390, 1512, 1905]) {
    await page.setViewportSize({ width: w, height: 900 });
    await openApp(page);
    await page.evaluate(() => { state.lang = 'en'; loadSample(); });
    for (const step of STEPS) {
      await openStep(page, step, false);
      expect(await page.locator('#content h1').evaluate((el) => getComputedStyle(el).letterSpacing), `${w}px ${step}`).toMatch(/^(normal|0px)$/);
    }
  }
});

test('reply wording in both languages', async ({ page }) => {
  await openApp(page);
  const say = (lang, ...k) => page.evaluate(([l, a]) => { state.lang = l; return lumiReply(...a); }, [lang, k]);
  for (const [k, zh, en] of [
    [['purpose', 'interview'], '好，先讲最强的案例。', 'Strongest case first.'],
    [['purpose', 'portfolio'], '好，让人一眼看懂。', 'Easy to scan.'],
    [['duration', '30'], '好，按 30 分钟来排。', 'OK, 30 min.'],
    [['saved'], '材料收到了。', 'Got your notes.'],
    [['story', 6, 6], '故事问题答完了。', 'Story questions done.'],
    [['metric'], '请选择一项变化。', 'Choose a result.'],
    [['template'], '换好了，预览已更新。', 'Preview updated.'],
    [['packed', 5], '已打包 5 个文件。', 'Packed 5 files.'],
  ]) {
    expect(await say('zh', ...k)).toBe(zh);
    expect(await say('en', ...k)).toBe(en);
  }
});
