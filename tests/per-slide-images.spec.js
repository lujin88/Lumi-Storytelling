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
const card=(page,j)=>page.locator('.photo-item').nth(j);
async function choose(page,j,op){await card(page,j).locator('.photo-more').click();await card(page,j).locator(`[data-photo-op="${op}"]`).click()}
async function describe(page,j,text){await card(page,j).locator('.photo-alt-chip').click();await page.keyboard.type(text);await page.keyboard.press('Enter')}
async function addImages(page,...colors){
  const n=await page.locator('.photo-item').count();
  for(const [k,color] of colors.entries()){await page.setInputFiles(add,await imageFile(page,color));await expect(page.locator('.photo-item')).toHaveCount(n+k+1)}
}
const alts=page=>page.evaluate(()=>photos(getScenes()[1]).map(p=>p.alt));
test('manage, describe and restore slide images on another browser profile',async({page,browser})=>{
  await editor(page);
  const red=await imageFile(page,'tomato'),blue=await imageFile(page,'navy');
  await page.setInputFiles(add,red);await expect(page.locator('.photo-item')).toHaveCount(1);
  const title=await page.evaluate(()=>getScenes()[1][state.lang]);
  await expect(page.locator('.photo-item img')).toHaveAttribute('alt',title);
  await expect(page.locator('.photo-item .photo-note')).toContainText('800');
  await page.setInputFiles(add,red);await expect(page.locator('.photo-item')).toHaveCount(2);
  await page.setInputFiles('[data-photo-index="1"]',blue);
  await expect.poll(()=>page.evaluate(async()=> (await portableProject()).scenes[1].photos[1].data.split(',')[1])).toBe(blue.buffer.toString('base64'));
  await describe(page,1,'Blue slide');
  await choose(page,1,'up');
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
    await fresh.evaluate(()=>openZoom(1));await choose(fresh,0,'remove');
    await expect(fresh.locator('.photo-item')).toHaveCount(1);
  }finally{await fresh.close()}
});
test('invalid type and storage failure are visible and preserve the slide',async({page})=>{
  await editor(page);
  await page.setViewportSize({width:390,height:844});
  const addButton=page.locator('.photo-add');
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
  await card(page,1).locator('.photo-more').focus();
  const ids=await page.evaluate(()=>photos(getScenes()[1]).map(p=>p.id));
  // Replace, Alt text, Move left. Move right is disabled on the last image, so it is skipped.
  for(const key of ['Enter','ArrowDown','ArrowDown','Enter'])await page.keyboard.press(key);
  expect(await page.evaluate(()=>photos(getScenes()[1]).map(p=>p.id))).toEqual([...ids].reverse());
  await expect(card(page,0).locator('.photo-more')).toBeFocused();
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

for(const source of ['gallery','empty'])test(source+': no text on an exported slide is smaller than 22px at 1920',async({page})=>{
  await editor(page);
  await page.evaluate(v=>{state.visualSource=v;openZoom(0)},source);
  await page.setInputFiles(add,await imageFile(page,'teal'));await expect(page.locator('.photo-item')).toHaveCount(1);
  const html=await page.evaluate(()=>presentationExport()),deck=await page.context().newPage();
  await deck.setViewportSize({width:1920,height:1080});await deck.setContent(html);
  const small=await deck.evaluate(()=>[...document.querySelectorAll('section *')].filter(el=>[...el.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&parseFloat(getComputedStyle(el).fontSize)*(el.closest('.gallery-canvas')?.getBoundingClientRect().width/1280||1)<22).map(el=>el.outerHTML.slice(0,80)));
  expect(small).toEqual([]);
});

test('gallery: landscape, portrait and square images are shown whole beside the text',async({page})=>{
  await editor(page);
  await page.evaluate(()=>{state.visualSource='gallery'});
  const deck=await page.context().newPage();await deck.setViewportSize({width:1920,height:1080});
  for(const [w,h] of [[1600,600],[600,1600],[500,500]]){
    await page.evaluate(()=>{getScenes()[1].photos=[];openZoom(1)});
    await page.setInputFiles(add,asFile(await solid(page,'#c33',w,h)));await expect(page.locator('.photo-item')).toHaveCount(1);
    await deck.setContent(await page.evaluate(()=>presentationExport()));
    for(const [where,root] of [[page,'#modal .slide'],[deck,'#slide-1']]){
      const box=await where.locator(root).evaluate(el=>{
        const img=el.querySelector('.gallery-art img'),r=img.getBoundingClientRect(),s=el.getBoundingClientRect(),text=Math.max(...[...el.querySelectorAll('.slide-index,h2,p')].map(x=>x.getBoundingClientRect().right));
        return {fit:getComputedStyle(img).objectFit,inside:r.left>=s.left&&r.right<=s.right&&r.top>=s.top&&r.bottom<=s.bottom,clear:text<=r.left,filter:getComputedStyle(img).filter};
      });
      expect(box,`${w}x${h} ${root}`).toEqual({fit:'contain',inside:true,clear:true,filter:'none'});
    }
  }
});

test('empty: a photo fills the slide; portrait, square and cut-out images stay whole on a filled slide',async({page})=>{
  await editor(page);
  await page.evaluate(()=>{state.visualSource='empty'});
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
      const out={picks:[...document.querySelectorAll('.photo-add')].map(look),want:[token('--surface'),token('--ink'),token('--line'),'1'],remove:getComputedStyle(document.querySelector('[data-photo-op="remove"]')).color,danger:token('--danger')};
      probe.remove();return out;
    });
    await expect.poll(async()=>{const r=await read();return r.picks.every(p=>String(p)===String(r.want))&&r.remove===r.danger}).toBe(true);
  }
  await expect(page.locator('#modal .slide h2')).toHaveCSS('text-wrap-style','balance');
});

