// Step 2 records the material. Only step 3 can confirm a number.
const { test, expect } = require('@playwright/test');
const { openApp, unzip } = require('./helpers');
const fs = require('node:fs');

const LOAD = '加载时间从 10 分钟降到 5 分钟。', APPROVE = '审批时间从 5 分钟降到 2 分钟。';

for (const [name, lang, brief] of [
  ['the second starts where the first ends', 'zh', LOAD + APPROVE],
  ['the other order', 'zh', APPROVE + LOAD],
  ['in one sentence', 'zh', '核对时间从 12 分钟降到 3 分钟，培训时间从 3 天降到 1 天。'],
  ['both only called 时间', 'zh', '时间从 12 分钟降到 3 分钟。时间从 3 天降到 1 天。'],
  ['the same full name with numbers that do not meet', 'zh', '核对时间从 12 分钟降到 3 分钟。核对时间从 3 天降到 1 天。'],
  ['a percentage and a pair', 'zh', '加载时间降了 40%。审批时间从 5 天降到 2 天。'],
  ['another shared name', 'zh', '服务器成本从 10 万元降到 5 万元。人力成本从 8 万元降到 4 万元。'],
  ['a goal that names neither', 'zh', '目标是更快。' + LOAD + APPROVE],
  ['a goal that is ruled out', 'zh', '目标不是审批时间。' + LOAD + APPROVE],
  ['a goal that says 今天, not 天', 'zh', '目标是今天就省时间。加载时间从 10 分钟降到 2 分钟。审批时间从 8 天降到 5 天。'],
  ['a goal that says today, not days', 'en', 'Our goal was to save time today. Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.'],
  ['a goal with the noun inside another word', 'en', 'Our goal was to save days on the timeline. Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.'],
  ['a goal with only a unit', 'zh', '目标是把时间压到几分钟。时间从 12 分钟降到 3 分钟。时间从 3 天降到 1 天。'],
  ['a goal with only a unit', 'en', 'Our goal was to bring the time down to minutes. Loading time fell from 10 minutes to 2 minutes. Approval time fell from 8 days to 5 days.'],
  ['three metrics', 'zh', '加载时间从 10 分钟降到 2 分钟。审批时间从 8 天降到 5 天。培训时间从 6 周降到 3 周。'],
  ['English', 'en', 'Loading time fell from 10 minutes to 5 minutes. Approval time fell from 5 minutes to 2 minutes.'],
  ['English plural', 'en', 'Loading times fell from 10 minutes to 5 minutes. Approval times fell from 5 minutes to 2 minutes.'],
  ['English, both only called time', 'en', 'Time fell from 12 minutes to 3 minutes. Time fell from 3 days to 1 day.'],
  ['goal names the first metric', 'zh', '目标是缩短加载时间。' + LOAD + APPROVE],
  ['goal names the second metric', 'zh', '目标是缩短审批的时间。' + APPROVE + LOAD],
  ['goal beats a result cue', 'zh', '目标是缩短加载时间。' + LOAD + '最后' + APPROVE],
  ['a result cue', 'zh', '最后' + LOAD + APPROVE],
  ['the problem was about one of them', 'zh', '审批时间太长，客户一直抱怨。' + APPROVE + LOAD],
  ['one got worse', 'zh', LOAD + '审批时间从 2 分钟涨到 5 分钟。'],
  ['goal in English', 'en', 'Our goal was to cut approval time. Approval time fell from 5 minutes to 2 minutes. Loading time fell from 10 minutes to 5 minutes.'],
  ['it carries on', 'zh', '审批时间从 10 分钟降到 5 分钟。' + APPROVE],
  ['it carries on, name left out', 'zh', '审批时间从 10 分钟降到 5 分钟。最后又从 5 分钟降到 2 分钟。'],
  ['a longer and a shorter name', 'zh', '页面加载时间从 10 分钟降到 5 分钟。加载时间从 5 分钟降到 2 分钟。'],
  ['same start, later figure, long sentence', 'zh', '试点里，核对时间从 12 分钟降到 3 分钟。全量后，核对时间从 12 分钟降到 2 分钟。'],
  ['the same change as a percentage', 'en', 'We cut the review time from 5 days to 2 days. Review time is now 60% shorter.'],
 ]) test('no automatic selection — '+name+' '+lang, async ({page}) => {
  const errors = await openApp(page);
  const result = await page.evaluate(([lang,brief]) => {
    Object.assign(state,{lang,brief,found:{},scenes:null});
    const s=getScenes().find(s=>s.job==='outcome');
    return [s[lang],sceneStat(s),threeDraft()[2],ruleFollowups().some(isMetricQ)];
  },[lang,brief]);
  expect(result).toEqual(lang==='zh'?['项目带来的变化','[待补数字]','我能把工作落实到结果。',false]:['What changed','[number needed]','I follow through on delivery.',false]);
  expect(errors).toEqual([]);
});

