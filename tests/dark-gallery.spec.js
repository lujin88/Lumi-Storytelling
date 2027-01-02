const {test,expect}=require('@playwright/test');
const {openApp}=require('./helpers');

test('gallery uses the same canvas for preview and export, and restores each layout',async({page})=>{
  await openApp(page);
  expect(await page.evaluate(()=>state.visualSource)).toBe('gallery');
  for(const count of [4,10]){
    const result=await page.evaluate(count=>{
      state.scenes=Array.from({length:count},(_,i)=>({zh:'讲清楚作品',zhp:'',job:i===2?'outcome':''}));
      state.scenes[2].zh='节省了 72%';
      const preview=slideMarkup(), exported=new DOMParser().parseFromString(presentationHTML(),'text/html');
      const root=document.createElement('div');root.innerHTML=preview;
      return {
        identical:[...root.children].every((node,i)=>node.isEqualNode(exported.querySelectorAll('section')[i])),
        count:root.children.length,
        outcome:root.children[2].textContent,
        ending:root.lastElementChild.firstElementChild.classList.contains('gallery-end'),
        extras:root.querySelectorAll('img,.gallery-note,.stat').length
      };
    },count);
    expect(result).toEqual({identical:true,count,outcome:'结果',ending:true,extras:0});
  }
  await page.evaluate(()=>openZoom(1));
  await page.locator('[data-gallery-layout]').selectOption('process');
  await expect(page.locator('#modal .gallery-process')).toBeVisible();
  expect(await page.evaluate(()=>cleanProject(projectData()).scenes[1].galleryLayout)).toBe('process');
});

test('uploaded portrait fits the gallery frame in preview and export, with readable type in both', async ({page,context})=>{
  await openApp(page,{http:true});
  const html=await page.evaluate(async()=>{
    const portrait=document.createElement('canvas');portrait.width=360;portrait.height=800;
    const blob=await new Promise(resolve=>portrait.toBlob(resolve));
    const photo=await savePhoto(new File([blob],'portrait.png',{type:blob.type}));
    state.scenes=[{zh:'把湖畔小屋的风景还给周末的旅客',zhp:'泊屋',photos:[photo]}];
    openZoom(0);
    return presentationExport();
  });
  const exported=await context.newPage();
  await exported.setViewportSize({width:1280,height:720});
  await exported.setContent(html);
  const metrics=canvas=>canvas.evaluate(el=>{
    const img=el.querySelector('img'),title=el.querySelector('h2'),note=el.querySelector('p');
    return {
      width:el.offsetWidth,height:el.offsetHeight,titleSize:getComputedStyle(title).fontSize,
      noteSize:getComputedStyle(note).fontSize,titleColor:getComputedStyle(title).color,
      noteColor:getComputedStyle(note).color,fit:getComputedStyle(img).objectFit,
      artWidth:img.offsetWidth,artHeight:img.offsetHeight
    };
  });
  const result=await metrics(exported.locator('.gallery-canvas'));
  expect(result).toEqual(await metrics(page.locator('#modal .gallery-canvas')));
  expect(result).toMatchObject({width:1280,height:720,titleSize:'36px',noteSize:'22px',fit:'contain'});
  expect(result.artWidth/result.artHeight).toBeCloseTo(360/800,2);
  await exported.locator('img').evaluate(img=>img.src='data:image/png;base64,bm90LXBuZw==');
  await expect(exported.locator('figure')).toHaveCount(0);
  await expect(exported.locator('.gallery-title')).toBeVisible();
  await exported.close();
});

