/* Shared questionnaire catalogue, explicit dispatch tracking and read-only answer archive. */
window.CrmForms=(()=>{
 'use strict';
 const catalogue=[
  {id:'life',name:'Životní pojištění · podrobný dotazník',category:'Život',path:'assets/life/dotaznik-fairlife.html'},
  {id:'family',name:'Majetek a plán',category:'Ostatní',path:'assets/family-plan/dotaznik.html'},
  {id:'claims',name:'Pojistné události',category:'Ostatní',path:'assets/forms/claims.html'}, {id:'loans',name:'Hypotéka a úvěr ze stavebního spoření',category:'Hypotéky',path:'assets/loans/questionnaire.html'},
  {id:'consumer',name:'Spotřebitelský úvěr',category:'Úvěry',path:'assets/forms/consumer.html'},
  {id:'life-first',archived:true,name:'Život · krátký dotazník',category:'Život',path:'assets/forms/life-first.html'},
  {id:'investment-first',archived:true,name:'Investice · krátký dotazník',category:'Investice',path:'assets/forms/investment-first.html'},
  {id:'investments',name:'Investice · podrobný dotazník',category:'Investice',path:'assets/forms/investments.html'}, {id:'car',name:'Pojištění auta',category:'Auta + majetek',path:'assets/forms/car.html'},
  {id:'property',name:'Pojištění nemovitosti',category:'Auta + majetek',path:'assets/forms/property.html'}, {id:'pets',name:'Pojištění mazlíčků',category:'Auta + majetek',path:'assets/forms/pets.html'},
  {id:'liability',name:'Zaměstnanecká odpovědnost',category:'Auta + majetek',path:'assets/forms/liability.html'}, {id:'travel',name:'Cestovní pojištění',category:'Auta + majetek',path:'assets/forms/travel.html'}
 ];
 let prepared=null,pending=null,contextClient=null;
 const same=(a,b)=>String(a??'')===String(b??''),clone=x=>structuredClone(x);
 const date=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
 const stamp=()=>new Date().toISOString();
 const items=c=>c?.clientForms||[];
 function all(){return [...state.clients.flatMap(c=>items(c).map(r=>({r,c}))),...(state.anonymousForms||[]).map(r=>({r,c:null}))];}
 function options(id){return '<option value="">Anonymně / bez přiřazení</option>'+state.clients.slice().sort((a,b)=>clientName(a).localeCompare(clientName(b),'cs')).map(c=>`<option value="${esc(c.id)}" ${same(id,c.id)?'selected':''}>${esc(clientName(c))}</option>`).join('');}
 function form(id){return catalogue.find(f=>f.id===id);}
 function link(f,brand,request){const path=f.id==='life'?'assets/life/dotaznik-'+(brand==='mantra'?'mantra':'fairlife')+'.html':f.path;return 'https://filipsolar202-blip.github.io/filip-crm/'+path+'?v=2026.12.03-6&brand='+encodeURIComponent(brand)+'#request='+encodeURIComponent(request);}
 function history(c){const rows=(c?items(c).map(r=>({r,c})):all()).sort((a,b)=>String(b.r.updatedAt).localeCompare(String(a.r.updatedAt)));return `<div class="table-wrap"><table><thead><tr><th>Klient</th><th>Formulář</th><th>Odesláno</th><th>Stav</th><th>Připomenout</th><th></th></tr></thead><tbody>${rows.map(({r,c})=>`<tr><td>${esc(c?clientName(c):(r.email||'Anonymní'))}</td><td>${esc(form(r.formId)?.name||r.name)}</td><td>${esc(r.sentDate||'—')}</td><td>${r.formId==='life-health'?CrmHealthForms.status(r):r.source==='meeting'?'Vyplněno s klientem':r.responses?.length?'Odpovědi přijaty':r.sentDate?'Čeká na odpovědi':r.source==='client-report'?'Připraveno v klientském přehledu':r.formId==='bank-docs'?'Rozpracované podklady':'Přijatý soubor'}</td><td>${esc(r.reminderDate||'—')}</td><td><button class="btn slim" onclick="CrmForms.openRecord('${esc(r.id)}')">Otevřít</button></td></tr>`).join('')||'<tr><td colspan="6">Zatím bez odeslaných nebo přijatých formulářů.</td></tr>'}</tbody></table></div>`;}
 const inboxBase='http://127.0.0.1:48730';
 let receivedIds=[],inboxError=false;
 const inboxDetails=new Map();
 let folderPromise;
 function handleStore(mode,action){return new Promise((resolve,reject)=>{
  const open=indexedDB.open('filip-crm-form-inbox',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('settings');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{const db=open.result,tx=db.transaction('settings',mode),req=action(tx.objectStore('settings'));tx.oncomplete=()=>{db.close();resolve(req.result);};tx.onabort=()=>{db.close();reject(tx.error);};};
 });}
 async function fileApi(path,options){
  folderPromise??=handleStore('readonly',store=>store.get('folder'));
  const dir=await folderPromise;
  if(!dir||await dir.queryPermission({mode:'read'})!=='granted')throw Error('Připojte složku pro příjem dotazníků.');
  const read=async name=>JSON.parse(await (await (await dir.getFileHandle(name)).getFile()).text());
  if(path==='/form-ticket'){
   const {id,formId}=JSON.parse(options.body),expires=Date.now()+90*86400000;
   const {secret}=await read('pripojeni.json'),encoder=new TextEncoder();
   const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   const mac=await crypto.subtle.sign('HMAC',key,encoder.encode([id,formId,expires].join('|')));
   return {expires,signature:btoa(String.fromCharCode(...new Uint8Array(mac))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')};
  }
  const id=new URL(path,location.href).searchParams.get('id');
  if(id){if(!/^[a-f0-9-]{36}$/.test(id))throw Error();const file=await (await dir.getFileHandle('odpoved-'+id+'.json')).getFile();const answer=JSON.parse(await file.text());if(answer.crmFormRequest!==id)throw Error();return {answer,receivedAt:file.lastModified};}
  const ids=[];for await(const name of dir.keys()){const match=/^odpoved-([a-f0-9-]{36})\.json$/.exec(name);if(match)ids.push(match[1]);}return {ids};
 }
 async function connectInbox(){try{
  if(!window.showDirectoryPicker)throw Error('Otevřete CRM na Macu v Chromu nebo Edge a vyberte složku pro příjem dotazníků.');
  const dir=await window.showDirectoryPicker({mode:'read',id:'filip-form-inbox'});
  if(dir.name.normalize('NFC')!=='FILIP CRM – příjem dotazníků')throw Error('Vyberte složku FILIP CRM – příjem dotazníků na svém Google Disku.');
  const config=JSON.parse(await (await (await dir.getFileHandle('pripojeni.json')).getFile()).text());
  if(typeof config.secret!=='string'||config.secret.length<60)throw Error('Ve složce chybí údaje pro připojení.');
  await dir.keys().next();
  folderPromise=Promise.resolve(dir);
  let remembered=true;try{await handleStore('readwrite',store=>store.put(dir,'folder'));}catch{remembered=false;}
  if(prepared&&document.getElementById('formsLink'))await signLink(prepared);void pollInbox();toast(remembered?'Schránka dotazníků připojena':'Schránka připojena pro tuto kartu. Při dalším otevření vyberte složku znovu.');
 }catch(e){if(e.name!=='AbortError')alert(e.message);}}
 async function inboxFetch(path,options){
  folderPromise??=handleStore('readonly',store=>store.get('folder'));
  const connected=await folderPromise.catch(()=>null);
  if(connected){try{if(await connected.queryPermission({mode:'read'})==='granted')return await fileApi(path,options);}catch{/* Zkusíme místního pomocníka. */}}
  try{const res=await fetch(inboxBase+path,{cache:'no-store',signal:AbortSignal.timeout(10000),...options});
  const result=await res.json();if(!res.ok||!result.ok)throw Error();return result;}catch{return fileApi(path,options);}
 }
 async function issueTicket(id,formId){return inboxFetch('/form-ticket',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,formId})});}
 async function signLink(item){
  linkStatus('pending','Připravuji osobní odkaz…');
  try{
   const ticket=await issueTicket(item.id,item.formId);
   if(prepared!==item||!document.getElementById('formsLink'))return;
   item.ticket=new URLSearchParams({expires:ticket.expires,signature:ticket.signature}).toString();updateLink();
   linkStatus('ready','Osobní odkaz je připravený.');
  }catch{if(prepared===item&&document.getElementById('formsStatus'))linkStatus('error','Pro vytvoření odkazu připojte složku „FILIP CRM – příjem dotazníků“ z Google Disku.');}
 }
 function linkStatus(status,message){
  const waiting=status!=='ready';
  for(const id of ['formsCopy','formsMail','formsConfirm','formsSubject','formsBody'])document.getElementById(id).disabled=waiting;
  document.getElementById('formsConnect').hidden=status!=='error';
  document.getElementById('formsLink').placeholder=waiting?'Odkaz se vytvoří automaticky':'';
  document.getElementById('formsStatus').textContent=message;
 }
 function unseen(){return receivedIds.filter(id=>!DpsCampaign.match(id)&&!state.dismissedFormDeliveries?.includes(id)&&!all().some(x=>x.r.responses?.some(y=>y.deliveryId===id||y.data?.crmFormRequest===id)));}
 function inboxRows(){return unseen().sort((a,b)=>(inboxDetails.get(a)?.at||Infinity)-(inboxDetails.get(b)?.at||Infinity)||a.localeCompare(b)).map(id=>{
  const match=all().find(x=>x.r.id===id),details=inboxDetails.get(id);
  const name=details?.name||(match?.c&&clientName(match.c))||'Jméno neuvedeno';
  const kind=(details?.formId==='life-health'?'Zdravotní dotazník':form(details?.formId||match?.r.formId)?.name)||'Neurčený typ dotazníku';
  const time=details?.at?new Date(details.at).toLocaleString('cs-CZ',{dateStyle:'short',timeStyle:'short'}):'';
  return `<div class="form-inbox-row"><button class="btn" onclick="CrmForms.openInbox('${id}')"><strong>${esc(name)}</strong> · ${esc(kind)} · Zkontrolovat</button>${time?'<small>'+esc(time)+'</small>':''}<button class="btn slim" onclick="CrmForms.dismissInbox('${id}')">Odebrat z přijatých</button></div>`;

 }).join(' ')||(inboxError?'Schránka není dostupná. Zkontrolujte diskového pomocníka.':'Žádné nové odpovědi.');}
 async function pollInbox(){
  if(document.hidden)return;
  try{const res=await inboxFetch('/form-inbox');receivedIds=res.ids.filter(id=>/^[a-f0-9-]{36}$/.test(id));inboxError=false;
   for(const id of receivedIds){
    const event=DpsCampaign.match(id);
    if(event&&!event.r[event.k+'At']){try{const {answer,receivedAt}=await inboxFetch('/form-inbox?id='+id);DpsCampaign.accept(id,answer,receivedAt);}catch{inboxError=true;}}
   }
   DpsCampaign.badge();
   for(const id of unseen()){
    if(inboxDetails.has(id))continue;
    try{
     const {answer,receivedAt}=await inboxFetch('/form-inbox?id='+encodeURIComponent(id));
     if(['life-health-pdf','life-health-answers'].includes(answer?.type)){if(CrmHealthForms.accept(id,answer,receivedAt))toast('Zdravotní dotazník přijat ke kontrole');else inboxDetails.set(id,{name:answer.person?.name,formId:'life-health',at:Number(receivedAt)||0});continue;}
     const parsed=await parse(answer);
     const linked=all().find(x=>x.r.id===id);
     if(parsed.formId==='life' && linked?.c && linked.r.formId==='life' && LifeCase.received(linked.c,linked.r,parsed.data,id,receivedAt)){toast('Životní dotazník uložen ke klientovi');continue;}
     inboxDetails.set(id,{name:parsed.name,formId:parsed.formId,at:Number(receivedAt)||0});
    }catch{/* Jeden nečitelný soubor neblokuje ostatní odpovědi. */}
   }
  }catch{inboxError=true;}
  paintInbox();
 }
 function paintInbox(){
  const nav=document.querySelector('[data-view="forms"]');if(!nav)return;
  let badge=nav.querySelector('.inbox-count');if(!badge){badge=document.createElement('span');badge.className='badge inbox-count';badge.setAttribute('aria-live','polite');nav.append(badge);}
  const count=unseen().length;badge.hidden=!count;badge.textContent=count?'Nové · '+count:'';
  const list=document.getElementById('formsInboxList');if(list)list.innerHTML=inboxRows();
 }
 async function dismissInbox(id){
  if(!unseen().includes(id))return;
  let label='vybraný dotazník';
  try{
   const {answer}=await inboxFetch('/form-inbox?id='+encodeURIComponent(id));
   const parsed=await parse(answer);
   label=[form(parsed.formId)?.name,parsed.name].filter(Boolean).join(' · ')||label;
  }catch{alert('Dotazník se nepodařilo načíst. Zkontrolujte připojení složky a zkuste to znovu.');return;}
  if(!unseen().includes(id)||!confirm('Odebrat z přijatých: '+label+'? Zmizí také z počtu nových odpovědí. Soubor zůstane na Google Disku.'))return;
  const previous=state.dismissedFormDeliveries||[];
  state.dismissedFormDeliveries=[...previous,id];
  if(!persist()){state.dismissedFormDeliveries=previous;return;}
  if(pending?.deliveryId===id){pending=null;closeModal('formsRead');}
  paintInbox();saveToast('Dotazník odebrán z přijatých');
 }
 async function openInbox(id){try{const result=await inboxFetch('/form-inbox?id='+encodeURIComponent(id));if(result.answer?.formId==='life-health'){if(CrmHealthForms.accept(id,result.answer,result.receivedAt))return CrmHealthForms.detail(id);return CrmHealthForms.unmatched(id,result.answer);}await preview(result.answer,'Odpovědi ze schránky');pending.deliveryId=id;}catch{alert('Odpovědi se nepodařilo načíst. Zkontrolujte synchronizaci Disku.');}}
 window.addEventListener('load',pollInbox);window.addEventListener('focus',pollInbox);setInterval(pollInbox,60000);
 function content(c){return `${c?CrmHealthForms.familyView(c):''}<div class="card"><div class="toolbar"><h2>Formuláře${c?' · '+esc(clientName(c)):''}</h2><button class="btn primary" onclick="CrmForms.upload(${c?Number(c.id):'null'})">Nahrát odpovědi / čtečka JSON</button></div><button class="btn" onclick="CrmHealthForms.open(${c?Number(c.id):'null'})">Univerzální zdravotní dotazník</button><div class="forms-grid"><article class="mini-card"><h3>Podklady banky</h3><p class="note">ČS · KB · ČSOB · seznam pro klienta</p><button class="btn" onclick="CrmBankDocs.open(${c?Number(c.id):'null'})">Otevřít podklady banky</button></article>${catalogue.filter(f=>!f.archived).map(f=>`<article class="mini-card"><h3>${esc(f.name)}</h3>${f.path?`<p class="note">FairLife / Mantra · pro počítač i telefon</p><button class="btn" onclick="CrmForms.prepare('${f.id}',${c?Number(c.id):'null'})">Připravit odeslání</button> <button class="btn" onclick="CrmForms.meeting('${f.id}',${c?Number(c.id):'null'})">Vyplnit s klientem</button>` :'<span class="badge">Připravuje se</span>'}</article>`).join('')}</div>${c?'':'<h3>Přijaté dotazníky</h3><button class="btn" onclick="CrmForms.connectInbox()">Připojit složku z Google Disku</button><div id="formsInboxList">'+inboxRows()+'</div>'}<h3>Odeslané a přijaté formuláře</h3>${history(c)}</div>`;}
 function render(){document.getElementById('formsContent').innerHTML=content(null);}
 function view(c){return content(c);}
 function refresh(){renderActiveView();if(document.querySelector('#clients.active')&&selectedClientId)renderClientDetail();}
 function lifeSeedEditor(c){
  const data=c?.lifeInsurance?.data;
  const identity=c?CrmLife.identity(c):{};
  return Life.seedFields.map(([path,label,type])=>{
   const fallback=path==='adults.0.name'?identity.name:path==='adults.0.birth'?identity.birth:'';
   const value=path.split('.').reduce((obj,k)=>obj?.[k],data)??fallback;
   const attrs=type==='number'?'min="0" max="1000000000000" step="any"':'maxlength="500"';
   return `<label class="field">${esc(label)}<input data-life-seed="${path}" type="${type}" ${attrs} value="${esc(String(value===''?(fallback||''):(value??'')))}" oninput="CrmForms.updateLink()"></label>`;
  }).join('');
 }
 function prepare(id,clientId,contractId=null){const f=form(id);if(!f?.path||f.archived)return;const c=findClient(clientId);prepared={id:crypto.randomUUID(),formId:id,anniversary:!!contractId,...(contractId?{contractId}: {})};crmExtraModal('formsSend','Odeslat formulář · '+f.name,`<div class="form-grid"><label class="field">Klient<select id="formsClient" onchange="CrmForms.recipientChanged()">${options(c?.id)}</select></label><label class="field">Značka dotazníku<select id="formsBrand" onchange="CrmForms.updateLink()"><option value="fairlife">FairLife</option><option value="mantra" ${c&&CrmLife.brand(c)==='mantra'?'selected':''}>Mantra</option></select></label><label class="field">Kdo se klientovi ozve<input id="formsAdvisor" value="Filip Solár" maxlength="100" oninput="CrmForms.updateLink()"></label><label class="field">Odesílatel podle značky<input id="formsSender" type="email" readonly value="${esc(clientSenderEmail(c))}"></label><label class="field">E-mail příjemce (volitelně)<input id="formsEmail" type="email" value="${esc(c?.email||'')}"></label><label class="field">Datum odeslání<input id="formsDate" onchange="CrmForms.updateReminder()" type="date" value="${date()}" max="${date()}"></label><label class="field">Připomenout dne (volitelně)<input id="formsReminder" oninput="this.dataset.manual='1'" type="date"></label><label class="field">Oslovení<select id="formsTone" onchange="CrmForms.updateLink()"><option value="formal">Vykání</option><option value="informal">Tykání</option></select></label><label class="field">Smlouva<select id="formsContract" onchange="CrmForms.updateLink()"></select></label><label class="field full"><span><input type="checkbox" id="formsPrefill" checked onchange="CrmForms.updateLink()"> ${id==='life'?'Předvyplnit známé údaje do dotazníku':'Předvyplnit známé kontaktní údaje a vybranou smlouvu'}</span></label>${id==='life'?`<details class="field full"><summary>Předvyplnit životní dotazník</summary><p>Upravte známé údaje. Klient je může při vyplňování změnit.</p><div id="lifeSeedEditor" class="form-grid">${lifeSeedEditor(c)}</div></details>`:''}${id==='investments'?`<fieldset class="field full"><legend>Další podklady, které od klienta potřebuji</legend>${Object.entries(InvestmentIntake.documents).map(([k,l])=>`<label><input type="checkbox" data-invest-document="${k}" onchange="CrmForms.updateLink()"> ${esc(l)}</label>`).join('')}<p class="note">OP zaškrtněte pouze, pokud ho potřebujete doplnit. Klient přiloží OP zvlášť k e-mailu.</p></fieldset>`:''}<label class="field full">Osobní odkaz pro klienta<input id="formsLink" readonly></label><div class="field full"><span id="formsStatus" role="status"></span> <button type="button" class="btn" id="formsConnect" hidden onclick="CrmForms.connectInbox()">Připojit složku pro dotazníky</button></div><label class="field full">Předmět<input id="formsSubject"></label><label class="field full">Text e-mailu<textarea id="formsBody" rows="14"></textarea></label></div><div class="actions"><button class="btn" id="formsCopy" onclick="CrmForms.copy()">Kopírovat odkaz</button><a class="btn" id="formsTest" target="_blank" rel="noopener">Otevřít formulář</a>${['investments','life'].includes(id)?'<button class="btn" onclick="CrmForms.offline()">Stáhnout formulář na schůzku</button>':''}<button type="button" class="btn" id="formsMail" onclick="CrmForms.mail(event)">Připravit e-mail</button></div><p class="note">Předvyplněný odkaz je osobní; předávejte jej pouze určenému klientovi. Zkopírování ani otevření pošty neznamená odeslání. Po skutečném odeslání potvrďte tlačítkem níže. U klienta se zapíše poslední kontakt a u obchodních dotazníků příležitost; pojistné události zůstávají v servisu; anonymní odeslání zůstane jen v evidenci formulářů.</p><button class="btn primary" id="formsConfirm" onclick="CrmForms.sent()">Potvrdit odeslání a uložit</button>`);setVal('formsTone',c?.communicationTone||'formal');fillContracts(contractId);updateReminder();updateLink();signLink(prepared);}
 function recipientChanged(){const c=findClient(val('formsClient'));const editor=document.getElementById('lifeSeedEditor');if(editor)editor.innerHTML=lifeSeedEditor(c);setVal('formsEmail',c?.email||'');setVal('formsSender',clientSenderEmail(c));setVal('formsTone',c?.communicationTone||'formal');fillContracts();if(document.getElementById('formsBrand'))setVal('formsBrand',c?CrmLife.brand(c):'fairlife');updateLink();}
 function fillContracts(selected){const c=findClient(val('formsClient')),rows=c?state.contracts.filter(s=>same(s.clientId,c.id)).filter(s=>{const product=norm([s.type,s.product].join(' '));if(prepared.formId==='consumer'&&/hypot|staveb|preklen/.test(product))return false;const pattern={life:/zivot|uraz/,car:/auto|vozid|havar/,property:/majet|nemovit|domac|byt|dum/,pets:/mazl|zvir|pes|kock/,liability:/zamest|odpov/,travel:/cest/,loans:/hypot|staveb|preklen/,consumer:/uver|pujc|spotreb/}[prepared.formId];return !pattern||pattern.test(norm([s.type,s.product].join(' ')));}):[];document.getElementById('formsContract').innerHTML='<option value="">Bez vybrané smlouvy</option>'+rows.map(s=>`<option value="${esc(s.id)}">${esc([s.type,s.company,s.product,s.number].filter(Boolean).join(' · '))}</option>`).join('');setVal('formsContract',selected|| (rows.length===1?rows[0].id:''));}
 function updateReminder(){const el=document.getElementById('formsReminder');if(el.dataset.manual)return;const [y,m,d]=val('formsDate').split('-').map(Number);if(!y||!m||!d)return;const next=new Date(y,m-1,d+5);el.value=next.getFullYear()+'-'+String(next.getMonth()+1).padStart(2,'0')+'-'+String(next.getDate()).padStart(2,'0');}
 function prefillFields(c,contract,formId,enabled){
  const fields={};if(!enabled)return fields;
  if(c)Object.assign(fields,{clientName:clientName(c),email:c.email||'',phone:c.phone||'',address:c.address||'',birth:c.birthDate||Life.parseNationalId(String(c.birthId||'')).birth||''});
  if(contract)Object.assign(fields,{contractNumber:contract.number||'',insurer:contract.company||''});
  if(c&&formId==='investments'){
   const prev=(c.clientForms||[]).filter(r=>r.formId==='investments').flatMap(r=>r.responses||[]).sort((a,b)=>String(b.receivedAt).localeCompare(String(a.receivedAt)))[0]?.data?.fields||{};
   for(const k of ['bankAccount','accountOwner','taxCountry'])if(typeof (c[k]||prev[k])==='string')fields[k]=c[k]||prev[k];
  }
  return fields;
 }
 let meetingSession;
 function meeting(formId,clientId){
  const f=form(formId);if(!f?.path||f.archived)return;
  if(!clientId){
   crmExtraModal('meetingPick','Vyplnit s klientem · '+f.name,`<label class="field">Klient<select id="meetingClient">${options(null).replace('Anonymně / bez přiřazení','Nový klient')}</select></label><label class="field">Značka<select id="meetingBrand"><option value="">Podle klienta</option><option value="fairlife">FairLife</option><option value="mantra">Mantra</option></select></label><button class="btn primary" onclick="CrmForms.startMeeting('${f.id}',val('meetingClient'),val('meetingBrand'))">Otevřít dotazník</button>`);
  }else startMeeting(formId,clientId);
 }
 function startMeeting(formId,clientId,selectedBrand){
  const c=findClient(clientId),f=form(formId);
  if(!f?.path||f.archived||clientId&&!c)return;
  if(document.getElementById('meetingPick'))closeModal('meetingPick');
  const brand=selectedBrand||(c?CrmLife.brand(c):'fairlife'),request=crypto.randomUUID();
  const context={brand,tone:c?.communicationTone||'formal',fields:prefillFields(c,null,formId,true)};
  if(c&&formId==='life'){
   const identity=CrmLife.identity(c);
   context.lifeSeed={};
   for(const [path] of Life.seedFields){
    const value=path.split('.').reduce((obj,k)=>obj?.[k],c.lifeInsurance?.data);
    const fallback=path==='adults.0.name'?identity.name:path==='adults.0.birth'?identity.birth:'';
    if(value!=null&&value!=='')context.lifeSeed[path]=value;else if(fallback)context.lifeSeed[path]=fallback;
   }
   if(c.lifeInsurance?.id)context.lifeRef=c.lifeInsurance.id;
  }
  const bytes=new TextEncoder().encode(JSON.stringify(context));
  const path=formId==='life'?'assets/life/dotaznik-'+brand+'.html':f.path;
  const url=new URL(path,location.href);url.hash=new URLSearchParams({meeting:'1',request,context:btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(''))});
  meetingSession={request,formId,clientId:c?.id,brand};
  crmExtraModal('formsMeeting',f.name+' · '+(c?clientName(c):'Nový klient'),`<iframe id="meetingFrame" title="${esc(f.name)}" src="${esc(url.href)}" style="width:100%;height:73vh;border:0"></iframe>`);
 }
 async function reviewMeeting(source,data,formId){
  const m=meetingSession;
  if(!m||source!==document.getElementById('meetingFrame')?.contentWindow||formId!==m.formId||data.crmFormRequest!==m.request)throw Error('Otevřete společné vyplnění z karty klienta.');
  if(m.clientId&&!findClient(m.clientId))throw Error('Karta klienta už není dostupná.');
  await preview(data,'Vyplněno s klientem',m.clientId,m);
  const review=document.getElementById('formsRead');review.parentNode.append(review);
 }
 function updateLink(){if(!prepared)return;const c=findClient(val('formsClient')),s=state.contracts.find(s=>same(s.id,val('formsContract'))&&same(s.clientId,c?.id));prepared.contractId=s?.id;
  const fields=prefillFields(c,s,prepared.formId,document.getElementById('formsPrefill').checked);
  const sender=val('formsBrand')==='mantra'?'filip.solar@mantra-finance.cz':'f.solar@fair-life.cz';
  setVal('formsSender',sender);
  const context={advisor:val('formsAdvisor').trim(),documents:[...document.querySelectorAll('[data-invest-document]:checked')].map(e=>e.dataset.investDocument),tone:val('formsTone'),brand:val('formsBrand')||'fairlife',fields};
  if(prepared.formId==='life'){
   const enabled=document.getElementById('formsPrefill').checked;
   const inputs=document.querySelectorAll('[data-life-seed]');
   delete fields.clientName;delete fields.birth;
   if(c?.lifeInsurance?.id)context.lifeRef=c.lifeInsurance.id;
   context.lifeSeed={};
   for(const input of inputs){
    input.disabled=!enabled;
    if(enabled&&input.value!==''&&input.validity.valid)context.lifeSeed[input.dataset.lifeSeed]=input.type==='number'?input.valueAsNumber:input.value;
   }
   if(!(context.lifeSeed['expenses.loans']>0))for(const key of ['balance','rate','remainingYears'])delete context.lifeSeed['loanDetails.'+key];
  }
  const bytes=new TextEncoder().encode(JSON.stringify(context));let binary='';bytes.forEach(x=>binary+=String.fromCharCode(x));
  const u=link(form(prepared.formId),val('formsBrand'),prepared.id)+'&context='+encodeURIComponent(btoa(binary))+(prepared.ticket?'&'+prepared.ticket:'');prepared.offlineUrl=u;setVal('formsLink',prepared.ticket?u:'');const test=document.getElementById('formsTest');if(prepared.ticket)test.href=u;else test.removeAttribute('href');composeAnniversary();}

 async function copy(){if(!prepared?.ticket)return;const el=document.getElementById('formsLink');try{await navigator.clipboard.writeText(el.value);document.getElementById('formsStatus').textContent='Odkaz zkopírován. Po odeslání potvrďte záznam.';}catch{el.focus();el.select();document.getElementById('formsStatus').textContent='Zkopírujte označený odkaz.';}}
 function mail(e){e.preventDefault();if(!prepared?.ticket)return;const input=document.getElementById('formsEmail');if(!input.checkValidity()){input.reportValidity();return;}prepareClientEmail(findClient(val('formsClient')),{externalTracking:true,formUrl:val('formsLink'),from:val('formsSender'),to:input.value.trim(),subject:val('formsSubject'),body:val('formsBody')});}
 function sent(){if(!prepared)return;if(!prepared.ticket)return alert('Přímé předání zatím není připravené.');if(prepared.reviewCycle){const email=document.getElementById('formsEmail');if(!email.value.trim()||!email.checkValidity()){email.reportValidity();return;}if(all().some(x=>same(x.r.contractId,prepared.contractId)&&x.r.reviewCycle===prepared.reviewCycle&&x.r.sentDate))return alert('Tento cyklus už byl označen jako odeslaný.');}const sentDate=val('formsDate'),reminder=val('formsReminder'),c=findClient(val('formsClient')),f=form(prepared.formId);if(!/^\d{4}-\d{2}-\d{2}$/.test(sentDate)||sentDate>date())return alert('Vyberte platné datum skutečného odeslání.');if(reminder&&reminder<sentDate)return alert('Připomenutí nemůže být před odesláním.');if(all().some(x=>x.r.id===prepared.id))return;const before=clone(state),r={...prepared,tone:val('formsTone'),senderEmail:val('formsSender'),brand:val('formsBrand')||'fairlife',sentDate,reminderDate:reminder,url:val('formsLink'),email:val('formsEmail').trim(),updatedAt:stamp(),responses:[],subject:val('formsSubject'),body:val('formsBody')};
  if(c){if(prepared.anniversary){const contract=state.contracts.find(s=>same(s.id,prepared.contractId)&&same(s.clientId,c.id));if(!contract)return alert('Smlouva nepatří vybranému klientovi.');contract.statuses=[...new Set([...(Array.isArray(contract.statuses)?contract.statuses:[]),'email'])];contract.log||=[];contract.log.push({d:sentDate,t:'Odeslán e-mail k výročí smlouvy s dotazníkem · '+val('formsTone')});if(prepared.reviewCycle){contract.lastReviewAnniversary=prepared.reviewCycle;}else recordContractReviewSent(contract,sentDate);r.subject=val('formsSubject');r.body=val('formsBody');r.tone=val('formsTone');}c.clientForms||=[];c.clientForms.push(r);const o={id:uid(),clientId:c.id,managementPartnerId:clientManagementId(c),category:f.category,status:'Opportunity',statusDate:sentDate,createdAt:sentDate,updatedAt:sentDate,lastContactDate:sentDate,lastContactMethod:'Email',nextContactDate:reminder,product:'Dotazník · '+f.name,company:'',amount:0,bj:0,formRequestId:r.id,note:'Odeslán formulář '+f.name+' dne '+sentDate,history:[{d:sentDate,t:'Odeslán dotazník · '+f.name}]};if(f.id!=='claims'){state.opportunities.push(o);r.opportunityId=o.id;}addActivity(c.id,'Email',o.note,true);state.activities.at(-1).date=sentDate;state.activities.at(-1).completedAt=sentDate;state.activities.at(-1).formRequestId=r.id;if(r.opportunityId)state.activities.at(-1).opportunityId=r.opportunityId;
   if(reminder){const a={id:activities_aUid(),clientId:c.id,type:'Email',recordKind:'activity',date:reminder,text:'Připomenout dotazník · '+f.name,completed:false,outcome:'agreed',createdAt:date(),formRequestId:r.id,opportunityId:r.opportunityId};state.activities.push(a);r.reminderId=a.id;}
  }else{state.anonymousForms||=[];state.anonymousForms.push(r);if(reminder){const a={id:activities_aUid(),clientId:null,type:'Email',recordKind:'activity',date:reminder,text:'Připomenout dotazník · '+f.name+' · '+(r.email||'bez přiřazeného klienta'),completed:false,outcome:'agreed',createdAt:date(),formRequestId:r.id,opportunityId:r.opportunityId};state.activities.push(a);r.reminderId=a.id;}}
  if(!persist()){state=before;return;}prepared=null;closeModal('formsSend');refresh();saveToast('Odeslání formuláře uloženo');}
 const labels={citizenship:'Státní občanství',otherCitizenship:'Jiné občanství',residenceType:'Druh pobytu v ČR',maritalStatus:'Rodinný stav',loanDetails:'Úvěry a půjčky',balance:'Celkem zbývá doplatit (Kč)',rate:'Roční úrok (%)',remainingYears:'Doba do doplacení (roky)',adults:'Dospělí',children:'Děti',self:'Klient',people:'Blízcí',name:'Jméno',birth:'Datum narození',sex:'Pohlaví',nationalId:'Rodné číslo',height:'Výška (cm)',weight:'Hmotnost (kg)',smoker:'Kouření',sport:'Sport',sportName:'Druh sportu',sportLevel:'Úroveň sportu',riskySport:'Rizikový sport',health:'Zdravotní stav',job:'Povolání',parental:'Rodičovská dovolená',incomeBasis:'Příjem uveden jako',income:'Příjmy',expenses:'Výdaje',employment:'Zaměstnání',business:'Podnikání',rent:'Pronájem',investments:'Investice',agreements:'Dohody',other:'Ostatní',home:'Bydlení',transport:'Doprava',communication:'Telefon a internet',leisure:'Volný čas',education:'Vzdělání',insurance:'Pojištění',saving:'Spoření',loans:'Úvěry',pensions:'Invalidní důchody',one:'1. stupeň',two:'2. stupeň',three:'3. stupeň',notes:'Poznámky',note:'Poznámka',household:'Domácnost',assets:'Majetek a závazky',budget:'Rodinný rozpočet',manual:'Doplňující informace',answers:'Odpovědi',confirm:'Potvrzení',value:'Hodnota',unknown:'Nevím',birthUnknown:'Datum narození neznámé',status:'Stav',marriageDate:'Datum sňatku',marriageUnknown:'Datum sňatku neznámé',role:'Vztah',life:'Žije',otherParent:'Druhý rodič',year:'Společná domácnost déle než rok',care:'Péče / závislost',kind:'Druh',category:'Kategorie',currency:'Měna',owner:'Vlastník',person:'Osoba',share:'Podíl',acquisition:'Způsob nabytí',liquid:'Likvidní',valueUnknown:'Hodnota neznámá',months:'Počet měsíců zajištění',oneOff:'Jednorázové výdaje',reserve:'Rezerva',contact:'Kontakt',documents:'Dokumenty',payments:'Platby',access:'Přístupy',firstDays:'První dny',notary:'Notář',family:'Rodina',property:'Majetek',truth:'Správnost údajů',delivery:'Předání odpovědí',will:'Závěť / dědická smlouva',maritalProperty:'Úprava majetku manželů',gifts:'Darování majetku',exceptions:'Zvláštní rodinné okolnosti',international:'Zahraniční vztahy',debts:'Dluhy',otherFamily:'Další blízcí',clientPension:'Podklady k důchodu',universal:'Použít obecný odhad',crisis:'Krizový plán',email:'E-mail',phone:'Telefon',address:'Adresa'};
 const values={true:'Ano',false:'Ne',yes:'Ano',no:'Ne',unknown:'Nevím',single:'Jednotlivec',couple:'Pár',male:'Muž',female:'Žena',gross:'Hrubý příjem',net:'Čistý příjem',draft:'Rozpracováno',completed:'Dokončeno',alive:'Ano',dead:'Ne',child:'Dítě',spouse:'Manžel / manželka',partner:'Partner / partnerka',parent:'Rodič',sibling:'Sourozenec',asset:'Majetek',debt:'Závazek'};
 const hidden=new Set(['id','schema','schemaVersion','version','calculationVersion','crmLifeRef','crmFormRequest','exchange','step','documentType','advisorBrand','reportBrand','coverage','offers','recommended','overrides','hiddenRisks','clientChecks','incomeUse','expenseUse','incomeIncluded','expenseIncluded','answers']);
 function readable(v,key='',depth=0){if(depth>20)return '';if(v===null||v==='')return '<span class="note">Neuvedeno</span>';if(typeof v!=='object')return esc(values[String(v)]??(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(v))?String(v).split('-').reverse().join('.'):v));const entries=Array.isArray(v)?v.map((x,i)=>[String(i+1),x]):Object.entries(v).filter(([k])=>!hidden.has(k)||k==='answers'&&key==='family');return entries.length?`<div class="form-reader-level">${entries.map(([k,x])=>`<div class="form-reader-row"><b>${esc(labels[k]||k.replace(/([a-z])([A-Z])/g,'$1 $2'))}</b><div>${readable(x,k,depth+1)}</div></div>`).join('')}</div>`:'<span class="note">Bez položek</span>';}
 async function parse(value){const text=JSON.stringify(value);if(text.length>5000000)throw Error('Soubor může mít nejvýše 5 MB.');let count=0;function check(v,n=0){if(n>20||++count>30000)throw Error('Soubor má příliš složitou strukturu.');if(v&&typeof v==='object')for(const [k,x]of Object.entries(v)){if(['__proto__','constructor','prototype'].includes(k))throw Error('Neplatná struktura souboru.');check(x,n+1);}}check(value);if(value?.type==='filip-investment-intake'){const data=InvestmentIntake.parse(value);return {data,formId:'investments',name:data.fields.clientName};}if(['filip-insurance-intake','filip-consumer-intake'].includes(value?.type)){const data=InsuranceIntake.parse(value);return {data,formId:data.formId,name:data.fields.clientName};}if(value?.type==='filip-mortgage-intake'){if(text.length>75000)throw Error('Úvěrový dotazník může mít nejvýše 75 kB.');const fields=LoanIntake.parse(value),errors=LoanIntake.validate(fields);if(!['ready','draft'].includes(value.status))throw Error('Neplatný stav úvěrového dotazníku.');if(value.status==='ready'&&errors.length||errors.some(e=>fields[e.id]?.trim()))throw Error(errors[0].message);const data={type:value.type,version:1,status:value.status,createdAt:String(value.createdAt||''),fields};if(value.crmFormRequest)data.crmFormRequest=String(value.crmFormRequest);return {data,formId:'loans',name:fields.qName};}if(value?.schema==='life-wizard'){Life.validate(value);return {data:clone(value),formId:'life',name:value.adults[0].name};}if(value?.type==='family-plan-questionnaire'){const {parseIntake}=await import('../family-plan/src/intake-contract.js');return {data:parseIntake(text,{draft:true}),formId:'family',name:value.self.name};}throw Error('Tento typ JSON zatím není podporovaný. Nahrajte odpovědi Život, Majetek a plán, Hypotéky / úvěry, Auto nebo Nemovitost.');}
 function upload(clientId=null){contextClient=clientId;const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{try{const f=i.files[0];if(!f)return;if(f.size>5000000)throw Error('Soubor může mít nejvýše 5 MB.');await preview(JSON.parse(await f.text()),f.name,contextClient);}catch(e){alert(e.message);}};i.click();}
 const contactLabels={name:'Jméno a příjmení',email:'E-mail',phone:'Telefon',address:'Adresa',birthDate:'Datum narození',birthId:'Rodné číslo'};
 function incomingContact(p){
  const f=p.data.fields||p.data.adults?.[0]||p.data.self||{};
  return Object.fromEntries(Object.entries({name:p.name,email:f.email||f.contactEmail,phone:f.phone||f.contactPhone,address:f.address,birthDate:f.birth,birthId:f.nationalId}).filter(([,v])=>typeof v==='string'&&v.trim()).map(([k,v])=>[k,v.trim()]));
 }
 function similarClients(d){
  const words=v=>norm(v||'').split(/\s+/).sort().join(' ');
  const phone=v=>String(v||'').replace(/\D/g,'').slice(-9);
  return state.clients.filter(c=>(d.birthId&&normalizeStrongId(c.birthId)===normalizeStrongId(d.birthId))||(d.email&&c.email?.toLowerCase().trim()===d.email.toLowerCase())||(phone(d.phone).length>=9&&phone(c.phone)===phone(d.phone))||(d.name&&words(c.name)===words(d.name)));
 }
 function reviewContact(){
  if(!pending)return;
  const target=val('formsReceiveClient'),fresh=target==='new',c=findClient(target),fields=incomingContact(pending);
  const el=document.getElementById('formContactReview');
  const matched=pending.matchedId&&all().find(x=>x.r.id===pending.matchedId);
  pending.reviewed={...c};document.getElementById('formsIdentity').checked=false;
  const changes=Object.entries(fields).filter(([k,v])=>fresh||c&&String(c[k]||'')!==v);
  const similar=fresh?similarClients(fields):[];
  el.innerHTML=(fresh&&similar.length?'<p>Možná shoda v CRM: '+similar.map(x=>esc(clientName(x))).join(', ')+'. Zkontrolujte výběr karty.</p>':'')+
   (changes.length?'<table class="compact-table"><thead><tr><th>Údaj</th><th>V CRM</th><th>Z dotazníku</th><th>Převzít</th></tr></thead><tbody>'+changes.map(([k,v])=>'<tr><td>'+contactLabels[k]+'</td><td>'+esc(c?.[k]||'—')+'</td><td>'+esc(v)+'</td><td><input type="checkbox" aria-label="Převzít '+contactLabels[k]+'" data-contact-field="'+k+'" '+(fresh?'checked':'')+(fresh&&k==='name'?' disabled':'')+'></td></tr>').join('')+'</tbody></table>':'')+
   (fresh?'<label>Správce nové karty <select id="formNewBrand"><option value="fairlife">FairLife</option><option value="mantra">Mantra</option></select></label>':'')+
   ((fresh||c)&&!matched?.r.opportunityId?'<label class="check-row"><input id="formNewOpp" type="checkbox" '+(fresh?'checked':'')+'> Založit příležitost · '+esc(form(pending.formId).name)+'</label>':'');
  if(fresh)setVal('formNewBrand',matched?.r.brand||pending.meetingInfo?.brand||pending.data.advisorBrand||'fairlife');
  document.querySelector('#formsRead button[onclick="CrmForms.receive()"]').textContent=fresh?'Potvrdit založení klienta a uložit odpovědi':'Uložit odpovědi';
 }
 async function preview(value,filename,clientId=null,meetingInfo=null){const parsed=await parse(value),request=value.crmFormRequest,match=request&&all().find(x=>x.r.id===request);if(match?.c&&clientId&&!same(match.c.id,clientId))throw Error('Odpovědi patří jinému klientovi. Otevřete jeho kartu.');if(match&&match.r.formId!==parsed.formId)throw Error('Typ odpovědí nesouhlasí s odeslaným formulářem.');if(meetingInfo&&parsed.formId!==meetingInfo.formId)throw Error('Typ dotazníku nesouhlasí.');pending={...parsed,meetingInfo,filename,request,matchedId:match?.r.id};const candidates=similarClients(incomingContact(pending));const c=match?.c||findClient(clientId)||(candidates.length===1?candidates[0]:null);crmExtraModal('formsRead','Přijaté odpovědi · '+form(parsed.formId).name,`<p><b>${esc(parsed.name||'Bez jména')}</b> · ${esc(filename)}</p><label class="field">Uložit ke klientovi<select id="formsReceiveClient" onchange="CrmForms.reviewContact()" ${match?.c||meetingInfo?.clientId?'disabled':''}>${options(c?.id)}${!match?.c&&parsed.name?'<option value="new">Založit nového klienta z odpovědí</option>':''}</select></label><div id="formContactReview"></div>${parsed.data.attachments?.length?'<label class="check-row"><input type="checkbox" id="formsAnswersOnly"> Uložit pouze odpovědi. Přílohy ponechám v původním souboru.</label>':''}<label class="check-row"><input id="formsIdentity" type="checkbox"> Zkontroloval/a jsem přiřazení odpovědí.</label><button class="btn primary" onclick="CrmForms.receive()">Uložit odpovědi</button>${parsed.formId==='loans'?`<button class="btn" onclick="CrmForms.receive(true)">Uložit a načíst do Úvěrového studia</button>`:''}<hr>${reader(parsed.data,parsed.formId)}`);if(!c&&!candidates.length&&parsed.name)setVal('formsReceiveClient','new');reviewContact();}
 function reader(data,id){if(id==='investments'){const fieldsHtml=InvestmentSchema.fields.map(f=>{const v=data.fields[f.id]||'',shown=f.options?v.split('|').map(k=>f.options.find(x=>x[0]===k)?.[1]||'').join(', '):v;return '<div class="form-reader-row"><b>'+esc(f.label)+'</b><div>'+esc(shown||'Neuvedeno')+'</div></div>';}).join('');return '<p>Podklad pro společné posouzení. Bez automatického skóre či doporučení produktu.</p><div class="form-reader-level">'+fieldsHtml+'</div>'+(data.attachments.length?'<h3>Přílohy</h3>':'')+data.attachments.map(a=>'<p><a class="btn slim" download="'+esc(a.name)+'" href="'+esc(a.fileRef?diskFileUrl(a.fileRef):a.data)+'">Stáhnout '+esc(a.name)+'</a></p>').join('');}if(InsuranceForms[id]){return '<div class="form-reader-level">'+InsuranceForms[id].fields.filter(f=>InsuranceIntake.active(f,data.fields)&&(f.step!==-1||data.fields[f.id])).map(f=>{const v=data.fields[f.id]||'',shown=f.options?v.split('|').map(k=>f.options.find(x=>x[0]===k)?.[1]||'').join(', '):f.type==='date'?InsuranceIntake.displayDate(v):v;return '<div class="form-reader-row"><b>'+esc(f.label)+'</b><div>'+esc(shown||'Neuvedeno')+'</div></div>';}).join('')+'</div>';}if(id==='loans'){const d=LoanIntake.parse(data);return `<p><b>${data.status==='ready'?'Dokončené podklady':'Rozpracovaný dotazník'}</b></p><div class="form-reader-level">${LoanIntake.fields.filter(f=>LoanIntake.active(f,d)).map(f=>`<div class="form-reader-row"><b>${esc(f.label)}</b><div>${esc(f.type==='select'?(f.min.find(x=>x.split('|')[0]===d[f.id])?.split('|')[1]||'Neuvedeno'):(d[f.id]||'Neuvedeno'))}</div>`).join('')}</div>`;}if(id==='life'){const d=clone(data);d.adults=Life.active(d);return readable(d);}return readable(data,'family');}
 async function receive(applyToStudio=false){if(!pending)return;if(!document.getElementById('formsIdentity').checked)return alert('Nejprve zkontrolujte přiřazení odpovědí.');const p=pending,target=val('formsReceiveClient'),fresh=target==='new',fields=incomingContact(p);let c=findClient(target);const matched=p.matchedId&&all().find(x=>x.r.id===p.matchedId);if(matched?.c&&!same(matched.c.id,c?.id))return alert('Tento formulář je navázán na jiného klienta.');if(c&&p.formId==='life'&&p.data.adults[0].nationalId&&c.birthId&&p.data.adults[0].nationalId.replace(/\W/g,'')!==String(c.birthId).replace(/\W/g,''))return alert('Rodné číslo nesouhlasí s vybraným klientem.');if(c&&!!InsuranceForms[p.formId]&&p.data.fields.nationalId&&c.birthId&&normalizeStrongId(p.data.fields.nationalId)!==normalizeStrongId(c.birthId))return alert('Rodné číslo nesouhlasí s vybraným klientem.');if(applyToStudio&&!c&&!fresh)return alert('Pro načtení do studia vyberte klienta.');const original=p.data;
  const answersOnly=document.getElementById('formsAnswersOnly')?.checked;
  let archived=answersOnly?{...original,requestedDocuments:[],attachments:[]}:original;
  if(!answersOnly&&c&&original.attachments?.length&&diskStorageStatus.ok){
    const btn=document.querySelector('#formsRead button[onclick="CrmForms.receive()"]');if(btn?.disabled)return;if(btn)btn.disabled=true;
    try{
      const files=[];
      for(const a of original.attachments){
        const res=await fetch(DISK_STORAGE_URL+'/client-file',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clientId:c.id,name:a.name,dataUrl:a.data})});
        if(!res.ok)throw Error();const saved=await res.json();if(!saved.ok||!saved.file?.fileRef)throw Error();
        files.push({kind:a.kind,name:a.name,fileRef:saved.file.fileRef});
      }
      archived={...original,attachments:files};
    }catch{alert('Uložení přílohy se nezdařilo. Ponechte si původní soubor a zkontrolujte diskové úložiště CRM.');return;}finally{if(btn)btn.disabled=false;}
    if(pending!==p||String(val('formsReceiveClient'))!==String(c.id))return;
    if(findClient(c.id)!==c)return alert('Karta klienta se mezitím změnila. Potvrďte uložení znovu.');
  }
  const signature=JSON.stringify(archived);if(all().some(x=>(x.r.responses||[]).some(y=>JSON.stringify(y.data)===signature))){if(applyToStudio&&items(c).some(r=>r.formId==='loans'&&r.responses?.some(y=>JSON.stringify(y.data)===signature))){pending=null;closeModal('formsRead');CrmLoans.applyIntake(c.id,archived);return;}alert('Tyto odpovědi už jsou uložené.');return;}if(pending!==p||target!==val('formsReceiveClient'))return;
  if(p.request&&all().some(x=>(x.r.responses||[]).some(a=>a.deliveryId===p.request||a.data?.crmFormRequest===p.request)))return alert('Tento dotazník už je uložený.');
  const selected=[...document.querySelectorAll('#formContactReview [data-contact-field]:checked')].map(e=>e.dataset.contactField);
  if(c&&selected.some(k=>c[k]!==p.reviewed[k])){reviewContact();return alert('Údaje na kartě se změnily. Zkontrolujte je znovu.');}
  if(fresh&&fields.birthId&&state.clients.some(x=>normalizeStrongId(x.birthId)===normalizeStrongId(fields.birthId)))return alert('Stejné rodné číslo už má klient v CRM. Vyberte jeho kartu.');
  const createOpp=document.getElementById('formNewOpp')?.checked;
  const before=clone(state);
  if(fresh){if(!fields.name)return alert('V dotazníku chybí jméno.');c={id:uid(),createdAt:today(),name:fields.name,leadType:'direct',managementPartnerId:val('formNewBrand')==='mantra'?'mantra':ownManagementId(),communicationTone:matched?.r.tone||'formal'};state.clients.push(c);}
  if(c)for(const k of selected)if(Object.hasOwn(fields,k))c[k]=fields[k];
  let r=matched?.r;if(r&&!matched.c&&c){state.anonymousForms=state.anonymousForms.filter(x=>x.id!==r.id);c.clientForms||=[];c.clientForms.push(r);}if(!r){r={id:/^[a-f0-9-]{36}$/.test(p.request||'')?p.request:crypto.randomUUID(),formId:p.formId,responses:[],updatedAt:stamp()};if(c){c.clientForms||=[];c.clientForms.push(r);}else{state.anonymousForms||=[];state.anonymousForms.push(r);}}if(c&&createOpp&&!state.opportunities.some(o=>o.formRequestId===r.id)){
   const f=form(p.formId),o={id:uid(),clientId:c.id,managementPartnerId:clientManagementId(c),category:f.category,status:'Opportunity',createdAt:date(),statusDate:date(),updatedAt:date(),product:'Dotazník · '+f.name,formRequestId:r.id,company:'',amount:0,bj:0,history:[]};
   state.opportunities.push(o);r.opportunityId=o.id;
  }
  if(c && p.formId==='life')LifeCase.family(c,archived,r);
  if(p.meetingInfo){r.source='meeting';r.brand=p.meetingInfo.brand;}r.responses||=[];r.responses.push({...(p.deliveryId?{deliveryId:p.deliveryId}:{}),id:crypto.randomUUID(),receivedAt:stamp(),filename:p.filename,data:clone(archived)});r.updatedAt=stamp();if(c){addActivity(c.id,p.meetingInfo?'Schůzka':'Email',p.meetingInfo?'Společně vyplněný dotazník · '+form(p.formId).name:(r.source==='client-report'?'Zájem o dědický a krizový plán · odpovědi přijaty':'Přijaty odpovědi · '+form(p.formId).name),true);const o=state.opportunities.find(o=>o.formRequestId===r.id);if(o){o.history||=[];o.history.push({d:date(),t:'Přijaty odpovědi na formulář'});o.updatedAt=date();}}const a=state.activities.find(a=>same(a.id,r.reminderId));if(a&&!a.completed){a.completed=true;a.outcome='cancelled';a.text+=' · odpovědi doručeny, připomenutí již není potřeba';if(c)a.clientId=c.id;}
  linkReceivedContractForms(state);
  if(!persist()){state=before;return;}pending=null;closeModal('formsRead');if(p.meetingInfo){closeModal('formsMeeting');document.getElementById('meetingFrame')?.remove();meetingSession=null;}refresh();pollInbox();saveToast('Odpovědi uložené');if(applyToStudio)CrmLoans.applyIntake(c.id,archived);else if(fresh&&r.opportunityId)openOpportunityModal(c.id,r.opportunityId);}
 function openReplacement(id){
  const entry=all().find(x=>x.r.id===id);
  if(!entry?.c||!entry.r.responses?.length)return;
  const {c,r}=entry;
  let o=state.opportunities.find(x=>same(x.clientId,c.id)&&(x.formRequestId===id||same(x.id,r.opportunityId)));
  if(!o){
   const before=clone(state),f=form(r.formId);
   o={id:uid(),clientId:c.id,managementPartnerId:clientManagementId(c),category:f?.category||'Ostatní',product:'Dotazník · '+(f?.name||r.name||'Formulář'),formRequestId:r.id,status:'Opportunity',createdAt:date(),statusDate:date(),updatedAt:date(),history:[{d:date(),t:'Případ založen z přijatého dotazníku'}]};
   state.opportunities.push(o);r.opportunityId=o.id;linkReceivedContractForms(state);
   if(!persist()){state=before;return;}
  }
  closeModal('formsRecord');openCaseDetail(o.id);
 }
 function openRecord(id){const x=all().find(x=>x.r.id===id);if(!x)return;const {r,c}=x;if(r.formId==='life-health')return CrmHealthForms.detail(id);if(r.formId==='bank-docs')return CrmBankDocs.open(c.id,r.id);crmExtraModal('formsRecord',form(r.formId)?.name||'Formulář',`<p>${esc(c?clientName(c):(r.email||'Anonymní'))} · ${esc(r.sentDate||'Přijatý soubor')}</p>${r.familyReview?.length?'<p>Rodinná vazba ke kontrole: '+r.familyReview.map(esc).join(', ')+'</p>':''}${c&&r.responses?.length&&r.formId!=='claims'?`<button class="btn" onclick="CrmForms.openReplacement(decodeURIComponent('${caseEncodedId(r.id)}'))">${state.opportunities.some(o=>same(o.clientId,c.id)&&(o.formRequestId===id||same(o.id,r.opportunityId)))?'Otevřít případ a přiřazení smlouvy':'Založit případ pro přiřazení smlouvy'}</button>`:''}${r.url?`<p><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Otevřít odeslaný dotazník</a></p>`:''}<button class="btn" onclick="CrmForms.upload(${c?Number(c.id):'null'})">Nahrát odpovědi</button>${(r.responses||[]).map((a,i)=>`<details ${i===r.responses.length-1?'open':''}><summary>Odpovědi ${esc(a.receivedAt.slice(0,10))} · ${esc(a.filename)}</summary><button class="btn slim" onclick="CrmForms.download('${r.id}','${a.id}')">Stáhnout JSON</button><button class="btn slim" onclick="CrmForms.printAnswers('${r.id}','${a.id}')">Tisk / PDF</button>${c&&r.formId==='life'?`<button class="btn slim" onclick="CrmForms.applyLife('${r.id}','${a.id}')">Převzít do kalkulace Život</button>`:''}${c&&r.formId==='loans'?`<button class="btn slim" onclick="CrmForms.applyLoan('${r.id}','${a.id}')">Převzít do Úvěrového studia</button>`:''}${c&&r.formId==='claims'?`<button class="btn slim" onclick="CrmForms.applyClaim('${r.id}','${a.id}')">Převzít do pojistné události</button>`:''}${reader(a.data,r.formId)}</details>`).join('')||'<p>Čeká na odpovědi.</p>'}`);}
 async function offline(){
  try{
   updateLink();const url=new URL(val('formsLink')||prepared.offlineUrl),base=new URL(url.pathname.split('/filip-crm/')[1],location.href);
   const load=async u=>{const r=await fetch(u);if(!r.ok)throw Error();return r.text();};
   const doc=new DOMParser().parseFromString(await load(base),'text/html');
   for(const node of doc.querySelectorAll('script[src],link[rel=stylesheet]')){
    const script=node.tagName==='SCRIPT',replacement=doc.createElement(script?'script':'style');
    replacement.textContent=await load(new URL(node.getAttribute(script?'src':'href'),base));
    node.replaceWith(replacement);
   }
   const init=doc.createElement('script');
   init.textContent='if(!location.hash)location.hash='+JSON.stringify(url.hash)+';';
   doc.head.prepend(init);
   const blob=URL.createObjectURL(new Blob(['<!doctype html>'+doc.documentElement.outerHTML],{type:'text/html'}));
   const a=document.createElement('a');a.href=blob;a.download=prepared.formId+'-dotaznik.html';a.click();setTimeout(()=>URL.revokeObjectURL(blob),30000);
  }catch{alert('Formulář se nepodařilo stáhnout. Zkontrolujte připojení a zkuste to znovu.');}
 }
 function printAnswers(id,responseId){
  const entry=all().find(x=>x.r.id===id),answer=entry?.r.responses.find(a=>a.id===responseId);if(!answer)return;
  const w=window.open('','_blank');if(!w)return;
  w.document.write('<meta charset=utf-8><title>Odpovědi klienta</title><style>body{font:15px system-ui;color:#193650;max-width:760px;margin:2em auto}.form-reader-row{padding:6px 0;border-bottom:1px solid #ddd;break-inside:avoid}a{display:none}</style><h1>'+esc(form(entry.r.formId).name)+'</h1><p>'+esc(entry.c?clientName(entry.c):'')+' · '+esc(answer.receivedAt.slice(0,10))+'</p>'+reader(answer.data,entry.r.formId));w.document.close();w.focus();w.print();
 }
 async function download(id,responseId){const a=all().find(x=>x.r.id===id)?.r.responses?.find(a=>a.id===responseId);if(!a)return;const data=clone(a.data);
  try{for(const file of data.attachments||[]){if(!file.fileRef)continue;const r=await fetch(diskFileUrl(file.fileRef));if(!r.ok)throw Error();const blob=await r.blob();file.data=await new Promise((ok,fail)=>{const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=fail;fr.readAsDataURL(blob);});delete file.fileRef;}}catch{alert('Pro stažení odpovědí včetně příloh spusťte diskové úložiště CRM.');return;}
  const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=u;link.download=a.filename||'odpovedi.json';link.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function applyClaim(id,responseId){
  const x=all().find(x=>x.r.id===id),a=x?.r.responses?.find(a=>a.id===responseId);if(!x?.c||!a||x.r.formId!=='claims')return;
  const old=(state.insuranceClaims||[]).find(c=>c.sourceFormResponseId===a.id);
  closeModal('formsRecord');if(old)return openInsuranceClaim(x.c.id,old.id);
  const f=a.data.fields;openInsuranceClaim(x.c.id);
  insuranceClaimEditor.record.sourceFormRequestId=x.r.id;insuranceClaimEditor.record.sourceFormResponseId=a.id;
  const category={life:'Životní',car:'Auto',property:'Majetek',liability:'Odpovědnost',pets:'Mazlíčci',travel:'Cestovní',other:'Ostatní'}[f.claimType];
  setVal('icCategory',INSURANCE_CLAIM_CATEGORIES.includes(category)?category:'Ostatní');
  const linked=state.contracts.find(s=>same(s.id,x.r.contractId)&&same(s.clientId,x.c.id))||state.contracts.find(s=>same(s.clientId,x.c.id)&&f.contractNumber&&String(s.number)===f.contractNumber);
  if(linked){setVal('icContract',linked.id);insuranceClaimContractChanged();}
  setVal('icTitle','Pojistná událost · '+(f.location||f.claimType||clientName(x.c)));
  setVal('icInsurer',f.insurer||linked?.company||'');setVal('icClaimNumber',f.claimNumber||'');setVal('icIncidentDate',f.incidentDate||'');setVal('icReportedDate',f.reportedDate||'');setVal('icRequestedAmount',f.requestedAmount||'');
  setVal('icDescription',InsuranceForms.claims.fields.filter(q=>!['clientName','email','phone','nationalId','birth','address'].includes(q.id)&&f[q.id]).map(q=>q.label+': '+f[q.id]).join('\n'));
  setVal('icEventNote','Podklady převzaté z klientského dotazníku. Ověřit úplnost a stav nahlášení u pojišťovny.');
 }
 function applyLoan(id,responseId){const x=all().find(x=>x.r.id===id),a=x?.r.responses?.find(a=>a.id===responseId);if(!x?.c||!a)return;closeModal('formsRecord');CrmLoans.applyIntake(x.c.id,a.data);}
 function applyLife(id,responseId){const x=all().find(x=>x.r.id===id),a=x?.r.responses?.find(a=>a.id===responseId);if(!x?.c||!a)return;closeModal('formsRecord');openClientWorkspace(x.c.id,'life');try{CrmLife.previewImport(a.data,a.filename);}catch(e){alert(e.message);}}
 function mergeClient(target,source){if(!Array.isArray(source.clientForms))return;target.clientForms||=[];mergeRows(target.clientForms,source.clientForms);}
 function mergeRows(target,source){for(const row of source){const old=target.find(x=>x.id===row.id);if(!old){target.push(clone(row));continue;}if(row.formId==='life-health'&&String(row.updatedAt)>String(old.updatedAt)){Object.assign(old,{updatedAt:row.updatedAt,...(row.healthReview?{healthReview:row.healthReview}:{}),...(row.sentDate?{sentDate:row.sentDate}:{})});}if(row.formId==='bank-docs'&&String(row.updatedAt)>String(old.updatedAt)){Object.assign(old,clone(row));continue;}old.responses||=[];for(const a of row.responses||[])if(!old.responses.some(x=>x.id===a.id))old.responses.push(clone(a));}}
 function mergeAnonymous(incoming){state.anonymousForms||=[];for(const row of incoming.anonymousForms||[]){const assigned=state.clients.find(c=>items(c).some(x=>x.id===row.id));mergeRows(assigned?assigned.clientForms:state.anonymousForms,[row]);}}

 function prepareContract(clientId,contractId){const c=findClient(clientId);if(!c)return;const rows=state.contracts.filter(s=>same(s.clientId,c.id)),s=rows.find(s=>same(s.id,contractId));if(!s){crmExtraModal('contractMailChoice','Vyberte smlouvu',rows.map(s=>`<p><button class="btn" onclick="closeModal('contractMailChoice');CrmForms.prepareContract(${Number(c.id)},${Number(s.id)})">${esc([s.type,s.product,s.company].filter(Boolean).join(' · '))}</button></p>`).join('')||'<p>Klient zatím nemá smlouvu.</p>');return;}const id=({auto:'car',majetek:'property','život':'life','hypotéka':'loans','úvěr':/staveb|preklen|hypot/.test(norm(s.product))?'loans':'consumer','stavební spoření':'loans'})[s.type];if(!id){genericContract(c,s);return;}prepare(id,c.id,s.id);document.getElementById('formsClient').disabled=true;}
 function prepareAnniversary(clientId,contractId,cycle){prepareContract(clientId,contractId);if(!prepared)return;prepared.reviewCycle=cycle;document.getElementById('formsContract').disabled=true;document.getElementById('formsEmail').required=true;}
 function composeAnniversary(){if(!prepared)return;const s=state.contracts.find(s=>same(s.id,prepared.contractId)),draft=ClientMailTemplates.build({brand:val('formsBrand'),topic:form(prepared.formId).name.split(' · ')[0],formId:prepared.formId,tone:val('formsTone'),url:val('formsLink'),anniversary:prepared.anniversary,product:s?.product||''});setVal('formsSubject',draft.subject);const identity=document.querySelector('[data-invest-document=identity]:checked');const note=val('formsTone')==='informal'?'K odpovědi mi prosím přilož také fotku obou stran občanského průkazu.':'K odpovědi mi prosím přiložte také fotku obou stran občanského průkazu.';setVal('formsBody',identity?draft.body.replace('\n\n', '\n\n'+(val('formsBrand')==='mantra'?note.replace(' mi prosím',' prosím'):note)+'\n\n'):draft.body);}

 let genericPending=null;
 function genericContract(c,s){genericPending={clientId:c.id,contractId:s.id};crmExtraModal('contractEmailGeneric','E-mail ke smlouvě',`<label class="field">Odesílatel podle správce<input id="genericSender" type="email" readonly value="${esc(clientSenderEmail(c))}"></label><label class="field">E-mail<input id="genericEmail" type="email" value="${esc(c.email||'')}"></label><label class="field">Oslovení<select id="genericTone" onchange="CrmForms.genericTone()"><option value="formal">Vykání</option><option value="informal">Tykání</option></select></label><label class="field">Předmět<input id="genericSubject" value="${esc('Kontrola smlouvy · '+(s.product||s.type||''))}"></label><label class="field">Text<textarea id="genericBody" rows="10"></textarea></label><label class="field">Datum odeslání<input id="genericDate" type="date" value="${date()}" onchange="updateEmailReminder('generic')"></label><label class="field">Připomenout<input id="genericReminder" type="date" value="${emailReminderDate(date())}" oninput="this.dataset.manual='1'"></label><p class="note">Pro tento typ smlouvy zatím není připravený dotazník. E-mail můžete odeslat bez něj.</p><div class="actions"><a class="btn" href="mailto:" onclick="CrmForms.genericMail(event)">Připravit e-mail</a><button class="btn primary" onclick="CrmForms.genericSent()">Potvrdit skutečné odeslání</button></div>`);setVal('genericTone',c.communicationTone||'formal');genericTone();}
 function genericTone(){setVal('genericBody',ClientMailTemplates.contract(val('genericTone')));}
 function genericMail(e){e.preventDefault();const input=document.getElementById('genericEmail');if(!input.checkValidity()){input.reportValidity();return;}prepareClientEmail(genericPending.clientId,{externalTracking:true,to:val('genericEmail'),subject:val('genericSubject'),body:val('genericBody')});}
 function genericSent(){if(!genericPending)return;const sentDate=val('genericDate'),reminder=val('genericReminder');if(!sentDate||sentDate>date()||reminder&&reminder<sentDate)return alert('Zkontrolujte datum odeslání a připomenutí.');const s=state.contracts.find(s=>same(s.id,genericPending.contractId)&&same(s.clientId,genericPending.clientId));if(!s)return;const before=clone(state);s.statuses=[...new Set([...(Array.isArray(s.statuses)?s.statuses:[]),'email'])];s.log||=[];s.log.push({d:sentDate,t:'Odeslán e-mail · '+val('genericSubject')});addActivity(genericPending.clientId,'Email','Smlouva: '+(s.product||s.type)+' · '+val('genericSubject'),true);state.activities.at(-1).date=sentDate;state.activities.at(-1).completedAt=sentDate;if(reminder)state.activities.push({id:activities_aUid(),clientId:genericPending.clientId,type:'Email',recordKind:'activity',date:reminder,text:'Připomenout kontrolu smlouvy · '+(s.product||s.type),completed:false,outcome:'agreed',createdAt:date()});if(!persist()){state=before;return;}genericPending=null;closeModal('contractEmailGeneric');refresh();saveToast('Odeslání e-mailu uloženo');}
 return {openReplacement,readDelivery:id=>inboxFetch('/form-inbox?id='+encodeURIComponent(id)),formName:id=>form(id)?.name,meeting,startMeeting,reviewMeeting,dismissInbox,reviewContact,issueTicket,connectInbox,openInbox,offline,printAnswers,prepareAnniversary,applyClaim,updateReminder,genericTone,genericMail,genericSent,prepareContract,composeAnniversary,applyLoan,render,view,prepare,recipientChanged,updateLink,copy,mail,sent,upload,preview,receive,openRecord,download,applyLife,mergeClient,mergeAnonymous,parse};
})();