test('cards show only the image; the add card matches their size, and one image has no move actions',async({page})=>{
  await editor(page);
  await expect(page.locator('.photo-item')).toHaveCount(0);
  await expect(page.locator('.photo-add')).toHaveText(/添加图片PNG, JPG, WebP$/);
  await addImages(page,'red');
  await expect(card(page,0).locator('input[data-photo-alt]')).toBeHidden();
  await expect(card(page,0).locator('[data-photo-op]').first()).toBeHidden();
  await expect(page.locator('.photo-add small')).toHaveCount(0);
  await card(page,0).locator('.photo-more').click();
  await expect(card(page,0).locator('[role=menuitem]')).toHaveText(['替换','替代文字…','删除']);
  await page.keyboard.press('Escape');
  await addImages(page,'blue');
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:844});
    const [a,b]=await page.evaluate(()=>['.photo-frame','.photo-add'].map(q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.width,r.height]}));
    expect(Math.abs(a[0]-b[0])).toBeLessThan(1);expect(Math.abs(a[1]-b[1])).toBeLessThan(1);
    expect(await page.locator('#modal').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    // Both small controls answer across a full 44px square.
    for(const q of ['.photo-more','.photo-alt-chip'])expect(await card(page,1).locator(q).evaluate(el=>{
      el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return [[-21,-21],[21,-21],[-21,21],[21,21]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)===el);
    }),width+q).toBe(true);
  }
  await page.evaluate(()=>{state.lang='en';getScenes()[1].en='Title';openZoom(1)});
  await expect(card(page,1).locator('.photo-more')).toHaveAttribute('aria-label','Actions for image 2');
  await card(page,1).locator('.photo-more').click();
  await expect(card(page,1).locator('[role=menuitem]')).toHaveText(['Replace','Alt text…','Move left','Move right','Remove']);
  await expect(card(page,1).locator('[data-photo-op="down"]')).toBeDisabled();
});

