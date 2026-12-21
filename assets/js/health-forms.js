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
    <label class="field">Pojišťovna a produkt<select id="healthProduct">${Object.entries(HealthForms).map(([k,p])=>`<option value="${k}">${esc(p.name)}</option>`).join('')}</select></label><p id="healthSource"></p><button class="btn primary" id="healthPrepare">Připravit osobní odkaz</button><p role="status" id="healthMessage"></p>`);
    const product = byId('healthProduct'), client = byId('healthClient'), btn = byId('healthPrepare');
    client.value = clientId || '';
    function render() {
      const p = HealthForms[product.value];
      byId('healthSource').innerHTML = (p.file ? `<a href="${base+p.file}" download>Stáhnout prázdný dotazník</a>. Klient jej najde také v osobním odkazu.` :
        'K připravované zprávě přiložte dotazník z konkrétního návrhu pojišťovny.') +
        (p.reference ? ` <a href="${base+p.reference}" target="_blank" rel="noopener">Otázky ve vzorové dokumentaci</a>.` : '') +
        ` <a href="${p.source}" target="_blank" rel="noopener">Podklady pojišťovny</a>`;
      btn.disabled = !client.value;
    }
    product.onchange = client.onchange = render;
    render();
    btn.onclick = async () => {
      const c = findClient(client.value), insurer = product.value;
      if (!c) return;
      btn.disabled = client.disabled = product.disabled = true;
      try {
        const id = crypto.randomUUID(), ticket = await CrmForms.issueTicket(id,'life-health');
        const url = new URL(base+'dotaznik.html','https://filipsolar202-blip.github.io/filip-crm/');
        url.hash = new URLSearchParams({request:id,insurer,expires:ticket.expires,signature:ticket.signature});
        const clientNow = findClient(c.id);
        if (!clientNow) throw Error('Klient již není v CRM.');
        const record = {id,formId:'life-health',insurer,name:'Zdravotní dotazník · '+HealthForms[insurer].name,url:url.href,updatedAt:new Date().toISOString(),responses:[]};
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
        body:'Dobrý den,\n\n'+(HealthForms[r.insurer].file?'v osobním odkazu najdete dotazník':'v příloze najdete dotazník')+' pro '+title(r)+'. Vyplňte jej prosím a předejte mi jej jako PDF přes osobní odkaz. Odpovědi projdu a v případě potřeby Vám zavolám.\n\n'+r.url}));
      if (!HealthForms[r.insurer].file) byId('healthResult').textContent='Před odesláním přiložte do e-mailu dotazník z návrhu pojišťovny.';
      if (!r.sentDate) action('Potvrdit skutečné odeslání',()=>change({sentDate:today()}));
    } else {
      action('Stáhnout vyplněný dotazník',async ()=>{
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
  function valid(a,r) {
    return a?.formId==='life-health' && a.status==='ready' && a.type==='life-health-pdf' && a.version===1 && a.consent===true && a.crmFormRequest===r.id && a.insurer===r.insurer &&
      typeof a.pdf==='string' && a.pdf.startsWith('JVBERi0') && a.pdf.length<=4000000 && a.pdf.length%4===0 && /^[A-Za-z0-9+/]+={0,2}$/.test(a.pdf);
  }
  function accept(id,a,time) {
    const matches=locate(id);
    if (matches.length!==1 || !valid(a,matches[0].record)) return false;
    const r=matches[0].record;
    if (r.responses.some(response=>response.deliveryId===id)) return true;
    const updatedAt=r.updatedAt, receivedAt=new Date(Number(time)||Date.now()).toISOString();
    r.responses.push({id,deliveryId:id,receivedAt,filename:'Zdravotní dotazník.pdf'});
    r.updatedAt=new Date().toISOString();
    if (!persist()) {r.responses.pop(); r.updatedAt=updatedAt; return false;}
    if(byId('healthRecord')?.classList.contains('show') && byId('healthRecord').dataset.request===id) detail(id);
    if(document.querySelector('#forms.active')) CrmForms.render();
    return true;
  }
  return {open,detail,accept,status};
})();
