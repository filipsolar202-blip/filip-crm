window.CrmHealthForms = (() => {
  const base = 'assets/life/health/';
  const locate = id => state.clients.flatMap(client => (client.clientForms || [])
    .filter(r => r.formId === 'life-health' && r.id === id).map(record => ({client,record})));
  const title = r => HealthForms[r.insurer]?.name || 'Životní pojištění';
  function status(r) {
    if (r.healthReview === 'done') return 'Zkontrolováno';
    if (r.healthReview === 'call') return 'Doplnit s klientem';
    if (r.responses?.length) return 'Přijato ke kontrole';
    return r.sentDate ? 'Čeká na odpověď' : 'Připraveno';
  }
  function receivedLife(c,caseId){
    const records=(c.clientForms||[]).filter(r=>r.formId==='life');
    const latest=rows=>rows.flatMap(r=>r.responses||[]).filter(x=>x.data?.adults).sort((a,b)=>String(b.receivedAt).localeCompare(String(a.receivedAt)))[0]?.data;
    const linked=records.filter(r=>caseId && String(r.opportunityId)===String(caseId));
    return latest(linked) || latest(records) || c.lifeInsurance?.data;
  }
  function ownerProfile(c,adult) {
    const identity=CrmLife.identity(c);
    const history=(c.clientForms||[]).flatMap(r=>r.responses||[]).filter(r=>r.intake?.person).sort((a,b)=>String(b.receivedAt).localeCompare(String(a.receivedAt)));
    const normalize=v=>String(v||'').trim().toLocaleLowerCase().split(/\s+/).sort().join(' ');
    const known=[identity.name,clientName(c)].map(normalize);
    const prior=history.find(r=>known.includes(normalize(r.intake.person.name)))?.intake.person || {};
    const person= !adult.name || known.includes(normalize(adult.name)) ? adult : {};
    return {name:identity.name||clientName(c),birth:identity.birth||person.birth||prior.birth,sex:identity.sex||person.sex||prior.sex,height:person.height||prior.height,weight:person.weight||prior.weight,doctor:prior.doctor,doctorContact:prior.doctorContact,work:person.job||prior.work,sport:person.sportName||prior.sport,smoker:person.smoker===true?true:undefined};
  }
  function candidates(c,caseId){
    const data=receivedLife(c,caseId),people=[];
    people.push({role:'Klient',profile:ownerProfile(c,data?.adults?.[0]||{})});
    function append(p,role){
      const rc=p.nationalId?Life.parseNationalId(p.nationalId):{};
      people.push({role,profile:{name:p.name,birth:p.birth||rc.birth,sex:p.sex||rc.sex,height:p.height,weight:p.weight,work:p.job,sport:p.sportName,smoker:p.smoker===true?true:undefined}});
    }
    if(data){
      for(const p of Life.active(data).slice(1))append(p,'Partner / partnerka');
      for(const p of data.children||[])append(p,'Dítě');
    }
    return people.map(entry=>({...entry,key:JSON.stringify([entry.role,entry.profile.name||'',entry.profile.birth||''])}));
  }
  function open(clientId,caseId) {
    crmExtraModal('healthForms','Univerzální zdravotní dotazník',`<p><a id="healthPreview" target="_blank" rel="noopener">Otevřít náhled dotazníku</a></p><label class="field">Klient<select id="healthClient"><option value="">Vyberte klienta</option>${state.clients.map(c=>`<option value="${esc(c.id)}">${esc(clientName(c))}</option>`).join('')}</select></label>
    <label class="field">Obchodní případ<select id="healthCase"></select></label><fieldset id="healthPeople" hidden><legend>Koho zahrnout do zdravotního dotazníku</legend><p id="healthVariant" hidden></p><div id="healthChoices"></div></fieldset><details><summary>Rozsah pro děti podle návrhu NN</summary><label class="field">Do 15 let<select id="healthNNChild"><option value="">Společný dětský dotazník</option><option value="child">NN · otázky 1–6</option><option value="childInfo">NN · pouze údaje a souběžné pojištění</option></select></label><label class="field">15–17 let<select id="healthNNTeen"><option value="">Společný dětský dotazník</option><option value="base">NN · základní otázka</option><option value="short">NN · základní otázka a otázky 1–4</option><option value="full">NN · celý rozsah</option></select></label></details><label><input id="healthPrefill" type="checkbox" checked> Předvyplnit osobní údaje z CRM</label><p><button class="btn primary" id="healthPrepare">Připravit osobní odkaz</button></p><p role="status" id="healthMessage"></p>`);
    const client=byId('healthClient'), cases=byId('healthCase'), fill=byId('healthPrefill'), btn=byId('healthPrepare');
    client.value=clientId || '';
    let people=[];
    function renderPeople(){
      const c=findClient(client.value), group=byId('healthPeople'), list=byId('healthChoices'), variant=byId('healthVariant');
      list.replaceChildren();people=[];group.hidden=!c;
      if(c){
        const opportunity=state.opportunities.find(o=>String(o.clientId)===client.value && String(o.id)===cases.value);
        const chosen=opportunity?.lifeVariant;
        variant.hidden=!chosen;variant.textContent=chosen?'Vybraná varianta · '+chosen:'';
        people=candidates(c,cases.value);
        for(const [index,entry] of people.entries()){
          const label=document.createElement('label'),box=document.createElement('input');
          box.type='checkbox';box.value=index;box.checked=opportunity?.lifeInsuredPeople?opportunity.lifeInsuredPeople.includes(entry.key):index===0;box.onchange=preview;
          label.style.display='block';label.append(box,' '+entry.role+' · '+(entry.profile.name||'Jméno neuvedeno'));list.append(label);
        }
      }
      preview();
    }
    function profiles(){
      return [...byId('healthChoices').querySelectorAll('input:checked')].map(box=>fill.checked?people[Number(box.value)].profile:{});
    }
    function link(c,extra) {
      const url=new URL(base+'dotaznik.html','https://filipsolar202-blip.github.io/filip-crm/');
      const selected=c?profiles():[];
      url.hash=new URLSearchParams({insurer:'shared',interactive:'1',scope:'standard',...(byId('healthNNChild').value?{nnChild:byId('healthNNChild').value}:{}),...(byId('healthNNTeen').value?{nnTeen:byId('healthNNTeen').value}:{}),...extra,...(selected.length?{profile:JSON.stringify(selected[0])}:{}),...(selected.length>1?{members:JSON.stringify(selected.slice(1))}:{})});
      return url;
    }
    function preview(){
      const c=findClient(client.value),a=byId('healthPreview');
      const count=profiles().length;
      btn.disabled=!c||!count||count>7;
      byId('healthMessage').textContent=count>7?'Jeden odkaz může zahrnout nejvýše sedm osob.':'';
      if(c && btn.disabled)a.removeAttribute('href');else a.href=link(c,{preview:'1'}).href;
    }
    function render(){
      const items=(state.opportunities||[]).filter(o=>String(o.clientId)===client.value);
      cases.replaceChildren(new Option('Založit nový případ životního pojištění',''),...items.map(o=>new Option([o.title||o.product||o.category||'Případ',o.company,o.status].filter(Boolean).join(' · '),o.id)));
      const life=items.filter(o=>o.category==='Život'&&isOpenOpportunity(o));if(life.length===1)cases.value=String(life[0].id);
      if(client.value===String(clientId) && items.some(o=>String(o.id)===String(caseId)))cases.value=String(caseId);
      cases.disabled=!items.length;renderPeople();
    }
    byId('healthNNChild').onchange=byId('healthNNTeen').onchange=preview;client.onchange=()=>{byId('healthNNChild').value=byId('healthNNTeen').value='';render();};cases.onchange=renderPeople;fill.onchange=preview;render();
    btn.onclick=async ()=>{
      const c=findClient(client.value), insurer='shared',healthScope='standard', opportunityId=cases.value;
      if(!c||!profiles().length)return;
      byId('healthPeople').disabled=true;
      btn.disabled=client.disabled=cases.disabled=fill.disabled=true;
      try {
        const id = crypto.randomUUID(), ticket = await CrmForms.issueTicket(id,'life-health');
        const url=link(c,{request:id,expires:ticket.expires,signature:ticket.signature});
        const clientNow=findClient(c.id);
        if(!clientNow || opportunityId && !state.opportunities.some(o=>String(o.id)===opportunityId && String(o.clientId)===String(c.id))) throw Error('Klient nebo případ už není dostupný.');
        const newCase=opportunityId?null:{id:uid(),clientId:c.id,category:'Život',product:'Životní pojištění',status:'Opportunity',managementPartnerId:clientManagementId(c),createdAt:today(),updatedAt:today(),statusDate:today(),history:[]};
        if(newCase)state.opportunities.push(newCase);
        const record={id,formId:'life-health',insurer,healthScope,opportunityId:opportunityId||newCase.id,name:'Univerzální zdravotní dotazník',url:url.href,updatedAt:new Date().toISOString(),responses:[]};
        clientNow.clientForms ||= [];
        clientNow.clientForms.push(record);
        if (!persist()) { clientNow.clientForms.pop();if(newCase)state.opportunities.pop(); throw Error('Osobní odkaz se nepodařilo uložit.'); }
        closeModal('healthForms'); renderActiveView(); detail(id);
      } catch (e) { byId('healthMessage').textContent = 'Zkontrolujte připojení schránky dotazníků. '+e.message; }
      finally { const group=byId('healthPeople');if(group)group.disabled=false;btn.disabled=client.disabled=fill.disabled=false;cases.disabled=cases.options.length<2; }
    };
  }
  function detail(id) {
    const matches = locate(id);
    if (matches.length !== 1) return;
    const {client,record:r} = matches[0];
    crmExtraModal('healthRecord',r.name,`<p>${esc(clientName(client))} · ${esc(status(r))}</p><div class="actions" id="healthActions"></div><p role="status" id="healthResult"></p>`);
    byId('healthRecord').dataset.request = id;
    function action(text,fn) {
      const btn = document.createElement('button'); btn.className='btn'; btn.textContent=text;
      btn.onclick = async () => { btn.disabled=true; try { await fn(); } catch { byId('healthResult').textContent='Akci se nepodařilo dokončit. Ověřte připojení schránky.'; } finally { btn.disabled=false; } };
      byId('healthActions').append(btn);
    }
    function change(fields) {
      const before = structuredClone(r);
      Object.assign(r,fields,{updatedAt:new Date().toISOString()});
      if (!persist()) { for(const key of Object.keys(r)) delete r[key]; Object.assign(r,before); throw Error(); }
      renderActiveView(); detail(id);
    }
    if(r.opportunityId){const o=state.opportunities.find(o=>String(o.id)===String(r.opportunityId)&&String(o.clientId)===String(client.id));if(o)byId('healthActions').insertAdjacentHTML('beforebegin','<p>Obchodní případ · '+esc(o.title||o.product||o.category||String(o.id))+'</p>');}
    if (!r.responses.length) {
      if(r.url){const a=document.createElement('a');a.textContent='Otevřít osobní dotazník';a.href=r.url;a.target='_blank';a.rel='noopener';byId('healthActions').append(a);}
      action('Připravit e-mail',()=>prepareClientEmail(client,{externalTracking:true,to:client.email||'',subject:'Zdravotní dotazník k vyplnění',
        body:r.healthScope?'Dobrý den,\n\nprosím Vás o vyplnění zdravotního dotazníku. Potřebuji ho k přípravě pojistné smlouvy podle varianty, na které jsme se domluvili.\n\nZdravotní dotazník k vyplnění:\n'+r.url+'\n\nVaše odpovědi projdu a v případě potřeby Vám zavolám.\n\nPřeji Vám hezký den.':'Dobrý den,\n\n'+(HealthForms[r.insurer].file?'v osobním odkazu najdete dotazník':'v příloze najdete dotazník')+' pro '+title(r)+'. Vyplňte jej prosím a předejte mi jej jako PDF přes osobní odkaz. Odpovědi projdu a v případě potřeby Vám zavolám.\n\n'+r.url}));
      if (!r.healthScope && !HealthForms[r.insurer].file) byId('healthResult').textContent='Před odesláním přiložte do e-mailu dotazník z návrhu pojišťovny.';
      if (!r.sentDate){
        const o=state.opportunities.find(x=>String(x.id)===String(r.opportunityId)&&String(x.clientId)===String(client.id));
        if(o)byId('healthActions').insertAdjacentHTML('beforebegin','<label class="field">Další kontakt<input required type="date" id="healthNextDate" min="'+today()+'"></label>');
        action('Potvrdit skutečné odeslání',()=>{
          if(!o)return change({sentDate:today()});
          if(!byId('healthNextDate').reportValidity())return;
          const before=structuredClone(state),next=val('healthNextDate'),task=LifeCase.contact(o,'Odeslán zdravotní dotazník',next);
          if(!task)return;
          Object.assign(r,{sentDate:today(),reminderId:task.id,reminderDate:next,updatedAt:new Date().toISOString()});
          if(!persist()){state=before;throw Error();}
          renderActiveView();detail(id);
        });
      }
    } else {
      if (r.responses[0]?.intake) byId('healthResult').innerHTML=answerView(r.responses[0].intake,false);
      else action('Stáhnout vyplněný dotazník',async ()=>{
        const {answer} = await CrmForms.readDelivery(id);
        if (!valid(answer,r)) throw Error();
        const bytes=Uint8Array.from(atob(answer.pdf),c=>c.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})), a=document.createElement('a');
        a.href=url; a.download='Zdravotní dotazník - '+title(r)+'.pdf'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),60000);
      });
      action('Doplnit telefonicky',()=>change({healthReview:'call'}));
      action('Označit jako zkontrolované',()=>change({healthReview:'done'}));
    }
  }
  const answerAreas=new Map([['smoke','Kouření'],['k4','Úrazy'],['k5','Úrazy']]);
  for(const [id,title,,ids] of HealthSections.groups){
    const area=({conditions:'Onemocnění',injuries:'Úrazy'})[id] || title;
    for(const key of ids.split(' '))answerAreas.set(key,area);
  }
  // These questions ask about the musculoskeletal system, including non-traumatic conditions.
  answerAreas.set('k1g','Onemocnění');
  answerAreas.set('nnMinor_adult1a','Onemocnění');
  answerAreas.set('child1a','Pohybový aparát včetně úrazů');
  function answerSummary(rows,answers){
    const areas=new Map();
    for(const question of rows){
      const area=answerAreas.get(question.id) || answerAreas.get('nnMinor_'+question.id) || 'Další otázky';
      if(!areas.has(area))areas.set(area,[]);
      if(answers[question.id]?.value==='yes')areas.get(area).push(question);
    }
    const ordered=[...areas].sort((a,b)=>Number(!!b[1].length)-Number(!!a[1].length));
    return '<div class="health-answer-summary">'+ordered.map(([area,positive])=>{
      const items=positive.map(q=>`<li><strong>${esc(q.label)}</strong><p>${esc(answers[q.id].detail)}</p></li>`).join('');
      return `<section class="${items?'has-findings':'all-negative'}"><b>${esc(area)}</b> <span class="answer-state">${items?'ANO':'NE'}</span>${items?'<ul>'+items+'</ul>':''}</section>`;
    }).join('')+'</div>';
  }
  function answerView(a,risksOnly) {
    if(a.additionalPeople?.length){const {additionalPeople,...first}=a;return [first,...additionalPeople].map(person=>answerView(person,risksOnly)).join('');}
    const rows=HealthIntake.questions(a.insurer,a.scope,a.person,a.answers,a.edition)
      .filter(q=>!risksOnly || (q.group!=='insurance' && a.answers[q.id].value==='yes'));
    if(risksOnly && !rows.length) return '';
    const p=a.person;
    const profile=risksOnly?'':`<p>Věk ${esc(p.age)} · ${p.sex==='female'?'Žena':'Muž'} · ${esc(p.height)} cm · ${esc(p.weight)} kg</p><p>Lékař · ${esc([p.doctor,p.doctorContact].filter(Boolean).join(' · '))}</p>${p.work?'<p>Povolání · '+esc(p.work)+'</p>':''}${p.sport?'<p>Sport · '+esc(p.sport)+'</p>':''}`;
    const list=risksOnly?'<ul>'+rows.map(q=>`<li><strong>${esc(q.label)}</strong><p style="white-space:pre-wrap">${esc(a.answers[q.id].detail)}</p></li>`).join('')+'</ul>':answerSummary(rows,a.answers);
    return `<h4>${esc(p.name)} · ${esc(HealthForms[a.insurer].name)}</h4><small>${esc(a.edition)}</small>${profile}${list}`;

  }
  function familyAnswers(c){
    const hits=[];
    for(const link of c.familyLinks||[]){
      const owner=findClient(link.clientId);
      for(const r of owner?.clientForms||[]){
        if(r.formId!=='life-health')continue;
        for(const response of r.responses||[]){
          if(!response.intake)continue;
          const {additionalPeople=[],...first}=response.intake;
          for(const person of [first,...additionalPeople]){
            const birth=CrmLife.identity(c).birth;
            if(birth && person.person.birth===birth && norm(person.person.name)===norm(clientName(c)) && HealthIntake.valid(person,r))hits.push(person);
          }
        }
      }
    }
    return hits;
  }
  function familyView(c){
    const answers=familyAnswers(c);
    return answers.length?`<details class="card"><summary>Moje odpovědi v rodinných zdravotních dotaznících</summary>${answers.map(a=>answerView(a,false)).join('')}</details>`:'';
  }
  function model(c) {
    const sections=(c.clientForms||[]).filter(r=>r.formId==='life-health')
      .flatMap(r=>(r.responses||[]).filter(x=>x.intake && HealthIntake.valid(x.intake,r)).map(x=>answerView(x.intake,true))).filter(Boolean);
    sections.push(...familyAnswers(c).map(a=>answerView(a,true)).filter(Boolean));
    return `<details class="card"><summary>Zdravotní rizika z dotazníků</summary>${sections.join('')||'<p>V přijatých interaktivních dotaznících zatím nejsou uvedena žádná rizika.</p>'}</details>`;
  }
  function valid(a,r) {
    return a?.formId==='life-health' && a.status==='ready' && a.type==='life-health-pdf' && a.version===1 && a.consent===true && a.crmFormRequest===r.id && a.insurer===r.insurer &&
      typeof a.pdf==='string' && a.pdf.startsWith('JVBERi0') && a.pdf.length<=4000000 && a.pdf.length%4===0 && /^[A-Za-z0-9+/]+={0,2}$/.test(a.pdf);
  }
  function accept(id,a,time) {
    const matches=locate(id);
    if (matches.length!==1) return false;
    const interactive=HealthIntake.valid(a,matches[0].record);
    if (!interactive && (matches[0].record.healthScope || !valid(a,matches[0].record))) return false;
    const r=matches[0].record;
    if (r.responses.some(response=>response.deliveryId===id)) return true;
    const updatedAt=r.updatedAt, receivedAt=new Date(Number(time)||Date.now()).toISOString();
    r.responses.push({id,deliveryId:id,receivedAt,...(a.declaration ? {declaration:structuredClone(a.declaration)} : {}),...(interactive?{intake:structuredClone(a),filename:'Interaktivní dotazník'}:{filename:'Zdravotní dotazník.pdf'})});
    r.updatedAt=new Date().toISOString();
    const task=state.activities.find(x=>r.reminderId!=null && String(x.id)===String(r.reminderId));
    const o=state.opportunities.find(x=>String(x.id)===String(r.opportunityId)&&String(x.clientId)===String(matches[0].client.id));
    const oldCompleted=task?.completed;
    if(task)task.completed=true;
    if(o)(o.history||=[]).push({d:today(),t:'Přijat zdravotní dotazník · '+(1+(a.additionalPeople?.length||0))+' os.'});
    if (!persist()) {r.responses.pop(); r.updatedAt=updatedAt;if(task)task.completed=oldCompleted;if(o)o.history.pop();return false;}
    if(byId('healthRecord')?.classList.contains('show') && byId('healthRecord').dataset.request===id) detail(id);
    const panel=byId('clientHealthRisks');
    if(panel && String(selectedClientId)===String(matches[0].client.id)) panel.innerHTML=model(matches[0].client);
    if(document.querySelector('#forms.active')) CrmForms.render();
    return true;
  }
  function unmatched(id,a){
    const r={id,insurer:a.insurer,healthScope:a.scope};
    const body=HealthIntake.valid(a,r)?answerView(a,false):'<p>Interaktivní odpovědi nejsou k dispozici.</p>';
    crmExtraModal('healthUnmatched','Přijatý zdravotní dotazník','<p>V tomto CRM chybí původní osobní odkaz. Odpověď nemá přiřazenou klientskou kartu.</p>'+body);
  }
  return {candidates,open,detail,accept,status,model,unmatched,familyView};
})();
