// Synthetic data only; isolates report output and questionnaire round trips.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');const {chromium,launchOptions}=require(root+'/tools/qa/runtime.cjs');
(async()=>{const browser=await chromium.launch(launchOptions);try{const ctx=await browser.newContext({viewport:{width:1280,height:900}}),errors=[];
await ctx.route('**/*',r=>{const u=new URL(r.request().url()),f=path.join(root,decodeURIComponent(u.pathname));if(u.hostname==='crm.test'&&f.startsWith(root+'/')&&fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({body:fs.readFileSync(f),contentType:f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html'});return r.abort();});
const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss());await p.goto('https://crm.test/FILIP-CRM.html');await p.waitForFunction(()=>typeof CrmCompleteReport==='object');
await p.evaluate(()=>{state=normalizeState({...def(),clients:[{id:1,name:'Ukázková Jana',birthId:'SECRET_ID',birthDate:'1982-08-19',email:'demo@example.invalid',phone:'123456789',address:'Ukázková 1, Praha',managementPartnerId:'filip'}],contracts:[{id:10,clientId:1,type:'auto',company:'Ukázková pojišťovna',number:'AUTO123',product:'Pojištění auta',amount:'6 000 Kč',anniv:'2027-04-05',paymentFrequency:'Ročně'},{id:11,clientId:1,type:'hypoteka',company:'Ukázková banka',number:'HYPO123',product:'Hypotéka',initialAmount:3000000,amount:15000,dealDate:'2020-04-05',paymentDay:20},{id:12,clientId:1,type:'penze',product:'DPS',company:'Penzijní společnost',number:'DPS123',pensionCurrent:250000,pensionValueDate:'2026-10-31',dealDate:'2015-01-01'}],investmentSnapshots:[{id:21,clientId:1,company:'Atris',product:'Vybraný fond',isin:'TESTCLAS0001',date:'2026-09-01',purchaseDate:'2026-01-10',current:220000,invested:200000,calculationVersion:2,manualAumOverride:true},{id:22,clientId:1,company:'Atris',product:'VYLOUCENY_FOND',isin:'TESTCLAS0002',date:'2026-09-01',purchaseDate:'2026-01-10',current:300000,invested:200000,calculationVersion:2,manualAumOverride:true}]});persist=()=>true;CrmCompleteReport.open(1);});
// Tone follows the client unless explicitly overridden; report branding is self-contained.
await p.evaluate(()=>{findClient(1).communicationTone='informal';CrmCompleteReport.open(1);});
assert.match(await p.locator('[data-report-path="notes.contracts"]').inputValue(),/Tvou situací/);
await p.locator('[data-report-path="toneOverride"]').selectOption('formal');
assert.match(await p.locator('[data-report-path="notes.contracts"]').inputValue(),/Vaší situací/);
await p.locator('[data-report-path="toneOverride"]').selectOption('informal');
assert.equal(await p.locator('[data-report-path="rows.contracts.0.payment"]').inputValue(),'6000');
await p.evaluate(()=>CrmCompleteReport.save());
const branding=await p.evaluate(()=>{const c=findClient(1),d=c.completeClientReport;const fair=CrmCompleteReport.html(c,d);const other={...c,managementPartnerId:'mantra'};return {fair,mantra:CrmCompleteReport.html(other,d),context:JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(decodeURIComponent(c.clientForms[0].url.split('context=')[1])),x=>x.charCodeAt(0))))};});
assert.match(branding.fair,/Tvůj finanční přehled/);assert.match(branding.fair,/Tvoji blízcí/);assert.match(branding.fair,/po přihlášení ověříš/);assert.match(branding.fair,/alt="FairLife"/);assert.match(branding.fair,/Filip Solár/);assert.match(branding.mantra,/alt="Mantra"/);assert(!branding.mantra.includes('Filip Solár'));assert.equal(branding.context.tone,'informal');
await p.evaluate(()=>{const c=findClient(1);c.communicationTone='formal';CrmCompleteReport.open(1);});
assert.equal(await p.locator('[data-report-path="toneOverride"]').inputValue(),'informal');
await p.locator('[data-report-path="notes.loans"]').fill('Vlastní poznámka.');
await p.locator('[data-report-path="toneOverride"]').selectOption('');
assert.equal(await p.locator('[data-report-path="notes.loans"]').inputValue(),'Vlastní poznámka.');
assert.match(await p.locator('[data-report-path="notes.contracts"]').inputValue(),/Vaší situací/);
await p.evaluate(()=>CrmCompleteReport.save());
assert.equal(await p.locator('#completeReport').isVisible(),true);await p.screenshot({path:'/private/tmp/complete-editor.png'});await p.locator('#completeReport .mini-card summary').first().click();await p.locator('[data-report-path="rows.contracts.0.payment"]').fill('6500');await p.locator('[data-report-path="rows.contracts.0.selected"]').uncheck();
await p.evaluate(()=>CrmCompleteReport.save());assert.equal(await p.evaluate(()=>state.contracts[0].amount),'6500');assert.equal(await p.evaluate(()=>findClient(1).clientForms[0].sentDate),undefined);assert.equal(await p.evaluate(()=>state.activities.length),0);
await p.evaluate(()=>{state.contracts[1].amount=17000;CrmCompleteReport.open(1);});assert.equal(await p.locator('[data-report-path="rows.loans.0.payment"]').inputValue(),'17000');assert.equal(await p.locator('[data-report-path="rows.contracts.0.payment"]').inputValue(),'6500');
await p.evaluate(()=>{state.contracts[0].amount=7100;CrmCompleteReport.open(1);});
assert.equal(await p.locator('[data-report-path="rows.contracts.0.payment"]').inputValue(),'7100');
await p.locator('[data-report-path="rows.loans.0.payment"]').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
await p.evaluate(()=>CrmCompleteReport.save());
assert.equal(await p.evaluate(()=>state.contracts[1].amount),'0');
await p.locator('[data-report-path="rows.contracts.0.payment"]').evaluate(el=>{el.value='1 234,50 Kč';el.dispatchEvent(new Event('input',{bubbles:true}));});
await p.evaluate(()=>CrmCompleteReport.save());
assert.equal(await p.evaluate(()=>state.contracts[0].amount),'1234.50');
await p.evaluate(()=>CrmCompleteReport.open(1));
assert.equal(await p.locator('[data-report-path="rows.contracts.0.payment"]').inputValue(),'1234.50');
assert.equal(await p.evaluate(()=>CrmCompleteReport.defaults(findClient(1)).rows.contracts.some(r=>r.id==='12')),false);
await p.locator('[data-report-path="rows.pensions.0.value"]').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
await p.evaluate(()=>CrmCompleteReport.save());
assert.equal(await p.evaluate(()=>state.contracts.find(x=>x.id===12).pensionCurrent),0);
await p.evaluate(()=>CrmCompleteReport.open(1));
assert.equal(await p.locator('[data-report-path="rows.pensions.0.value"]').inputValue(),'0');
const privateReport=await p.evaluate(()=>{state.investmentRecords=[{_providerClientId:1,Investor:'Ukázková Jana',ClientID:'SECRET_ID','Rodné číslo':'SECRET_ID','Investiční společnost':'Test FKI',Fond:'Test FKI',ISIN:'TESTFKI00001','Typ produktu':'FKI','Typ transakce':'Platba','Čistá investice':100000,'Aktuální hodnota investice':120000,'Počet vydaných CP':1000,'Upisovací hodnota':100,'Poslední schválená hodnota CP':120,'Poslední schválená hodnota do':'2026-09-01','Datum připsání platby':'2026-01-10','Datum emise':'2026-01-11'}];const c=findClient(1),d=CrmCompleteReport.defaults(c);const h=CrmCompleteReport.html(c,d);const doc=new DOMParser().parseFromString(h,'text/html');if(!doc.querySelector('.report-provider-block .report-fund-detail .fund-transactions')||doc.querySelector('.report-fund-overview'))throw Error('Základní report má obsahovat karty fondů s transakcemi bez opakované tabulky.');state.investmentRecords=[];return h;});assert(!privateReport.includes('SECRET_ID'));assert(!privateReport.includes('1982-08-19'));
const pendingOutput=await p.evaluate(()=>{state.investmentSnapshots.push({id:99,clientId:1,company:'Test',product:'Čekající test',isin:'TESTPENDING1',date:'2026-11-01',tradeDate:'2026-11-01',purchaseDate:'',current:50000,invested:50000,calculationVersion:2,manualAumOverride:true});const c=findClient(1),d=CrmCompleteReport.defaults(c),included=CrmCompleteReport.html(c,d);d.rows.investments.filter(r=>r.id.startsWith('pending|')).forEach(r=>r.selected=false);const excluded=CrmCompleteReport.html(c,d);state.investmentSnapshots.pop();return {included,excluded};});assert(pendingOutput.included.includes('Čekající test'));assert(!pendingOutput.excluded.includes('Čekající test'));
const html=await p.evaluate(()=>{const c=findClient(1),d=CrmCompleteReport.defaults(c);d.rows.investments.find(x=>x.product==='VYLOUCENY_FOND').selected=false;d.rows.contracts[0].selected=false;return CrmCompleteReport.html(c,d);});assert(!html.includes('SECRET_ID'));assert(!html.includes('1982-08-19'));assert(!html.includes('VYLOUCENY_FOND'));assert(!html.includes('AUTO123'));
const q=await ctx.newPage();q.on('pageerror',e=>errors.push('REPORT '+e.message));await q.setContent(html);assert.equal(await q.locator('.complete-page').count(),4);assert.match(await q.locator('[data-summary-group=total]').innerText(),/220/);await q.screenshot({path:'/private/tmp/complete-report.png',fullPage:true});await q.pdf({path:'/private/tmp/complete-report.pdf',printBackground:true});await q.setViewportSize({width:390,height:844});assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
// Two additional owners, including the same fund and ISIN. Only selected products enter the household report.
await p.evaluate(()=>{
 state.clients.push({id:40,name:'Člen B',email:'private-b@example.invalid'},{id:41,name:'Člen C'});
 state.investmentSnapshots.push({...state.investmentSnapshots[0],id:501,clientId:40,current:90000,invested:80000});
 state.contracts.push({id:502,clientId:41,type:'DPS',product:'Penze C',pensionCurrent:120000});
 state.contracts.push({id:503,clientId:40,type:'auto',product:'Vynechaná pojistka člena'});
 state.investmentRecords.push({_providerClientId:40,Investor:'Člen B',Fond:'Test rodinné FKI',ISIN:'TESTFKI00001','Typ produktu':'FKI','Typ transakce':'Platba','Čistá investice':100000,'Aktuální hodnota investice':120000,fkiManualCurrent:120000,fkiValuationMode:'manual','Datum připsání platby':'2026-01-10','Datum emise':'2026-01-11'});
 CrmCompleteReport.open(1);
});
for(const id of ['40','41']){
 await p.locator('#reportHousehold select').selectOption(id);
 await p.locator('[data-member-add]').click();
}
await p.locator('#reportHousehold details summary').first().click();
await p.locator('[data-member="40"][data-row="503"]').uncheck();
await p.evaluate(()=>CrmCompleteReport.save());
const household=await p.evaluate(()=>{
 const c=findClient(1),html=CrmCompleteReport.html(c,c.completeClientReport);
 const doc=new DOMParser().parseFromString(html,'text/html');
 return {totals:doc.querySelector('.household-summary tbody tr:last-child').textContent.replace(/\s/g,''),
 hasOwner:doc.querySelector('.complete-investments').textContent.includes('Člen B'),
 pens:doc.querySelector('.complete-pensions').textContent,private:html.includes('private-b@example.invalid')||html.includes('Vynechaná pojistka člena'),
 links:[c.familyLinks.length,findClient(40).familyLinks[0].clientId,findClient(41).familyLinks[0].clientId]};
});
assert.match(household.totals,/610000Kč120000Kč120000Kč850000Kč/);
await q.setContent(await p.evaluate(()=>{const c=findClient(1);return CrmCompleteReport.html(c,c.completeClientReport);}));
await q.pdf({path:'/private/tmp/complete-report-household.pdf',printBackground:true});
assert.equal(await q.locator('.household-summary tbody tr').count(),4);
assert(household.hasOwner);assert.match(household.pens,/Penze C · Člen C/);assert(!household.private);assert.deepEqual(household.links,[2,1,1]);
await p.evaluate(()=>CrmCompleteReport.open(1));
assert.equal(await p.locator('#reportHousehold details').count(),2);
await p.locator('#reportHousehold details summary').first().click();
await p.locator('[data-member-remove="40"]').click();await p.evaluate(()=>CrmCompleteReport.save());
assert.equal(await p.evaluate(()=>findClient(1).familyLinks.length),2);
await p.evaluate(()=>{selectedClientId=1;clientSection='overview';renderClientDetailContent();});
await p.locator('[data-household-view="1"]').evaluate(b=>b.click());
const card=p.locator('#householdPortfolio');
await card.waitFor({state:'attached'});
assert.match((await card.textContent()).replace(/\s/g,''),/Celkemzadomácnost850000Kč/);
assert.match(await card.textContent(),/Vynechaná pojistka člena/);
assert.match(await card.textContent(),/Penze C/);
await p.locator('[data-household-view="0"]').evaluate(b=>b.click());
assert.equal(await card.count(),0);
if(process.argv.includes('--report-only')){assert.deepEqual(errors,[]);console.log('PASS client report, contract payments, loan instalments and export');return;}
await p.evaluate(()=>CrmForms.prepare('investments',1));await p.locator('[data-invest-document=identity]').check();const link=await p.locator('#formsLink').inputValue();await q.goto(link.replace('https://filipsolar202-blip.github.io/filip-crm','https://crm.test'));assert.equal(await q.locator('[data-field=clientName]').inputValue(),'Ukázková Jana');assert.equal(await q.locator('[data-document=identity]').count(),0);assert.equal(await q.locator('#clientHelp').evaluate(e=>e.open),false);
const fields=await q.evaluate(()=>Object.fromEntries(InvestmentSchema.fields.map(f=>[f.id,f.options?f.options.at(-1)[0]:f.type==='number'?'0':f.type==='email'?'qa@example.invalid':f.type==='text'?'Test': 'Nevím'])));
const data={type:'filip-investment-intake',version:1,status:'ready',formId:'investments',fields,requestedDocuments:['identity'],attachments:[{kind:'identity',name:'doklad.pdf',data:'data:application/pdf;base64,JVBERi0='}],crmFormRequest:new URL(link).hash.match(/request=([^&]+)/)[1]};
await q.locator('#file').setInputFiles({name:'draft.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...data,status:'draft',attachments:[]}))});for(let i=0;i<4;i++)await q.locator('#next').click();assert.match(await q.locator('#fields').innerText(),/občanského průkazu/);const downloadPromise=q.waitForEvent('download');await q.locator('#next').click();const download=await downloadPromise;const returned=JSON.parse(fs.readFileSync(await download.path(),'utf8'));assert.equal(returned.attachments.length,0);assert.equal(returned.crmFormRequest,data.crmFormRequest);
assert.equal(await q.evaluate(d=>InvestmentIntake.parse(d).attachments.length,data),1);assert.equal(await q.evaluate(d=>{try{InvestmentIntake.parse({...d,formId:'car'});return false}catch{return true}},data),true);
await p.evaluate(d=>CrmForms.preview(d,'odpovedi.json',1),data);await p.locator('#formsIdentity').check();await p.evaluate(()=>CrmForms.receive());assert.equal(await p.evaluate(()=>findClient(1).clientForms.filter(r=>r.formId==='investments').length),1);await p.evaluate(d=>CrmForms.preview(d,'odpovedi.json',1),data);await p.locator('#formsIdentity').check();await p.evaluate(()=>CrmForms.receive());assert.equal(await p.evaluate(()=>findClient(1).clientForms.filter(r=>r.formId==='investments').length),1);
const family=await p.evaluate(async()=>{const m=await import('./assets/family-plan/src/intake-contract.js'),d=m.newIntake();d.self.name='Ukázková Jana';d.crmFormRequest=findClient(1).clientForms.find(r=>r.source==='client-report').id;return d;});await p.evaluate(d=>CrmForms.preview(d,'rodinny-plan.json'),family);assert.equal(await p.locator('#formsReceiveClient').inputValue(),'1');await p.locator('#formsIdentity').check();await p.evaluate(()=>CrmForms.receive());assert(await p.evaluate(()=>state.activities.some(a=>a.text.includes('Zájem o dědický'))));
// Generating a report must not create a contact; explicit dispatch is idempotent.
const beforeDispatch=await p.evaluate(()=>{document.querySelectorAll('.modal.show').forEach(m=>closeModal(m.id));CrmCompleteReport.open(1);window.savedDownload=downloadHtmlFile;downloadHtmlFile=()=>{};return state.activities.length;});
await p.evaluate(()=>CrmCompleteReport.download());
assert.equal(await p.evaluate(()=>state.activities.length),beforeDispatch);
assert.equal(await p.evaluate(()=>findClient(1).completeReportHistory.length),1);
await p.evaluate(()=>CrmCompleteReport.prepareMail());
assert.match(await p.locator('#reportMailBody').inputValue(),/posílám Vám/);
await p.locator('#reportMailTone').selectOption('informal');
assert.match(await p.locator('#reportMailBody').inputValue(),/posílám Ti/);
assert.equal(await p.locator('#reportMailSubject').inputValue(),'Tvůj finanční přehled');
await p.evaluate(()=>{window.previousMail=prepareClientEmail;prepareClientEmail=(c,d)=>{window.mailPreview=d;};CrmCompleteReport.mail();});
assert.equal(await p.evaluate(()=>mailPreview.externalTracking),true);
assert.equal(await p.evaluate(()=>state.activities.length),beforeDispatch);
await p.evaluate(()=>CrmCompleteReport.sent());
assert.equal(await p.evaluate(()=>state.activities.length),beforeDispatch);
await p.locator('#reportMailConfirmed').check();
await p.evaluate(()=>CrmCompleteReport.sent());
assert.equal(await p.evaluate(()=>state.activities.length),beforeDispatch+2);
assert(await p.evaluate(()=>findClient(1).completeReportHistory[0].sentDate));
await p.evaluate(()=>CrmCompleteReport.sent());
assert.equal(await p.evaluate(()=>state.activities.length),beforeDispatch+2);
await p.evaluate(()=>{CrmCompleteReport.open(1);});
await p.getByText('Historie přehledů a odeslání',{exact:true}).click();
assert.match(await p.locator('#completeReport').innerText(),/Odesláno/);

assert.deepEqual(errors,[]);console.log('PASS complete report selection/privacy/save, charts, PDF, mobile, investment intake/prefill/attachments/import/dedup');}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
