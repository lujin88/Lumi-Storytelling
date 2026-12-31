const {test,expect}=require('@playwright/test');
const {openApp,clickSample,reachNotes}=require('./helpers');

async function imageFile(page,color){
  const data=await page.evaluate(color=>{
    const canvas=document.createElement('canvas');
    canvas.width=160;canvas.height=100;
    const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,160,100);
    return canvas.toDataURL().split(',')[1];
  },color);
  return {name:'slide.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')};
}
async function editor(page){
  await openApp(page,{http:true});await clickSample(page);
  await page.click('#sidebar [data-page="build"]');
  if(await page.locator('[data-action="lessonAll"]').count())await page.click('[data-action="lessonAll"]');
  await page.click('[data-action="deckZoom:1"]');
}
const add='[data-photo-index="-1"]';
test('manage, describe and restore slide images on another browser profile',async({page,browser})=>{
  await editor(page);
  const red=await imageFile(page,'tomato'),blue=await imageFile(page,'navy');
  await page.setInputFiles(add,red);await expect(page.locator('.photo-item')).toHaveCount(1);
  const title=await page.evaluate(()=>getScenes()[1][state.lang]);
  await expect(page.locator('.photo-item img')).toHaveAttribute('alt',title);
  await expect(page.locator('.photo-item small')).toContainText('800');
  await page.setInputFiles(add,red);await expect(page.locator('.photo-item')).toHaveCount(2);
  await page.setInputFiles('[data-photo-index="1"]',blue);
  await expect.poll(()=>page.evaluate(async()=> (await portableProject()).scenes[1].photos[1].data.split(',')[1])).toBe(blue.buffer.toString('base64'));
  await page.locator('[data-photo-alt="1"]').fill('Blue slide');await page.locator('[data-photo-alt="1"]').blur();
  await page.locator('[data-photo-op="up"]').last().click();
  await expect(page.locator('[data-photo-alt="0"]')).toHaveValue('Blue slide');
  expect(await page.evaluate(()=>localStorage.getItem('lumi-workbench-v1'))).not.toContain('base64');
  const pending=page.waitForEvent('download');
  await page.evaluate(()=>buildPackage(['index.html','lumi-project.json']));
  const zip=await (await pending).path();
  const fresh=await browser.newPage();
  try{
    await openApp(fresh,{http:true});await reachNotes(fresh);
    await fresh.setInputFiles('#fileInput',{name:'project.zip',mimeType:'application/zip',buffer:require('fs').readFileSync(zip)});
    await expect.poll(()=>fresh.evaluate(()=>getScenes()[1].photos?.length)).toBe(2);
    expect(await fresh.evaluate(()=>photos(getScenes()[1]).map(p=>p.alt))).toEqual(['Blue slide','']);
    const html=await fresh.evaluate(()=>presentationExport());
    expect(html).toContain(blue.buffer.toString('base64'));expect(html).toContain(red.buffer.toString('base64'));expect(html).not.toContain('blob:');
    await fresh.evaluate(()=>openZoom(1));await fresh.locator('[data-photo-op="remove"]').first().click();
    await expect(fresh.locator('.photo-item')).toHaveCount(1);
  }finally{await fresh.close()}
});
test('invalid type and storage failure are visible and preserve the slide',async({page})=>{
  await editor(page);
  await page.setViewportSize({width:390,height:844});
  const addButton=page.locator('[data-photo-pick]');
  const box=await addButton.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.setInputFiles(add,{name:'fake.png',mimeType:'image/png',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')});
  await expect(page.locator('.photo-error')).toContainText('PNG');
  await page.evaluate(()=>{photoStore=async()=>{throw new DOMException('Full','QuotaExceededError')}});
  await page.setInputFiles(add,await imageFile(page,'blue'));
  await expect(page.locator('.photo-error')).toContainText('存储');await expect(page.locator('.photo-item')).toHaveCount(0);
});
test('old shared image migrates to the cover',async({page})=>{
  await openApp(page,{http:true});
  const file=await imageFile(page,'gold');
  await page.evaluate(data=>importWithPhotos({generatedImage:data,scenes:[{zh:'封面'},{zh:'摘要'}]},'old'),'data:image/png;base64,'+file.buffer.toString('base64'));
  await expect.poll(()=>page.evaluate(()=>getScenes().map(s=>photos(s).length))).toEqual([1,0]);
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>photoURLs.size)).toBe(1);
});

