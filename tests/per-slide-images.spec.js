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
