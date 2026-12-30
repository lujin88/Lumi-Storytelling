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