test('a missing local image is identified in the editor and blocks incomplete downloads',async({page})=>{
  await editor(page);
  await page.setInputFiles(add,await imageFile(page,'green'));
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.evaluate(()=>photoStore('readwrite',store=>store.clear()));
  await page.reload();await page.evaluate(()=>openZoom(1));
  await expect(page.locator('.photo-item [role="alert"]')).toContainText('无法读取');
  expect(await page.evaluate(()=>portableProject().then(()=>false,()=>true))).toBe(true);
});

test('keyboard reorder keeps focus with the moved image',async({page})=>{
  await editor(page);
  for(const color of ['red','blue']){
    await page.setInputFiles(add,await imageFile(page,color));
    await expect(page.locator('.photo-item')).toHaveCount(color==='red'?1:2);
  }
  await page.locator('[data-photo-op="up"]').last().press('Enter');
  await expect(page.locator('.photo-item').first().locator('[data-photo-op="down"]')).toBeFocused();
});

test('a late import never replaces a newer one, and leaves no staged image behind',async({page})=>{
  await openApp(page,{http:true});await reachNotes(page);
  const data='data:image/png;base64,'+(await imageFile(page,'green')).buffer.toString('base64');
  // Hold the older import after its first image is stored.
  await page.evaluate(()=>{
    const original=savePhoto;
    savePhoto=async(...args)=>{const photo=await original(...args);window.staged=photo;await new Promise(resolve=>window.resume=resolve);return photo};
  });
  const file=(name,value)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
  await page.setInputFiles('#fileInput',file('old.json',{brief:'old',scenes:[{zh:'旧',photos:[{data}]}]}));
  await page.waitForFunction(()=>window.resume);
  expect(await page.evaluate(()=>photoStore('readonly',store=>store.count()))).toBe(1);
  await page.evaluate(()=>handleFile(new File([JSON.stringify({brief:'new',scenes:[{zh:'新'}]})],'new.json')));
  await expect.poll(()=>page.evaluate(()=>state.brief)).toBe('new');
  await page.evaluate(()=>window.resume());
  await expect.poll(()=>page.evaluate(()=>photoStore('readonly',store=>store.count()))).toBe(0);
  expect(await page.evaluate(()=>[state.brief,state.uploadedFile,getScenes()[0].zh,photoURLs.has(window.staged.id)])).toEqual(['new','new.json','新',false]);
});

test('a slow ZIP cannot replace a project opened after it',async({page})=>{
  await openApp(page,{http:true});
  const result=await page.evaluate(async()=>{
    const zip=new File([zipBlob({'lumi-project.json':JSON.stringify({brief:'old',scenes:[{zh:'旧'}]})})],'old.zip');
    const original=readZipEntries;let resume;
    readZipEntries=async file=>{const entries=await original(file);await new Promise(resolve=>resume=resolve);return entries};
    const old=importProjectZip(zip);
    while(!resume)await new Promise(resolve=>setTimeout(resolve));
    importWithPhotos({brief:'new',scenes:[{zh:'新'}]},'new');resume();await old;
    return [state.brief,state.uploadedFile];
  });
  expect(result).toEqual(['new','new']);
});

test('choosing an unsupported file does not cancel a running import',async({page})=>{
  await openApp(page,{http:true});
  const data='data:image/png;base64,'+(await imageFile(page,'green')).buffer.toString('base64');
  await page.evaluate(data=>{
    importWithPhotos({brief:'project',scenes:[{zh:'页',photos:[{data}]}]},'project');
    handleFile(new File(['x'],'notes.docx'));
  },data);
  await expect.poll(()=>page.evaluate(()=>state.brief)).toBe('project');
});

