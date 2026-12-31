const {test,expect}=require('@playwright/test');
const {openApp,clickSample}=require('./helpers');

const TITLE='#modal [data-zoom-text="title"]',BODY='#modal [data-zoom-text="body"]',FIELD='#zoomInput';
const UNDO='#modal .deck-zoom [data-zoom-undo]';
async function openSlides(page,{lang='en',width=1440,height=900}={}){
  await page.setViewportSize({width,height});
  const errors=await openApp(page,{http:true,storage:{'lumi-workbench-v1':JSON.stringify({lang})}});await clickSample(page);
  await page.evaluate(()=>{go('build');state.lessonAll=true;render()});
  return errors;
}
async function openSlide(page,i=1,options){
  const errors=await openSlides(page,options);
  await page.locator(`#content [data-action="deckZoom:${i}"]`).click();
  await expect(page.locator(TITLE)).toBeVisible();
  return errors;
}
const scene=(page,i=1)=>page.evaluate(i=>{const s=getScenes()[i];return {title:s[state.lang],body:s[state.lang+'p'],ev:s.ev,edited:!!s.userEdited}},i);
// Where the text box and every word sit on screen.
const place=(page,sel)=>page.locator(sel).evaluate(el=>{
  const r=el.getBoundingClientRect(),node=el.firstChild,range=document.createRange(),at=b=>[b.x,b.y,b.width,b.height].map(Math.round);
  return [at(r),...[...node.data.matchAll(/\S+/g)].map(m=>{range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);return at(range.getBoundingClientRect())})];
});
async function replace(page,text){await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type(text)}

for(const where of ['list','slide'])test(`editing slide text in the ${where} keeps a script the user rewrote`,async({page})=>{
  await openSlides(page);
  await page.evaluate(()=>{state.script={en:'MY OWN SCRIPT',zh:'generated'};state.scriptEdited={en:true};persist()});
  if(where==='list')await page.locator('#content .deck-row').nth(1).locator('[data-deck-field="title"]').click();
  else{await page.locator('#content [data-action="deckZoom:1"]').click();await page.locator(TITLE).click()}
  await replace(page,'A new title');
  await page.keyboard.press('Escape');
  expect((await scene(page)).title).toBe('A new title');
  const read=()=>page.evaluate(()=>[scriptText(),JSON.parse(localStorage.getItem('lumi-workbench-v1')).script]);
  expect(await read()).toEqual(['MY OWN SCRIPT',{en:'MY OWN SCRIPT'}]);
  // A generated script still follows the slides.
  expect(await page.evaluate(()=>{state.scriptEdited={};deckCommit();return scriptText()})).toContain('A new title');
});

test('click a title and type on the slide: nothing moves, every copy follows',async({page})=>{
  const errors=await openSlides(page);
  // The same slide without editing, to prove that editing never moves the text.
  await page.evaluate(()=>{window.__dress=dressZoom;dressZoom=()=>{};openZoom(1)});
  const plain=[await place(page,'#modal .slide h2'),await place(page,'#modal .slide p')];
  await page.evaluate(()=>{dressZoom=window.__dress;openZoom(1)});
  await page.locator(TITLE).hover();
  expect(await page.locator(TITLE).evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('dashed');
  await page.locator(TITLE).click();
  expect(await page.locator(TITLE).evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('solid');
  expect([await place(page,TITLE),await place(page,BODY)]).toEqual(plain);
  await expect(page.locator(UNDO)).toBeHidden();
  await replace(page,'Typed <b>on</b> the slide');
  // Already saved and in the thumbnail while typing.
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('lumi-workbench-v1')).scenes[1].en)).toBe('Typed <b>on</b> the slide');
  await expect(page.locator('#content .deck-row').nth(1).locator('.deck-scale h2')).toHaveText('Typed <b>on</b> the slide');
  await page.keyboard.press('Enter');
  await expect(page.locator(BODY)).toBeFocused();
  await replace(page,'First point');await page.keyboard.press('Enter');await page.keyboard.type('Second point');
  await page.keyboard.press('Escape');
  expect(await scene(page)).toMatchObject({title:'Typed <b>on</b> the slide',body:'First point\nSecond point',edited:true});
  const row=page.locator('#content .deck-row').nth(1);
  await expect(row.locator('.deck-title')).toHaveText('Typed <b>on</b> the slide');
  await expect(row.locator('[data-deck-field="pt"]')).toHaveText(['First point','Second point']);
  await expect(row.locator('[data-deck-field="pt"]').first()).toHaveAttribute('contenteditable','plaintext-only');
  await page.click('#modal [data-action="deckZoom:2"]');await page.click('#modal [data-action="deckZoom:1"]');
  await expect(page.locator(TITLE)).toHaveText('Typed <b>on</b> the slide');
  const html=await page.evaluate(()=>presentationExport());
  expect(html).toContain('Typed &lt;b&gt;on&lt;/b&gt; the slide');expect(html).toContain('First point\nSecond point');
  // The export starts from slideHTML, so no editing markup leaks into it.
  expect(await page.evaluate(html=>new DOMParser().parseFromString(html,'text/html').querySelectorAll('.slide [contenteditable],.slide [data-zoom-text],section [data-zoom-undo]').length,html)).toBe(0);
  expect(errors).toEqual([]);
});