test('exclusion words in very long notes are read quickly', async ({ page }) => {
  await openApp(page);
  const slow = await page.evaluate(() => ['从', '不含', '不计', '排除', '移除', '时间', '目标是', '除了时间', 'excluding ', 'was excluded ', 'left ', 'removed ', 'without ', 'time ', 'quickly ', 'goal was ', 'except time and '].map((x) => {
    const brief = 'goal 目标 ' + x.repeat(Math.ceil(300000 / x.length)) + ' excluded 排除'; Object.assign(state, { lang: 'en', brief, found: {}, followups: [], skippedFollowups: [], scenes: null });
    const start = performance.now(); getScenes(); return [x, Math.round(performance.now() - start)];
  }).filter(([, ms]) => ms > 3000));
  expect(slow).toEqual([]);
});

async function build(page, text, lang='zh') {
  const errors = await openApp(page);
  await page.evaluate(([text,lang])=>{
    Object.assign(state,{lang,styleAsked:true,selected:4,lessonAll:false,brief:'我们的目标是缩短开发时间。',found:{outcome:{text}},scenes:null});
    ensureThreeDraft();
    go('build');
  },[text,lang]);
  return errors;
}

async function files(page) {
  const [download] = await Promise.all([page.waitForEvent('download'),page.evaluate(()=>buildPackage(PKG.map(x=>x[0])))]);
  return unzip(fs.readFileSync(await download.path()));
}

for (const lang of ['zh','en']) {
  test('the drafted takeaway follows the decision, including skip and reselect '+lang, async ({page})=>{
    const errors=await build(page,lang==='zh'?'从 3 天缩短到 4 小时。客服电话少了 27%。':'From 3 days to 4 hours. Calls fell 27%.',lang);
    await page.locator('.num-opt').filter({hasText:'27%'}).click();
    await page.click('[data-num=use]');
    const line = lang==='zh'?'我能拿到结果：27%':'I deliver: 27%';
    expect(await page.evaluate(()=>threeDraft()[2])).toBe(line);
    expect((await files(page))['talk.md']).toContain(line);
    await page.click('[data-num=again]');
    await page.locator('[data-num=reselect]').press('Enter');
    await expect(page.locator('.num-opt').first()).toBeFocused();
    await page.click('[data-num=no]');
    expect(await page.evaluate(()=>threeDraft()[2])).not.toMatch(/\d/);
    expect((await files(page))['talk.md']).not.toMatch(/我能拿到结果：|I deliver:/);
    expect(errors).toEqual([]);
  });

  test('no old step 2 title or promise after choosing and retracting '+lang,async ({page})=>{
    await build(page,'审批时间从 10 天降到 5 天，开发时间从 8 天降到 3 天。',lang);
    const before=await page.evaluate(()=>{
      const s=getScenes()[4];s.zh='请在第 2 步选择结果';s.en='Choose a result in step 2';
      render();return [s[state.lang],ruleFollowups().some(isMetricQ),cleanReview({followups:[{parent:'outcome',q:'结果页要突出哪项变化？',text:'开发时间'}]}).followups];
    });
    expect(before).toEqual([lang==='zh'?'项目带来的变化':'What changed',false,[]]);
    await page.locator('.num-opt').last().click();await page.click('[data-num=use]');
    await expect(page.locator('.lesson .stat')).toHaveText('8 天 → 3 天');
    for(const skip of [false,true]){
      if(skip){
        await page.click('[data-num=again]');await page.locator('[data-num=no]').press('Space');
        await expect(page.locator('[data-num=again]')).toBeFocused();
        await expect(page.locator('.lesson .stat')).toHaveCount(0);
      }
      for(const body of Object.values(await files(page)))expect(body).not.toMatch(/请在第 2 步选择结果|Choose a result in step 2|已选开发时间/);
    }
  });
}

