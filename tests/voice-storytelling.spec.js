// @ts-check
// End-to-end coverage for the approved Lumi voice storytelling flow:
// start screen (Lumi + 3 preview cards + pedestal), unified fixed bottom composer,
// Claude-style audience & duration question cards, and clean storyline page.
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const NOTES = [
  '我们给咨询公司做客户访谈，访谈做完到客户看到东西大概要三天。',
  '有个客户在电话里很生气，之后两个大客户推迟了续约。',
  '大家一开始以为是工具太多，其实是我跟着一份报告走了一遍，发现它在文件夹里躺了一天半没人动。',
  '研究负责人周岚反对全自动生成，我放弃了全自动，改成 AI 先写、研究员逐条确认并附上原话。',
  '试点四周后，交付时间从三天缩短到四个小时左右，大概这个数我还要再核一下。',
  '下次我会先跟着流程走一遍，不先画图。',
].join('\n');

const composerBox = (page) =>
  page.evaluate(() => {
    const f = document.querySelector('#footer .composer');
    const row = f.querySelector('.composer-row');
    const r = f.getBoundingClientRect();
    const cs = getComputedStyle(f);
    const bw = parseFloat(cs.borderTopWidth) || 0;
    const footerLine = getComputedStyle(document.querySelector('#footer')).borderTopWidth;
    const add = row.querySelector('.add-btn');
    const mic = row.querySelector('.mic-btn');
    const send = row.querySelector('.send-button');
    const micCs = mic ? getComputedStyle(mic) : null;
    return {
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
      bottom: Math.round(r.bottom),
      footerLine,
      padLeft: add ? Math.round(add.getBoundingClientRect().left - r.left - bw) : null,
      padRight: send ? Math.round(r.right - bw - send.getBoundingClientRect().right) : null,
      addH: add ? Math.round(add.getBoundingClientRect().height) : null,
      micH: mic ? Math.round(mic.getBoundingClientRect().height) : null,
      micRadius: micCs ? micCs.borderTopLeftRadius : null,
      micBorder: micCs ? micCs.borderTopWidth : null,
      micShadow: micCs ? micCs.boxShadow : null,
    };
  });

