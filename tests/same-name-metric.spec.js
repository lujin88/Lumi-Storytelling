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
    await page.click('[data-num=save]');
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
    await page.locator('.num-opt').last().click();await page.click('[data-num=save]');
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
  await page.click('[data-num=save]');
  await page.evaluate(()=>{inlineSet('outcome','Completion was 71%.');state.mapStale=true;go('publish')});
  await page.click('.pkg-download');
  await expect(page.locator('#numRemind')).toBeVisible();
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('[data-num=export]')]);
  const zip=unzip(fs.readFileSync(await dl.path()));
  expect(zip['index.html']).toContain('<div class="stat">[number needed]</div>');
  expect(Object.values(JSON.parse(zip['lumi-project.json']).numberChoices)).toEqual([{status:'pending',lang:'en',previous:'42%'}]);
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
  await page.click('[data-num=save]');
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
  ['完成率为 30% 至 50% 之间。'],['完成率在 30% 至 50%。'],['完成率范围 30% 至 50%。'],['Retention typically ranges from 40% to 60%.'],['完成率为 30% 到 50% 之间。','30–50%'],['Retention is between 40% and 60%.','40–60%'],
  ['三成'],['五分之一'],['五家新客户'],['两页'],['a third'],['doubled'],['15xyz'],['八艘船'],
])test('whole quantity or source-only edit: '+text,async ({page})=>{
  await build(page,text);
  if(expected){
    await expect(page.locator('#numOut b')).toHaveText(expected);
    await page.click('[data-num=save]');
    await expect(page.locator('.lesson .stat')).toHaveText(expected);
  }else{
    await expect(page.locator('[data-num=yes]')).toHaveCount(0);
    await expect(page.locator('.num-src')).toContainText(text);
    await expect(page.locator('.lesson h1')).toBeFocused();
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
  await page.keyboard.press('Space');await page.locator('#num-a').focus();await ring('#num-a');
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

for(const lang of ['zh','en']){
  const zh=lang==='zh',initial=zh?'完成率 42%。':'Completion 42%.',body=initial.replace('42','71');
  const rewrite=async page=>page.evaluate(([lang,body])=>{
    appendTranscript(body);
    applyStep3({slides:[{index:4,title:lang==='zh'?'结果':'Result',body}]},lang);render();
  },[lang,body]);
  test('a voice rewrite cannot revive the original choice via a translation '+lang,async ({page})=>{
    await build(page,initial,lang);await page.click('[data-num=save]');
    await rewrite(page);
    await page.evaluate(()=>go('publish'));await page.click('.pkg-download');
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('[data-num=export]')]);
    const zip=unzip(fs.readFileSync(await dl.path()));
    expect(JSON.parse(zip['lumi-project.json']).numberChoices).toEqual({});
    await page.reload();
    expect(await page.evaluate(()=>['en','zh'].map(L=>{state.lang=L;return sceneStat(getScenes()[4])}))).toEqual(['[number needed]','[待补数字]']);
  });
  for(const manual of [false,true])test('full narration after voice edit, manual='+manual+' '+lang,async ({page})=>{
    await build(page,initial,lang);
    await page.evaluate(([L,text])=>{
      state.scriptMode='full';
      applySlides({slides:[{id:'outcome',title:'Result',points:[text],say:text}]},L,{outcome:text});render();
    },[lang,initial]);
    await page.click('[data-num=save]');
    await page.evaluate(([L,text,manual])=>{
      const s=getScenes()[4];s[L+'s']=text;s[L+'sd']=!manual;
    },[lang,initial,manual]);
    await rewrite(page);await page.click('[data-num=save]');
    const zip=await files(page);
    expect(zip['index.html']).toContain('<div class="stat">71%</div>');
    expect(zip['storyboard.md']).toContain('71%');
    if(manual){
      expect(zip['talk.md']).toContain('42%');
      expect(zip['talk.md']).toContain(zh?'请核对讲稿':'Check the numbers');
    }else{
      expect(zip['talk.md']).toContain('71%');expect(zip['talk.md']).not.toContain('42%');
      expect(JSON.parse(zip['lumi-project.json']).scenes[4][lang+'s']).toBeFalsy();
    }
  });
}

test('a stale paraphrase explains both versions and offers a local rebuild after reload',async ({page})=>{
  await build(page,'Completion was 42%.','en');
  await page.evaluate(()=>{applySlides({slides:[{id:'outcome',title:'Result',points:['Completion 42%']}]},'en',{outcome:'Completion was 42%.'});render()});
  await page.click('[data-num=save]');
  await page.evaluate(()=>{inlineSet('outcome','Completion was 71%.');state.mapStale=true;go('publish')});
  await files(page);await page.reload();await page.evaluate(()=>go('build'));
  await expect(page.locator('.num-block')).toContainText('Completion was 42%');
  await expect(page.locator('.num-block')).toContainText('Completion was 71%');
  await expect(page.locator('[data-num=yes]')).toHaveCount(0);
  await page.click('[data-num=refresh]');await page.click('[data-num=save]');
  await expect(page.locator('.lesson .stat')).toHaveText('71%');
});

for(const value of ['1.5 million users','1.5 million'])test('multipliers stay attached: '+value,async ({page})=>{
  await build(page,'We reached '+value+'.','en');
  await expect(page.locator('#numOut b')).toHaveText(value);
});
test('ordinary Chinese words starting with 一 are not numbers',async ({page})=>{
  await build(page,'团队一致认可。一定。一般。一起。一直。一样。');
  expect(await page.evaluate(()=>resultNumbers.pending())).toEqual([]);
});

for(const key of ['Enter','Space'])test('browse manual choices without activation until '+key,async ({page})=>{
  await build(page,'结果是五成。留存 42%。完成三成。');
  const opts=page.locator('.num-opt');
  await opts.nth(1).focus();
  for(const [nav,i] of [['ArrowUp',0],['End',2],['Home',0],['ArrowLeft',2]]){
    await page.keyboard.press(nav);await expect(opts.nth(i)).toBeFocused();
    await expect(page.locator('#num-a')).toHaveCount(0);
    await expect(page.locator('.num-opt[aria-checked=true]')).toHaveCount(0);
  }
  await page.keyboard.press(key);await expect(page.locator('.lesson h1')).toBeFocused();await page.locator('#num-a').focus();
  await page.keyboard.press('Escape');await expect(opts.last()).toBeFocused();
});

test('prefilled fields preserve the complete quantity across random unit boundaries',async ({page})=>{
  await build(page,'200 毫秒。');
  await expect(page.locator('#numOut b')).toHaveText('200 毫秒');
  const failures=await page.evaluate(()=>{
    let seed=118;
    const choose=xs=>xs[(seed=Math.imul(seed,1664525)+1013904223>>>0)%xs.length];
    const slide=getScenes()[4],bad=[];
    for(let i=0;i<1600;i++){
      const n=choose(['3','50','1.5','200','1,250']),space=choose(['',' ','  ']);
      const unit=choose(['%','毫秒','milliseconds','days','分钟','million users','k','家','']);
      const rest=choose(['','',' foo',' 多条','/5',' out of 5',' 15 秒','xyz',' 盒']);
      const prefix=i<800?choose(['是','达到 ','is ','by ','reached ','了']):choose(['几','数','上','第','几乎','iOS ','top ','several ','a few ','HK$','RMB ','负 ','正 ','- ','+ ','少于','低于','高于','超过','不超过','至少','最多','约','近','不到','将近','小于','大于','minus ','negative ','under ','over ','below ','above ','less than ','more than ','at least ','at most ','up to ','nearly ','about ','around ','approx. ','<','>','≤','≥','~','±']);
      const qty=n+space+unit;
      slide.zhp='结果 '+prefix+qty+rest+'。';
      const panel=document.createElement('div');panel.innerHTML=resultNumbers.panel(slide,4).html;
      const yes=panel.querySelector('#numOut b');
      if(yes&&(i>=800||rest||!unit||unit==='家'||yes.textContent.replace(/\s/g,'')!==qty.replace(/\s/g,'')))bad.push(slide.zhp);
    }
    return bad;
  });
  expect(failures).toEqual([]);
});

for(const text of ['A third of users came back.','A quarter of the backlog is gone.','复购多了近 3 成。','签下 5 家客户。','每次排查从 3 小时 20 分钟降到 15 分钟。','1/3 的用户当天就回来了。','省下 2 万 5 千元。','评分是 4.8 / 5。','Calls now last 2 hours 15 minutes.','4 out of 5 users finished.','评审意见减少到 100 多条。','35% 和 6','12 days / month','10 万 5 千元。']){
  test('ambiguous quantities require manual entry '+text,async ({page})=>{
    await build(page,text);
    await expect(page.locator('[data-num=yes]')).toHaveCount(0);
    await expect(page.locator('.num-src')).toHaveText(text);
    await expect(page.locator('#num-a')).toHaveValue('');
  });
}

for(const lang of ['zh','en'])test('step 5 distinguishes pending numbers from missing material '+lang,async ({page})=>{
  await openApp(page);
  await page.evaluate(L=>{state.lang=L;loadSample();state.purpose='report';go('publish')},lang);
  expect(await page.evaluate(()=>publishSignals().ready)).toBe(false);
  await expect(page.locator('.lesson h1')).toContainText(lang==='zh'?'还有 1 个结果数字没确认':'1 unconfirmed result number');
  await expect(page.locator('.lesson h1')).not.toContainText('缺素材');
});

test('generated numeric conclusions stay neutral before confirmation, after choosing another and after skip',async ({page})=>{
  const text='审批时间从 10 天降到 5 天。开发时间从 8 天降到 3 天。';
  await build(page,text);
  await page.evaluate(text=>{
    applySlides({slides:[{id:'outcome',title:'开发时间缩短到 3 天',bridge:'结果是开发只要 3 天',say:'最终只要 3 天。',points:[text]}]},'zh',{outcome:text});
    render();
  },text);
  for(const status of ['pending','confirmed','skipped']){
    if(status==='confirmed'){await page.locator('.num-opt').first().click();await page.click('[data-num=save]')}
    if(status==='skipped'){await page.click('[data-num=again]');await page.click('[data-num=no]')}
    for(const mode of ['outline','full']){
      await page.evaluate(mode=>state.scriptMode=mode,mode);
      const zip=await files(page);
      for(const name of ['talk.md','storyboard.md','index.html'])expect(zip[name]).not.toMatch(/开发时间缩短到 3 天|结果是开发只要 3 天|最终只要 3 天/);
    }
  }
});

test('legacy automatic titles reset, unknown or edited authorship keeps the words pending',async ({page})=>{
  await build(page,'完成率 42%。');
  for(const authored of [false,true,null]){
    const got=await page.evaluate(authored=>{
      const data=projectData(),s=data.scenes[4];delete data.numberChoices;delete s.resultChecked;
      s.zh='完成率达到 42%';if(authored===null)delete s.userEdited;else s.userEdited=authored;
      restoreProjectData(data,'legacy.zip');return [getScenes()[4].zh,sceneStat(getScenes()[4])];
    },authored);
    expect(got).toEqual([authored===false?'项目带来的变化':'完成率达到 42%','[待补数字]']);
  }
});

test('markdown distinguishes a compact comparison from real tags',async ({page})=>{
  await build(page,'a<b。R&D <img src=x onerror=alert(1)>。');
  const zip=await files(page);
  for(const name of ['talk.md','storyboard.md']){
    expect(zip[name]).toContain('a<b');expect(zip[name]).toContain('R&D &lt;img');expect(zip[name]).not.toContain('<img');
  }
});

for(const [text,value,lang] of [
  ['收益为负 35%。','负 35%','zh'],['R&D took < 3 days.','< 3 days','en'],['耗时不超过 3 天。','不超过 3 天','zh'],
  ['It took approx. 3 days.','approx. 3 days','en'],['变化为 − 15%。','− 15%','zh'],
])test('qualified values require an explicit entry before download '+text,async ({page})=>{
  await build(page,text,lang);
  await expect(page.locator('[data-num=yes]')).toHaveCount(0);
  await expect(page.locator('.num-src')).toContainText(text);
  await page.fill('#num-a',value);await page.click('[data-num=save]');
  const zip=await files(page);
  const hero=await page.evaluate(html=>new DOMParser().parseFromString(html,'text/html').querySelector('.stat').textContent,zip['index.html']);
  expect(hero).toBe(value);
  expect(Object.values(JSON.parse(zip['lumi-project.json']).numberChoices)[0].stat).toBe(value);
  for(const name of ['talk.md','storyboard.md'])expect(zip[name]).toContain(text);
});

for(const value of ['-35%','负35%','+35%','−35%'])test('signed quantity requires entry and survives download '+value,async ({page})=>{
  await build(page,'收益为'+value+'。');
  await expect(page.locator('[data-num=yes]')).toHaveCount(0);
  await page.fill('#num-a',value);await page.click('[data-num=save]');
  const zip=await files(page);
  expect(zip['index.html']).toContain('<div class="stat">'+value+'</div>');
  expect(Object.values(JSON.parse(zip['lumi-project.json']).numberChoices)[0].stat).toBe(value);
  for(const name of ['talk.md','storyboard.md'])expect(zip[name]).toContain(value);
});

test('further and unified are words, while one step remains a quantity',async ({page})=>{
  await build(page,'我们进一步改进了流程。团队统一意见。');
  expect(await page.evaluate(()=>resultNumbers.pending())).toEqual([]);
  expect(await page.evaluate(()=>resultNumbers.hasAmount('只需一步。'))).toBe(true);
});

for(const lang of ['en','zh'])test('rewrite keeps the title neutral and warns only in the edited script '+lang,async ({page})=>{
  const zh=lang==='zh',title=zh?'完成率达到 71%':'Completion reached 71%',body=zh?'完成率 71%。':'Completion was 71%.';
  await build(page,'Completion 42%.',lang);await page.click('[data-num=save]');
  await page.evaluate(([L,title,body])=>{
    state.scriptMode='outline';state.scriptEdited[L]=true;state.script[L]='Manual 42%';
    applyStep3({slides:[{index:4,title,body}]},L);render();
  },[lang,title,body]);
  const pending=await files(page);
  expect(pending['index.html']).not.toContain(title);
  expect(pending['storyboard.md']).toContain(zh?'[待补数字]':'[number needed]');
  expect(await page.evaluate(()=>getScenes()[4][state.lang])).toBe(zh?'项目带来的变化':'What changed');
  await page.click('[data-num=save]');
  const zip=await files(page),warning=zh?'请核对讲稿':'Check the numbers';
  expect(zip['talk.md']).toContain(warning);expect(zip['talk.md']).toContain('Manual 42%');
  expect(zip['storyboard.md']).not.toContain(warning);expect(zip['storyboard.md']).toContain(body);
});

test('unknown introductions, deltas and adjacent values never expose a partial candidate',async ({page})=>{
  await build(page,'完成率 42%。');
  const cases=['访问量涨了几十倍。','活动吸引了几百人。','节省了数百万元。','参与的有上千人。','A few hundred users.','We reached several thousand people.','NPS rose 8 points to 52 points.','Churn fell 2% to 5%.','Usage grew by 20% to 60%.','NPS 提高 8 个百分点升到 52%。','Between launch and now, usage grew 20% and 30%.','上线第二天，投诉就停了。','第 3 周，全员用上了新流程。','Adopted by iOS 17 users.','We are in the top 5%.','同比是负 5%。','退货率变化 - 3%。','Growth was minus 5%.','Margin is - 5%.','误差控制在 ±5%。','收入 HK$3 million。','It brought in HK$3 million.','Revenue is RMB 3 million.','Call time is 2 hours, 15 minutes.','每周省 3 hrs，30 mins。','时长 2 小时\n15 分钟。','It took up to 3 days.'];
  const bad=await page.evaluate(cases=>cases.filter(text=>{
    const s=getScenes()[4];s.zhp=text;
    const cs=resultNumbers.info(s,4).cs;
    return cs.length!==1||!cs[0].manual||cs[0].src.replace(/\s/g,'')!==text.replace(/\s/g,'');
  }),cases);
  expect(bad).toEqual([]);
});

for(const lang of ['zh','en']){
  const zh=lang==='zh';
  test('manual card keeps the quote in the blank editor '+lang,async ({page})=>{
    const text=zh?'访问量涨了几十倍。':'It reached several thousand users.';
    await build(page,text,lang);
    await expect(page.locator('[data-num=use], [data-num=edit]')).toHaveCount(0);
    await expect(page.locator('.lesson h1')).toHaveText(zh?'填上你的结果数字。':'Add your result number.');
    await expect(page.locator('.num-block .num-src')).toHaveText(text);
    await expect(page.locator('#num-a')).toHaveValue('');
  });
  test('keep authored slide and confirm again after editing notes '+lang,async ({page})=>{
    await build(page,'Completion was 71%.',lang);
    await page.evaluate(()=>{const s=getScenes()[4];s[state.lang]='My title';s[state.lang+'p']='Completion 71%.';s.userEdited=true;render()});
    await page.click('[data-num=save]');
    await page.evaluate(()=>{inlineSet('outcome','Completion was 71%. Extra detail.');render()});
    await page.click('[data-num=keep]');
    await expect(page.locator('[data-num=save]')).toBeVisible();
    await page.click('[data-num=save]');
    const zip=await files(page);
    expect(zip['storyboard.md']).toContain('My title');expect(zip['storyboard.md']).toContain('Completion 71%.');
    expect(zip['index.html']).toContain('<div class="stat">71%</div>');
  });
  test('each drafted slide uses its own evidence and full narration speaks a change '+lang,async ({page})=>{
    const text=zh?'开发从 8 天降到 3 天。':'Time fell from 8 days to 3 days.';
    await build(page,text,lang);
    await page.evaluate(text=>{
      const L=state.lang;state.scriptMode='full';
      applySlides({slides:[{id:'outcome',title:'Result',points:[text],say:text},{id:'wisdom',title:text,points:[text],bridge:text,say:text}]},L,{outcome:text,wisdom:'Discuss first.'});
      render();
    },text);
    await page.click('[data-num=save]');
    const zip=await files(page);
    expect(zip['talk.md']).toContain(zh?'我的结果是从 8 天到 3 天。':'My result went from 8 days to 3 days.');
    expect(zip['talk.md']).not.toContain('→');
    expect(JSON.stringify(JSON.parse(zip['lumi-project.json']).scenes[5])).not.toContain(text);
  });
}

for(const lang of ['zh','en']){
  const zh=lang==='zh';
  test('review is mandatory even when prefilled, with a focus-safe return from the list '+lang,async ({page})=>{
    await page.setViewportSize({width:390,height:844});
    const line=zh?'完成率达到 35%。':'Completion reached 35%.';
    await build(page,line+(zh?'成本降到 8 元。':' Costs fell to 8 days.'),lang);
    const list=page.locator('.num-opt'),h=page.locator('.lesson h1');
    await expect(list).toHaveCount(2);
    await expect(page.locator('[data-num=yes],[data-num=use]')).toHaveCount(0);
    await list.first().press('Enter');await expect(h).toBeFocused();
    await expect(h).toHaveText(zh?'看一下，这个数字对吗？':'Is this number right?');
    await expect(page.locator('.num-src')).toHaveText(line);
    await expect(page.locator('[data-num=save]')).toHaveText(zh?'放到页面上':'Put it on the slide');
    await expect(page.locator('[data-num=no]')).toHaveText(zh?'不用':'Skip');
    await page.keyboard.press('Enter');await page.keyboard.press('Enter');
    await expect(page.locator('#numOut b')).toHaveText('35%');
    await page.click('[data-num=cancel]');await expect(list.first()).toBeFocused();
    await list.first().press('Space');await expect(h).toBeFocused();
    const a=page.locator('#num-a');await a.fill('37');
    for(const props of [{isComposing:true},{keyCode:229}])await a.dispatchEvent('keydown',{key:'Enter',...props});
    await expect(page.locator('#numOut b')).toHaveText('37%');
    expect(JSON.parse((await files(page))['lumi-project.json']).numberChoices).toEqual({});
    for(const size of await page.locator('.num-block button,.num-block input').evaluateAll(els=>els.map(e=>Math.min(e.offsetWidth,e.offsetHeight))))expect(size).toBeGreaterThanOrEqual(44);
    await a.press('Enter');await expect(page.locator('.lesson .stat')).toHaveText('37%');
  });
  test('keep my slide avoids a false script warning '+lang,async ({page})=>{
    await build(page,'Completion was 42%.',lang);
    await page.evaluate(()=>{const s=getScenes()[4];s[state.lang+'p']='Completion 42%.';render()});
    await page.click('[data-num=save]');
    await page.evaluate(()=>{const s=getScenes()[4];s[state.lang+'s']='My words 42%';s[state.lang+'sd']=false;state.scriptMode='full';inlineSet('outcome','Completion was 42%. Added context.');render()});
    await page.click('[data-num=keep]');await page.click('[data-num=save]');
    const talk=(await files(page))['talk.md'];
    expect(talk).toContain('My words 42%');expect(talk).not.toMatch(/请核对讲稿|Check the numbers/);
  });
}

for(const text of ['未达到 35%。','完成率不是 35%。','耗时并没有从 8 天降到 3 天。','Max. 3 days.','Min. 3 days.','ca. 3 days.','Response time was max. 3 days.','Retention was 40% vs. 35%.','est. 40%.','avg. 3 days.']){
  test('complete quotation with no prefill or implicit confirmation '+text,async ({page})=>{
    await build(page,text,/^[a-z]/i.test(text)?'en':'zh');
    await expect(page.locator('.num-src')).toHaveText(text);
    await expect(page.locator('#num-a')).toHaveValue('');
    await expect(page.locator('[data-num=yes],[data-num=use]')).toHaveCount(0);
    const zip=await files(page);
    expect(zip['index.html']).toMatch(/class="stat">\[(待补数字|number needed)\]/);
    expect(JSON.parse(zip['lumi-project.json']).numberChoices).toEqual({});
    expect(zip['storyboard.md']).toContain(text);
  });
}

for(const [source,wrong] of [['收益为负 35%。','收益为 35%。'],['耗时不超过 3 天。','耗时是 3 小时。'],['用户表示认可。','从八天降到三天。'],['Positive feedback.','Time fell from eight days to three days.'],['Happy users.','Wait was five days.']]){
  test('the model cannot replace evidence with '+wrong,async ({page})=>{
    await build(page,source,/^[A-Z]/.test(source)?'en':'zh');
    await page.evaluate(([source,wrong])=>{
      applySlides({slides:[{id:'outcome',title:wrong,points:[wrong],bridge:wrong,say:wrong}]},state.lang,{outcome:source,wisdom:wrong});render();
    },[source,wrong]);
    expect(await page.evaluate(()=>getScenes()[4][state.lang+'p'])).toBe(source);
    await expect(page.locator('#numOut b')).toHaveCount(0);
    for(const name of ['index.html','talk.md','storyboard.md'])expect((await files(page))[name]).not.toContain(wrong);
  });
}

test('other pages retain their own quantities and drop only borrowed results, without duplicating points',async ({page})=>{
  await build(page,'从 8 天降到 3 天。完成率 4%。一个例子。');
  const got=await page.evaluate(()=>{
    const own='砍掉 4 个步骤。',outcome=state.found.outcome.text;
    applySlides({slides:[{id:'wisdom',title:'砍掉4个步骤',points:[own,'四个步骤','four steps','One lesson','No one','一个例子','1 个试点','从八天降到三天。'],bridge:'降到 3 天',say:'完成率 4%'}]},'zh',{wisdom:own,outcome});
    const s=getScenes()[5];return [s.zh,s.zhp,s.zhb,s.zhs||''];
  });
  expect(got).toEqual(['砍掉4个步骤','砍掉 4 个步骤。\n四个步骤\nfour steps\nOne lesson\nNo one\n一个例子\n[待补] 个试点','','']);
});

for(const lang of ['zh','en'])test('decision draft flags invented figures on screen and in the five-file package '+lang,async ({page})=>{
  const zh=lang==='zh',source=zh?'改成人工确认，砍掉四个步骤。':'We removed four steps.',
    invented=zh?'错误少了 60%，节省 200 万元':'Errors fell 60%, saving 200 dollars',
    marked=zh?'错误少了 [待补]%，节省 [待补] 万元':'Errors fell [Needed]%, saving [Needed] dollars',
    own=zh?'砍掉4个步骤':'Removed 4 steps';
  await build(page,'Retention reached 60 days.',lang);
  await page.evaluate(({source,invented,own})=>{
    state.found.decision={text:source};state.scenes=null;
    applySlides({slides:[{id:'decision',title:own,points:[invented,own],bridge:invented,say:invented}]},state.lang,storyValues());
    state.selected=3;render();
  },{source,invented,own});
  await expect(page.locator('.lesson .deck-body')).toContainText(marked);
  await expect(page.locator('.lesson .deck-body')).toContainText(own);
  const zip=await files(page);
  expect(Object.keys(zip).sort()).toEqual(['design-system.md','index.html','lumi-project.json','storyboard.md','talk.md']);
  for(const [name,body] of Object.entries(zip)){
    expect(body,name).not.toContain(invented);
    // The design specification contains only visual directions, not slide copy.
    if(name==='design-system.md')continue;
    expect(body,name).toContain(marked);expect(body,name).toContain(own);
  }
  const decision=JSON.parse(zip['lumi-project.json']).scenes[3];
  expect(decision[lang+'b']).toBe(marked);expect(decision[lang+'s']).toBe(marked);
});

for(const [outcome,claim] of [
  ['Completion 42%.','We trained 900 users.'],
  ['时间从 8 分钟降到 3 分钟。','Time fell from 8 minutes to 3 minutes.'],
  ['从十二天降到十一天。','Time fell from twelve days to eleven days.'],
])test('unverified wisdom claims never reach exported prose: '+claim,async ({page})=>{
  await build(page,outcome,'en');
  const slide=await page.evaluate(({claim,outcome})=>{
    const wisdom='Discuss first.';
    state.found.wisdom={text:wisdom};state.scenes=null;state.scriptMode='full';
    applySlides({slides:[{id:'wisdom',title:claim,points:[wisdom,' '+wisdom,claim,'Then decide.',wisdom],say:claim,bridge:claim}]},'en',{wisdom,outcome});
    return getScenes()[5];
  },{claim,outcome});
  const marked=claim.includes('900')?'We trained [Needed] users.':'';
  expect(slide.enp).toBe(['Discuss first.',marked,'Then decide.'].filter(Boolean).join('\n'));
  expect(slide.enb).toBe(marked);expect(slide.ens||'').toBe(marked);
  const zip=await files(page);
  for(const [name,body] of Object.entries(zip)){
    expect(body,name).not.toContain(claim);
    if(marked&&name!=='design-system.md')expect(body,name).toContain(marked);
  }
});

for(const mode of ['manual','full','outline'])test('keeping the page preserves reading copies with a warning '+mode,async ({page})=>{
  await build(page,'Completion was 42%.','en');
  await page.evaluate(()=>{getScenes()[4].enp='Completion 42%.';render()});
  await page.click('[data-num=save]');
  await page.evaluate(mode=>{
    const s=getScenes()[4];s.ens=mode==='manual'?'My words 42%':'Auto 42%';s.ensd=mode!=='manual';
    state.scriptMode=mode==='manual'?'full':mode;
    inlineSet('outcome','Completion was 42%. Added context.');render();
  },mode);
  await page.click('[data-num=keep]');await page.fill('#num-a','76');await page.click('[data-num=save]');
  const zip=await files(page),talk=zip['talk.md'],outline=zip['storyboard.md'];
  expect(zip['index.html']).toContain('class="stat">76%');
  expect(outline).toContain('Completion 42%.');expect(outline).toContain('Check the numbers');
  if(mode==='manual'){
    expect(talk).toContain('My words 42%');expect(talk).toContain('Check the numbers');
  }else{
    expect(talk).toContain('Check the numbers');expect(talk).toContain('42%');
  }
});

test('shortened generated points retain the confirmed source sentence',async ({page})=>{
  await build(page,'Completion was 42%.','en');await page.click('[data-num=save]');
  await page.evaluate(()=>{applySlides({slides:[{id:'outcome',title:'Result',points:['42%'],say:'42%'}]},'en',storyValues());render()});
  await expect(page.locator('.lesson .stat')).toHaveText('42%');
  const zip=await files(page),project=JSON.parse(zip['lumi-project.json']);
  expect(project.scenes[4].enp).toBe('Completion was 42%.');
  expect(project.numberChoices[project.scenes[4].slideId]).toMatchObject({src:'Completion was 42%.',stat:'42%'});
});

for(const lang of ['zh','en'])for(const path of ['live','reload','project']){
 test('kept text retains its previous number and clears review on correction '+lang+' '+path,async({page})=>{
  const sentence=lang==='zh'?'完成率为 42%。':'Completion was 42%.';
  const warning=lang==='zh'?'这页的文字里还有 42%，请核对。':'This slide still says 42%. Please check it.';
  await build(page,sentence,lang);await page.click('[data-num=save]');
  await page.evaluate(sentence=>{inlineSet('outcome',sentence.replace('42','76'));render();persist()},sentence);
  async function reopen(){
    if(path==='reload')await page.reload();
    if(path==='project'){
      const data=JSON.parse((await files(page))['lumi-project.json']);
      await page.evaluate(data=>{restoreProjectData(data,'lumi-project.json');document.querySelector('#modal').close()},data);
    }
    await page.evaluate(lang=>{Object.assign(state,{lang,selected:4,styleAsked:true,lessonAll:false});go('build')},lang);
  }
  await reopen();await page.click('[data-num=keep]');
  await page.fill('#num-a','76');await page.click('[data-num=save]');
  await reopen();
  await expect(page.locator('.lesson .stat')).toHaveText('76%');
  await expect(page.locator('[data-old-number]')).toHaveText(warning);
  await page.evaluate(()=>go('publish'));
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.pkg-download')]);
  const zip=unzip(fs.readFileSync(await dl.path()));
  await expect(page.locator('#toast')).toHaveText(lang==='zh'?'第 5 页的文字里还有 42%。':'Slide 5 still says 42%.');
  await page.evaluate(()=>{document.querySelector('#toast').hidden=true});
  await Promise.all([page.waitForEvent('download'),page.click('.pkg-download')]);
  await expect(page.locator('#toast')).toBeHidden();
  expect(zip['index.html']).toContain('class="stat">76%');
  expect(zip['design-system.md']).not.toContain('42%');
  const project=JSON.parse(zip['lumi-project.json']);
  expect(Object.values(project.numberChoices)[0]).toMatchObject({previous:'42%',stat:'76%'});
  expect(project.scenes[4][lang+'p']).toBe(sentence);
  for(const name of ['talk.md','storyboard.md'])expect(zip[name]).toMatch(/请核对讲稿|Check the numbers/);
  await page.evaluate(()=>go('build'));
  await page.locator('[data-deck-field=pt]').first().fill(sentence.replace('42','76'));
  await expect(page.locator('[data-old-number]')).toBeHidden();
  const updated=await files(page);
  expect(updated['index.html']).toContain('class="stat">76%');
  for(const name of ['talk.md','storyboard.md'])expect(updated[name]).not.toMatch(/42%|请核对讲稿|Check the numbers/);
 });
}
for(const skip of [false,true])test('automatic and authored references on other slides, skip='+skip,async({page})=>{
 await build(page,'完成率为 42%。');await page.click('[data-num=save]');
 await page.evaluate(()=>{
  const claim='完成率为 42%。';
  applySlides({slides:[{id:'wisdom',title:claim,points:['下一次、上一次、第一次、第一步、下一步、一个',claim],say:claim}]},'zh',{wisdom:'商量。',outcome:claim});
  const sc=getScenes();sc[3].userEdited=true;sc[3].zhp=claim;sc[4].zh=claim;render();
 });
 await page.click('[data-num=again]');
 if(skip)await page.click('[data-num=no]');
 else{await page.fill('#num-a','76');await page.click('[data-num=save]')}
 const zip=await files(page),sc=JSON.parse(zip['lumi-project.json']).scenes;
 expect(sc[3].zhp).toBe('完成率为 42%。');
 expect(sc[5].zhp).toContain('下一次、上一次、第一次、第一步、下一步、一个');
 for(const i of [4,5])for(const key of ['zh','zhp']){
   expect(sc[i][key]).toContain('42%');
 }
 await page.evaluate(()=>{state.selected=3;render()});
 await expect(page.locator('[data-old-number]')).toContainText('42%');
});

// Exercise actual downloads, including another save/reopen after acknowledgement.
async function reopenReview(page,path,lang){
 if(path==='reload')await page.reload();
 else{
  const json=(await files(page))['lumi-project.json'];
  await page.evaluate(json=>{restoreProjectData(JSON.parse(json),'lumi-project.json');document.querySelector('#modal').close()},json);
 }
 await page.evaluate(lang=>{Object.assign(state,{lang,selected:4,styleAsked:true,lessonAll:false});go('build')},lang);
}
const allProse=page=>page.evaluate(()=>getScenes().map(s=>Object.fromEntries(Object.entries(s).filter(([k])=>/^(en|zh)[pbsv]?$/.test(k)))));
for(const lang of ['zh','en'])for(const path of ['reload','project']){
 const zh=lang==='zh';
 for(const [kind,line,field,next,old] of [
  ['history',zh?'完成率为 42%。':'Completion was 42%.','a','76','42%'],
  ['change',zh?'耗时从 8 天降到 3 天。':'Time fell from 8 days to 3 days.','b','5',zh?'3 天':'3 days'],
  ['range',zh?'时间为 3 天到 5 天之间。':'Time is between 3 days and 5 days.','b','6',zh?'5 天':'5 days'],
  ['skip',zh?'完成率达到 42%，客户说终于敢用了。':'Completion reached 42%, customers felt confident.','','','42%'],
  ['plain',zh?'访谈了 42 人。':'We interviewed 42 people.','a','76','42'],
  ['word',zh?'耗时为三天。':'It was 三天。','a','五','三天']
 ]){
  test('review only '+[kind,lang,path].join(' '),async({page})=>{
   await build(page,line,lang);
   if(['skip','plain','word'].includes(kind)){
    await page.fill('#num-a',kind==='word'?'三':'42');
    await page.fill('#num-au',kind==='word'?'天':kind==='plain'?'':'%');
   }
   await page.click('[data-num=save]');
   await page.evaluate(({kind,lang,old})=>{
    const sc=getScenes(),s=sc[5],text=kind==='plain'?'第 42 版才通过':kind==='history'?'有 42% 的人反对过':old.replace(' ','');
    s.zh=s.zhp=s.zhs=s.zhb=text;s.en=s.enp=s.ens=s.enb=kind==='history'?'42% of people pushed back':text;
    sc[3][lang+'p']='误差 1.42%，142%，试了十三天。';
    if(kind==='history')sc[4][lang+'b']='另外 42% 的人没有回复';
    persist();
   },{kind,lang,old});
   const before=await allProse(page);
   for(const value of kind==='history'?[next,'89']:[next]){
    await page.click('[data-num=again]');
    if(!value)await page.click('[data-num=no]');
    else{await page.fill('#num-'+field,value);await page.click('[data-num=save]')}
   }
   expect(await allProse(page)).toEqual(before);
   await reopenReview(page,path,lang);
   expect(await allProse(page)).toEqual(before);
   const warnings=await page.evaluate(()=>getScenes().map(s=>resultNumbers.alerts(s)));
   expect(warnings[3]).toEqual([]);expect(warnings[4]).toEqual([old]);expect(warnings[5]).toEqual([old]);
   expect(await page.evaluate(()=>{state.lang=state.lang==='zh'?'en':'zh';const a=resultNumbers.alerts(getScenes()[5]);state.lang=state.lang==='zh'?'en':'zh';return a})).toEqual([old]);
   const zip=await files(page);
   expect(zip['storyboard.md']).toContain(line);
   expect(zip['talk.md']).toContain(line);
   if(kind==='skip'){
    await expect(page.locator('.lesson .stat')).toHaveCount(0);
    await page.click('[data-num=again]');await expect(page.locator('.num-src')).toHaveText(line);
   }
   if(kind==='history'){
    await expect(page.locator('.lesson .stat')).toHaveText('89%');
    await page.evaluate(()=>go('publish'));
    await Promise.all([page.waitForEvent('download'),page.click('.pkg-download')]);
    await expect(page.locator('#toast')).toContainText(zh?'第 5 页的文字里还有 42%。':'Slide 5 still says 42%.');
    await page.evaluate(()=>go('build'));
    for(const i of [4,5]){
     await page.evaluate(i=>{state.selected=i;render()},i);
     await page.getByRole('button',{name:zh?'知道了':'Got it',exact:true}).click();
     await expect(page.locator('[data-old-number]')).toHaveCount(0);
    }
    await reopenReview(page,path,lang);
    expect(await page.evaluate(()=>getScenes().flatMap(s=>resultNumbers.alerts(s)))).toEqual([]);
    await page.evaluate(()=>{go('publish');document.querySelector('#toast').hidden=true});
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.pkg-download')]);
    await expect(page.locator('#toast')).toBeHidden();
    const quiet=unzip(fs.readFileSync(await dl.path()));
    for(const name of ['storyboard.md','talk.md'])expect(quiet[name]).not.toMatch(/请核对讲稿|Check the numbers/);
   }
  });
 }
}

for(const lang of ['zh','en']){
 const zh=lang==='zh',line=zh?'完成率为 42%。':'Completion was 42%.',ack=zh?'知道了':'Got it';
 async function revise(page,value){
  await page.click('[data-num=again]');await page.fill('#num-a',value);await page.click('[data-num=save]');
 }
 for(const width of [320,390,768,1440])for(const all of [false,true]){
  test('reminder layout '+[lang,width,all?'all':'single'].join(' '),async({page})=>{
   await page.setViewportSize({width,height:width<720?844:1024});
   await build(page,line,lang);await page.click('[data-num=save]');
   await revise(page,'76');await revise(page,'89');
   await page.evaluate(all=>{
    const s=getScenes()[4];s[state.lang+'b']='76%';state.lessonAll=all;render();lumiHush();
   },all);
   const row=page.locator('[data-deck="4"]'),reviews=row.locator('[data-number-review]');
   for(const n of [2,1]){
    await expect(reviews).toHaveCount(n);
    await reviews.first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const title=await row.locator('.deck-title').boundingBox(),pts=await row.locator('.deck-points').boundingBox();
    let bottom=0;
    for(const el of await reviews.all()){
     const box=await el.boundingBox(),btn=await el.locator('button').boundingBox();
     expect(box.y).toBeGreaterThanOrEqual(bottom);
     bottom=box.y+box.height;
     expect(btn.y+btn.height).toBeLessThanOrEqual(bottom+0.5);
     expect(bottom).toBeLessThanOrEqual(Math.min(title.y,pts.y));
    }
    if(process.env.LUMI_LAYOUT_DIR)await page.screenshot({path:process.env.LUMI_LAYOUT_DIR+'/'+[lang,width,all?'all':'single',n].join('-')+'.png',animations:'disabled'});
    await reviews.first().getByRole('button',{name:ack,exact:true}).click();
   }
   await expect(reviews).toHaveCount(0);
  });
 }
 for(const [mode,text,a,b,unit] of [
  ['range',zh?'耗时为 3 到 5 天之间。':'Time was between 3 and 5 days.','3','5',zh?'天':'days'],
  ['change',zh?'耗时从 8 降到 3 天。':'Time fell from 8 to 3 days.','8','3',zh?'天':'days'],
  ['change',zh?'成绩从 60 提高到 80 分。':'It rose from 30 to 42%.',zh?'60':'30',zh?'80':'42',zh?'分':'%']
 ]){
  test('shared unit reminder '+text,async({page})=>{
   await build(page,text,lang);await page.click('[data-num="mode:'+mode+'"]');
   await page.fill('#num-a',a);await page.fill('#num-b',b);await page.fill('#num-au',unit);
   if(mode==='change')await page.fill('#num-bu',unit);
   await page.click('[data-num=save]');await revise(page,'2');
   await reopenReview(page,'reload',lang);
   await expect(page.locator('[data-old-number]')).toHaveText(zh?'数字改过了，请核对这页的文字。':'You changed the number. Please check the text on this slide.');
   const zip=await files(page);
   expect(zip['storyboard.md']).toContain(text);
   expect(zip['talk.md']).toMatch(/请核对讲稿|Check the numbers/);
   await page.getByRole('button',{name:ack,exact:true}).click();
   await reopenReview(page,'project',lang);
   await expect(page.locator('[data-old-number]')).toHaveCount(0);
   expect((await files(page))['storyboard.md']).not.toMatch(/请核对讲稿|Check the numbers/);
  });
 }
 for(const how of ['wrong','paste','typing'])test('original point only '+lang+' '+how,async({page})=>{
  await build(page,line,lang);await page.click('[data-num=save]');await revise(page,'76');
  if(how!=='wrong')await revise(page,'89');
  await page.evaluate(()=>{
   const sc=getScenes(),L=state.lang;
   sc[4][L+'p']+='\n'+(L==='zh'?'流失率为 76%。':'Churn was 76%.');
   sc[5][L+'p']='42%\n76%';sc[3][L+'p']='42% 2026 survey';persist()
  });
  await reopenReview(page,'project',lang);
  if(how!=='wrong')expect(await page.evaluate(()=>[3,5].map(i=>resultNumbers.alerts(getScenes()[i])))).toEqual([['42%'],['42%','76%']]);
  const pt=page.locator('[data-deck-field=pt]').first(),updated=line.replace('42',how==='wrong'?'35':'89');
  if(how==='typing'){await pt.fill('');await pt.pressSequentially(updated)}else await pt.fill(updated);
  await pt.blur();await reopenReview(page,'reload',lang);
  const zip=await files(page);
  if(how==='wrong'){
   expect(zip['index.html']).toContain(zh?'[待补数字]':'[number needed]');
   expect(Object.values(JSON.parse(zip['lumi-project.json']).numberChoices)).toEqual([]);
  }else{
   expect(zip['index.html']).toContain('class="stat">89%');
   expect(Object.values(JSON.parse(zip['lumi-project.json']).numberChoices)[0].src).toBe(updated);
   await expect(page.locator('[data-old-number]')).not.toContainText('42%');
  }
 });
}
