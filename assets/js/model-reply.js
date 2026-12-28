/* A reply belongs to the received questionnaire, its case and one specific original policy. */
window.ModelReply=(()=>{
  let active;
  const labels={replace:'Přepojištění za nižší pojistné',keep:'Zachovat současné pojištění',defer:'Nyní nedoporučuji žádnou změnu'};
  const same=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
  function context(id=active){
    const o=state.opportunities.find(x=>same(x.id,id)),c=o&&findClient(o.clientId),r=o&&receivedCaseForm(c,o);
    const s=o&&clientContracts(o.clientId).find(x=>same(x.id,o.replacesContractId));
    if(!r||!CrmTerminations.eligible(s))return null;
    return {o,c,r,s};
  }
  function button(o){
    if(!context(o.id)||(!isOpenOpportunity(o)&&!o.modelReply))return '';
    return ` <button class="btn primary" onclick="ModelReply.open(decodeURIComponent('${caseEncodedId(o.id)}'))">${o.modelReply?.sent?'Odeslaná modelace':'Nový e-mail s modelací'}</button>`;
  }
  function cycleFor(s,r){
    if(same(r.contractId,s.id)){
      if(r.reviewCycle)return r.reviewCycle;
      if(r.anniversary&&r.sentDate)return contractReviewDate({...s,lastReviewAnniversary:''},r.sentDate);
    }
    return contractReviewDate(s);
  }
  function storedLink(d){
    if(d.modelRef)return `<button class="btn slim" type="button" onclick="ModelReply.download()">Stáhnout PDF · ${esc(d.model)}</button>`;
    return d.model?`U staršího záznamu je uložen pouze název · ${esc(d.model)}`:'';
  }
  async function download(){
    const ctx=context(),d=ctx?.o.modelReply;if(!d?.modelRef)return;
    const doc=ctx.c.documents?.find(x=>x.id===d.modelDocumentId);
    const file=[doc,...(doc?.revisions||[])].find(x=>x?.file?.fileRef===d.modelRef)?.file;
    try{
      const response=await fetch(file?.dataUrl||diskFileUrl(d.modelRef));if(!response.ok)throw Error();
      const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');
      a.href=url;a.download=d.model;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch{alert('PDF se nepodařilo načíst. Zkontrolujte připojení k diskovému úložišti CRM.');}
  }
  async function attach(input){
    const file=input.files[0],ctx=context();if(!file||!ctx)return;
    const id=ctx.o.id,previous=ctx.o.modelReply?.modelRef;
    const label=byId('mrStored'),buttons=input.closest('.modal').querySelectorAll('button');
    input.disabled=true;buttons.forEach(b=>b.disabled=true);label.textContent='Ukládám PDF k případu…';
    try{
      if(file.size>10*1024*1024||!file.name.toLowerCase().endsWith('.pdf')||!(await file.slice(0,1024).text()).includes('%PDF-'))throw Error('Vyberte PDF do 10 MB.');
      const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Soubor se nepodařilo přečíst.'));reader.readAsDataURL(file);});
      const response=await fetch(DISK_STORAGE_URL+'/client-file',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clientId:ctx.c.id,name:file.name,dataUrl})});
      if(!response.ok)throw Error('Uložení PDF se nezdařilo. Zkontrolujte diskového pomocníka.');
      const result=await response.json(),saved=result.file;
      if(!result.ok||!saved?.fileRef||saved.size!==file.size)throw Error('Diskové úložiště nepotvrdilo uložení PDF.');
      const current=context(id);
      if(!current||!same(current.c.id,ctx.c.id)||!same(current.s.id,ctx.s.id)||current.o.modelReply?.sent||current.o.modelReply?.modelRef!==previous)throw Error('Případ se mezitím změnil. Znovu otevřete jeho detail.');
      transaction(()=>{
        const {c,o,s,r}=current,docs=(c.documents||=[]),now=new Date().toISOString();
        let doc=docs.find(x=>same(x.opportunityId,id)&&!x.deletedAt&&x.file?.fileRef===saved.fileRef);
        if(!doc){doc={id:crypto.randomUUID(),opportunityId:id,title:'Modelace · '+file.name,date:today(),area:'opportunities',linkLabel:o.product,file:saved,createdAt:now,updatedAt:now};docs.push(doc);}
        o.modelReply={...o.modelReply,contractId:s.id,formId:r.id,model:file.name,modelRef:saved.fileRef,modelDocumentId:doc.id};
      });
    }catch(e){alert(e.message);}
    finally{input.value='';input.disabled=false;buttons.forEach(b=>b.disabled=false);label.innerHTML=storedLink(context(id)?.o.modelReply||{});}
  }
  function subjectFor(choice){
    return choice==='replace'?'Nižší pojistné na další období – modelace a výpověď k podpisu':'Kontrola pojištění na další období – nová modelace';
  }
  function bodyFor(choice,informal,legacy=false){
    const greeting=informal?'Ahoj,':'Dobrý den,';
    if(choice==='replace'&&!legacy){
      const your=informal?'tvoji':'Vaši';
      return greeting+'\n\npřed výročím jsem prošel '+your+' smlouvu a porovnal nabídky na další období. Mám pro '+(informal?'tebe':'Vás')+' dobrou zprávu: podařilo se mi najít opět nižší pojistné při zachování rozsahu pojištění.\n\nV příloze posílám novou modelaci s cenou a přehledem krytí. Připravil jsem také výpověď stávající smlouvy k podpisu, aby přechod na nové pojištění mohl proběhnout k výročí.\n\nPokud '+(informal?'ti':'Vám')+' nabídka vyhovuje, '+(informal?'postupuj':'postupujte')+' prosím podle pokynů níže. Rád '+(informal?'s tebou':'s Vámi')+' také projdu jednotlivé položky modelace.\n\nFilip Solár';
    }
    const text={replace:'Podle nové modelace lze při zachování porovnávaných pojistných podmínek snížit pojistné. V příloze posílám také výpověď původní smlouvy k podpisu.',keep:'Po porovnání doporučuji zachovat současné pojištění v dosavadní podobě.',defer:'Podle aktuální modelace nyní žádnou změnu pojištění nedoporučuji.'};
    return greeting+'\n\nděkuji za vyplnění dotazníku. V příloze posílám novou modelaci. '+text[choice]+'\n\n'+(informal?'Pokud budeš mít otázky, ozvi se mi.':'Pokud budete mít otázky, rád je s Vámi projdu.')+'\n\nFilip Solár';
  }
  function mailBody(d,t,informal){
    if(!t)return d.body;
    const steps=CrmTerminations.clientSteps(t,informal),signature='\n\nFilip Solár';
    return d.body.endsWith(signature)?d.body.slice(0,-signature.length)+'\n\n'+steps+signature:d.body+'\n\n'+steps;
  }
  function open(id){
    active=id;const ctx=context();if(!ctx)return;
    const {o,c,r,s}=ctx,d=o.modelReply||{};
    if(d.contractId&&!same(d.contractId,s.id))return alert('Koncept patří k jiné smlouvě. Zkontrolujte přiřazení případu.');
    if(d.sent)return crmExtraModal('modelReply','Odeslaná modelace',`<p>${esc(d.sent)} · ${esc(d.to)} · ${esc(labels[d.choice])}</p><p>${esc(d.subject)}</p><pre style="white-space:pre-wrap">${esc(d.body)}</pre><p>Přílohy · ${storedLink(d)}${d.terminationId?' · výpověď k podpisu':''}</p>`);
    const subject=!d.subject||d.subject==='Re: '+(r.subject||'Dotazník · '+s.product)?subjectFor(d.choice):d.subject;
    const body=d.choice&&d.body===bodyFor(d.choice,r.tone==='informal',true)?bodyFor(d.choice,r.tone==='informal'):d.body;
    const options=Object.entries(labels).map(([v,l])=>`<option value="${v}" ${d.choice===v?'selected':''}>${l}</option>`).join('');
    crmExtraModal('modelReply','Nový e-mail s modelací',`<p>${esc(clientName(c))} · ${esc([s.company,s.product,s.number].filter(Boolean).join(' · '))}</p>
      <label class="field">Doporučení<select id="mrChoice" onchange="ModelReply.change()"><option value="">Vyberte podle modelace</option>${options}</select></label>
      <div id="mrTerms" class="form-grid"><label class="field">Nová pojišťovna<input id="mrCompany" value="${esc(d.company||o.company||'')}"></label><label class="field">Předběžné pojistné (Kč)<input type="number" step="0.01" min="0.01" id="mrPremium" value="${esc(d.premium||o.amount||'')}"></label><label class="field">Navrhovaný počátek<input type="date" id="mrStart" value="${esc(d.start||o.replacementEffectiveDate||cycleFor(s,r)||'')}"></label></div>
      <label class="field">Modelace v PDF<input type="file" id="mrFile" accept=".pdf,application/pdf" onchange="ModelReply.attach(this)"></label><div id="mrStored" role="status">${storedLink(d)}</div>
      <label class="field">Komu<input type="email" id="mrTo" value="${esc(d.to||r.email||clientEmails(c)[0]||'')}"></label>
      <label class="field">Předmět<input id="mrSubject" value="${esc(subject)}"></label>
      <label class="field">Text pro klienta<textarea rows="7" id="mrBody">${esc(body||'')}</textarea></label>
      <div class="actions"><button class="btn" onclick="ModelReply.save()">Uložit koncept</button><button id="mrReview" class="btn" onclick="ModelReply.review()">Připravit a zkontrolovat výpověď</button><button class="btn primary" onclick="ModelReply.mail()">Otevřít nový e-mail v Apple Mailu</button></div>
      <p class="note">Apple Mail otevře nový koncept s uloženou modelací. Při přepojištění přiloží také zkontrolovanou výpověď k podpisu.</p>
      <label class="field">Datum skutečného odeslání<input type="date" id="mrDate" value="${today()}" max="${today()}"></label><button class="btn" onclick="ModelReply.confirmSent()">Potvrdit skutečné odeslání a zapsat výsledek</button>`);
    change(false);
  }
  function change(reset=true){
    const choice=val('mrChoice'),replace=choice==='replace';
    byId('mrTerms').style.display=replace?'':'none';byId('mrReview').style.display=replace?'':'none';
    if(reset&&choice){
      if([subjectFor(''),subjectFor('replace')].includes(val('mrSubject')))setVal('mrSubject',subjectFor(choice));
      setVal('mrBody',bodyFor(choice,context().r.tone==='informal'));
    }
  }
  function values(){
    const ctx=context();if(!ctx||!isOpenOpportunity(ctx.o)||ctx.o.modelReply?.sent)throw Error('Případ již není otevřený.');
    const {o,r,s}=ctx,old=o.modelReply||{};
    if(old.contractId&&!same(old.contractId,s.id))throw Error('Přiřazení smlouvy se změnilo.');
    const d={...old,choice:val('mrChoice'),company:val('mrCompany').trim(),premium:Number(val('mrPremium')),start:val('mrStart'),to:val('mrTo').trim(),subject:val('mrSubject').trim(),body:val('mrBody').trim(),model:old.model||'',contractId:s.id,formId:r.id};
    if(!labels[d.choice]||!d.body||!d.subject||!d.to||!byId('mrTo').checkValidity()||/[\r\n]/.test(d.subject+d.to))throw Error('Vyberte doporučení a doplňte adresu, předmět a text zprávy.');
    if(d.choice==='replace'&&(!d.company||!(d.premium>0)||!d.start))throw Error('Doplňte novou pojišťovnu, pojistné a počátek.');
    if(d.model&&!/\.pdf$/i.test(d.model))throw Error('Vyberte modelaci v PDF.');
    return d;
  }
  function term(s,d){return s.terminations?.find(t=>t.id===d.terminationId);}
  function store(ctx,d){
    if(d.choice==='replace'&&!term(ctx.s,d)){
      const existing=(ctx.s.terminations||[]).filter(t=>t.status==='draft'&&same(t.opportunityId,ctx.o.id));
      if(existing.length>1)throw Error('U smlouvy je více rozpracovaných výpovědí. Nejdříve je zkontrolujte ve správě smlouvy.');
      const t=existing[0]||CrmTerminations.newDraft(ctx.s,ctx.c);
      if(!existing.length)(ctx.s.terminations||=[]).push(t);
      t.opportunityChoice=ctx.o.id;t.opportunityId=ctx.o.id;d.terminationId=t.id;
    }
    ctx.o.modelReply=d;
  }
  function transaction(fn){
    const before=structuredClone(state);
    try{fn();if(!persist())throw Error('Uložení se nezdařilo.');}
    catch(e){state=before;throw e;}
  }
  function save(){
    try{const ctx=context(),d=values();transaction(()=>store(ctx,d));saveToast('Koncept modelace uložen');return true;}
    catch(e){alert(e.message);return false;}
  }
  function review(){if(save()){const {s,o}=context();CrmTerminations.open(s.id,o.modelReply.terminationId);document.body.appendChild(byId('terminationModal'));}}
  function documentFor(s,d){
    const t=term(s,d);if(!t||t.status!=='draft')throw Error('Zkontrolujte aktuální stav výpovědi.');
    CrmTerminations.validate(t);
    if(!CrmTerminations.clientDestination(t)&&t.deliveryMode==='client')throw Error('Doplňte způsob podání výpovědi.');
    return t;
  }
  function mail(){
    try{
      const ctx=context(),d=values();if(!d.modelRef)throw Error('Vyberte PDF modelace pro uložení k případu.');
      const t=d.choice==='replace'?documentFor(ctx.s,d):null;
      const body=mailBody(d,t,ctx.r.tone==='informal');
      transaction(()=>store(ctx,d));
      const draft={to:d.to,from:clientSenderEmail(ctx.c),subject:d.subject,body,bcc:[],modelFile:d.model,modelRef:d.modelRef,pdfDocument:t?{name:'Vypoved-'+String(t.number).replace(/[^a-zA-Z0-9_-]/g,'_')+'.pdf',html:CrmTerminations.documentHtml(t)}:null};
      window.location.href=clientMailNativeUrl(draft);
    }catch(e){alert(e.message);}
  }
  function confirmSent(){
    try{
      const ctx=context(),d=values(),{s,o,r,c}=ctx,date=val('mrDate');
      if(!d.modelRef||!date||date>today()||(r.sentDate&&date<r.sentDate))throw Error('Zkontrolujte PDF modelace a datum skutečného odeslání.');
      const t=d.choice==='replace'?documentFor(s,d):null,cycle=cycleFor(s,r);
      if(!t&&(s.terminations||[]).some(x=>['client','submitted','received'].includes(x.status)))throw Error('U této smlouvy už probíhá výpověď. Nejprve ověřte její stav.');
      if(!t&&!cycle)throw Error('Doplňte výročí původní smlouvy.');
      transaction(()=>{
        const old=o.status;
        if(t){
          ensureTerminationReplacement(s,date,o.id);Object.assign(o,{amount:d.premium,company:d.company,replacementEffectiveDate:d.start,createContract:true});
          Object.assign(t,{actionDate:date,channel:'E-mail klientovi s modelací',followup:emailReminderDate(date),updatedAt:new Date().toISOString()});
          CrmTerminations.applyTransition(t,s,'client');o.nextContactDate=t.followup;
          d.body=mailBody(d,t,r.tone==='informal');
        }else{
          delete d.terminationId;
          if(!s.lastReviewAnniversary||s.lastReviewAnniversary<=cycle){
            s.lastReviewAnniversary=cycle;s.anniv=contractReviewDate({...s,anniv:cycle},date);
          }
          s.status='vyrizeno';s.statuses=[];(s.log||=[]).push({d:date,t:'Vyřízeno výročí · '+cycle,reviewCycle:cycle});
          o.status='Zrušeno';o.statusDate=date;
          addActivity(c.id,'Email',d.subject,true);
        }
        const email=t?state.activities.findLast(a=>a.type==='Email'&&same(a.clientId,c.id)&&a.completed):state.activities.at(-1);
        Object.assign(email,{date,completedAt:date,sentMailSubject:d.subject,senderEmail:clientSenderEmail(c),formRequestId:r.id,opportunityId:o.id,contractId:s.id});
        const doc=c.documents?.find(x=>x.id===d.modelDocumentId&&x.file?.fileRef===d.modelRef);
        if(doc){doc.sent=true;doc.updatedAt=new Date().toISOString();}
        d.sent=date;o.modelReply=d;o.updatedAt=today();s.updatedAt=today();
        const entry={d:date,t:'Odeslána modelace · '+labels[d.choice]+' · '+d.model};
        (s.log||=[]).push(entry);(o.history||=[]).push(entry);
        if(old!==o.status)CrmWorkflow.stageChanged(state,o,old);
      });
      closeModal('modelReply');renderAll();saveToast('Odeslání modelace a výsledek uloženy');
    }catch(e){alert(e.message);}
  }
  return {attach,download,button,open,change,save,review,mail,confirmSent};
})();