test('a generated paraphrase loses its confirmation when the source answer changes',async ({page})=>{
  await build(page,'Completion was 42%.','en');
  await page.evaluate(()=>{applySlides({slides:[{id:'outcome',title:'Result',points:['Completion 42%']}]},'en',{outcome:'Completion was 42%.'});render()});
  await page.click('[data-num=yes]');
  await page.evaluate(()=>{inlineSet('outcome','Completion was 71%.');state.mapStale=true;go('publish')});
  await page.click('.pkg-download');
  await expect(page.locator('#numRemind')).toBeVisible();
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('[data-num=export]')]);
  const zip=unzip(fs.readFileSync(await dl.path()));
  expect(zip['index.html']).toContain('<div class="stat">[number needed]</div>');
  expect(JSON.parse(zip['lumi-project.json']).numberChoices).toEqual({});
  expect(zip['talk.md']).not.toContain('I deliver: 42%');
});

test('manual entry depends on title and body even with no detectable amount',async ({page})=>{
  await build(page,'团队反馈很好。');
  await page.click('[data-num=edit]');await page.fill('#num-a','85%');await page.click('[data-num=save]');
  await expect(page.locator('.lesson .stat')).toHaveText('85%');
  await page.evaluate(()=>{applyStep3({slides:[{index:4,title:'结果',body:'访谈中反馈很差。'}]},'zh');render()});
  await expect(page.locator('.lesson .stat')).toHaveCount(0);
  const zip=await files(page);
  expect(zip['index.html']).not.toContain('85%');
  expect(zip['talk.md']).not.toContain('85%');
});

test('added identical slides keep independent IDs after moving, switching language, reopening and deleting',async ({page})=>{
  await build(page,'满意度 30%。');
  await page.evaluate(()=>{
    const slides=getScenes();
    for(let i=0;i<2;i++)slides.push({job:'',type:'number',zh:'结果',en:'Result',zhp:'等待少了 77%',enp:'等待少了 77%'});
    state.selected=7;render();
  });
  await page.click('[data-num=yes]');
  expect(await page.evaluate(()=>{
    const sc=getScenes();sc.splice(6,0,sc.pop());state.lang='en';render();
    return sc.slice(6).map(s=>sceneStat(s));
  })).toEqual(['77%','[number needed]']);
  await page.reload();
  expect(await page.evaluate(()=>getScenes().slice(6).map(s=>sceneStat(s)))).toEqual(['77%','[number needed]']);
  await page.evaluate(()=>{getScenes().splice(6,1);persist()});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('lumi-workbench-v1')).numberChoices)).toEqual({});
  expect(JSON.parse((await files(page))['lumi-project.json']).numberChoices).toEqual({});
});

test('reading copies preserve text and mark only result statements and quotes',async ({page})=>{
  await build(page,'R&D 用时 < 3 天，满意度 42%。');
  await page.evaluate(()=>{
    const sc=getScenes();
    sc[0].ev='stated';sc[0].zh='等了三天';sc[0].zhp='改成每一步由研究员确认。\nR&D 用时 < 3 天，满意度 42%。\n<img onerror=alert(1)>';
  });
  const zip=await files(page);
  for(const name of ['talk.md','storyboard.md']){
    expect(zip[name]).toContain('R&D 用时 < 3 天');
    expect(zip[name]).not.toContain('<img');
    const marked=zip[name].split('\n').filter(x=>x.includes('[待补数字]'));
    expect(marked,zip[name]).toHaveLength(2);
    for(const row of marked)expect(row).toContain('42%');
  }
});

