// Quedan editable default — standalone route-mocked fixture (adapted from the
// coordinator's team.cjs). No API, no writes: a /refills commit throws.
// Run from 10_webapp after `npm run build`: node docs/verification/2026-12-15-salon-quedan-default/quedan-default.cjs
const fs=require('fs'),path=require('path'),assert=require('assert'),{build}=require(process.cwd()+'/node_modules/esbuild'),{chromium}=require('/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const dir=path.dirname(__filename)+'/';
const NAMES=require('/tmp/salonfull.YMgSjvoW/names.json');
(async()=>{
const script=(await build({entryPoints:['tests/salon-stock/browser/fixture.tsx'],bundle:true,write:false,jsx:'automatic',tsconfig:'tsconfig.test.json',define:{'process.env.NODE_ENV':'"development"','process.env':'{}'},plugins:[{name:'stub',setup:b=>b.onResolve({filter:/auth\/firebase$/},()=>({path:path.resolve('tests/salon-stock/browser/firebase-stub.ts')}))}],loader:{'.css':'empty'}})).outputFiles[0].contents;
const raw=fs.readFileSync('.next/server/app/stock-salon.html','utf8'), html=raw.match(/<html[^>]*>/)[0]+'<head><meta charset="utf-8">'+raw.match(/<link rel="stylesheet"[^>]*>/g).join('')+'</head><body><div id="root"></div><script src="/app.js"></script></body></html>';
const now=new Date().toISOString();
const fridgeQty=n=>n===0?'120':n===1?'0':n===4?null:String(10-n%6);
const seed=()=>{const items=[],links=[];
for(const [n,[name,category,category_label,source]] of NAMES.entries()){
 for(const location of ['storage','fridge'])items.push({id:'salon_'+location+n,product_id:'product_'+n,name:location==='storage'?source:name,location,category,category_label,category_is_inferred:false,quantity:location==='storage'?String(24-n%10):fridgeQty(n),unit:'unidades',package_note:'',source_markers:[],source_notes:[],source_line:'',source_row_id:'',source_section:null,observation:{observed_at:now,date:null,period:null,precision:'exact',source:null},revision:1,updated_at:now});
 links.push({source_item_id:'salon_storage'+n,destination_item_id:'salon_fridge'+n})}
for (const [location,n] of [['storage',10],['cleaning',28]])for(let j=0;j<n;j++)items.push({...items[0],location,id:'salon_extra_'+location+j,product_id:'p_'+location+j,name:location+' '+j,category:location==='storage'?'aguas':'limpieza',category_label:location==='storage'?'Aguas':'Limpieza'});
return {items,links}};
const report={};
const browser=await chromium.launch({channel:'chrome',headless:true});
const openPage=async(width)=>{
 const {items,links}=seed();
 const previous=items.filter(i=>i.location==='fridge'&&i.quantity!==null).map(i=>({id:'obs_'+i.id,item_id:i.id,quantity:i.quantity,observed_at:new Date(Date.now()-3600000*3).toISOString(),revision:1,can_correct:true}));
 const ctl={sent:[],conflict:null};
 const page=await browser.newPage({viewport:{width,height:width===1440?900:844},deviceScaleFactor:2});
 await page.route('**/*',async r=>{const p=new URL(r.request().url()).pathname;
  if(p==='/')return r.fulfill({contentType:'text/html',body:html});
  if(p==='/app.js')return r.fulfill({contentType:'application/javascript',body:Buffer.from(script)});
  if(p.startsWith('/_next/static/'))return r.fulfill({path:'.next/'+p.slice(7)});
  if(p.endsWith('/preview')){
   const body=r.request().postDataJSON();ctl.sent.push(body);
   if(ctl.conflict){const c=ctl.conflict;ctl.conflict=null;return r.fulfill({status:409,json:{code:'revision_conflict',items:c}})}
   const counts=[],after=[];
   for(const row of body.rows){
    const dest=items.find(i=>i.id===row.destination_item_id),src=items.find(i=>i.id===row.source_item_id),quantity=row.before_quantity;
    const item={...dest,quantity,revision:dest.revision+1};const prev=previous.find(o=>o.item_id===item.id);
    counts.push({item,observation:{id:'',item_id:item.id,quantity,observed_at:now,revision:item.revision,can_correct:false},previous_observation:prev??null,movements:[],status:!prev?'no_baseline':(+prev.quantity-quantity<0?'discrepancy':'ok'),net_out:prev?String(+prev.quantity-quantity):null});
    if(src)after.push({...src,quantity:String(+src.quantity-row.quantity),revision:src.revision+1},{...item,quantity:String(+quantity + +row.quantity),revision:item.revision+1});else after.push(item);
   }
   return r.fulfill({json:{replayed:false,counts,items:after}})}
  if(p.endsWith('/refills'))throw Error('commit must not happen');
  if(p.startsWith('/api/salon-stock'))return r.fulfill({json:p.endsWith('operations')?{items,links,observations:previous,can_confirm_links:false}:{now,items,withdrawal_takers:['Benja','Mari','Nacha','Luis','Cristobal','Marvin','Nadia','Cony','Macarena','Paulina']}});
  return r.abort()});
 await page.goto('http://127.0.0.1/?as=staff&loc=fridge');await page.waitForTimeout(550);await page.evaluate(()=>document.fonts.ready);
 page.setDefaultTimeout(3000);
 await page.getByRole('button',{name:'Contar y reponer',exact:true}).click();
 const rows=page.locator('.salon-refill-row');await rows.nth(36).waitFor({state:'attached'});assert.equal(await rows.count(),37);
 const names=await rows.locator('.salon-refill-name strong').allInnerTexts();
 const row=n=>rows.nth(names.indexOf(NAMES[n][0]));
 return {page,rows,row,ctl,items};
};
const shot=async(page,file)=>{await page.waitForTimeout(250);await page.screenshot({path:dir+file+'.png'})};
const quedan=r=>r.locator('input.salon-count-input').first(), traes=r=>r.locator('input.salon-count-input').nth(1);
const confirm=r=>r.locator('button.salon-refill-confirm'), undo=r=>r.locator('button.salon-refill-undo');
const mode=r=>r.getAttribute('data-quedan');
const progress=page=>page.locator('.salon-count-progress strong').innerText();
const top=page=>page.locator('.salon-dialog').evaluate(el=>el.scrollTop=0);
const scrollTo=(page,r)=>r.evaluate(el=>{const d=el.closest('.salon-dialog');d.scrollTop=el.offsetTop-d.querySelector('.salon-refill-row').offsetTop+40});
try{
 // ── 390: every rule, by real clicks and typing ─────────────────────
 {const {page,rows,row,ctl}=await openPage(390);
  const r120=row(0),r0=row(1),rNull=row(4),r5=row(5),rA=row(6),rB=row(7);
  const vals=await page.locator('.salon-refill-row').evaluateAll(rs=>rs.map(r=>r.querySelector('input.salon-count-input').value));
  assert.equal(vals.filter(v=>v==='').length,1,'only the unknown row is blank');
  assert.equal(await quedan(r120).inputValue(),'120');assert.equal(await quedan(r0).inputValue(),'0');assert.equal(await quedan(rNull).inputValue(),'');
  assert.equal(await page.locator('input.is-saved').count(),36);
  assert.equal(await progress(page),'0 de 37 contados');
  assert.equal(await mode(rNull),'unknown');assert.equal(await confirm(rNull).count(),0);
  const cdp=await page.context().newCDPSession(page);
  const ax=async loc=>{await loc.evaluate(e=>e.setAttribute('data-ax','1'));const {root}=await cdp.send('DOM.getDocument',{depth:-1});const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-ax="1"]'});const {nodes}=await cdp.send('Accessibility.getPartialAXTree',{nodeId,fetchRelatives:false});await loc.evaluate(e=>e.removeAttribute('data-ax'));const n=nodes[0];return {role:n.role?.value,name:n.name?.value,description:n.description?.value,pressed:n.properties?.find(p=>p.name==='pressed')?.value?.value}};
  report.ax={confirm0:await ax(confirm(r0)),quedan0:await ax(quedan(r0))};
  assert.equal(report.ax.confirm0.name,`Sin cambios: quedan 0 en ${NAMES[1][0]}`);assert.equal(report.ax.confirm0.pressed,'false');
  assert.equal(report.ax.quedan0.name,'Quedan');assert.match(report.ax.quedan0.description,/Aún no se cuenta/);
  await top(page);await shot(page,'01-inicial-390');
  // Confirm 0 unchanged; undo; confirm again.
  await confirm(r0).click();assert.equal(await confirm(r0).getAttribute('aria-pressed'),'true');assert.equal(await progress(page),'1 de 37 contados');
  await confirm(r0).click();assert.equal(await confirm(r0).getAttribute('aria-pressed'),'false');assert.equal(await progress(page),'0 de 37 contados');
  await confirm(r0).click();
  // Changed count via keyboard: focus selects, so typing replaces 120.
  await quedan(r120).focus();await page.keyboard.type('118');assert.equal(await quedan(r120).inputValue(),'118');
  await traes(r120).fill('6');assert.equal(await mode(r120),'typed');
  await quedan(rNull).fill('2');
  // Positive refill alone uses the displayed 5.
  await traes(r5).fill('3');assert.equal(await mode(r5),'implicit');assert.equal(await confirm(r5).count(),0);
  assert.equal(await r5.locator('.salon-refill-after strong').innerText(),'8');
  await page.evaluate(()=>document.activeElement.blur());
  assert.equal(await progress(page),'4 de 37 contados');
  await top(page);await shot(page,'02-contando-390');
  // Clearing the count on a refill never reapplies the saved amount.
  await traes(rA).fill('4');assert.equal(await mode(rA),'implicit');
  await quedan(rA).fill('');assert.equal(await mode(rA),'typed');
  assert.match(await rA.locator('.salon-refill-issue').innerText(),/Anota cuántas quedan/);
  await page.evaluate(()=>document.activeElement.blur());await rA.evaluate(el=>{const d=el.closest('.salon-dialog');d.scrollTop=el.offsetTop-d.querySelector('.salon-refill-row').offsetTop+120});await shot(page,'03-borrar-quedan-con-reposicion-390');
  assert.ok(await page.locator('button.salon-submit').isDisabled(),'review blocked');
  // Deshacer → implicit again; clearing Traes drops the implicit count.
  await undo(rA).click();assert.equal(await mode(rA),'implicit');assert.equal(await quedan(rA).inputValue(),String(10-6%6));
  await traes(rA).fill('');assert.equal(await mode(rA),'saved');
  // Typed then Deshacer → back to saved, not counted.
  await quedan(rB).fill('7');assert.equal(await mode(rB),'typed');await undo(rB).click();assert.equal(await mode(rB),'saved');assert.equal(await quedan(rB).inputValue(),String(10-7%6));
  assert.equal(await progress(page),'4 de 37 contados');
  // Stale: the next preview conflicts with a refreshed fridge balance for the confirmed 0 row.
  const {items:fresh}=seed();const changed={...fresh.find(i=>i.id==='salon_fridge1'),quantity:'2',revision:2};
  ctl.conflict=[changed];
  await page.getByRole('button',{name:/^Revisar 4/}).click();
  await r0.locator('.salon-refill-issue').waitFor();
  assert.match(await r0.locator('.salon-refill-issue').innerText(),/El registro cambió de 0 a 2 mientras contabas/);
  assert.equal(await confirm(r0).getAttribute('aria-pressed'),'false');assert.equal(await quedan(r0).inputValue(),'2');
  assert.equal(await progress(page),'3 de 37 contados');assert.ok(await page.locator('button.salon-submit').isDisabled(),'stale blocks review');
  assert.deepEqual(ctl.sent[0].rows.map(r=>r.destination_item_id),['salon_fridge0','salon_fridge1','salon_fridge4','salon_fridge5']);
  await r0.evaluate(el=>{const d=el.closest('.salon-dialog');d.scrollTop=el.offsetTop-d.querySelector('.salon-refill-row').offsetTop+120});await shot(page,'04-registro-cambio-390');
  await confirm(r0).click();assert.equal(await progress(page),'4 de 37 contados');
  await page.getByRole('button',{name:/^Revisar 4/}).click();await page.locator('.salon-lanes--refill .salon-lane').first().waitFor();
  report.previewRows=ctl.sent[1].rows;
  assert.deepEqual(ctl.sent[1].rows,[
   {source_item_id:'salon_storage0',destination_item_id:'salon_fridge0',expected_source_revision:1,expected_destination_revision:1,before_quantity:'118',quantity:'6'},
   {count_only:true,destination_item_id:'salon_fridge1',expected_destination_revision:2,before_quantity:'2'},
   {count_only:true,destination_item_id:'salon_fridge4',expected_destination_revision:1,before_quantity:'2'},
   {source_item_id:'salon_storage5',destination_item_id:'salon_fridge5',expected_source_revision:1,expected_destination_revision:1,before_quantity:'5',quantity:'3'}]);
  await shot(page,'05-revision-390');
  await page.close();}
 // ── Widths: layout with a long name, confirm pressed, typed + undo ──
 for(const width of [320,375,430,1440]){
  const {page,rows,row}=await openPage(width);
  const r120=row(0),r0=row(1);
  await confirm(r0).click();await quedan(r120).fill('118');await traes(r120).fill('6');
  await page.evaluate(()=>document.activeElement.blur());
  const m=await page.locator('.salon-refill-row').evaluateAll(rs=>rs.map(r=>{const box=r.getBoundingClientRect(),b=r.querySelector('.salon-refill-confirm,.salon-refill-undo'),n=r.querySelector('.salon-refill-name strong');
   const bb=b?.getBoundingClientRect(),nb=n.getBoundingClientRect();
   const ins=[...r.querySelectorAll('input.salon-count-input')].map(i=>i.getBoundingClientRect());
   return {btnInside:!b||(bb.right<=box.right+0.5&&bb.left>=box.left-0.5),btnH:bb?bb.height:44,nameClear:!b||nb.right<=bb.left+0.5||nb.bottom<=bb.top+0.5||nb.top>=bb.bottom-0.5,sameBox:ins.length<2||Math.abs(ins[0].height-ins[1].height)<0.5}}));
  assert.ok(m.every(x=>x.btnInside&&x.btnH>=44&&x.nameClear&&x.sameBox),JSON.stringify(m.find(x=>!(x.btnInside&&x.btnH>=44&&x.nameClear&&x.sameBox))));
  const t=await r120.evaluate(row=>{const tag=row.querySelector('.salon-refill-reg'),inp=row.querySelector('input.salon-count-input');return {tagClipped:tag.scrollWidth>tag.clientWidth,inputScroll:inp.scrollWidth>inp.clientWidth}});
  assert.ok(!t.tagClipped&&!t.inputScroll,JSON.stringify(t));
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.querySelector('.salon-dialog').scrollWidth>document.querySelector('.salon-dialog').clientWidth);
  assert.ok(!overflow,'overflow @'+width);
  report['w'+width]={rows:m.length,overflow,...t};
  await top(page);await shot(page,'06-contando-'+width);
  await page.close();
 }
}finally{await browser.close()}
fs.writeFileSync(dir+'checks.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));console.log('ALL CHECKS PASSED');
})().catch(e=>{console.error(e);process.exit(1)});