const TITLES={
  zh:'把湖畔小屋的风景还给旅客，让每一个犹豫的周末都能从一张照片开始',
  en:'A quieter way to discover lakeside cabins and choose a weekend that feels like your own',
  de:'Wie wir die Wochenendplanung für Reisende mit unterschiedlichen Bedürfnissen vereinfachten',
};
for(const [lang,title] of Object.entries(TITLES))test(`${lang}: long titles stay whole, on the canvas, off the artwork and at 4.5:1 in every layout`,async({page,context})=>{
  await openApp(page,{http:true});
  const html=await page.evaluate(async title=>{
    const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=750;
    const g=canvas.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,1200,750);
    const photo=await savePhoto(new File([await new Promise(done=>canvas.toBlob(done))],'white.png',{type:'image/png'}));
    const body='先让人看见窗外的湖和清晨的雾，再问哪几晚、几个人。\nChoose a cabin\nPick the dates';
    state.scenes=[];
    for(const photos of [[photo],[]])for(const galleryLayout of ['cover','big','pair','pair','compare','process','end'])
      state.scenes.push({zh:title,zhp:body,galleryLayout,photos:galleryLayout==='compare'&&photos.length?[photo,photo]:photos});
    return presentationExport();
  },title);
  const exported=await context.newPage();
  await exported.setViewportSize({width:1280,height:720});
  await exported.setContent(html);
  await exported.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
  const problems=[];
  for(const [i,slide] of (await exported.locator('section').all()).entries()){
    await slide.scrollIntoViewIfNeeded();
    const texts=await slide.evaluate(el=>{
      const box=el.getBoundingClientRect(),art=[...el.querySelectorAll('img')].map(img=>img.getBoundingClientRect());
      const found=[...el.querySelectorAll('.gallery-title,.gallery-note,.gallery-steps li')].map(node=>{
        const range=document.createRange();range.selectNodeContents(node);
        const r=range.getBoundingClientRect(),style=getComputedStyle(node);
        // A word is split when the characters of one unbroken run sit on two lines.
        const split=[...node.querySelectorAll('*'),node].flatMap(e=>[...e.childNodes]).filter(n=>n.nodeType===3).some(n=>[...n.data.matchAll(/[^\s\-]+/g)].some(m=>{
          const part=document.createRange();part.setStart(n,m.index);part.setEnd(n,m.index+m[0].length);
          return node.matches('.gallery-title')&&part.getClientRects().length>1;
        }));
        return {x:r.x-box.x,y:r.y-box.y,w:r.width,h:r.height,px:parseFloat(style.fontSize),color:style.color,split,
          outside:r.left<box.left+20||r.right>box.right-20||r.top<box.top+16||r.bottom>box.bottom-16,
          onArt:art.some(a=>a.left<r.right-1&&a.right>r.left+1&&a.top<r.bottom-1&&a.bottom>r.top+1)};
      });
      el.querySelector('.gallery-copy').style.visibility='hidden';
      return found;
    });
    const shot=(await slide.screenshot()).toString('base64');
    const ratios=await page.evaluate(async({shot,texts})=>{
      const img=new Image();img.src='data:image/png;base64,'+shot;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const g=canvas.getContext('2d');g.drawImage(img,0,0);
      const light=rgb=>{const [r,q,b]=rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*q+.0722*b};
      return texts.map(t=>{
        const data=g.getImageData(t.x,t.y,t.w,t.h).data;let brightest=0;
        for(let k=0;k<data.length;k+=4)brightest=Math.max(brightest,light([data[k],data[k+1],data[k+2]]));
        return (light(t.color.match(/\d+/g).slice(0,3).map(Number))+.05)/(brightest+.05);
      });
    },{shot,texts});
    texts.forEach((t,k)=>{if(t.outside||t.onArt||t.split||t.px<22||ratios[k]<4.5)problems.push({slide:i,...t,ratio:ratios[k]})});
  }
  expect(problems).toEqual([]);
});

test('layouts follow the content from 4 to 10 pages, and a repeated layout swaps sides',async({page})=>{
  await openApp(page);
  for(let count=4;count<=10;count++){
    const classes=await page.evaluate(count=>{
      state.scenes=Array.from({length:count},()=>({zh:'讲清楚作品',zhp:'',type:'statement'}));
      const root=document.createElement('div');root.innerHTML=slideMarkup();
      return [...root.querySelectorAll('.gallery-canvas')].map(el=>el.className);
    },count);
    expect(classes).toHaveLength(count);
    expect(classes[0]).toContain('gallery-cover');
    expect(classes.at(-1)).toContain('gallery-end');
    classes.slice(1).forEach((name,i)=>expect(name).not.toBe(classes[i]));
  }
});

