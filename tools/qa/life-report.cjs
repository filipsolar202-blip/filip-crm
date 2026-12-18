// Synthetic print fixtures; no production storage, client data or network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,launchOptions}=require('./runtime.cjs'),root=path.resolve(__dirname,'../..'),out='/private/tmp/life-report-review';
(async()=>{const browser=await chromium.launch(launchOptions);try{
 const ctx=await browser.newContext({viewport:{width:1200,height:1000}}),errors=[];
 await ctx.route('**/*',r=>{const u=new URL(r.request().url()),f=path.join(root,decodeURIComponent(u.pathname));if(u.hostname==='crm.test'&&f.startsWith(root+path.sep)&&fs.existsSync(f))return r.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.css')?'text/css':f.endsWith('.js')?'text/javascript':'text/html'});return r.abort();});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('https://crm.test/assets/life/calculator.html');await page.waitForFunction(()=>typeof d==='object');
 const checks=await page.evaluate(()=>{
  const person={name:'Test',birth:'1990-01-05'};
  const inspect=(product,amount,tariff='')=>assessmentNotes(product,person,[{key:'sick',amount,tariff}],false);
  return [inspect('uniqa-zivot-radost',1500).length,inspect('uniqa-zivot-radost',1501).length,
    inspect('nn-orange-risk',801,'PN29').length,inspect('nn-orange-risk',1200,'PN61').length,
    inspect('nn-orange-risk',1201,'PN61').length,inspect('csob-nas-zivot',2000).length];
 });
 assert.deepEqual(checks,[0,1,1,0,1,0]);
 for(const brand of ['fairlife','mantra'])for(const count of [0,1,2,3]){
  await page.evaluate(({brand,count})=>{d=L.normalize(L.fresh());d.reportBrand=brand;const p=d.adults[0];Object.assign(p,{name:'Alex Novák',birth:'1981-11-21',sex:'male',job:'Poradenství',height:186,weight:97,sport:true,sportName:'Hokej'});p.income.business=85000;p.pensions.three=17707;Object.assign(d.expenses,{home:30000,transport:2000,communication:1000,leisure:5000,education:2500,insurance:2100,saving:10000,loans:14000,other:5000});d.notes='Ukázka na fiktivních údajích.';d.message='Doporučuji úpravu ochrany rodiny při výpadku příjmu a krytí rizik při sportu.';L.syncCoverage(d);for(let i=0;i<count;i++)d.offers[i]={productId:products[i].id,premium:2500+i*300};d.recommended=count?0:null;d.step=8;render();}, {brand,count});
  await page.emulateMedia({media:'print'});await page.evaluate(()=>paginateReport());
  const stats=await page.evaluate(()=>{const r=document.querySelector('.report-approved');return {offers:r.querySelectorAll('.r-prices article').length,first:r.querySelector('.report-page').innerText,pages:r.querySelectorAll('.report-page').length,empty:[...r.querySelectorAll('.report-page')].filter(p=>[...p.querySelector('.report-body').children].filter(e=>!e.matches('.eyebrow,h2,.r-sub')).every(e=>e.matches('.r-note'))).length,overflow:[...r.querySelectorAll('.report-page')].map(p=>Math.round(p.getBoundingClientRect().height)).filter(h=>h>1123),font:getComputedStyle(r).fontFamily,color:getComputedStyle(r).getPropertyValue('--navy'),icon:!!r.querySelector('.r-person-icon')};});
  assert.equal(stats.offers,count);assert(stats.first.includes('Alex Novák'));assert(stats.first.includes('Ukázka na fiktivních údajích.'));assert(stats.first.includes('21. 11. 1981'));assert.equal(stats.empty,0);assert.deepEqual(stats.overflow,[]);assert.equal(stats.icon,brand==='fairlife');if(count<3)assert(!await page.locator('.report-approved').innerText().then(s=>s.includes('Nabídka 3')));
  console.log(brand,count,JSON.stringify({...stats,first:undefined}));if(count===2)await page.pdf({path:out+'/'+brand+'.pdf',preferCSSPageSize:true,printBackground:true});
 }
 // An unused middle slot must not shift premiums, recommended index or risk values.
 await page.evaluate(()=>{d.offers[1]={productId:'',premium:null};d.recommended=2;const p=d.adults[0];d.coverage[p.id].death.offers=[1111111,9999999,2222222];render();});
 assert.equal(await page.locator('.r-prices article').count(),2);const text=await page.locator('.report-approved').innerText();assert(!text.includes('9 999 999'));assert(text.replace(/\s/g,'').includes('2222222'));assert.equal(await page.locator('.r-prices .r-chosen').count(),1);
 // Recommended insurer alone supplies cover values; alternatives remain price/rating cards.
 for(const brand of ['fairlife','mantra']){
  await page.evaluate(brand=>{d.reportBrand=brand;const p=d.adults[0];d.coverage[p.id].death.offers=[1111111,9999999,2222222];d.coverage[p.id].death.terms=['ONLY-ALTERNATIVE-A','ONLY-ALTERNATIVE-B','CHOSEN-TERM'];d.recommended=2;render();paginateReport();},brand);
  const output=await page.locator('.report-approved').innerText();assert(!output.includes('V čem se nabídky liší'));assert(!output.includes('ONLY-ALTERNATIVE'));assert(output.includes('CHOSEN-TERM'));assert(!output.replace(/\s/g,'').includes('1111111'));assert(output.replace(/\s/g,'').includes('2222222'));
 }
 // Reference-sized family stays together; test data is fictional.
 for(const brand of ['fairlife','mantra']){
  await page.evaluate(brand=>{d=L.normalize(L.fresh());d.reportBrand=brand;d.adults[0].name='Testovací rodič';d.adults[0].birth='1989-05-22';d.adults[0].income.employment=48000;d.expenses.home=25000;d.children=Array.from({length:2},(_,i)=>Object.assign(L.person(),{name:'Testovací dítě '+(i+1),birth:'2023-02-02'}));L.syncCoverage(d);d.offers=products.slice(0,3).map((p,i)=>({productId:p.id,premium:2000+i*300}));d.recommended=1;d.message='Doporučení pro rodinu. '.repeat(12);d.recommendationReason='Důvody doporučení vybraného pojištění. '.repeat(8);for(const p of [...L.active(d),...d.children])for(const [,r]of L.coverageRows(d,p)){r.current=100000;r.offers=[123456,234567,345678];}d.step=8;render();paginateReport();},brand);
  console.log('reference',brand,await page.locator('.report-page').evaluateAll(ps=>ps.map(p=>({title:p.querySelector('h2').textContent,height:p.getBoundingClientRect().height,text:p.innerText.length}))));await page.pdf({path:out+'/reference-'+brand+'.pdf',preferCSSPageSize:true,printBackground:true});
  assert.equal(await page.locator('.report-page').count(),7,'Reference-sized family: '+brand);assert.equal(await page.locator('.r-comparison').count(),1);assert.equal(await page.locator('.r-comparison .r-person-table').count(),3);assert(!await page.locator('.report-approved').innerText().then(s=>s.includes('V čem se nabídky liší')));await page.pdf({path:out+'/reference-'+brand+'.pdf',preferCSSPageSize:true,printBackground:true});
 }
 // No repeated recommendation; comparison always ends with ratings, then guarantee.
 for(const brand of ['mantra','fairlife'])for(const children of [0,2,5]){
  await page.evaluate(({brand,children})=>{d=L.normalize(L.fresh());d.reportBrand=brand;d.adults[0].name='Fiktivní rodič';d.adults[0].income.employment=48000;d.expenses.home=25000;d.children=Array.from({length:children},(_,i)=>Object.assign(L.person(),{name:'Fiktivní dítě '+i,birth:'2016-04-10'}));L.syncCoverage(d);for(const p of [...L.active(d),...d.children])for(const [,r]of L.coverageRows(d,p)){r.current=100000;r.offers=[200000,300000,400000];}d.offers=products.slice(0,3).map((p,i)=>({productId:p.id,premium:2000+i*300}));d.recommended=0;d.message='Osobní analýza rodiny a potřeb. '.repeat(8);d.recommendationReason='Jedinečné zdůvodnění pro klienta. '.repeat(20);d.step=8;render();paginateReport();},{brand,children});
  assert.equal(await page.locator('.r-comparison').count(),1);
  assert.equal(await page.locator('.r-comparison .r-person-table').count(),children+1);
  assert.equal(await page.locator('.r-comparison .r-recommend').count(),0);
  assert.equal(await page.locator('.report-approved').innerText().then(t=>(t.match(/Jedinečné zdůvodnění pro klienta/g)||[]).length),20);
  assert.equal(await page.locator('.r-profile').innerText().then(t=>t.includes('Jedinečné zdůvodnění')&&t.includes('Váš rozpočet')),true);
  assert(await page.locator('.r-comparison').evaluate(p=>p.nextElementSibling.querySelector('h2')?.textContent==='Co bude potřeba při sjednání'&&p.nextElementSibling.nextElementSibling.matches('.r-guarantee')&&p.querySelector('.report-body').lastElementChild.matches('.r-rating')));
  assert(await page.locator('.report-page').evaluateAll(ps=>ps.every(p=>p.getBoundingClientRect().height<1123)));
  if(children===0)assert(await page.locator('.r-person-table td').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>12);
  if(children===2){assert.equal(await page.locator('.report-page').count(),7);await page.pdf({path:out+'/final-'+brand+'.pdf',preferCSSPageSize:true,printBackground:true});}
 }
 // Long family / prose stress: retain content, use repeated table identities, never leave notes alone.
 await page.evaluate(()=>{d.household='partner';Object.assign(d.adults[1],{name:'Druhý dospělý',birth:'1984-05-08',job:'Druhá profese'});d.children=Array.from({length:3},(_,i)=>Object.assign(L.person(),{name:'Dítě '+(i+1),birth:'2016-04-10'}));d.message=Array(100).fill('Dlouhá osobní analýza pro kontrolu úplnosti tisku.').join(' ');L.syncCoverage(d);d.step=8;render();paginateReport();});
 assert(await page.locator('.report-approved').innerText().then(s=>s.includes('Druhý dospělý')&&s.includes('Dítě 3')));assert.equal(await page.locator('[data-layout-warning]').count(),0);assert(await page.locator('.report-page').count()<20);assert.equal(await page.locator('.report-approved').innerText().then(s=>(s.match(/Dlouhá osobní analýza pro kontrolu úplnosti tisku\./g)||[]).length),100);assert(await page.locator('.report-page').evaluateAll(ps=>ps.every(p=>p.getBoundingClientRect().height<1123)));
 const firstPagination=await page.locator('.report-approved').innerText();await page.evaluate(()=>paginateReport());assert.equal(await page.locator('.report-approved').innerText(),firstPagination,'Repeated print must not add continuation pages or duplicate content');
 await page.pdf({path:out+'/long-family.pdf',preferCSSPageSize:true,printBackground:true});assert.deepEqual(errors,[]);console.log('PASS report variants, identity, original indices, print bounds, empty-tail guard and long content.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
