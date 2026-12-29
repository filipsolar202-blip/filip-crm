const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium,launchOptions} = require('./runtime.cjs');
const root = path.resolve(__dirname,'../..');
(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const ctx = await browser.newContext();
    const fixture = require('./fixture.cjs');
    let answer;
    await ctx.route('**/*',route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/form-inbox') return route.fulfill({json:url.search ? {ok:true,answer,receivedAt:Date.now()} : {ok:true,ids:answer?[answer.crmFormRequest]:[]}});
      if (url.pathname === '/form-ticket') {
        assert.equal(route.request().postDataJSON().formId,'life-health');
        return route.fulfill({json:{ok:true,signature:'test',expires:Date.now()+60000}});
      }
      if (url.hostname === 'script.google.com') {
        const body = route.request().postDataJSON();
        assert.equal(body.formId,'life-health');
        answer = body.data;
        return route.fulfill({json:{ok:true,request:answer.crmFormRequest}});
      }
      const file = path.join(root,url.pathname.replace(/^\/filip-crm\//,'/'));
      if (!['crm.test','filipsolar202-blip.github.io'].includes(url.hostname) || !file.startsWith(root+path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({path:file});
    });
    await ctx.addInitScript(seed=>{
      if(location.hostname==='crm.test'&&!localStorage.getItem('filip_crm_main_v1')) localStorage.setItem('filip_crm_main_v1',JSON.stringify(seed));
    },fixture);
    const crm = await ctx.newPage();
    await crm.goto('https://crm.test/FILIP-CRM.html');
    await crm.locator('[data-view="forms"]').click();
    const insurer=process.argv[2]||'shared';
    let link;
    if(insurer==='shared'){
      await crm.getByRole('button',{name:'Univerzální zdravotní dotazník'}).click();
      const preview=await ctx.newPage();
      await preview.goto(await crm.locator('#healthPreview').getAttribute('href'));
      await preview.locator('#interactive').waitFor();
      assert.equal(await preview.locator('#interactive button.primary').isVisible(),false);
      await preview.close();
      await crm.locator('#healthClient').selectOption('1');
      await crm.locator('#healthCase').selectOption('30');
      await crm.locator('#healthPrepare').click();
      await crm.locator('#healthRecord.show').waitFor();
      link=await crm.evaluate(()=>findClient(1).clientForms.at(-1).url);
      assert.equal(await crm.evaluate(()=>String(findClient(1).clientForms.at(-1).opportunityId)),'30');
    }else{
      // Previously issued links must remain usable after the unified picker replaces the old UI.
      link=await crm.evaluate(async insurer=>{
        const id=crypto.randomUUID(),ticket=await CrmForms.issueTicket(id,'life-health');
        const scope=insurer==='nn'?'base':'standard',interactive=['nn','koop'].includes(insurer);
        const url=new URL('https://filipsolar202-blip.github.io/filip-crm/assets/life/health/dotaznik.html');
        url.hash=new URLSearchParams({request:id,insurer,...(interactive?{interactive:'1',scope}:{}),...ticket});
        (findClient(1).clientForms||=[]).push({id,formId:'life-health',insurer,...(interactive?{healthScope:scope}:{}),name:'Test',url:url.href,responses:[]});
        persist();return url.href;
      },insurer);
    }
    const client = await ctx.newPage();
    await client.goto(link);
    if(['shared','nn','koop'].includes(insurer)){
      const form=client.locator('#interactive');
      if(insurer==='shared')assert.equal(await form.locator('[name=name]').inputValue(),'Testovací klient Alfa');
      for(const [name,value] of Object.entries({name:'Test Alfa',age:'35',height:'175',weight:'75',doctor:'Test lékař'})) await form.locator('[name="'+name+'"]').fill(value);
      await form.locator('[name="sex"]').selectOption('male');
      await form.locator('input[value="yes"][name="'+(insurer==='nn'?'base':insurer==='shared'?'k1b':'smoke')+'"]').check();
      await form.locator('textarea:visible').fill('Test kladné odpovědi');
      if(insurer==='shared'){
        const pressure=form.locator('input[name=bp][value=yes]');
        await pressure.check();
        await pressure.locator('xpath=ancestor::fieldset[1]').locator('textarea').fill('Test rozbalené podotázky');
        const administrative=form.locator('fieldset').filter({has:client.locator('input[name=allianzPreassessment]')});
        await administrative.locator('input[value=yes]').check();
        await administrative.locator('textarea').fill('Test administrativního údaje');
      }
      for(const input of await form.locator('fieldset:visible input[value="no"]').all()){
        if(!await input.locator('..').locator('..').locator('input:checked').count()) await input.check();
      }
      for(const checkbox of await form.getByRole('checkbox').all()) await checkbox.check();
      await form.locator('button.primary').click();
    }else{
      await client.locator('#pdf').setInputFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% synthetic\n%%EOF')});
      for(const checkbox of await client.locator('#upload').getByRole('checkbox').all()) await checkbox.check();
      await client.locator('#upload').getByRole('button',{name:'Předat dotazník poradci'}).click();
    }
    await client.getByText('Děkujeme za vyplnění!').waitFor();
    await crm.reload();
    await crm.waitForFunction(()=>findClient(1)?.clientForms?.some(r=>r.responses.length));
    const result = await crm.evaluate(a=>{
      const r=findClient(1).clientForms.at(-1);
      return [r.responses.length,CrmHealthForms.accept(r.id,a,Date.now()),r.responses.length,CrmHealthForms.accept(r.id,{...a,insurer:'wrong'},Date.now()),a.pdf?JSON.stringify(r).includes(a.pdf):!CrmHealthForms.model(findClient(1)).includes('Test kladné odpovědi'),findClient(2).clientForms?.length||0];
    },answer);
    assert.deepEqual(result,[1,true,1,false,false,0]);
    if(insurer==='shared'){
      const model=await crm.evaluate(()=>CrmHealthForms.model(findClient(1)));
      assert.equal((model.match(/<li>/g)||[]).length,2);
      assert.ok(model.includes('Test rozbalené podotázky'));
      assert.ok(model.includes('Test kladné odpovědi'));
      assert.ok(!model.includes('Test administrativního údaje'));
    }
    await crm.evaluate(id=>CrmForms.openRecord(id),answer.crmFormRequest);
    await crm.getByRole('button',{name:'Doplnit telefonicky'}).click();
    await crm.getByText(/Testovací klient Alfa · Doplnit s klientem/).waitFor();
    console.log('OK',insurer,'– odeslání, příjem, izolace klienta, kontrola rizik a stavu.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