for(const [text,expected] of [
  ['等待一天半','一天半'],['15k users','15k users'],['两个半小时','两个半小时'],['6h','6h'],
  ['twenty minutes','twenty minutes'],['fifteen steps','fifteen steps'],
  ['完成率为 30% 至 50% 之间。','30–50%'],['Retention typically ranges from 40% to 60%.','40–60%'],
  ['三成'],['五分之一'],['五家新客户'],['两页'],['a third'],['doubled'],['15xyz'],['八艘船'],
])test('whole quantity or source-only edit: '+text,async ({page})=>{
  await build(page,text);
  if(expected){
    await expect(page.locator('#numValue')).toHaveText(expected);
    await page.click('[data-num=yes]');
    await expect(page.locator('.lesson .stat')).toHaveText(expected);
  }else{
    await expect(page.locator('[data-num=yes]')).toHaveCount(0);
    await expect(page.locator('.num-opt')).toContainText(text);
    await page.click('.num-opt');await expect(page.locator('#num-a')).toBeFocused();
    await expect(page.locator('#num-a')).toHaveValue('');
  }
});

test('pronouns do not prompt, mark downloads or block editing',async ({page})=>{
  await build(page,'No one complained. Someone listened. Anyone can use it. Everyone agreed.','en');
  await expect(page.locator('.lesson .stat')).toHaveCount(0);
  expect(await page.evaluate(()=>resultNumbers.pending())).toEqual([]);
  for(const body of Object.values(await files(page)))expect(body).not.toContain('[number needed]');
});

for(const lang of ['en','zh'])test('mobile controls, focus ring and long input '+lang,async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await build(page,'完成率 27%。成本 50%。',lang);
  const check=async selector=>{
    const sizes=await page.locator(selector).evaluateAll(els=>els.map(el=>[el.offsetWidth,el.offsetHeight]));
    expect(sizes.length).toBeGreaterThan(0);
    for(const [w,h] of sizes){expect(w,selector).toBeGreaterThanOrEqual(44);expect(h,selector).toBeGreaterThanOrEqual(44)}
  };
  await page.click('[data-action=lessonAll]');await check('[data-num="goto:4"]');await page.click('[data-num="goto:4"]');
  await page.keyboard.press('Tab');
  const ring=async selector=>expect(await page.locator(selector).first().evaluate(el=>{
    const css=getComputedStyle(el),span=document.createElement('span');el.parentNode.append(span);span.style.color='var(--info)';
    const ok=css.outlineColor===getComputedStyle(span).color&&css.outlineWidth==='2px';span.remove();return ok;
  })).toBe(true);
  await ring('.num-opt');
  await page.keyboard.press('Space');await page.click('[data-num=edit]');await ring('#num-a');
  await check('.num-block .seg button');
  await page.fill('#num-a','9'.repeat(300));
  await page.click('[data-num=save]');await check('[data-num=again]');
  expect((await page.locator('.lesson .stat').textContent()).length).toBeLessThan(100);
  expect((await files(page))['index.html']).toContain('overflow-wrap:anywhere');
  await page.click('[data-num=again]');await page.click('[data-num=reselect]');
  await page.evaluate(()=>go('publish'));await page.click('.pkg-download');await check('#modal button');
});

for(const lang of ['zh','en'])test('sample export marks only the unconfirmed result, never metadata '+lang,async ({page})=>{
  await openApp(page);
  await page.evaluate(lang=>{state.lang=lang;loadSample();go('publish')},lang);
  await page.click('.pkg-download');
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('[data-num=export]')]);
  const zip=unzip(fs.readFileSync(await dl.path()));
  const mark=lang==='zh'?'[待补数字]':'[number needed]';
  expect(zip['index.html']).toContain('<div class="stat">'+mark+'</div>');
  for(const name of ['talk.md','storyboard.md']){
    const lines=zip[name].split('\n').filter(line=>line.includes(mark));
    expect(lines.length).toBeGreaterThan(0);
    for(const line of lines)expect(line).toMatch(/四周|三天缩短到四小时|four-week|three days became four hours/);
  }
});
