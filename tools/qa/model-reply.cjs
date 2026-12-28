const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,launchOptions}=require('./runtime.cjs');
(async()=>{
 const browser=await chromium.launch(launchOptions);
 try{
  for(const choice of ['replace','keep','defer']){
   const context=await browser.newContext(),root=path.resolve(__dirname,'../..');
   let uploads=0;
   const content=Buffer.from('%PDF-1.4'),ref='clientDocuments/1/'+require('node:crypto').createHash('sha256').update(content).digest('hex')+'_model.pdf';
   await context.route('**/*',route=>{
    const url=new URL(route.request().url()),file=path.join(root,url.pathname);
    if(url.pathname==='/file'&&url.searchParams.get('ref')===ref)return route.fulfill({body:content,contentType:'application/pdf'});
    if(url.pathname==='/client-file'){
     const upload=route.request().postDataJSON();uploads++;assert.equal(upload.clientId,1);
     assert.deepEqual(Buffer.from(upload.dataUrl.split(',')[1],'base64'),content);
     return route.fulfill({json:{ok:true,file:{fileRef:ref,name:'model.pdf',size:content.length,type:'application/pdf',storage:'disk'}}});
    }
    return url.hostname==='crm.test'&&fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'}):route.abort();
   });
   const data=structuredClone(require('./fixture.cjs')),c=data.clients[0];
   c.address='Praha';c.clientForms=[{id:'received',subject:'Dotazník auto',email:'qa@example.invalid',contractId:333,reviewCycle:'2027-02-01',responses:[{}]}];
   data.contracts.push({id:333,clientId:c.id,type:'auto',company:'Allianz',number:'TEST',product:'Auto',anniv:'2027-02-01',lastReviewAnniversary:'2027-02-01'});
   data.opportunities.push({id:444,clientId:c.id,status:'Opportunity',formRequestId:'received',category:'Auta + majetek'});
   await context.addInitScript(d=>localStorage.setItem('filip_crm_main_v1',JSON.stringify(d)),data);
   const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('dialog',d=>{errors.push(d.message());d.dismiss();});
   await p.goto('https://crm.test/FILIP-CRM.html');
   await p.evaluate(()=>{openCaseDetail(444);ModelReply.open(444);});
   await p.selectOption('#mrChoice',choice);
   if(choice==='replace'){
    await p.fill('#mrCompany','UNIQA');await p.fill('#mrPremium','5000');
    assert.equal(await p.inputValue('#mrStart'),'2027-02-01');
   }
   await p.locator('#mrFile').setInputFiles({name:'model.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4')});
   await p.getByRole('button',{name:'Stáhnout PDF · model.pdf'}).waitFor();
   await p.evaluate(()=>{ModelReply.save();closeModal('modelReply');ModelReply.open(444);});
   assert.equal(await p.locator('#mrFile').inputValue(),'');
   assert.equal(await p.evaluate(()=>state.clients[0].documents.find(x=>x.opportunityId===444).file.fileRef),ref);
   if(choice==='replace'){
    await p.evaluate(()=>ModelReply.review());
    await p.locator('[data-term="place"]').fill('Praze');await p.locator('[data-term="reviewed"]').check();
    await p.evaluate(()=>{CrmTerminations.save();closeModal('terminationModal');});
   }
   await p.evaluate(()=>{window.clientMailNativeUrl=d=>{window.qaDraft=d;return '#draft';};ModelReply.mail();});
   const draft=await p.evaluate(()=>qaDraft);assert.doesNotMatch(draft.subject,/^Re:/i);assert.equal(draft.originalSubject,undefined);
   if(choice==='replace'){assert.match(draft.body,/opět nižší pojistné/);assert.ok(draft.body.endsWith('Filip Solár'));}
   assert.equal(uploads,1);assert.equal(await p.evaluate(()=>qaDraft.modelRef),ref);
   assert.equal(await p.evaluate(()=>qaDraft.modelFile),'model.pdf');
   assert.equal(await p.evaluate(()=>!!qaDraft.pdfDocument),choice==='replace');
   await p.evaluate(()=>ModelReply.confirmSent());
   const result=await p.evaluate(()=>({o:state.opportunities.find(x=>x.id===444),s:state.contracts.find(x=>x.id===333),tasks:state.activities.filter(x=>x.terminationId)}));
   assert.deepEqual(errors,[]);assert.ok(result.o.modelReply.sent);
   if(choice==='replace'){
    assert.equal(result.o.status,'Kompletace');assert.equal(result.o.amount,5000);assert.equal(result.o.company,'UNIQA');assert.equal(result.tasks.length,1);assert.equal(result.s.terminations[0].status,'client');
   }else{assert.equal(result.s.anniv,'2028-02-01');assert.equal(result.s.status,'vyrizeno');assert.equal(result.tasks.length,0);}
   await p.evaluate(()=>ModelReply.open(444));
   const download=p.waitForEvent('download');await p.getByRole('button',{name:'Stáhnout PDF · model.pdf'}).click();
   assert.deepEqual(fs.readFileSync(await (await download).path()),content);
   await context.close();
  }
  console.log('PASS model reply, both attachments, completion, follow-up and both keep outcomes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
