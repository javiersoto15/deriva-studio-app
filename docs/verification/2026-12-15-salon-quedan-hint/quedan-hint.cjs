// Adapted from /tmp/salonfull.YMgSjvoW/team.cjs — standalone route-mocked fixture, no API, no writes.
const fs=require('fs'),path=require('path'),assert=require('assert'),{build}=require(process.cwd()+'/node_modules/esbuild'),{chromium}=require('/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const dir=process.cwd()+'/docs/verification/2026-12-15-salon-quedan-hint/';
(async()=>{
const script=(await build({entryPoints:['tests/salon-stock/browser/fixture.tsx'],bundle:true,write:false,jsx:'automatic',tsconfig:'tsconfig.test.json',define:{'process.env.NODE_ENV':'"development"','process.env':'{}'},plugins:[{name:'stub',setup:b=>b.onResolve({filter:/auth\/firebase$/},()=>({path:path.resolve('tests/salon-stock/browser/firebase-stub.ts')}))}],loader:{'.css':'empty'}})).outputFiles[0].contents;
const raw=fs.readFileSync('.next/server/app/stock-salon.html','utf8'), html=raw.match(/<html[^>]*>/)[0]+'<head><meta charset="utf-8">'+raw.match(/<link rel="stylesheet"[^>]*>/g).join('')+'</head><body><div id="root"></div><script src="/app.js"></script></body></html>';
const now=new Date().toISOString(),items=[],links=[];
// Saved fridge balances: 3-digit, 0, null (unknown), then the usual spread.
const fridgeQty=n=>n===0?'120':n===1?'0':n===4?null:String(10-n%6);
for(const [n,[name,category,category_label,source]] of require('/tmp/salonfull.YMgSjvoW/names.json').entries()){
for(const location of ['storage','fridge'])items.push({id:'salon_'+location+n,product_id:'product_'+n,name:location==='storage'?source:name,location,category,category_label,category_is_inferred:false,quantity:location==='storage'?String(24-n%10):fridgeQty(n),unit:'unidades',package_note:'',source_markers:[],source_notes:[],source_line:'',source_row_id:'',source_section:null,observation:{observed_at:now,date:null,period:null,precision:'exact',source:null},revision:1,updated_at:now});
links.push({source_item_id:'salon_storage'+n,destination_item_id:'salon_fridge'+n})}
for (const [location,n] of [['storage',10],['cleaning',28]])for(let j=0;j<n;j++)items.push({...items[0],location,id:'salon_extra_'+location+j,product_id:'p_'+location+j,name:location+' '+j,category:location==='storage'?'aguas':'limpieza',category_label:location==='storage'?'Aguas':'Limpieza'});
const previous=items.filter(i=>i.location==='fridge'&&i.quantity!==null).map(i=>({id:'obs_'+i.id,item_id:i.id,quantity:i.quantity,observed_at:new Date(Date.now()-3600000*3).toISOString(),revision:1,can_correct:true}));
const sent=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
const report={};
try{
for(const width of [390,320,375,430,1440]){
const page=await browser.newPage({viewport:{width,height:width===1440?900:844},deviceScaleFactor:2});
await page.route('**/*',async r=>{let p=new URL(r.request().url()).pathname;
if(p==='/')return r.fulfill({contentType:'text/html',body:html});
if(p==='/app.js')return r.fulfill({contentType:'application/javascript',body:Buffer.from(script)});
if(p.startsWith('/_next/static/'))return r.fulfill({path:'.next/'+p.slice(7)});
if(p.endsWith('/preview')){
 const body=r.request().postDataJSON();sent.push({width,body});
 const counts=[],after=[];
 for(const row of body.rows){
  const dest=items.find(i=>i.id===(row.destination_item_id||row.item_id)),src=items.find(i=>i.id===row.source_item_id),quantity=row.before_quantity??row.quantity;
  const item={...dest,quantity,revision:2};const prev=previous.find(o=>o.item_id===item.id);
  counts.push({item,observation:{id:'',item_id:item.id,quantity,observed_at:now,revision:2,can_correct:false},previous_observation:prev??null,movements:[],status:!prev?'no_baseline':(+prev.quantity-quantity<0?'discrepancy':'ok'),net_out:prev?String(+prev.quantity-quantity):null});
  if(src)after.push({...src,quantity:String(+src.quantity-row.quantity),revision:2},{...item,quantity:String(+quantity + +row.quantity),revision:3});else after.push(item);
 }
 return r.fulfill({json:{replayed:false,counts,items:after}})}
if(p.endsWith('/refills'))throw Error('commit must not happen');
if(p.startsWith('/api/salon-stock'))return r.fulfill({json:p.endsWith('operations')?{items,links,observations:previous,can_confirm_links:false}:{now,items,withdrawal_takers:['Benja','Mari','Nacha','Luis','Cristobal','Marvin','Nadia','Cony','Macarena','Paulina']}});
return r.abort()});
await page.goto('http://127.0.0.1/?as=staff&loc=fridge');await page.waitForTimeout(550);await page.evaluate(()=>document.fonts.ready);
page.setDefaultTimeout(3000);
const button=name=>page.getByRole('button',{name,exact:true});
const shot=async file=>{await page.waitForTimeout(300);await page.screenshot({path:dir+file+'.png'})};
await button('Contar y reponer').waitFor();await button('Contar y reponer').click();
const rows=page.locator('.salon-refill-row');await rows.nth(36).waitFor({state:'attached'});assert.equal(await rows.count(),37);
const names=await rows.locator('.salon-refill-name strong').allInnerTexts();
const idx=n=>names.indexOf(require('/tmp/salonfull.YMgSjvoW/names.json')[n][0]);
const r120=idx(0),r0=idx(1),rNull=idx(4),rClear=idx(5);
// Initial: nothing prefilled, every row carries a Reg. line.
const values=await page.locator('.salon-refill-row input.salon-count-input').evaluateAll(es=>es.map(e=>e.value));
assert.ok(values.every(v=>v===''),'no prefill');
assert.equal(await page.locator('.salon-refill-reg').count(),37);
assert.equal((await rows.nth(r120).locator('.salon-refill-reg').innerText()).trim(),'Reg. 120');
assert.equal((await rows.nth(r0).locator('.salon-refill-reg').innerText()).trim(),'Reg. 0');
assert.equal((await rows.nth(rNull).locator('.salon-refill-reg').innerText()).trim(),'Reg. —');
// Screen reader: name is exactly "Quedan" (Reg. excluded), description names the record.
const cdp=await page.context().newCDPSession(page);
const ax=async loc=>{const {node}=await cdp.send('DOM.describeNode',{objectId:(await cdp.send('Runtime.evaluate',{expression:'1'})) && (await loc.evaluateHandle(e=>e))._objectId}).catch(()=>({}));return node};
const axOf=async loc=>{await loc.evaluate(e=>e.setAttribute('data-ax','1'));const {root}=await cdp.send('DOM.getDocument',{depth:-1});const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-ax="1"]'});const {nodes}=await cdp.send('Accessibility.getPartialAXTree',{nodeId,fetchRelatives:false});await loc.evaluate(e=>e.removeAttribute('data-ax'));const n=nodes[0];return {name:n.name?.value,description:n.description?.value}};
if(width===390){
 report.ax120=await axOf(rows.nth(r120).locator('input').first());
 report.axNull=await axOf(rows.nth(rNull).locator('input').first());
 assert.equal(report.ax120.name,'Quedan');assert.match(report.ax120.description,/Último registro: 120 unidades\. Anota lo que cuentas ahora\./);
 assert.match(report.axNull.description,/Sin registro anterior\./);
 await page.locator('.salon-dialog').evaluate(el=>el.scrollTop=0);
 await shot('01-inicial-390');
}
const q=i=>rows.nth(i).locator('input');
// Typed: 3-digit count over a 3-digit record, explicit 0, clear-after-typing, null row counted.
await q(r120).first().fill('118');await q(r120).last().fill('6');
await q(r0).first().fill('0');
await q(rClear).first().fill('7');await q(rClear).first().fill('');
await q(rNull).first().fill('2');
await page.evaluate(()=>document.activeElement.blur());
const m=await rows.nth(r120).evaluate(row=>{const tag=row.querySelector('.salon-refill-reg'),inp=row.querySelector('input.salon-count-input');const t=tag.getBoundingClientRect(),i=inp.getBoundingClientRect();
 const cs=getComputedStyle(inp);const r=document.createRange();const span=document.createElement('span');span.style.cssText=`font:${cs.font};font-variant-numeric:tabular-nums;position:absolute;visibility:hidden`;span.textContent=inp.value;document.body.append(span);const vw=span.getBoundingClientRect().width;span.remove();
 const o=row.querySelectorAll('input.salon-count-input')[1].getBoundingClientRect();return {dbg:[i.top,i.height,o.top,o.height],sameBox:Math.abs(o.top-i.top)<0.5&&Math.abs(o.height-i.height)<0.5,tagClipped:tag.scrollWidth>tag.clientWidth,tagW:tag.scrollWidth,boxW:i.width,valueW:vw,valueRoom:i.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-2,inputScroll:inp.scrollWidth>inp.clientWidth,tagBottom:t.bottom-i.top,valueTop:parseFloat(cs.paddingTop)+1}});
assert.ok(m.sameBox&&!m.tagClipped&&!m.inputScroll&&m.valueW<=m.valueRoom&&m.tagBottom<=m.valueTop,JSON.stringify(m));
const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||document.querySelector('.salon-dialog').scrollWidth>document.querySelector('.salon-dialog').clientWidth);
assert.ok(!overflow,'horizontal overflow');
assert.ok(await page.getByText('3 de 37 contados').isVisible());
report['w'+width]={...m,overflow};
await page.locator('.salon-dialog').evaluate(el=>el.scrollTop=0);
await shot('02-escrito-'+width);
if(width===390){await rows.nth(r0).evaluate(r=>{const d=r.closest('.salon-dialog');d.scrollTop=r.offsetTop-d.querySelector('.salon-refill-row').offsetTop+40});await shot('02b-escrito-390-nulo-y-borrado')}
if(width===390){
 await page.getByRole('button',{name:/^Revisar 3/}).click();await page.waitForTimeout(800);console.log('FOOT',await page.locator('.salon-sticky-foot').innerText(),'ALERTS',await page.locator('[role=alert]').allInnerTexts());console.log(JSON.stringify(sent[0]?.body));await page.locator('.salon-lanes--refill .salon-lane').first().waitFor();
 await shot('03-revision-390');
}
await page.close();
}
// Only the three typed rows went out; the cleared and untouched rows did not; nothing inferred from Reg.
const rows0=sent[0].body.rows;report.previewRows=rows0;
assert.equal(sent.length,1);assert.equal(rows0.length,3);
}finally{await browser.close()}
fs.writeFileSync(dir+'checks.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));console.log('ALL CHECKS PASSED');
})().catch(e=>{console.error(e);process.exit(1)});
