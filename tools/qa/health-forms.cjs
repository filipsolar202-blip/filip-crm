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
      const household=await crm.evaluate(()=>{
        const c=findClient(1),r={id:crypto.randomUUID(),formId:'life',responses:[],opportunityId:30};
        (c.clientForms||=[]).push(r);
        const data=Life.fresh();data.crmFormRequest=r.id;data.household='married';
        data.adults[0].name=clientName(c);data.adults[1].name='Test Partner';data.adults[1].birth='1990-04-04';
        data.adults[1].height=172;data.adults[1].weight=67;data.adults[1].sex='female';
        data.children=[{name:'Test Dítě',birth:'2020-03-01',height:117}];
        LifeCase.received(c,r,data,r.id,Date.now());LifeCase.received(c,r,data,r.id,Date.now());
        return [r.responses.length,c.familyLinks.map(l=>[l.type,findClient(l.clientId).familyLinks[0].type])];
      });
      assert.deepEqual(household,[1,[['partner','partner'],['child','parent']]]);
      await crm.evaluate(()=>LifeCase.offer(30));
      await crm.locator('#lifeOfferText').fill('Varianta A a B');
      await crm.locator('#lifeOfferNext').fill('2099-01-01');
      await crm.locator('#lifeOfferSent').click();
      await crm.locator('#lifeChoice').fill('Varianta B');
      await crm.locator('#lifeInsured').getByLabel(/Test Dítě/).check();
      await crm.locator('#lifeChosen').click();
      assert.ok(await crm.locator('#healthChoices').getByLabel(/Test Dítě/).isChecked());
      assert.equal(await crm.locator('#healthCase').inputValue(),'30');
      assert.equal(await crm.evaluate(()=>state.opportunities.find(o=>o.id===30).lifeVariant),'Varianta B');
      await crm.evaluate(()=>closeModal('healthForms'));
      await crm.getByRole('button',{name:'Univerzální zdravotní dotazník'}).click();
      const preview=await ctx.newPage();
      await preview.goto(await crm.locator('#healthPreview').getAttribute('href'));
      await preview.locator('#interactive').waitFor();
      assert.equal(await preview.locator('.actions button.primary').isVisible(),false);
      await preview.close();
      await crm.locator('#healthClient').selectOption('1');
      await crm.locator('#healthCase').selectOption('30');
      const picks=crm.locator('#healthChoices');
      await picks.getByLabel(/Test Dítě/).uncheck();await picks.getByLabel(/Klient/).uncheck();
      assert.equal(await crm.locator('#healthPrepare').isEnabled(),false);
      await picks.getByLabel(/Test Partner/).check();
      await picks.getByLabel(/Test Dítě/).check();
      const familyPreview=await ctx.newPage();
      await familyPreview.goto(await crm.locator('#healthPreview').getAttribute('href'));
      assert.equal(await familyPreview.locator('#interactive [name=name]').inputValue(),'Test Partner');
      await familyPreview.setViewportSize({width:1600,height:1000});
      assert.ok((await familyPreview.locator('main').boundingBox()).width>1450);
      assert.equal(await familyPreview.locator('iframe').count(),0);
      assert.equal(await familyPreview.locator('.health-person:visible').count(),1);
      await familyPreview.getByRole('button',{name:'Test Dítě',exact:true}).click();
      const child=familyPreview.locator('#health-person-2');
      assert.equal(await child.locator('[name=height]').inputValue(),'117');
      await child.locator('[name=weight]').fill('23');
      await familyPreview.getByRole('button',{name:'Test Partner',exact:true}).click();
      assert.equal(await child.isVisible(),false);
      await familyPreview.getByRole('button',{name:'Test Dítě',exact:true}).click();
      assert.equal(await child.locator('[name=weight]').inputValue(),'23');
      assert.equal(await child.locator('[name=child3][value=yes]').isVisible(),false);

      await child.locator('[name=area_care][value=yes]').check();
      assert.ok(await child.locator('[name=child3][value=yes]').isVisible());
      assert.equal(await child.locator('[name=work]').isVisible(),false);
      assert.equal(await child.locator('[name=birthWeight][value=yes]').isVisible(),false);
      const newborn=await familyPreview.evaluate(()=>new Date().getFullYear()+'-01-01');
      await child.locator('[name=birth]').fill(newborn);
      await child.locator('[name=area_history][value=yes]').check();
      assert.ok(await child.locator('[name=birthWeight][value=yes]').isVisible());
      await child.locator('[name=birthWeight][value=yes]').check();
      await child.locator('textarea:visible').fill('Test porodní hmotnosti');
      await child.locator('[name=birth]').fill('2020-03-01');
      assert.equal(await child.locator('[name=birthWeight]:checked').count(),0);
      const boundary=await familyPreview.evaluate(()=>{
        const ids=(age,range,answers={},edition)=>HealthIntake.questions('shared','standard',{age:String(age),sex:'female',nnMinorScope:range},answers,edition).map(q=>q.id);
        return [
          ids(2).includes('birthWeight'), !ids(3).includes('birthWeight'),
          ids(14,'child').includes('child6'), !ids(14,'childInfo').includes('child6'),
          ids(15,'base').includes('nnMinor_base'), !ids(15,'base').includes('nnMinor_adult1a'),
          ids(15,'base',{nnMinor_base:{value:'yes'}}).includes('nnMinor_adult1a'),
          ids(17).includes('child3'), ids(17,'full').includes('nnMinor_adult9'),
          !ids(18).includes('child3'), !ids(18).includes('nnMinor_other'),
          !ids(10,null,{},HealthQuestions.shared.previous.previous.previous.version).includes('child3')
        ];
      });
      assert.ok(boundary.every(Boolean));
      await familyPreview.close();
      await picks.getByLabel(/Klient/).check();await picks.getByLabel(/Test Dítě/).uncheck();
      assert.ok(!decodeURIComponent(await crm.locator('#healthPreview').getAttribute('href')).includes('Test+Dítě'));
      await picks.getByLabel(/Test Dítě/).check();
      await crm.locator('#healthPrepare').click();
      await crm.locator('#healthRecord.show').waitFor();
      await crm.getByRole('button',{name:'Připravit e-mail',exact:true}).click();
      await crm.locator('#clientMailDraft.show').waitFor();
      assert.ok(await crm.evaluate(()=>clientMailDrafts[0].body.includes(findClient(1).clientForms.at(-1).url) && clientMailDrafts[0].to===findClient(1).email));
      assert.equal(await crm.evaluate(()=>clientMailDrafts[0].subject),'Zdravotní dotazník k vyplnění');
      assert.equal(await crm.locator('#clientMailDraft a').filter({hasText:'Zdravotní dotazník k vyplnění'}).getAttribute('href'),await crm.evaluate(()=>findClient(1).clientForms.at(-1).url));
      await crm.evaluate(()=>closeModal('clientMailDraft'));
      await crm.locator('#healthNextDate').fill('2099-01-02');
      await crm.getByRole('button',{name:'Potvrdit skutečné odeslání'}).click();
      assert.ok(await crm.evaluate(()=>findClient(1).clientForms.at(-1).sentDate));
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
      for(const [name,value] of Object.entries({name:'Test Alfa',age:'35',height:'175',weight:'75',doctor:'Test lékař'})) {const input=form.locator('[name="'+name+'"]');if(await input.isEditable())await input.fill(value);}
      await form.locator('[name="sex"]').selectOption('male');
      if(insurer==='shared'){
        assert.ok(await form.locator('[name=doctorContact]').evaluate(el=>!el.validity.valid));
        await form.locator('[name=doctorContact]').fill('Ordinace Test');
        const columns=()=>form.locator('[name=doctor]').evaluate(el=>getComputedStyle(el.parentElement).gridTemplateColumns.split(' ').length);
        await client.setViewportSize({width:390,height:844});assert.equal(await columns(),1);
        await client.setViewportSize({width:1100,height:840});assert.equal(await columns(),2);
        await form.getByLabel('Kuřák',{exact:true}).check();
        assert.equal(await form.locator('[name=smoke]:checked').inputValue(),'yes');
        assert.equal(await form.locator('[name=smoke]').first().locator('xpath=ancestor::fieldset[1]').locator('textarea:visible').count(),0);
        await form.getByLabel('Nekuřák',{exact:true}).check();
        const area=form.locator('.health-area:has([name=area_conditions])');
        const original=await area.evaluate(el=>getComputedStyle(el).backgroundColor);
        await form.locator('[name=area_conditions][value=no]').check();
        assert.ok(await area.locator('.complete').isVisible());
        assert.notEqual(await area.evaluate(el=>getComputedStyle(el).backgroundColor),original);
        assert.equal(await area.locator('textarea:visible').count(),0);
        assert.equal(await form.locator('input[name^=area_][value=no]:visible').count(),6);
        await form.locator('[name=area_conditions][value=yes]').check();
        await form.locator('[name=k1b][value=yes]').check();
        await form.locator('textarea:visible').fill('Původní údaj');
        await form.locator('[name=area_conditions][value=no]').check();
        assert.equal(await form.locator('textarea:visible').count(),0);
        await form.locator('[name=area_conditions][value=yes]').check();
        assert.equal(await form.locator('[name=k1b]:checked').count(),0);
        await form.locator('[name=area_insurance][value=yes]').check();
      }
      await form.locator('input[value="yes"][name="'+(insurer==='nn'?'base':insurer==='shared'?'k1b':'smoke')+'"]').check();
      await form.locator('textarea:visible').fill('Test kladné odpovědi');
      if(insurer==='shared'){
        const pressure=form.locator('input[name=bp][value=yes]');
        await pressure.check();
        await pressure.locator('xpath=ancestor::fieldset[1]').locator('textarea').fill('Test rozbalené podotázky');
        const administrative=form.locator('[name=allianzPreassessment]').first().locator('xpath=ancestor::fieldset[1]');
        await administrative.locator('input[value=yes]').check();
        await administrative.locator('textarea').fill('Test administrativního údaje');
      }
      for(const input of await form.locator('fieldset input[value="no"]:visible').all()){
        if(!await form.locator('input[name="'+await input.getAttribute('name')+'"]:checked').count()) await input.check();
      }
      for(const checkbox of await form.getByRole('checkbox').all()) await checkbox.check();
      if(insurer==='shared'){

        await client.getByRole('button',{name:'Test Partner',exact:true}).click();
        const extra=client.locator('#health-person-2');
        for(const [k,v] of Object.entries({name:'Test Partner',birth:'1990-04-04',height:'172',weight:'67'}))assert.equal(await extra.locator('[name="'+k+'"]').inputValue(),v);
        await extra.locator('[name=doctorContact]').fill('Ordinace Test');
        await extra.locator('[name=doctor]').fill('Test lékař');
        await extra.locator('[name=sex]').selectOption('female');
        for(const no of await extra.locator('fieldset input[value=no]:visible').all())await no.check();
        for(const check of await extra.getByRole('checkbox').all())await check.check();
        await client.getByRole('button',{name:'Test Dítě',exact:true}).click();
        const kid=client.locator('#health-person-3');
        await kid.locator('[name=doctorContact]').fill('Ordinace Test');
        await kid.locator('[name=weight]').fill('22');
        await kid.locator('[name=sex]').selectOption('female');
        await kid.locator('[name=doctor]').fill('Test pediatr');
        await kid.locator('[name=area_injuries][value=yes]').check();
        await kid.locator('[name=childInjuryEffects][value=yes]').check();
        await kid.getByLabel('Druh úrazu, místo na těle a strana, rok a trvalý následek').fill('Test · levé zápěstí, 2025, omezený pohyb');
        await kid.getByRole('checkbox',{name:'Odborné vyšetření',exact:true}).check();
        await kid.getByRole('textbox',{name:/Vyšetření za posledních 10 let/}).fill('Test · kontrolní RTG 04/2025');
        for(const no of await kid.locator('fieldset input[value=no]:visible').all()){
          if(!await kid.locator('input[name="'+await no.getAttribute('name')+'"]:checked').count())await no.check();
        }
        await client.getByRole('button',{name:'Test Partner',exact:true}).click();
        await client.locator('.actions button.primary').click();
        assert.ok(await kid.isVisible());
        await kid.locator('[name=truth]').check();await kid.locator('[name=consent]').check();
      }
      await client.locator('button.primary:visible').click();
    }else{
      await client.locator('#pdf').setInputFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% synthetic\n%%EOF')});
      for(const checkbox of await client.locator('#upload').getByRole('checkbox').all()) await checkbox.check();
      await client.locator('#upload').getByRole('button',{name:'Předat dotazník poradci'}).click();
    }
    await client.getByText('Děkujeme za vyplnění!').waitFor();
    await crm.reload();
    await crm.waitForFunction(()=>findClient(1)?.clientForms?.some(r=>r.formId==='life-health' && r.responses.length));
    const result = await crm.evaluate(a=>{
      const r=findClient(1).clientForms.at(-1);
      return [r.responses.length,CrmHealthForms.accept(r.id,a,Date.now()),r.responses.length,CrmHealthForms.accept(r.id,{...a,insurer:'wrong'},Date.now()),a.pdf?JSON.stringify(r).includes(a.pdf):!CrmHealthForms.model(findClient(1)).includes('Test kladné odpovědi'),findClient(2).clientForms?.length||0];
    },answer);
    assert.deepEqual(result,[1,true,1,false,false,0]);
    if(insurer==='shared'){
      assert.equal(answer.additionalPeople[0].person.name,'Test Partner');
      assert.ok(Object.values(answer.additionalPeople[0].answers).every(a=>a.value==='no' && a.detail===''));
      assert.equal(await crm.evaluate(()=>findClient(1).clientForms.at(-1).responses[0].intake.additionalPeople[0].person.name),'Test Partner');
      const family=await crm.evaluate(()=>CrmHealthForms.familyView(state.clients.find(c=>c.name==='Test Partner')));
      assert.ok(family.includes('Test Partner')&&!family.includes('Test kladné odpovědi'));
      assert.ok(family.includes('Onemocnění</b>') && family.includes('Úrazy</b>') && !family.includes('<li>'));
      const previousView=await crm.evaluate(()=>{
        const partner=state.clients.find(c=>c.name==='Test Partner');
        const record=findClient(1).clientForms.at(-1), person=record.responses[0].intake.additionalPeople[0];
        const copy=structuredClone(person);copy.edition=HealthQuestions.shared.previous.version;
        record.responses[0].intake.additionalPeople[0]=copy;
        try{return CrmHealthForms.familyView(partner);}finally{record.responses[0].intake.additionalPeople[0]=person;}
      });
      assert.ok(previousView.includes('Onemocnění</b>') && !previousView.includes('<li>'));
      const model=await crm.evaluate(()=>CrmHealthForms.model(findClient(1)));
      assert.equal((model.match(/<li>/g)||[]).length,3);
      assert.ok(model.includes('kontrolní RTG 04/2025'));
      assert.ok(await crm.evaluate(()=>CrmHealthForms.familyView(state.clients.find(c=>c.name==='Test Dítě')).includes('levé zápěstí')));
      assert.ok(model.includes('Test rozbalené podotázky'));
      assert.ok(model.includes('Test kladné odpovědi'));
      assert.ok(!model.includes('Test administrativního údaje'));
    }
    await crm.evaluate(id=>CrmForms.openRecord(id),answer.crmFormRequest);
    await crm.getByRole('button',{name:'Doplnit telefonicky'}).click();
    await crm.getByText(/Testovací klient Alfa · Doplnit s klientem/).waitFor();
    if(insurer==='shared'){
      const id='00000000-0000-4000-8000-000000000001';
      answer={...answer,crmFormRequest:id};
      await crm.reload();
      await crm.evaluate(()=>CrmForms.render());
      await crm.waitForFunction(()=>document.querySelector('#formsInboxList')?.textContent.includes('Test Alfa'));
      let reads=0;
      await crm.route('**/form-inbox?id=*',route=>{reads++;return route.abort();});
      crm.once('dialog',dialog=>dialog.dismiss());
      await crm.evaluate(id=>CrmForms.dismissInbox(id),id);
      assert.ok(await crm.evaluate(id=>!state.dismissedFormDeliveries?.includes(id),id));
      crm.once('dialog',dialog=>{assert.ok(dialog.message().includes('Test Alfa'));return dialog.accept();});
      await crm.evaluate(id=>CrmForms.dismissInbox(id),id);
      assert.equal(reads,0);
      await crm.reload();
      assert.ok(await crm.evaluate(id=>state.dismissedFormDeliveries.includes(id),id));
    }
    console.log('OK',insurer,'– odeslání, příjem, izolace klienta, kontrola rizik a stavu.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