test('legacy GIF cover stays portable while new GIF uploads are refused',async({page})=>{
  await editor(page);
  const gif='R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  await page.setInputFiles(add,{name:'old.gif',mimeType:'image/gif',buffer:Buffer.from(gif,'base64')});
  await expect(page.locator('.photo-error')).toContainText('PNG');
  await page.evaluate(data=>importWithPhotos({generatedImage:data,scenes:[{zh:'封面'}]},'old'),'data:image/gif;base64,'+gif);
  await expect.poll(()=>page.evaluate(async()=> (await portableProject()).scenes[0].photos?.[0]?.data)).toBe('data:image/gif;base64,'+gif);
});

test('all ZIP entries retain the project that started the export',async({page})=>{
  await editor(page);await page.setInputFiles(add,await imageFile(page,'orange'));
  await expect(page.locator('.photo-item')).toHaveCount(1);
  const entries=await page.evaluate(async()=>{
    getScenes()[1].zh='Original slide';state.brief='Original project';
    let resume;
    const gate=new Promise(resolve=>resume=resolve),original=readPhoto;
    readPhoto=async p=>{await gate;return original(p)};
    let zip;saveFile=blob=>{zip=blob};
    const exporting=buildPackage(['index.html','storyboard.md','lumi-project.json']);
    restoreProjectData({brief:'Other project',scenes:[{zh:'Other slide'}]},'other');
    resume();await exporting;return Object.fromEntries(await readZipEntries(zip));
  });
  for(const body of Object.values(entries)){
    expect(body).toContain('Original slide');expect(body).toContain('data:image/png;base64,');expect(body).not.toContain('Other slide');
  }
});

test('a legacy GIF cover in this browser migrates on load and exports',async({page})=>{
  const gif='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  await openApp(page,{http:true,storage:{'lumi-workbench-v1':JSON.stringify({brief:'old',generatedImage:gif,scenes:[{zh:'封面'},{zh:'摘要'}]})}});
  await expect.poll(()=>page.evaluate(()=>getScenes().map(s=>photos(s).length))).toEqual([1,0]);
  expect(await page.evaluate(()=>state.generatedImage)).toBe(null);
  expect(await page.evaluate(()=>presentationExport())).toContain(gif);
  expect(await page.evaluate(async()=>(await portableProject()).scenes[0].photos[0].data)).toBe(gif);
});

test('a legacy cover that is really SVG is refused',async({page})=>{
  await openApp(page,{http:true});
  const svg='data:image/gif;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');
  await page.evaluate(data=>importWithPhotos({brief:'svg',generatedImage:data,scenes:[{zh:'封面'}]},'old'),svg);
  await expect(page.locator('#toast')).toContainText('PNG');
  expect(await page.evaluate(async()=>[state.brief,await photoStore('readonly',store=>store.count())])).toEqual(['',0]);
});

test('removing an image during an export does not leave a gap in it',async({page})=>{
  await editor(page);
  for(const color of ['red','blue']){
    await page.setInputFiles(add,await imageFile(page,color));
    await expect(page.locator('.photo-item')).toHaveCount(color==='red'?1:2);
  }
  const count=await page.evaluate(async()=>{
    const pending=portableProject();
    document.querySelectorAll('[data-photo-op="remove"]')[1].click();
    return (await pending).scenes[1].photos.filter(p=>p.data).length;
  });
  expect(count).toBe(2);
  await expect(page.locator('.photo-item')).toHaveCount(1);
});

