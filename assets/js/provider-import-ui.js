/* Local report preview and persistent discrepancy review; no external upload. */
(function () {
  'use strict';
  const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const el=id=>document.getElementById(id), same=(a,b)=>String(a??'')===String(b??'');
  const ui={draft:null,parsed:null,provider:'',area:'fki',fileName:'',rawRows:[],date1904:false,page:0,clientId:'',isin:'',history:false};
  const PAGE=30;
  const statuses={archived:'Starší výpis',pending:'K ověření',auto:'Bezpečná aktualizace',accepted:'Přijato z reportu',kept:'Potvrzeno CRM',unchanged:'Beze změny',dismissed:'Odstraněno z kontroly',reviewed:'Zkontrolováno po údajích'};
  let indexSource=null,indexVersion='',pendingByClient=new Map(),pendingRows=[],superseded=new Set();
  function pendingIndex(){
    const batches=state.providerImports||[],version=batches.map(b=>`${b.id}:${b.updatedAt}:${(b.entries||[]).length}`).join('|');
    if(indexSource===batches&&indexVersion===version)return pendingByClient;
    indexSource=batches;indexVersion=version;pendingByClient=new Map();pendingRows=[];superseded=new Set();
    // Keep every original statement. Only collapse repeated reviews of the
    // same positive CODYA balance for the same client and set of holdings.
    const newest=new Map();
    const keyOf=(b,e)=>b.provider==='codya'&&b.area==='all'&&e.clientId!=null&&e.membership&&
      e.incoming?.current>0&&e.incoming.valuationDate&&e.incoming.key&&!e.incoming.errors?.length&&
      !e.identityConflict&&!e.waitingOnly&&(e.targetKey||e.parts||e.dateConflict)
        ?JSON.stringify([e.clientId,e.incoming.key,e.membership,e.dateConflict?'dates':'balance']):'';
    for(const b of batches)for(const e of b.entries||[]){
      const key=keyOf(b,e);if(!key)continue;
      const prev=newest.get(key);
      if(!prev||prev.incoming.valuationDate<=e.incoming.valuationDate)newest.set(key,e);
    }
    for(const batch of batches)for(const entry of batch.entries||[]){
      if(entry.status!=='pending')continue;
      const key=keyOf(batch,entry);
      if(key&&newest.get(key)!==entry){superseded.add(entry);continue;}
      const pair={batch,entry};pendingRows.push(pair);
      if(entry.clientId==null)continue;
      const id=String(entry.clientId);
      if(!pendingByClient.has(id))pendingByClient.set(id,[]);
      pendingByClient.get(id).push(pair);
    }
    return pendingByClient;
  }
  function providerImportPending(clientId,isin=''){
    const index=pendingIndex(),rows=clientId==null||clientId===''?pendingRows:index.get(String(clientId))||[];
    return isin?rows.filter(x=>same(x.entry.isin,isin)):rows;
  }
  function providerImportNeedsReview(clientId,isin=''){return providerImportPending(clientId,isin).length>0;}
  function providerImportFieldClass(clientId,isin,field,recordKey=''){
    const aliases={current:['current','Aktuální hodnota investice','nav'],invested:['amount','netAmount','invested','Čistá investice','units'],gain:['current','nav','amount','netAmount','invested','redemptionValue','units']};
    return providerImportPending(clientId,isin).some(({entry:e})=>(!recordKey||!e.targetKey||same(e.targetKey.key??e.targetKey,recordKey))&&(!e.changes?.length||e.changes.some(c=>!Object.values(e.fieldDecisions||{}).some(d=>d.fields.includes(c.field))&&(aliases[field]||[field]).includes(c.field))))?'provider-diff-value':'';
  }
  function providerImportRecordNeedsReview(clientId,r){return providerImportPending(clientId,typeof invIsin==='function'?invIsin(r):'').some(({entry:e})=>!e.targetKey||(e.targetKey.key??e.targetKey)===invRecordKey(r));}
  function providerImportBadge(clientId,isin='',interactive=true){
    const n=providerImportPending(clientId,isin).length;if(!n)return '';
    const label=`Rozdíly proti reportu · ${n}`;
    return interactive?`<button type="button" class="provider-review-badge" data-client="${h(clientId)}" data-isin="${h(isin)}" onclick="event.preventDefault();event.stopPropagation();providerImportOpenReviews(this.dataset.client,this.dataset.isin)">${label}</button>`:`<span class="provider-review-badge">${label}</span>`;
  }
  function providerImportNotice(clientId,isin=''){
    if(!providerImportNeedsReview(clientId,isin))return '';
    return `<div class="provider-review-notice"><b>Portfolio potřebuje ověření proti reportu.</b> ${providerImportBadge(clientId,isin)}<span>Sporné údaje zůstávají v CRM zachované do rozhodnutí.</span></div>`;
  }
  function modal(title){
    let m=el('providerImportModal');if(!m){m=document.createElement('div');m.id='providerImportModal';m.className='modal provider-import-modal';document.body.appendChild(m);}
    m.innerHTML=`<div class="modal-box wide"><div class="toolbar"><h2>${h(title)}</h2><button class="btn" onclick="closeModal('providerImportModal')">Zavřít</button></div><div id="providerImportBody"></div></div>`;return el('providerImportBody');
  }
  function amount(v){if(v===null||v===undefined||v==='')return 'Neuvedeno';if(typeof v==='number')return v.toLocaleString('cs-CZ',{maximumFractionDigits:6});if(typeof v==='object')return JSON.stringify(v);return String(v);}
  function entryName(e){const c=(state.clients||[]).find(c=>same(c.id,e.clientId));return c?clientName(c):e.incoming?.investor||e.incoming?.name||e.incoming?.Investor||e.investor||'Klient není spárovaný';}
  function entryReason(e){return Array.isArray(e.reason)?e.reason.join(' · '):e.reason||'';}
  function decisionControls(batch,e,preview){
    const editable=e.status==='pending'||e.status==='auto'&&preview&&!batch.duplicateOf;
    if(!editable&&!Object.keys(e.fieldDecisions||{}).length)return '';
    return `<div class="provider-decisions">${providerImportDecisionGroups(e).map(g=>{
      const done=e.fieldDecisions?.[g.key],planned=e.plannedDecisions?.find(d=>d.key===g.key);
      if(!editable&&!done)return '';
      const labels={accept:e.settlementCandidate||e.dateCandidate?'Přiřadit a převzít rozdíly z výpisu':'Správná – převzít',keep:'Ponechat údaje CRM',dismiss:'Odstranit z kontroly'};
      return `<label style="display:block;margin:10px 0">${h(g.label)} ${done?`<b>${h(labels[done.action])}</b>`:`<select aria-label="Rozhodnutí: ${h(g.label)}" data-batch="${h(batch.id)}" data-entry="${h(e.id)}" data-group="${h(g.key)}" onchange="providerImportDecideGroup(this,${preview})"><option value="">Rozhodnout…</option>${Object.entries(labels).filter(([a])=>a!=='accept'||e.canAccept).map(([a,l])=>`<option value="${a}" ${planned?.action===a?'selected':''}>${l}</option>`).join('')}</select>`}</label>`;
    }).join('')}<small>Nepřevzít ani odstranit z kontroly nemaže investici v CRM. Ocenění se přijímá společně s NAV a datem.</small></div>`;
  }
  function providerImportDecideGroup(control,preview){
    const {batch:bid,entry:eid,group:key}=control.dataset,action=control.value;
    const batch=preview?ui.draft:(state.providerImports||[]).find(b=>same(b.id,bid)),entry=batch?.entries.find(e=>same(e.id,eid));
    const group=entry&&providerImportDecisionGroups(entry).find(g=>g.key===key);if(!group)return;
    const fields=group.key==='entry'?undefined:group.fields;
    if(preview){entry.plannedDecisions=(entry.plannedDecisions||[]).filter(d=>d.key!==key);if(action)entry.plannedDecisions.push({key,action,fields});return;}
    if(action)providerImportChoose(bid,eid,action,fields);
  }
  function rowHtml(batch,e,preview){
    if(!preview&&superseded.has(e))e={...e,status:'archived',reason:'Starší stav téže pozice. Aktuální kontrola je u novějšího výpisu.',fieldDecisions:{}};
    const changes=Array.isArray(e.changes)?e.changes:[],id=h(e.id),bid=h(batch.id);
    return `<article class="provider-review-entry ${e.status==='pending'?'provider-needs-review':''}" data-provider-entry="${id}"><div class="provider-entry-head"><div><b>${h(entryName(e))}</b><div>${h(e.fund||e.incoming?.fund||'Fond neurčen')} ${e.isin?`<small>ISIN ${h(e.isin)}</small>`:''}</div></div><span class="provider-entry-status">${h(statuses[e.status]||e.status)}</span></div><p>${h(entryReason(e))}</p>${changes.length?`<div class="table-wrap"><table class="compact-table provider-diff-table"><thead><tr><th>Údaj</th><th>CRM</th><th>Report</th></tr></thead><tbody>${changes.map(c=>`<tr><th>${h(c.label||c.field)}</th><td class="${e.status==='pending'?'provider-diff-value':''}">${h(amount(c.before))}</td><td class="${e.status==='pending'?'provider-diff-value':''}">${h(amount(c.after))}</td></tr>`).join('')}</tbody></table></div>`:''}<p class="note">${h(batch.provider==='avant'?'Avant':'Codya')} · ${h(batch.fileName||'report')} · ${batch.area==='all'?codyaAreaLabel(e.incoming?.area):'datum exportu '+h(batch.reportDate||'neuvedeno')}${e.incoming?.valuationDate?' · ocenění '+h(e.incoming.valuationDate):''}</p>${decisionControls(batch,e,preview)}${!preview&&e.status==='pending'?`<div class="actions"><button class="btn" data-batch="${bid}" data-entry="${id}" onclick="providerImportChoose(this.dataset.batch,this.dataset.entry,'keep')">Potvrdit správnost CRM</button>${e.canAccept?`<button class="btn primary" data-batch="${bid}" data-entry="${id}" onclick="providerImportChoose(this.dataset.batch,this.dataset.entry,'accept')">Přijmout údaje reportu</button>`:''}${e.clientId!=null?`<button class="btn" data-client="${h(e.clientId)}" onclick="providerImportGoClient(this.dataset.client)">Otevřít klienta a upravit</button>`:''}</div>`:''}</article>`;
  }
  function pages(total){const count=Math.max(1,Math.ceil(total/PAGE));ui.page=Math.max(0,Math.min(ui.page,count-1));return `<div class="provider-pagination"><button class="btn slim" onclick="providerImportPage(-1)" ${ui.page===0?'disabled':''}>← Předchozí</button><span>${total} záznamů · strana ${ui.page+1} / ${count}</span><button class="btn slim" onclick="providerImportPage(1)" ${ui.page===count-1?'disabled':''}>Další →</button></div>`;}
  const codyaAreaLabel=area=>area==='investice'?'Investice · OPF':'FKI';
  function codyaTotals(b){
    return '<div class="provider-import-summary">'+['fki','investice'].map(area=>{
      const funds=b.funds.filter(f=>f.area===area);
      return `<div><b>${codyaAreaLabel(area)} · ${amount(funds.reduce((sum,f)=>sum+f.total,0))} Kč</b><div class="note">Třídy fondů · ${funds.length} &nbsp; Pozice ve výpisu · ${funds.reduce((sum,f)=>sum+f.count,0)}</div></div>`;
    }).join('')+'</div>';
  }
  function providerImportCodyaDates(){
    const b=ui.draft;
    if(b.entries.some(e=>e.plannedDecisions?.length)&&!confirm('Změnou dat se zruší nepotvrzené volby. Pokračovat?'))return;
    const body=modal('Codya · data ocenění');
    const form=['fki','investice'].map(area=>{
      const funds=b.funds.filter(f=>f.area===area).sort((a,b)=>a.label.localeCompare(b.label,'cs'));
      if(!funds.length)return '';
      return `<fieldset class="codya-funds"><legend>${codyaAreaLabel(area)}</legend>${funds.map(f=>`<label class="codya-date"><span><b>${h(f.label)}</b><small>${h(f.id)} · ${amount(f.total)} Kč</small></span><input type="date" required aria-label="Datum ocenění ${h(f.label)}" data-fund-id="${h(f.id)}" value="${h(b.fundDates[f.id]||'')}"></label>`).join('')}</fieldset>`;
    }).join('');
    body.innerHTML=`<p>${h(ui.fileName)} · Jeden soubor pro FKI i běžné investice</p>${codyaTotals(b)}
      <p>Zadej datum ocenění jednou pro každou třídu. Platí pro všechny její klienty. Datum poslední transakce se k ocenění nepoužívá.</p>
      ${ui.parsed.errors.length?`<div class="provider-review-notice">${ui.parsed.errors.map(h).join('<br>')}</div>`:''}
      <form id="codyaDatesForm">${form}
      <label class="codya-consent"><input type="checkbox" id="codyaManual" ${b.allowManual?'checked':''}><span>Převzít novější ocenění i místo ručních částek u ověřených shod. Počty CP, vklady a data nákupů se nezmění.</span></label>
      <button id="codyaCheck" class="btn primary" type="submit" ${!b.funds.length||ui.parsed.errors.length?'disabled':''}>Zkontrolovat výpis</button></form>`;
    el('codyaDatesForm').onsubmit=event=>{
      event.preventDefault();
      const fundDates=Object.fromEntries([...body.querySelectorAll('[data-fund-id]')].map(input=>[input.dataset.fundId,input.value]));
      ui.parsed=providerImportParseCodya(ui.rawRows,{fileName:ui.fileName,area:'all',fundDates,allowManual:el('codyaManual').checked});
      ui.draft=providerImportBuildPlan(state,ui.parsed);ui.page=0;ui.history=false;renderPreview();
    };
    openModal('providerImportModal');
  }
  function codyaNotes(b){
    const waiting=b.entries.filter(e=>e.waitingOnly&&e.incoming.current>0),held=b.entries.reduce((n,e)=>n+(e.waitingCount||0),0);
    return `${codyaTotals(b)}<button class="btn slim" onclick="providerImportCodyaDates()">Upravit data ocenění</button>
      <p class="note">${b.allowManual?'U ověřených shod se přebírají i novější hodnoty místo ručních.':'Ruční ocenění zůstávají chráněná.'} Počet čekajících nákupů mimo aktualizaci · ${held}</p>
      ${waiting.length?`<details class="codya-waiting" open><summary>Výpis už uvádí hodnotu, v CRM čeká na emisi (${waiting.length})</summary>
       <p>Nejprve ověř datum emise podle potvrzení o úpisu. Zůstatek sám datum nedokládá.</p>
       ${waiting.map(e=>`<div><b>${h(entryName(e))}</b> · ${h(e.fund)} · ${amount(e.incoming.current)} Kč</div>`).join('')}</details>`:''}`;
  }
  function renderPreview(){
    const body=modal(`Import ${ui.provider==='avant'?'Avant':'Codya'} · kontrola reportu`),b=ui.draft,entries=b?.entries||[];
    const pending=entries.filter(e=>e.status==='pending').length,auto=b?.duplicateOf?0:entries.filter(e=>e.status==='auto').length;
    const readCount=entries.filter(e=>!e.incoming?.missing).length;
    const reviewed=entries.filter(e=>!e.incoming?.missing&&['kept','dismissed','reviewed','accepted'].includes(e.status)).length;
    const summary=b?.provider==='avant'?`<p class="note">Výpis obsahuje <b>${readCount}</b> položek, z toho <b>${reviewed}</b> už máš zkontrolovaných. ${entries.length>readCount?`Další pozice evidované jen v CRM (${entries.length-readCount}) zůstanou zachované.`:''}</p>`:'';
    const visible=entries.filter(e=>ui.history||e.status==='pending');const pager=pages(visible.length);
    body.innerHTML=`<p class="note">${h(ui.fileName)}. Volby u údajů se uloží až potvrzením. Bez vlastní volby se převezmou pouze bezpečné aktualizace. Sporné řádky se uloží k ověření a označí klienta červeně. Chybějící řádek v reportu neznamená smazání investice.</p><div class="provider-report-options"><label for="providerReportDate">Datum exportu / stav reportu<input id="providerReportDate" type="date" value="${h(b?.reportDate||'')}" onchange="providerImportRebuild()"></label><span class="note">Ocenění Avantu používá datum uvedené u každé transakce. U Codyy doplň skutečné datum stavu reportu.</span></div>${b?.errors?.length?`<div class="provider-review-notice">${b.errors.map(x=>h(typeof x==='string'?x:JSON.stringify(x))).join('<br>')}</div>`:''}${summary}<div class="provider-import-summary"><b>${auto} bezpečných aktualizací</b><b class="${pending?'provider-diff-value':''}">${pending} k ověření</b><span>${entries.length-auto-pending} beze změny</span></div><div class="actions"><button id="providerImportCommitButton" class="btn primary" onclick="providerImportConfirm()" ${!b||!b.reportDate||!entries.length||b.errors?.length?'disabled':''}>Převzít bezpečné změny a uložit kontroly</button></div><label><input type="checkbox" ${ui.history?'checked':''} onchange="providerImportHistory(this.checked)"> Zobrazit i bezpečné a vyřešené položky (${entries.length-pending})</label>${pager}<div class="provider-entries">${visible.slice(ui.page*PAGE,(ui.page+1)*PAGE).map(e=>rowHtml(b,e,true)).join('')||'<p>Žádné rozpory k ověření. Ostatní položky lze zobrazit výše.</p>'}</div>${entries.length>PAGE?pager:''}`;
    if(b?.area==='all'&&b.provider==='codya')body.querySelector('.provider-report-options').outerHTML=codyaNotes(b);
    openModal('providerImportModal');
  }
  async function providerImportOpenFile(file,provider,area='fki'){
    if(!file)return;if(typeof XLSX==='undefined')return alert('Čtečka Excelu není načtená. Obnov CRM.');
    try{
      const bytes=await file.arrayBuffer();
      const workbook=XLSX.read(bytes,{type:'array',raw:true,cellDates:false}),rows=XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]],{defval:'',raw:true});
      const original=provider==='avant'||provider==='codya'?{name:file.name,size:bytes.byteLength,dataUrl:await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(new Blob([bytes],{type:'application/octet-stream'}));
      })}:null;
      Object.assign(ui,{provider,area,original,fileName:file.name,rawRows:rows,date1904:!!workbook.Workbook?.WBProps?.date1904,page:0,draft:null,history:false});
      if(provider==='codya'&&area==='all'){
        const previous=(state.providerImports||[]).slice().reverse().find(b=>b.provider==='codya'&&b.area==='all'&&b.originalFiles?.some(f=>f.dataUrl===original.dataUrl));
        ui.parsed=providerImportParseCodya(rows,{fileName:file.name,area,fundDates:previous?.fundDates});
        ui.draft=providerImportBuildPlan(state,ui.parsed);
        providerImportCodyaDates();return;
      }
      const reportDate=provider==='avant'?new Date().toLocaleDateString('sv-SE'):'';
      ui.parsed=provider==='avant'?providerImportParseAvant(rows,{fileName:file.name,reportDate,date1904:ui.date1904}):providerImportParseCodya(rows,{fileName:file.name,reportDate,area});
      ui.draft=providerImportBuildPlan(state,ui.parsed);renderPreview();
    }catch(error){alert('Report se nepodařilo načíst: '+(error?.message||error));}
  }
  function providerImportRebuild(){
    const date=el('providerReportDate')?.value||'';
    if(ui.draft?.entries.some(e=>e.plannedDecisions?.length)&&!confirm('Změna data vytvoří nový náhled a zruší zatím nepotvrzené volby. Pokračovat?')){el('providerReportDate').value=ui.draft.reportDate;return;}
    try{ui.parsed=ui.provider==='avant'?providerImportParseAvant(ui.rawRows,{fileName:ui.fileName,reportDate:date,date1904:ui.date1904}):providerImportParseCodya(ui.rawRows,{fileName:ui.fileName,reportDate:date,area:ui.area});ui.draft=providerImportBuildPlan(state,ui.parsed);renderPreview();}catch(e){alert(e.message||e);}
  }
  function successful(result){if(result===false||result?.ok===false){if(result?.error)alert(result.error);return false;}return true;}
  function providerImportConfirm(){
    if(!ui.draft)return;try{const result=providerImportCommit(ui.draft,ui.original);if(!successful(result))return;ui.draft=null;renderAll();providerImportOpenReviews();saveToast(result?.duplicate?'Tento report už je zpracovaný. Zobrazuji uložené kontroly.':providerImportPending().length?'Report zpracován. Zbývají položky k ověření.':'Report zpracován. Všechny položky jsou vyřízené.');}catch(e){alert(e.message||e);}
  }
  function providerImportOpenReviews(clientId='',isin=''){
    Object.assign(ui,{draft:null,clientId,isin,page:0,history:false});renderReviews();openModal('providerImportModal');
  }
  function renderReviews(){
    const body=modal('Kontrola rozdílů proti reportům');
    pendingIndex();
    const rows=(state.providerImports||[]).slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).flatMap(batch=>(batch.entries||[]).filter(e=>(ui.history||e.status==='pending'&&!superseded.has(e))&&(!ui.clientId||same(e.clientId,ui.clientId))&&(!ui.isin||same(e.isin,ui.isin))).map(entry=>({batch,entry})));
    const pager=pages(rows.length);
    const originals=(state.providerImports||[]).flatMap(b=>(b.originalFiles||[]).map((f,i)=>`<button class="btn slim" data-id="${h(b.id)}" data-index="${i}" onclick="providerImportDownload(this.dataset.id,Number(this.dataset.index))">${b.provider==='avant'?'Avant':'Codya'} · ${h(f.name)}</button>`));
    body.innerHTML=`${originals.length?'<details><summary>Původní výpisy Avant a Codya</summary>'+originals.join(' ')+'</details>':''}<div class="toolbar"><p class="note">Potvrzení správnosti CRM zachová uložené hodnoty. Přijetí reportu mění jen uvedený záznam. Po ruční úpravě můžeš porovnání uzavřít potvrzením CRM.</p><label class="provider-history"><input type="checkbox" ${ui.history?'checked':''} onchange="providerImportHistory(this.checked)"> Ukázat také vyřešené</label></div>${ui.clientId?`<button class="btn slim" onclick="providerImportOpenReviews()">Všichni klienti</button>`:''}${pager}<div class="provider-entries">${rows.slice(ui.page*PAGE,(ui.page+1)*PAGE).map(x=>rowHtml(x.batch,x.entry,false)).join('')||'<p class="provider-import-clear">Žádné nevyřešené rozdíly pro tento výběr.</p>'}</div>${rows.length>PAGE?pager:''}`;
  }
  function providerImportChoose(batchId,entryId,action,fields){
    try{const result=providerImportResolve(batchId,entryId,action,fields);if(!successful(result))return;indexSource=null;renderAll();renderReviews();saveToast(action==='keep'?'Údaj CRM zachován':action==='dismiss'?'Údaj odstraněn z kontroly; investice zůstává':'Údaje reportu přijaty');}catch(e){alert(e.message||e);}
  }
  function providerImportGoClient(id){closeModal('providerImportModal');selectedClientId=Number(id);clientSection='portfolio';clientDirectoryMode=false;showView('clients');renderClients();}
  function providerImportPage(delta){ui.page+=delta;if(ui.draft)renderPreview();else renderReviews();}
  function providerImportHistory(value){ui.history=value;ui.page=0;if(ui.draft)renderPreview();else renderReviews();}
  function providerImportDownload(id,index){
    const file=state.providerImports?.find(b=>same(b.id,id))?.originalFiles?.[index];
    if(file?.documentId&&file.clientId!=null)return CrmLibrary.download(file.clientId,file.documentId);
    if(!file || !/^data:application\/octet-stream;base64,/.test(file.dataUrl))return;
    const link=document.createElement('a');link.download=file.name;link.href=file.dataUrl;link.click();
  }
  Object.assign(window,{providerImportCodyaDates,providerImportDownload,providerImportDecideGroup,providerImportOpenFile,providerImportOpenReviews,providerImportRebuild,providerImportConfirm,providerImportChoose,providerImportGoClient,providerImportPage,providerImportHistory,providerImportPending,providerImportNeedsReview,providerImportBadge,providerImportNotice,providerImportFieldClass,providerImportRecordNeedsReview});
})();