test('all five process steps are shown, a missing short line adds nothing, and a broken image frees the full width',async({page})=>{
  await openApp(page);
  await page.evaluate(()=>{
    state.scenes=[{zh:'把湖畔小屋的风景还给周末的每一位旅客',zhp:'泊屋'},{zh:'让照片先说话',zhp:''},{zh:'流程',zhp:'一\n二\n三\n四\n五',galleryLayout:'process'},{zh:'完'}];
    openZoom(2);
  });
  await expect(page.locator('#modal .gallery-steps li')).toHaveCount(5);
  await page.evaluate(()=>openZoom(1));
  await expect(page.locator('#modal .gallery-copy > *')).toHaveCount(1);
  await page.evaluate(()=>openZoom(0));
  expect(await page.locator('#modal .gallery-copy').evaluate(el=>el.offsetWidth)).toBe(1040);
  await expect(page.locator('#modal .gallery-canvas img')).toHaveCount(0);
});

test('white, see-through, wide and tall images stay whole and visible, and export type is at least 22px at 1920',async({page,context})=>{
  await openApp(page,{http:true});
  const {html,mats,restored}=await page.evaluate(async()=>{
    const make=async(w,h,ink,fill)=>{
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const g=canvas.getContext('2d');
      if(fill){g.fillStyle=fill;g.fillRect(0,0,w,h)}
      g.fillStyle=ink;g.fillRect(w*.2,h*.3,w*.6,h*.4);
      return savePhoto(new File([await new Promise(done=>canvas.toBlob(done))],'art.png',{type:'image/png'}));
    };
    const art=[await make(1200,750,'#fff','#fff'),await make(900,300,'#10131a'),await make(900,300,'#fff'),await make(400,1600,'#246','#fff'),await make(2400,300,'#246','#fff')];
    state.scenes=art.map(photo=>({zh:'先看见风景',zhp:'泊屋',galleryLayout:'pair',photos:[photo]}));
    return {html:await presentationExport(),mats:art.map(p=>p.mat||''),restored:cleanProject(projectData()).scenes.map(s=>s.photos[0].mat||'')};
  });
  expect(mats).toEqual(['','light','dark','','']);
  expect(restored).toEqual(mats);
  const exported=await context.newPage();
  await exported.setViewportSize({width:1920,height:1080});
  await exported.setContent(html);
  await exported.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())));
  const slides=await exported.locator('section').evaluateAll(all=>all.map(el=>{
    const box=el.getBoundingClientRect(),img=el.querySelector('img'),r=img.getBoundingClientRect(),style=getComputedStyle(img),pad=2*parseFloat(style.paddingLeft);
    const scale=box.width/el.firstElementChild.offsetWidth;
    return {
      inside:r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom,
      fit:style.objectFit,ratio:Math.abs((img.offsetWidth-pad)/(img.offsetHeight-pad)/(img.naturalWidth/img.naturalHeight)-1)<.03,
      smallest:Math.min(...[...el.querySelectorAll('h2,p')].map(node=>parseFloat(getComputedStyle(node).fontSize)*scale)),
      balance:getComputedStyle(el.querySelector('h2')).textWrap.includes('balance'),
    };
  }));
  for(const slide of slides)expect(slide).toEqual({inside:true,fit:'contain',ratio:true,smallest:33,balance:true});
});