test('Esc ends editing and keeps the words; a second Esc closes the slide',async({page})=>{
  await openSlide(page);
  await page.locator(TITLE).click();await replace(page,'Kept after Esc');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal')).toHaveJSProperty('open',true);
  await expect(page.locator(TITLE)).not.toBeFocused();
  await expect(page.locator(TITLE)).toHaveText('Kept after Esc');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal')).toHaveJSProperty('open',false);
  expect((await scene(page)).title).toBe('Kept after Esc');
});

test('Undo steps back one edit at a time, across slides, and ends when the slide closes',async({page})=>{
  await openSlide(page);
  const before=[await scene(page,1),await scene(page,2)];
  await page.locator(TITLE).click();await replace(page,'One');await page.keyboard.press('Escape');
  // Opening and leaving a field without a change is not a step.
  await page.locator(BODY).click();await page.keyboard.press('Escape');
  await page.click('#modal [data-action="deckZoom:2"]');
  await page.locator(BODY).click();await replace(page,'Two');
  await page.locator(UNDO).click();
  expect(await scene(page,2)).toEqual(before[1]);
  await expect(page.locator(BODY)).toHaveText(before[1].body);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator(TITLE)).toHaveText(before[0].title);
  expect(await scene(page,1)).toEqual(before[0]);
  await expect(page.locator('#content .deck-row').nth(1).locator('.deck-title')).toHaveText(before[0].title);
  await expect(page.locator(UNDO)).toBeHidden();
  await page.locator(TITLE).click();await replace(page,'Three');
  await page.click('#modal .close');
  await expect(page.locator('#modal')).toHaveJSProperty('open',false);
  await page.evaluate(()=>new Promise(requestAnimationFrame));
  await page.locator('#content [data-action="deckZoom:1"]').click();
  await expect(page.locator(TITLE)).toHaveText('Three');await expect(page.locator(UNDO)).toBeHidden();
});

test('Enter and Esc that belong to a Chinese input method do not end editing',async({page})=>{
  await openSlide(page,1,{lang:'zh'});
  await page.locator(TITLE).click();
  for(const key of ['Enter','Escape']){
    expect(await page.locator(TITLE).evaluate((el,key)=>el.dispatchEvent(new KeyboardEvent('keydown',{key,isComposing:true,bubbles:true,cancelable:true})),key)).toBe(true);
    await expect(page.locator(TITLE)).toBeFocused();
  }
  const cdp=await page.context().newCDPSession(page);
  await page.keyboard.press('ControlOrMeta+a');
  await cdp.send('Input.imeSetComposition',{text:'新标题',selectionStart:3,selectionEnd:3});
  await cdp.send('Input.insertText',{text:'新标题'});
  await page.keyboard.press('Escape');
  expect((await scene(page)).title).toBe('新标题');
});

test('emptied text can be clicked and written again; pasted line breaks stay out of a title',async({page})=>{
  await openSlide(page);
  for(const [sel,label] of [[BODY,'Add text'],[TITLE,'Add title']]){
    await page.locator(sel).click();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.press('Backspace');await page.keyboard.press('Escape');
    expect(await page.locator(sel).evaluate(el=>getComputedStyle(el,'::before').content)).toBe(`"${label}"`);
  }
  expect(await scene(page)).toMatchObject({title:'',body:''});
  const box=await page.locator(BODY).boundingBox();
  await page.mouse.click(box.x+20,box.y+8);await expect(page.locator(BODY)).toBeFocused();
  await page.keyboard.type('Back again');
  await page.locator(TITLE).click();
  await page.evaluate(()=>document.execCommand('insertText',false,'Two\nlines'));
  await page.keyboard.press('Escape');
  expect(await scene(page)).toMatchObject({title:'Two lines',body:'Back again'});
  await expect(page.locator(TITLE)).toHaveText('Two lines');
});