/** Lowest contrast between each text element in `root` and the pixels actually painted behind it. */
async function worstContrast(page,root){
  const texts=page.locator(root).locator('.slide-index,h2,p');
  await expect.poll(()=>page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getTiming().iterations!==Infinity).length)).toBe(0);
  const boxes=await texts.evaluateAll(els=>els.map(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const r=range.getBoundingClientRect(),c=getComputedStyle(el);
    return {name:el.className||el.tagName,x:r.x,y:r.y,w:r.width,h:r.height,color:c.color,opacity:+c.opacity};
  }));
  const hide=await page.addStyleTag({content:'.slide-index,.slide h2,.slide p{-webkit-text-fill-color:transparent!important;text-shadow:none!important}'});
  const shot=(await page.screenshot()).toString('base64');
  await hide.evaluate(el=>el.remove());
  return page.evaluate(async({boxes,shot})=>{
    const img=new Image();img.src='data:image/png;base64,'+shot;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
    const lum=rgb=>rgb.slice(0,3).map(v=>v/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    return Object.fromEntries(boxes.map(b=>{
      const fg=b.color.match(/[\d.]+/g).map(Number),alpha=(fg[3]??1)*b.opacity;
      const px=ctx.getImageData(Math.max(0,b.x),Math.max(0,b.y),b.w,b.h).data;let worst=21;
      for(let i=0;i<px.length;i+=28){
        const bg=[px[i],px[i+1],px[i+2]],a=lum(bg),t=lum(bg.map((v,k)=>fg[k]*alpha+v*(1-alpha)));
        worst=Math.min(worst,(Math.max(a,t)+.05)/(Math.min(a,t)+.05));
      }
      return [b.name,worst];
    }));
  },{boxes,shot});
}
const solid=(page,fill,w=1600,h=900)=>page.evaluate(({fill,w,h})=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;
  if(fill){const x=c.getContext('2d');x.fillStyle=fill;x.fillRect(0,0,w,h)}
  return c.toDataURL();
},{fill,w,h});
const asFile=data=>({name:'image.png',mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});