test('changing a layout or an image also turns the thumbnails after it',async({page})=>{
  await openApp(page,{http:true});
  await page.evaluate(()=>{
    state.scenes=['cover','pair','pair','pair','pair','end'].map((galleryLayout,i)=>({zh:'第'+i+'页',zhp:'',type:'statement',galleryLayout}));
    delete state.scenes[2].galleryLayout;
    state.sample=true;state.lessonAll=true;go('build');openZoom(1);
  });
  const read=()=>page.evaluate(()=>({
    shown:[...document.querySelectorAll('#content .deck-row .gallery-canvas')].map(el=>el.className),
    wanted:getScenes().map((s,i)=>{const root=document.createElement('div');root.innerHTML=slideHTML(s,i);return root.querySelector('.gallery-canvas').className}),
  }));
  const start=await read();
  expect(start.shown).toHaveLength(6);
  await page.locator('[data-gallery-layout]').selectOption('big');
  const changed=await read();
  expect(changed.shown).toEqual(changed.wanted);
  expect(changed.shown.slice(2)).not.toEqual(start.shown.slice(2));
  // A second image turns page 3 into a comparison, which restarts the run after it.
  await page.evaluate(()=>openZoom(2));
  const image=await page.evaluate(()=>document.createElement('canvas').toDataURL());
  for(const count of [1,2]){
    await page.setInputFiles('input[data-photo-index="-1"]',{name:'a.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')});
    await expect(page.locator('.photo-item')).toHaveCount(count);
  }
  const added=await read();
  expect(added.shown).toEqual(added.wanted);
  expect(added.shown.slice(3)).not.toEqual(changed.shown.slice(3));
  await page.locator('.photo-item .photo-more').first().click();
  await page.locator('[data-photo-op="remove"]').first().click();
  await expect(page.locator('.photo-item')).toHaveCount(1);
  const removed=await read();
  expect(removed.shown).toEqual(removed.wanted);
});

test('the export fits beside a scrollbar and names its language and slides',async({page,context})=>{
  await openApp(page);
  const exported=await context.newPage();
  await exported.setViewportSize({width:1000,height:900});
  for(const [lang,want] of [['zh','zh-CN'],['en','en']]){
    const html=await page.evaluate(lang=>{
      state.lang=lang;render();
      state.scenes=[{zh:'湖 "A" <b>',en:'Lake "A" <b>'},{zh:'完',en:'End'}];
      return presentationHTML();
    },lang);
    await exported.setContent(html);
    // Headless browsers hide scrollbars, so take the same 17px away from the page.
    await exported.addStyleTag({content:'html{padding-right:17px}'});
    const result=await exported.evaluate(()=>{
      window.dispatchEvent(new Event('resize'));
      const slide=document.querySelector('section'),box=slide.getBoundingClientRect(),canvas=slide.firstElementChild.getBoundingClientRect();
      return {lang:document.documentElement.lang,right:box.right,canvas:Math.round(canvas.width),label:slide.getAttribute('aria-label')};
    });
    expect(result).toEqual({lang:want,right:983,canvas:983,label:lang==='zh'?'湖 "A" <b>':'Lake "A" <b>'});
  }
});

test('an AI edit counts as an edit only when it changes the outcome slide',async({page})=>{
  await openApp(page);
  const result=await page.evaluate(()=>{
    state.brief='我重新设计了预订流程。';
    state.scenes=[{zh:'封面',zhp:''},{zh:'节省了 72%',zhp:'',job:'outcome',ev:'stated'}];
    const title=()=>{const root=document.createElement('div');root.innerHTML=slideHTML(state.scenes[1],1);return root.querySelector('h2').textContent};
    const blocked=applyStep3({slides:[{index:1,title:'节省了 85%',body:'省下 9 小时'}]},'zh','改得更有力');
    const first={blocked,edited:!!state.scenes[1].userEdited,text:state.scenes[1].zh,title:title()};
    const applied=applyStep3({slides:[{index:1,title:'预订更快了'}]},'zh','改得更有力');
    return {first,second:{applied,edited:!!state.scenes[1].userEdited,title:title()}};
  });
  expect(result).toEqual({
    first:{blocked:0,edited:false,text:'节省了 72%',title:'结果'},
    second:{applied:1,edited:true,title:'预订更快了'},
  });
});