test('the big number follows the title and opens it; an image-only slide has no text to edit',async({page})=>{
  await openSlide(page);
  await page.selectOption('[data-deck-type="1"]','number');
  await page.locator('#modal .stat').click();
  await expect(page.locator(TITLE)).toBeFocused();
  await replace(page,'Cut from 5 days to 2 days');
  await expect(page.locator('#modal .stat')).toHaveText('5 → 2 days');
  await page.selectOption('[data-deck-type="1"]','image');
  await expect(page.locator('#modal [data-zoom-text]')).toHaveCount(0);
});

test('saving alt text while moving to the title does not interrupt editing',async({page})=>{
  await openSlide(page);
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1600;c.height=900;return c.toDataURL().split(',')[1]});
  await page.setInputFiles('[data-photo-index="-1"]',{name:'a.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('.photo-alt-chip').click();await page.keyboard.type('A dark image');
  await page.locator(TITLE).click();
  await expect(page.locator(TITLE)).toBeFocused();
  await replace(page,'Still typing');
  await expect(page.locator('#modal .slide img:not(.slide-blur)')).toHaveAttribute('alt','A dark image');
  expect((await scene(page)).title).toBe('Still typing');
});

for(const lang of ['en','zh'])test(`on a 390 phone the text opens in a 16px field and the slide follows (${lang})`,async({page})=>{
  const errors=await openSlide(page,1,{lang,width:390,height:844});
  const before=await scene(page),slide=await page.locator('#modal .deck-zoom').boundingBox();
  for(const sel of [TITLE,BODY]){
    const target=await page.locator(sel).evaluate(el=>{const r=el.getBoundingClientRect(),a=getComputedStyle(el,'::after'),k=r.height/el.offsetHeight;return r.height+(-parseFloat(a.top)-parseFloat(a.bottom))*k});
    expect(target).toBeGreaterThanOrEqual(44);
  }
  await page.locator(TITLE).click();
  await expect(page.locator(FIELD)).toBeFocused();
  await expect(page.locator(FIELD)).toHaveValue(before.title);
  expect(await page.locator(FIELD).evaluate(el=>getComputedStyle(el).fontSize)).toBe('16px');
  // The label lines up with Undo and Done.
  const [label,done]=await Promise.all(['#zoomLabel','[data-zoom-done]'].map(sel=>page.locator(sel).boundingBox()));
  expect([label.y,label.height]).toEqual([done.y,done.height]);
  const long=lang==='zh'?'手机上改的一个很长很长的标题，需要换行才能放得下，也不能把页面撑宽':'A much longer title typed on the phone that has to wrap and must not widen the page';
  await replace(page,long);
  await expect(page.locator(TITLE)).toHaveText(long);
  const fits=()=>page.evaluate(()=>{const m=document.querySelector('#modal'),s=document.querySelector('.zoom-sheet'),r=s.getBoundingClientRect();return {page:document.documentElement.scrollWidth-innerWidth,modal:m.scrollWidth-m.clientWidth,sheet:s.scrollWidth-s.clientWidth,left:r.left,right:r.right,bottom:r.bottom,clear:r.top>=document.querySelector('#modal .deck-zoom').getBoundingClientRect().bottom,small:[...s.querySelectorAll('button')].filter(b=>b.offsetParent&&b.offsetHeight<44).length}});
  const ok={page:0,modal:0,sheet:0,left:0,right:390,bottom:844,clear:true,small:0};
  expect(await fits()).toEqual(ok);
  expect(await page.locator('#modal .deck-zoom').boundingBox()).toEqual(slide);
  // Tapping the other text moves the field there without closing it.
  await page.locator(BODY).click();
  await expect(page.locator(FIELD)).toHaveValue(before.body);await expect(page.locator(FIELD)).toBeFocused();
  await replace(page,'1');await page.keyboard.press('Enter');await page.keyboard.type('2');
  expect(await fits()).toEqual(ok);
  await page.locator('.zoom-sheet [data-zoom-undo]').click();
  await expect(page.locator(FIELD)).toHaveValue(before.body);await expect(page.locator(FIELD)).toBeFocused();
  await page.locator('[data-zoom-done]').click();
  await expect(page.locator('.zoom-sheet')).toHaveCount(0);
  await expect(page.locator(BODY)).toBeFocused();
  expect(await scene(page)).toMatchObject({title:long,body:before.body});
  // Keyboard: Enter opens the field, Esc keeps the words and returns to the slide text.
  await page.keyboard.press('Enter');await replace(page,'Kept');await page.keyboard.press('Escape');
  await expect(page.locator('.zoom-sheet')).toHaveCount(0);await expect(page.locator('#modal')).toHaveJSProperty('open',true);
  expect((await scene(page)).body).toBe('Kept');
  expect(errors).toEqual([]);
});