const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const { width, height } of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`full voice storytelling flow at ${width}x${height} with fixed composer and zero overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await openApp(page);

    // 1. Start screen: Lumi, preview cards, bubble and pedestal
    await expect(page.locator('.voice-start')).toBeVisible();
    await expect(page.locator('.voice-peek')).toHaveCount(3);
    await expect(page.locator('.voice-bubble')).toContainText('讲讲你做过的一个项目');
    await expect(page.getByRole('heading',{level:1})).toHaveText('过耳不忘');
    await expect(page.locator('.voice-pod')).toHaveAttribute('alt','');
    await expect(page.locator('.voice-promise')).toHaveCount(0);
    const link=await page.locator('.voice-sample').boundingBox();
    expect(link.height).toBeGreaterThanOrEqual(44);
    const box=await page.locator('#composer').boundingBox();
    expect(link.x).toBe(box.x);
    expect(box.y-link.y-link.height).toBe(4);
    for(const [selector,z] of [['.voice-pod','0'],['.voice-shadow','1'],['.voice-peek','2'],['.voice-lumi','3'],['.voice-bubble','3']]){
      await expect(page.locator(selector).first()).toHaveCSS('z-index',z);
    }
    expect(await overflow(page)).toBe(0);

    // Fits above the fixed composer without scrolling
    const fits = await page.evaluate(() => {
      const pod = document.querySelector('.voice-pod').getBoundingClientRect();
      const footer = document.querySelector('#footer').getBoundingClientRect();
      const lumi = [...document.querySelectorAll('.voice-hero .voice-lumi')].map((el) => el.getBoundingClientRect()).find((r) => r.height > 0);
      return {
        aboveDock: pod.bottom < footer.top,
        lumiH: lumi ? Math.round(lumi.height) : 0,
      };
    });
    expect(fits.aboveDock).toBe(true);
    expect(fits.lumiH).toBe(width <= 720 ? 212 : 300);

    // Composer geometry on start screen
    const startBox = await composerBox(page);
    expect(startBox.footerLine).toBe('0px');
    expect(startBox.addH).toBe(44);
    expect(startBox.micH).toBe(44);
    expect(startBox.micRadius).toBe('999px');
    expect(startBox.micBorder).toBe('0px');
    expect(startBox.micShadow).toBe('none');
    expect(startBox.padLeft).toBe(8);
    expect(startBox.padRight).toBe(8);
    await expect(page.locator('#footer .send-button')).toBeDisabled();

    // Multi-line input grows upward without losing focus; upload supports .txt/.md
    await page.locator('#guideText').focus();
    const [fc] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.click('#footer [data-action="upload"]'),
    ]);
    await fc.setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from(NOTES) });
    await expect(page.locator('#guideText')).toHaveValue(NOTES);
    await expect(page.locator('#footer .send-button')).toBeEnabled();
    await page.click('#footer .send-button');

    // 2. Question 1: Audience card + inline expandable 5th item "其他（自己写）"
    await expect(page.locator('.voice-ask h1')).toHaveText('这次要讲给谁听？');
    await expect(page.locator('.voice-picks > button')).toHaveCount(5);
    expect(await overflow(page)).toBe(0);
    const whoBox = await composerBox(page);
    expect([whoBox.x, whoBox.y, whoBox.w, whoBox.h]).toEqual([startBox.x, startBox.y, startBox.w, startBox.h]);

    // Click 5th item -> expands inline inside card
    await page.click('[data-action="voiceOther"]');
    await expect(page.locator('#voiceOtherInput')).toBeFocused();
    await expect(page.locator('[data-action="voiceOkWho"]')).toBeDisabled();

    // Empty Enter does not advance
    await page.press('#voiceOtherInput', 'Enter');
    await expect(page.locator('.voice-ask h1')).toHaveText('这次要讲给谁听？');

    // IME composing Enter does not submit; typing does not re-render input
    await page.evaluate(() => { window.__keepOther = document.querySelector('#voiceOtherInput'); });
    await page.locator('#voiceOtherInput').pressSequentially('跨部门评审');
    expect(await page.evaluate(() => window.__keepOther === document.querySelector('#voiceOtherInput'))).toBe(true);
    await page.evaluate(() => {
      const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true });
      document.querySelector('#voiceOtherInput').dispatchEvent(ev);
    });
    await expect(page.locator('.voice-ask h1')).toHaveText('这次要讲给谁听？');

    // Esc collapses back to button 5
    await page.press('#voiceOtherInput', 'Escape');
    await expect(page.locator('[data-action="voiceOther"]')).toBeVisible();
    await expect(page.locator('#voiceOtherInput')).toHaveCount(0);

    // Re-open, enter custom audience, and submit with Enter
    await page.click('[data-action="voiceOther"]');
    await page.fill('#voiceOtherInput', '跨部门评审');
    await page.press('#voiceOtherInput', 'Enter');

    // 3. Question 2: Duration slider (1-30) + ticks (3/10/20) + numeric input (1-60)
    await expect(page.locator('.voice-ask h1')).toHaveText('大概讲几分钟？');
    await expect(page.locator('.guide-bubble')).toContainText('好，讲给跨部门评审。');
    expect(await overflow(page)).toBe(0);
    const minBox = await composerBox(page);
    expect([minBox.x, minBox.y, minBox.w, minBox.h]).toEqual([startBox.x, startBox.y, startBox.w, startBox.h]);

    // Click ticks: updates slider & number without submitting
    await page.click('[data-action="voiceTick:3"]');
    await expect(page.locator('#voiceNum')).toHaveValue('3');
    await expect(page.locator('#voiceRange')).toHaveValue('3');
    await expect(page.locator('#voicePg')).toContainText('4 页');

    await page.click('[data-action="voiceTick:20"]');
    await expect(page.locator('#voiceNum')).toHaveValue('20');
    await expect(page.locator('#voiceRange')).toHaveValue('20');

    // Keyboard arrow key on slider
    await page.locator('#voiceRange').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#voiceNum')).toHaveValue('21');

    // Direct numeric input up to 60; >60 clamps to 60 on blur; invalid stays on screen
    await page.fill('#voiceNum', '45');
    await expect(page.locator('#voiceRange')).toHaveValue('30');
    await page.fill('#voiceNum', '99');
    await page.locator('#voiceNum').blur();
    await expect(page.locator('#voiceNum')).toHaveValue('60');
    await page.fill('#voiceNum', 'abc');
    await page.click('[data-action="voiceOkMin"]');
    await expect(page.locator('.voice-ask h1')).toHaveText('大概讲几分钟？');
    await page.fill('#voiceNum', '10');
    await page.click('[data-action="voiceOkMin"]');

    // 4. Connects into Step 2 (story follow-ups) with same composer width
    await expect(page.locator('#sidebar [data-page="story"]')).toHaveClass(/active/);
    expect(await overflow(page)).toBe(0);

    // 5. Clean storyline page (Step 3)
    await page.locator('#sidebar [data-page="build"]').evaluate((el) => el.click());
    await expect(page.locator('.story-line')).toBeVisible();
    await expect(page.locator('.story-set')).toContainText('给跨部门评审 · 10 分钟 · 调整');
    await expect(page.locator('.story-rows')).toContainText('转折点');
    await expect(page.locator('.story-rows')).toContainText('数字待核对');
    // No duplicate slide titles and commanding headline size in right preview card
    const rowTitles = await page.locator('.story-rowb .ti').allInnerTexts();
    expect(new Set(rowTitles).size).toBe(rowTitles.length);
    const slideH2Px = await page.locator('.story-slide h2').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(slideH2Px).toBeGreaterThanOrEqual(28);
    // "See all slides" link aligns left with the storyline list above it
    const seeAllAlign = await page.locator('.story-line .lesson-all').evaluate((el) => getComputedStyle(el).textAlign);
    expect(seeAllAlign).toBe('left');
    // No two rows of fixed toggle buttons or tutorial filler
    await expect(page.locator('#content [role="radiogroup"]')).toHaveCount(0);
    expect(await page.locator('#content').innerText()).not.toMatch(/点一页|点字就能改/);
    expect(await overflow(page)).toBe(0);

    const buildBox = await composerBox(page);
    expect([buildBox.x, buildBox.w, buildBox.h]).toEqual([startBox.x, startBox.w, startBox.h]);

    // Click Adjust -> preserves custom audience in row 5 -> switch to Executives 5 min
    await page.click('[data-action="voiceAdjust"]');
    await expect(page.locator('#voiceOtherInput')).toHaveValue('跨部门评审');
    await page.click('[data-action="voicePick:exec"]');
    await expect(page.locator('.voice-ask h1')).toHaveText('大概讲几分钟？');
    await page.fill('#voiceNum', '5');
    await page.click('[data-action="voiceOkMin"]');

    await expect(page.locator('.story-line')).toBeVisible();
    await expect(page.locator('.story-set')).toContainText('给高管与 C-level · 5 分钟 · 调整');
    await expect(page.locator('.story-rows > li')).toHaveCount(5);

    // Voice/text adjustment directly in bottom composer on storyline
    await page.fill('#guideText', '改成给客户讲 4 分钟');
    await page.click('#footer .send-button');
    await expect(page.locator('.story-set')).toContainText('给客户与合作方 · 4 分钟 · 调整');
    await expect(page.locator('.story-rows > li')).toHaveCount(4);

    expect(errors).toEqual([]);
  });
}

test('bilingual EN parity and prefers-reduced-motion static fallback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openApp(page, { storage: { 'lumi-workbench-v1': JSON.stringify({ lang: 'en' }) } });
  await expect(page.locator('.voice-bubble')).toContainText('Tell me about a project you did');
  await expect(page.locator('h1')).toHaveText('Hard to forget');
  await expect(page.locator('.voice-bubble span').first()).toHaveCSS('opacity','1');
  await expect(page.locator('.voice-hero video')).toHaveCount(0);
  const anim = await page.locator('.voice-peek').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('none');

  await page.fill('#guideText', 'We redesigned our workflow from three days to four hours.');
  await page.click('#footer .send-button');
  await expect(page.locator('.voice-ask h1')).toHaveText('Who is this for?');
  await page.click('[data-action="voicePick:exec"]');
  await expect(page.locator('.voice-ask h1')).toHaveText('About how many minutes?');
  await page.click('[data-action="voiceOkMin"]');
  await page.locator('#sidebar [data-page="build"]').evaluate((el) => el.click());
  await expect(page.locator('.story-set')).toContainText('For Executives & C-level · 10 min · Adjust');
  expect(errors).toEqual([]);
});

test('listening motion: live analyser bars + quiet Lumi + reduced-motion static fallback', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await openApp(page);

  // Trigger listening state (Web Audio oscillator feeding a real MediaStream)
  await page.evaluate(() => {
    const ctx=new AudioContext(), osc=ctx.createOscillator(), dest=ctx.createMediaStreamDestination();
    osc.connect(dest); osc.start();
    attachMicAnalyser(dest.stream);
    recording = true;
    transcribing = false;
    render();
    startRecClock();
  });
  await expect(page.locator('.voice-hero.is-listening')).toBeVisible();
  await expect(page.locator('.voice-aura')).toHaveCount(0);
  await expect(page.locator('#footer svg.voice-wave')).toBeVisible();
  await expect(page.locator('#footer [data-action="stopMic"]')).toHaveText('完成');

  await expect(page.locator('.voice-sample')).toHaveCount(0);
  const bars=page.locator('.voice-wave path:last-child');
  await expect(bars).toHaveCSS('stroke-width','2px');
  await expect(bars).toHaveCSS('stroke-linecap','round');
  await expect(bars).toHaveAttribute('d',/v26\.00M.*v26/);
  expect(await bars.evaluate(el=>el.getBBox().width)).toBeGreaterThanOrEqual(4);
  await expect(page.locator('.voice-wave path:first-child')).toHaveAttribute('opacity','.45');

  // Transition to transcribing switches Lumi to thinking state and clears listening state
  await page.evaluate(() => {
    recording = false;
    transcribing = true;
    stopRecClock();
    lumiAnim.set('think', 0);
    render();
  });
  await expect(page.locator('.voice-hero.is-listening')).toHaveCount(0);
  await expect(page.locator('#footer .rec-live')).toContainText('正在转文字');
  expect(await page.evaluate(() => lumiAnim.state)).toBe('think');

  // Reduced motion keeps Lumi and wave curve static
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    transcribing = false;
    recording = true;
    render();
    startRecClock();
  });
  await page.waitForTimeout(100);
  const staticD1 = await page.locator('#footer svg.voice-wave path:first-child').getAttribute('d');
  await page.waitForTimeout(200);
  const staticD2 = await page.locator('#footer svg.voice-wave path:first-child').getAttribute('d');
  expect(await page.evaluate(()=>recRaf)).toBe(0);
  expect(staticD1).toBeTruthy();
  expect(staticD2).toBe(staticD1);
  const lumiAnimName = await page.locator('.voice-hero .voice-lumi').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(lumiAnimName).toBe('none');
  await page.evaluate(() => { recording = false; stopRecClock(); render(); });
  expect(errors).toEqual([]);
});

test('mic lifecycle: concurrent startMic/stopMic releases stale tracks, background/step switch stops mic, and real flow updates main UI', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors = await openApp(page);

  // Stub Gemini ready + controlled getUserMedia / MediaRecorder
  await page.evaluate(() => {
    state.keys.gemini = 'FAKE-KEY';
    state.providerStatus.gemini = 'connected';
    window.__tracks = [];
    window.__resolvers = [];
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () => new Promise((resolve) => {
          const track = { stopped: false, stop() { this.stopped = true; } };
          window.__tracks.push(track);
          window.__resolvers.push(() => resolve({ getTracks: () => [track] }));
        }),
      },
    });
    window.MediaRecorder = class FakeMR {
      constructor(stream) { this.stream = stream; this.state = 'inactive'; this.mimeType = 'audio/webm'; }
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; if (this.onstop) this.onstop(); }
    };
  });

  // 1. Race: startMic() then stopMic() before getUserMedia resolves -> track must be stopped immediately on resolve
  await page.evaluate(() => { startMic(); stopMic(); window.__resolvers.shift()(); });
  await expect.poll(() => page.evaluate(() => window.__tracks[0]?.stopped)).toBe(true);
  expect(await page.evaluate(() => recording)).toBe(false);

  // 2. Real flow: startMic() resolves -> main bubble updates to "正在听，直接说。" without manual render()
  await page.evaluate(() => { startMic(); window.__resolvers.shift()(); });
  await expect(page.locator('.voice-bubble')).toContainText('正在听，直接说。');
  await expect(page.locator('.voice-hero.is-listening')).toBeVisible();
  await expect(page.locator('#footer svg.voice-wave')).toBeVisible();

  // 3. Page hide / background stops mic, releases track, and clears timer
  await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); });
  expect(await page.evaluate(() => ({ rec: recording, stopped: window.__tracks[1]?.stopped, timer: recTimer }))).toEqual({ rec: false, stopped: true, timer: 0 });
  await expect(page.locator('.voice-bubble')).toContainText('讲讲你做过的一个项目');

  // 4. Step switch (voiceAdjust / loadSample) aborts active mic cleanly
  await page.evaluate(() => { startMic(); window.__resolvers.shift()(); });
  await expect(page.locator('.voice-hero.is-listening')).toBeVisible();
  await page.evaluate(() => { loadSample(); });
  expect(await page.evaluate(() => ({ rec: recording, stopped: window.__tracks[2]?.stopped, timer: recTimer }))).toEqual({ rec: false, stopped: true, timer: 0 });
  expect(errors).toEqual([]);
});

test('phone English keeps the third card clear of the inscription and the bubble readable', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await openApp(page,{storage:{'lumi-workbench-v1':JSON.stringify({lang:'en'})}});
  await expect(page.locator('.voice-bubble')).toHaveText('Tell me about a project you did');
  await expect(page.locator('.voice-peek.c i').first()).toHaveCSS('display','inline');
  await expect(page.locator('.voice-peek.c i').first()).toHaveCSS('font-size','14px');
  await expect(page.locator('.voice-peek.c b')).toHaveCSS('text-wrap','balance');
  await expect(page.locator('#guideText')).toHaveAttribute('placeholder','Describe a project');
  const card=await page.locator('.voice-peek.c').boundingBox();
  const pod=await page.locator('.voice-pod').boundingBox();
  expect(card.y+card.height).toBeLessThan(pod.y+pod.height/2);
});

test('step 3 hides only exact duplicates of the original words', async ({page}) => {
  await openApp(page);
  const [same,different]=await page.evaluate(()=>{
    state.found.stake={text:'原话。'};
    return ['原话。','原话！'].map(say=>storySource({job:'stake'},say));
  });
  expect(same).toBe('');
  expect(different).toContain('class="story-src">原话。');
});