test('Esc closes the image menu, not the slide, and returns focus',async({page})=>{
  await editor(page);await addImages(page,'red','blue');
  const more=card(page,1).locator('.photo-more'),menu=card(page,1).locator('.photo-menu');
  await more.focus();await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();await expect(more).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('End');await expect(menu.locator('[data-photo-op="remove"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();await expect(more).toBeFocused();await expect(page.locator('#modal')).toBeVisible();
  await more.click();await page.locator('#modal h3').first().click();await expect(menu).toBeHidden();
  await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden();
});

test('alt text is one click away: Enter saves, Esc cancels, clicking away keeps it',async({page})=>{
  await editor(page);await addImages(page,'red');
  const chip=card(page,0).locator('.photo-alt-chip'),field=card(page,0).locator('[data-photo-alt]');
  await expect(chip).toHaveText('+ 说明');
  await chip.click();await expect(field).toBeFocused();
  await page.keyboard.type('红色页面');await page.keyboard.press('Enter');
  await expect(field).toBeHidden();await expect(chip).toBeFocused();
  await expect(chip).toHaveText('ALT');await expect(chip).toHaveAttribute('title','红色页面');
  await expect(card(page,0).locator('img')).toHaveAttribute('alt','红色页面');
  await expect(page.locator('#modal .gallery-art img,#modal .slide-whole,#modal .slide-gallery img:not(.slide-blur)').first()).toHaveAttribute('alt','红色页面');
  await chip.click();await page.keyboard.type('不要');await page.keyboard.press('Escape');
  await expect(field).toBeHidden();await expect(page.locator('#modal')).toBeVisible();expect(await alts(page)).toEqual(['红色页面']);
  await choose(page,0,'alt');await expect(field).toHaveValue('红色页面');await field.fill('第二版');
  await page.locator('#modal h3').first().click();expect(await alts(page)).toEqual(['第二版']);
  // Adding an image while the field is open keeps the text too.
  await chip.click();await field.fill('');await addImages(page,'blue');
  expect(await alts(page)).toEqual(['','']);await expect(chip).toHaveText('+ 说明');
  await page.reload();expect(await alts(page)).toEqual(['','']);
});

test('a removed image can be put back in place, bytes and alt text included',async({page})=>{
  await editor(page);await addImages(page,'red','blue','green');await describe(page,1,'蓝');
  const before=await page.evaluate(async()=>(await portableProject()).scenes[1].photos);
  const stored=()=>page.evaluate(()=>photoStore('readonly',store=>store.count()));
  await choose(page,1,'remove');
  const undo=page.locator('[data-photo-undo]');
  await expect(undo).toBeFocused();await expect(page.locator('.photo-item')).toHaveCount(2);
  await expect.poll(stored).toBe(2);
  await undo.press('Enter');
  await expect(page.locator('.photo-item')).toHaveCount(3);await expect(card(page,1).locator('.photo-more')).toBeFocused();
  await expect(undo).toHaveCount(0);
  expect(await page.evaluate(async()=>(await portableProject()).scenes[1].photos)).toEqual(before);
  await page.reload();
  expect(await page.evaluate(async()=>(await portableProject()).scenes[1].photos)).toEqual(before);
  // Undo ends with the popup, and nothing stays in storage.
  await page.evaluate(()=>openZoom(1));await choose(page,1,'remove');await expect(undo).toBeVisible();
  await page.evaluate(()=>new Promise(done=>{$('#modal').addEventListener('close',done,{once:true});$('#modal .close').click()}));
  await expect(page.locator('#modal')).toBeHidden();await page.evaluate(()=>openZoom(1));
  await expect(undo).toHaveCount(0);await expect.poll(stored).toBe(2);
});

test('undo after a failed save keeps the offer, and never touches another project',async({page})=>{
  await editor(page);await addImages(page,'red');await choose(page,0,'remove');
  await expect.poll(()=>page.evaluate(()=>photoStore('readonly',store=>store.count()))).toBe(0);
  await page.evaluate(()=>{window.realStore=photoStore;photoStore=async()=>{throw new DOMException('Full','QuotaExceededError')}});
  await page.click('[data-photo-undo]');await expect(page.locator('.photo-error')).toContainText('存储');
  await page.evaluate(()=>{photoStore=window.realStore});
  await page.evaluate(()=>{const pending=undoRemovePhoto();restoreProjectData({brief:'other',scenes:[{zh:'一'},{zh:'二'}]},'other');return pending});
  expect(await page.evaluate(()=>getScenes().map(s=>photos(s).length))).toEqual([0,0]);
  await expect.poll(()=>page.evaluate(()=>photoStore('readonly',store=>store.count()))).toBe(0);
});

test('image problems are shown under their own card in the error style',async({page})=>{
  await editor(page);await addImages(page,'red');
  await page.setInputFiles(add,asFile(await solid(page,'#246')));await expect(page.locator('.photo-item')).toHaveCount(2);
  await expect(card(page,0).locator('.photo-note')).toContainText('800');await expect(card(page,1).locator('.photo-note')).toHaveCount(0);
  await page.evaluate(()=>photoStore('readwrite',store=>store.delete(photos(getScenes()[1])[1].id)));
  await page.reload();await expect.poll(()=>page.evaluate(()=>unreadablePhotos.size)).toBe(1);await page.evaluate(()=>openZoom(1));
  const note=card(page,1).locator('.photo-note');
  await expect(note).toHaveAttribute('role','alert');await expect(note).toContainText('无法读取');
  expect(await note.evaluate(el=>{const i=document.createElement('i');i.style.color='var(--danger)';document.body.append(i);const same=getComputedStyle(i).color===getComputedStyle(el).color;i.remove();return same&&el.getBoundingClientRect().top>=el.previousElementSibling.getBoundingClientRect().bottom})).toBe(true);
  // Replacing it clears the message.
  await page.setInputFiles('[data-photo-index="1"]',asFile(await solid(page,'#642')));
  await expect(note).toHaveCount(0);await expect(card(page,1).locator('.photo-more')).toBeFocused();
});

test('images still fit when the browser gives no canvas, and the blurred copy is hidden from screen readers',async({page})=>{
  await editor(page);
  await page.evaluate(()=>{state.visualSource='empty';openZoom(1)});
  const portrait=asFile(await solid(page,'#c33',600,1600));
  await page.setInputFiles(add,portrait);await expect(page.locator('.photo-item')).toHaveCount(1);
  await expect(page.locator('#modal .slide-blur')).toHaveAttribute('aria-hidden','true');
  await page.evaluate(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await page.setInputFiles(add,portrait);await expect(page.locator('.photo-item')).toHaveCount(2);
  expect(await page.evaluate(()=>getScenes()[1].photos.map(p=>p.fit))).toEqual(['whole','cover']);
});