test('on a short phone screen the slide scrolls clear of the field',async({page})=>{
  await openSlide(page,1,{width:390,height:400});
  await page.locator(BODY).click();
  expect(await page.evaluate(()=>document.querySelector('.zoom-sheet').getBoundingClientRect().top-document.querySelector('#modal .deck-zoom').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(-1);
});

test('keyboard focus can move from the phone field to Undo and Done without closing it',async({page})=>{
  await openSlide(page,1,{width:390,height:844});
  const before=await scene(page),sheet=page.locator('.zoom-sheet'),done=page.locator('[data-zoom-done]'),undo=sheet.locator('[data-zoom-undo]');
  await page.locator(TITLE).click();await replace(page,'Changed');
  await page.keyboard.press('Shift+Tab');await expect(done).toBeFocused();
  await page.keyboard.press('Shift+Tab');await expect(undo).toBeFocused();
  // Undo hides after the last step; it must not be focused then, or the browser drops the focus.
  await undo.evaluate(b=>{window.__focusedWhenHidden=[];const set=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'hidden').set;Object.defineProperty(b,'hidden',{configurable:true,set(v){if(v)window.__focusedWhenHidden.push(document.activeElement===b);set.call(b,v)}})});
  await page.keyboard.press('Enter');
  expect(await page.evaluate(()=>__focusedWhenHidden)).not.toContain(true);
  await expect(page.locator(FIELD)).toBeFocused();await expect(page.locator(FIELD)).toHaveValue(before.title);
  // Done and Esc end editing from the buttons too, and the popup stays open.
  for(const key of ['Enter','Escape']){
    await replace(page,key);await page.keyboard.press('Shift+Tab');await expect(done).toBeFocused();
    await page.keyboard.press(key);
    await expect(sheet).toHaveCount(0);await expect(page.locator(TITLE)).toBeFocused();
    await expect(page.locator('#modal')).toHaveJSProperty('open',true);
    expect((await scene(page)).title).toBe(key);
    await page.keyboard.press('Enter');await expect(page.locator(FIELD)).toBeFocused();
  }
  // Leaving from a button to something outside the field closes it.
  await page.keyboard.press('Shift+Tab');await expect(done).toBeFocused();
  await page.locator('#modal .close').focus();
  await expect(sheet).toHaveCount(0);expect(await page.evaluate(()=>zoomEdit)).toBe(null);
});

test('crossing the phone width switches how text is edited without rebuilding the popup',async({page})=>{
  await openSlide(page);
  await page.evaluate(()=>{window.__kept=[...document.querySelectorAll('#modal>*,#modal .slide,#modal .photo-add')]});
  const state=()=>page.evaluate(()=>{const z=document.querySelector('#modal .deck-zoom');return {kept:__kept.every(el=>el.isConnected),fits:Math.abs(z.querySelector('.slide').getBoundingClientRect().width-z.clientWidth)<1,sheet:!!document.querySelector('.zoom-sheet'),roles:[...document.querySelectorAll('[data-zoom-text]')].map(el=>[el.getAttribute('role'),el.isContentEditable,el.getAttribute('tabindex')])}});
  const wide={kept:true,fits:true,sheet:false,roles:Array(2).fill(['textbox',true,null])},phone={...wide,roles:Array(2).fill(['button',false,'0'])};
  await page.locator(TITLE).click();await replace(page,'Typed wide');
  await page.setViewportSize({width:390,height:844});
  await expect.poll(state).toEqual(phone);
  expect((await scene(page)).title).toBe('Typed wide');
  await page.locator(TITLE).click();await replace(page,'Typed narrow');
  await page.setViewportSize({width:1440,height:900});
  await expect.poll(state).toEqual(wide);
  expect((await scene(page)).title).toBe('Typed narrow');
  await page.locator(TITLE).click();await expect(page.locator(TITLE)).toBeFocused();
  await page.locator(UNDO).click();await expect(page.locator(TITLE)).toHaveText('Typed wide');
});

test('opening another project forgets slide text undo',async({page})=>{
  await openSlide(page);
  await page.locator(TITLE).click();await replace(page,'Old project');
  expect(await page.evaluate(()=>{resetWorking();return [zoomEdit,zoomUndo]})).toEqual([null,[]]);
});