for(const [name,fill,w,h,count=1] of [['pure white','#fff'],['transparent',null],['white portrait','#fff',600,1600],['second white','#fff',1600,900,2]])test('text stays readable on a slide with a '+name+' image',async({page})=>{
  await editor(page);
  await page.evaluate(()=>{myStyles=[{id:'light',name:'Light',accent:'#f7f5f0',bg:'light',font:'sans'}];openZoom(0)});
  for(let n=1;n<=count;n++){
    await page.setInputFiles(add,asFile(await solid(page,fill,w,h)));
    await expect(page.locator('.photo-item')).toHaveCount(n);
  }
  const deck=await page.context().newPage();
  for(const source of ['empty','guizang','zara','style:light']){
    await page.evaluate(v=>{state.visualSource=v;openZoom(0);$('#modal').scrollTop=0},source);
    for(const [text,ratio] of Object.entries(await worstContrast(page,'#modal .slide')))expect(ratio,`${source} preview ${text}`).toBeGreaterThanOrEqual(4.5);
    const html=await page.evaluate(()=>presentationExport());
    for(const [width,height] of [[1920,1080],[390,844]]){
      await deck.setViewportSize({width,height});await deck.setContent(html);
      for(const [text,ratio] of Object.entries(await worstContrast(deck,'#slide-0')))expect(ratio,`${source} export ${width} ${text}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('text stays readable over a white style background',async({page})=>{
  await editor(page);
  const white=await solid(page,'#fff');
  await page.evaluate(img=>{myStyles=[{id:'w',name:'White',accent:'#f7f5f0',bg:'light',font:'sans',img}];state.visualSource='style:w';getScenes()[1].type='image';openZoom(0)},white);
  const html=await page.evaluate(()=>presentationExport()),deck=await page.context().newPage();
  for(const [text,ratio] of Object.entries(await worstContrast(page,'#modal .slide')))expect(ratio,'preview '+text).toBeGreaterThanOrEqual(4.5);
  for(const [width,height] of [[1920,1080],[1280,720],[390,844]]){
    await deck.setViewportSize({width,height});await deck.setContent(html);
    for(const id of ['#slide-0','#slide-1']){
      await deck.locator(id).evaluate(el=>el.scrollIntoView());
      for(const [text,ratio] of Object.entries(await worstContrast(deck,id)))expect(ratio,`${width} ${id} ${text}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('no text on an exported slide is smaller than 22px at 1920',async({page})=>{
  await editor(page);
  await page.setInputFiles(add,await imageFile(page,'teal'));await expect(page.locator('.photo-item')).toHaveCount(1);
  const html=await page.evaluate(()=>presentationExport()),deck=await page.context().newPage();
  await deck.setViewportSize({width:1920,height:1080});await deck.setContent(html);
  const small=await deck.evaluate(()=>[...document.querySelectorAll('section *')].filter(el=>[...el.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&parseFloat(getComputedStyle(el).fontSize)<22).map(el=>el.outerHTML.slice(0,80)));
  expect(small).toEqual([]);
});

test('a photo fills the slide; portrait, square and cut-out images stay whole on a filled slide',async({page})=>{
  await editor(page);
  const deck=await page.context().newPage();await deck.setViewportSize({width:1920,height:1080});
  for(const [w,h,fill,fit] of [[1600,900,'#c33','cover'],[1200,900,'#c33','cover'],[600,1600,'#c33','whole'],[500,500,'#c33','whole'],[1600,900,null,'cutout']]){
    await page.evaluate(()=>{getScenes()[1].photos=[];openZoom(1)});
    await page.setInputFiles(add,asFile(await solid(page,fill,w,h)));await expect(page.locator('.photo-item')).toHaveCount(1);
    expect(await page.evaluate(()=>getScenes()[1].photos[0].fit)).toBe(fit);
    await deck.setContent(await page.evaluate(()=>presentationExport()));
    for(const [where,root] of [[page,'#modal .slide'],[deck,'#slide-1']]){
      const got=await where.locator(root).evaluate(el=>{
        const s=el.getBoundingClientRect(),near=(a,b)=>Math.abs(a-b)<2;
        const fills=x=>{const r=x.getBoundingClientRect();return near(r.left,s.left)&&near(r.right,s.right)&&near(r.top,s.top)&&r.bottom>=s.bottom-2};
        const back=el.querySelector('.slide-gallery'),photo=back.querySelector('img:not(.slide-blur)'),whole=el.querySelector('.slide-whole');
        const text=Math.max(...[...el.querySelectorAll('.slide-index,h2,p')].map(x=>x.getBoundingClientRect().right));
        return {back:fills(back),photo:photo?fills(photo)&&getComputedStyle(photo).objectFit:null,whole:whole?getComputedStyle(whole).objectFit==='contain'&&whole.getBoundingClientRect().right<=s.right&&whole.getBoundingClientRect().left>=text:null};
      });
      expect(got,`${w}x${h} ${root}`).toEqual(fit==='cover'?{back:true,photo:'cover',whole:null}:{back:true,photo:null,whole:true});
    }
  }
  // The choice survives a reload, which cleans the saved project.
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>getScenes()[1].photos[0].fit)).toBe('cutout');
});

test('image actions look enabled, delete looks destructive, titles wrap evenly',async({page})=>{
  await editor(page);
  await page.setInputFiles(add,await imageFile(page,'teal'));await expect(page.locator('.photo-item')).toHaveCount(1);
  for(const dark of [false,true]){
    await page.evaluate(dark=>document.documentElement.classList.toggle('dark',dark),dark);
    const read=()=>page.evaluate(()=>{
      const probe=document.createElement('i');document.body.append(probe);
      const token=v=>{probe.style.color=`var(${v})`;return getComputedStyle(probe).color};
      const look=el=>{const c=getComputedStyle(el);return [c.backgroundColor,c.color,c.borderTopColor,c.opacity]};
      const out={picks:[...document.querySelectorAll('[data-photo-pick]')].map(look),want:[token('--surface'),token('--ink'),token('--line'),'1'],remove:getComputedStyle(document.querySelector('[data-photo-op="remove"]')).color,danger:token('--danger')};
      probe.remove();return out;
    });
    await expect.poll(async()=>{const r=await read();return r.picks.every(p=>String(p)===String(r.want))&&r.remove===r.danger}).toBe(true);
  }
  await expect(page.locator('#modal .slide h2')).toHaveCSS('text-wrap-style','balance');
});
