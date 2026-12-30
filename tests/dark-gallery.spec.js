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
  const luminance=rgb=>{
    const [r,g,b]=rgb.match(/\d+/g).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  for(const color of [result.titleColor,result.noteColor]){
    expect((luminance(color)+.05)/(luminance('rgb(89,97,114)')+.05)).toBeGreaterThanOrEqual(4.5);
  }
  await exported.locator('img').evaluate(img=>img.src='data:image/png;base64,bm90LXBuZw==');
  await expect(exported.locator('figure')).toHaveCount(0);
  await expect(exported.locator('.gallery-title')).toBeVisible();
  await exported.close();
});
