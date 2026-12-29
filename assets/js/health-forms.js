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
  function open(clientId) {
    crmExtraModal('healthForms','Zdravotní dotazníky',`<label class="field">Klient<select id="healthClient"><option value="">Vyberte klienta</option>${state.clients.map(c=>`<option value="${esc(c.id)}">${esc(clientName(c))}</option>`).join('')}</select></label>
    <label class="field">Pojišťovna a produkt<select id="healthProduct">${Object.entries(HealthForms).map(([k,p])=>`<option value="${k}">${esc(p.name)}</option>`).join('')}</select></label><label class="field" id="healthScopeLabel">Rozsah podle návrhu NN<select id="healthScope"><option value="">Vyberte rozsah</option>${Object.entries(HealthIntake.scopes).map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select></label><p id="healthSource"></p><button class="btn primary" id="healthPrepare">Připravit osobní odkaz</button><p role="status" id="healthMessage"></p>`);
    const product = byId('healthProduct'), client = byId('healthClient'), btn = byId('healthPrepare');
    client.value = clientId || '';
    function render() {
      const p = HealthForms[product.value];
      byId('healthSource').innerHTML = (p.file ? `<a href="${base+p.file}" download>Stáhnout prázdný dotazník</a>. Klient vyplní interaktivní otázky přes osobní odkaz.` :
        'K připravované zprávě přiložte dotazník z konkrétního návrhu pojišťovny.') +
        (p.reference ? ` <a href="${base+p.reference}" target="_blank" rel="noopener">Otázky ve vzorové dokumentaci</a>.` : '') +
        ` <a href="${p.source}" target="_blank" rel="noopener">Podklady pojišťovny</a>`;
      if(product.value==='shared') byId('healthSource').textContent='Jeden osobní odkaz pro společný sběr zdravotních údajů. Rozsah vychází z porovnání FLEXI, Generali a UNIQA, plného dotazníku NN pro dospělé a živého dotazníku Allianz ŽIVOT pro dospělé. Před podáním ověřte požadavky zvolené pojišťovny.';
      byId('healthScopeLabel').hidden=product.value!=='nn';
      if(product.value==='nn') byId('healthSource').insertAdjacentText('beforeend',' Rozsah vyberte podle krytí v návrhu a tabulky na první straně dotazníku. Při kladné odpovědi se dospělým otevře celý dotazník.');
      btn.disabled = !client.value || product.value==='nn' && !byId('healthScope').value;
    }
    product.onchange = client.onchange = byId('healthScope').onchange = render;
    render();
    btn.onclick = async () => {
      const c = findClient(client.value), insurer = product.value;
      const interactive=Object.hasOwn(HealthQuestions,insurer), healthScope=insurer==='nn'?byId('healthScope').value:'standard';
      if (!c) return;
      btn.disabled = client.disabled = product.disabled = true;
      try {
        const id = crypto.randomUUID(), ticket = await CrmForms.issueTicket(id,'life-health');
        const url = new URL(base+'dotaznik.html','https://filipsolar202-blip.github.io/filip-crm/');
        url.hash = new URLSearchParams({request:id,insurer,...(interactive?{interactive:'1',scope:healthScope}:{}),expires:ticket.expires,signature:ticket.signature});
        const clientNow = findClient(c.id);
        if (!clientNow) throw Error('Klient již není v CRM.');
        const record = {id,formId:'life-health',insurer,...(interactive?{healthScope}:{}),name:'Zdravotní dotazník · '+HealthForms[insurer].name,url:url.href,updatedAt:new Date().toISOString(),responses:[]};
        clientNow.clientForms ||= [];
        clientNow.clientForms.push(record);
        if (!persist()) { clientNow.clientForms.pop(); throw Error('Osobní odkaz se nepodařilo uložit.'); }
        closeModal('healthForms'); renderActiveView(); detail(id);
      } catch (e) { byId('healthMessage').textContent = 'Zkontrolujte připojení schránky dotazníků. '+e.message; }
      finally { btn.disabled = client.disabled = product.disabled = false; }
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
    if (!r.responses.length) {
      action('Připravit e-mail',()=>prepareClientEmail(client,{externalTracking:true,to:client.email||'',subject:r.name,
        body:r.healthScope?'Dobrý den,\n\nprosím vyplňte zdravotní dotazník pro '+title(r)+' přímo v osobním odkazu. Odpovědi projdu a v případě potřeby Vám zavolám.\n\n'+r.url:'Dobrý den,\n\n'+(HealthForms[r.insurer].file?'v osobním odkazu najdete dotazník':'v příloze najdete dotazník')+' pro '+title(r)+'. Vyplňte jej prosím a předejte mi jej jako PDF přes osobní odkaz. Odpovědi projdu a v případě potřeby Vám zavolám.\n\n'+r.url}));
      if (!r.healthScope && !HealthForms[r.insurer].file) byId('healthResult').textContent='Před odesláním přiložte do e-mailu dotazník z návrhu pojišťovny.';
      if (!r.sentDate) action('Potvrdit skutečné odeslání',()=>change({sentDate:today()}));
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
  function answerView(a,risksOnly) {
    const rows=HealthIntake.questions(a.insurer,a.scope,a.person,a.answers,a.edition)
      .filter(q=>!risksOnly || (q.group!=='insurance' && a.answers[q.id].value==='yes'));
    if(risksOnly && !rows.length) return '';
    const p=a.person;
    const profile=risksOnly?'':`<p>Věk ${esc(p.age)} · ${p.sex==='female'?'Žena':'Muž'} · ${esc(p.height)} cm · ${esc(p.weight)} kg</p><p>Lékař · ${esc(p.doctor)}</p>${p.work?'<p>Povolání · '+esc(p.work)+'</p>':''}${p.sport?'<p>Sport · '+esc(p.sport)+'</p>':''}`;
    return `<h4>${esc(p.name)} · ${esc(HealthForms[a.insurer].name)}</h4><small>${esc(a.edition)}</small>${profile}<ul>${rows.map(q=>{const v=a.answers[q.id];return `<li><strong>${esc(q.label)}</strong> · ${v.value==='yes'?'Ano':'Ne'}${v.detail?'<p style="white-space:pre-wrap">'+esc(v.detail)+'</p>':''}</li>`;}).join('')}</ul>`;
  }
  function model(c) {
    const sections=(c.clientForms||[]).filter(r=>r.formId==='life-health')
      .flatMap(r=>(r.responses||[]).filter(x=>x.intake && HealthIntake.valid(x.intake,r)).map(x=>answerView(x.intake,true))).filter(Boolean);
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
    if (!persist()) {r.responses.pop(); r.updatedAt=updatedAt; return false;}
    if(byId('healthRecord')?.classList.contains('show') && byId('healthRecord').dataset.request===id) detail(id);
    const panel=byId('clientHealthRisks');
    if(panel && String(selectedClientId)===String(matches[0].client.id)) panel.innerHTML=model(matches[0].client);
    if(document.querySelector('#forms.active')) CrmForms.render();
    return true;
  }
  return {open,detail,accept,status,model};
})();
