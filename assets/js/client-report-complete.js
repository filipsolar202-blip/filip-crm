/* Contract payments are shared with the client report. Other report edits are local to the report. */
window.CrmCompleteReport=(()=>{
 const same=(a,b)=>String(a)===String(b),copy=x=>structuredClone(x);
 let draft=null,owner=null,mailDraft=null;
 const names={contracts:'Smlouvy a ochrana',loans:'Úvěry a financování',investments:'Investice a FKI',pensions:'Penze a budoucí příjem',closing:'Další krok pro Vaši rodinu'};
 const date=v=>v?clientOutput_xDate(v):'Neuvedeno';
 const money=v=>v==null||!String(v).trim()?'Neuvedeno':typeof v==='string'&&!Number.isFinite(Number(v))?v:clientOutput_xMoney(v);
 const key=x=>[x.area,x.key||x.isin,x.company,x.product].join('|');
 const tone=(c,d)=>d.toneOverride||c.communicationTone||'formal';
 const informal=text=>text.replaceAll('Vaší situací','Tvou situací').replaceAll('Vašich cílech','Tvých cílech').replaceAll('Vás zajímá','Tě zajímá').replaceAll('Vaši blízcí','Tvoji blízcí').replaceAll('kdybyste jim nemohli vše vysvětlit sami','kdybys jim nemohl/a vše vysvětlit osobně').replaceAll('Vám to dává','Ti to dává').replaceAll('vyplňte krátký','vyplň krátký').replaceAll('mi pošlete zpět','mi pošli zpět').replaceAll('Nezavazuje Vás','Nezavazuje Tě');
 function syncTone(c,d){const base=defaults(c),isInformal=tone(c,d)==='informal';for(const g of Object.keys(base.notes)){if(d.notes[g]===base.notes[g]||d.notes[g]===informal(base.notes[g]))d.notes[g]=isInformal?informal(base.notes[g]):base.notes[g];}if(d.closing===base.closing||d.closing===informal(base.closing))d.closing=isInformal?informal(base.closing):base.closing;return d;}
 function paymentText(value){
  const original=String(value??'').trim();
  const number=original.replace(/\s*(?:Kč|CZK)$/i,'').replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
  return /^\d+(?:\.\d+)?$/.test(number)?number:original;
 }
 function loanRow(s){
  const mortgage=/hypot/.test(norm([s.type,s.product].join(' ')));
  const deal=mortgage&&state.deals.find(d=>same(d.clientId,s.clientId)&&same(d.id,s.fromDealId)&&/hypot/.test(norm(d.category)));
  const initial=[s.initialAmount,s.originalAmount,s.principal,s.volume,...(mortgage?[s.caseVolume,deal?.amount]:[])].find(v=>v!=null&&String(v).trim()!=='');
  return {id:String(s.id),selected:true,mortgage,product:s.product||s.type||'',company:s.company||'',
   initial:paymentText(initial),date:s.startDate||s.dealDate||'',payment:paymentText(s.monthlyPayment??s.payment??s.amount),
   rate:s.rate??'',day:s.paymentDay||'',note:''};
 }
 function displayRate(value){
  const raw=String(value??'').trim();
  if(!raw)return 'Neuvedeno';
  const number=raw.replace(/\s*%$/,'').replace(',','.');
  return /^\d+(?:\.\d+)?$/.test(number)?number.replace('.',',')+' %':raw;
 }
 function defaults(c){
  const contracts=clientServiceContracts(c.id).filter(s=>!pensions_pIsPensionContract(s));
  return {version:1,toneOverride:'',requestId:crypto.randomUUID(),contact:{name:clientName(c),address:c.address||'',phone:c.phone||'',email:c.email||''},sections:Object.fromEntries(Object.keys(names).map(k=>[k,true])),rows:{
   contracts:contracts.map(s=>({id:String(s.id),selected:true,product:s.product||s.type||'',company:s.company||'',number:s.number||'',date:s.anniv||'',payment:paymentText(s.amount)})),
   loans:contracts.filter(s=>clientOutput_xContracts(c,'loans').some(x=>same(x.id,s.id))||/staveb/.test(norm([s.type,s.product].join(' ')))).map(loanRow),
   investments:clientOutput_xClientInvestments(c).map(x=>({id:key(x),selected:true,product:x.product,company:x.company,note:''})).concat(clientOutput_xPendingInvestments(c).map(x=>({id:'pending|'+x.kind+'|'+x.id,selected:true,product:x.product+' · čeká na připsání',company:x.company,note:''}))),
   pensions:clientOutput_xPensions(c).map(x=>({id:x.kind+'-'+x.id,selected:true,product:x.product,company:x.company,date:x.source.startDate||x.source.dealDate||(x.kind==='deal'?x.date:'')||'',value:pensionCurrentValue(x.source,x.kind)??'',valueDate:x.source.pensionValueDate||x.source.valueDate||'',note:''}))
  },notes:{contracts:'Přehled sjednaných služeb pomáhá hlídat výročí a udržovat smlouvy v souladu s Vaší situací.',loans:'Na jednom místě vidíme pravidelné splátky a můžeme včas plánovat další financování.',investments:'Společně sledujeme, jak peníze pracují na Vašich cílech. Výběry jsou v přehledu oddělené od výnosu.',pensions:'Dlouhodobá rezerva může doplnit budoucí státní důchod.'},closing:'Děkuji za důvěru a dosavadní spolupráci. Společně majetek budujeme a chráníme. Možná Vás zajímá i to, zda by se v něm Vaši blízcí vyznali, kdybyste jim nemohli vše vysvětlit sami. Dědický a krizový plán pomůže ujasnit, co rodina potřebuje vědět a co připravit. Pokud Vám to dává smysl, vyplňte krátký dotazník. Odpovědi mi pošlete zpět a na další schůzce je společně projdeme. Nezavazuje Vás to k žádné službě.'};
 }
 const paymentGroup=g=>g==='contracts'||g==='loans';
 function paymentField(contract,group){
  if(group==='loans'){
   if(contract.monthlyPayment!=null)return 'monthlyPayment';
   if(contract.payment!=null)return 'payment';
  }
  return 'amount';
 }
 let paymentBaseline=new Map(),paymentChanges=new Map(),previousPayments=new Map();
 function fieldKey(id,field){return JSON.stringify([String(id),field]);}
 let pensionChanges=new Map(),pensionBaseline=new Map();
 function load(c){
  const fresh=defaults(c),old=c.completeClientReport;
  paymentBaseline=new Map();paymentChanges=new Map();previousPayments=new Map();
  for(const contract of clientServiceContracts(c.id)){
   for(const g of ['contracts','loans']){
    const field=paymentField(contract,g);
    paymentBaseline.set(fieldKey(contract.id,field),String(contract[field]??''));
   }
  }
  pensionChanges=new Map();
  pensionBaseline=new Map(fresh.rows.pensions.map(r=>[r.id,{value:r.value,valueDate:r.valueDate}]));
  if(!old)return fresh;
  for(const [group,rows] of Object.entries(fresh.rows)){
   for(const row of rows){
    const saved=old.rows?.[group]?.find(x=>same(x.id,row.id));
    if(!saved)continue;
    row.selected=saved.selected;
    row.note=saved.note||'';
    row._edited=(saved._edited||[]).filter(k=>!(paymentGroup(group)&&k==='payment'));
    for(const k of row._edited)row[k]=saved[k];
    if(paymentGroup(group)&&saved._edited?.includes('payment')&&row.payment!==''&&String(saved.payment??'').trim()!==''&&paymentText(saved.payment)!==paymentText(row.payment)){
     previousPayments.set(group+'|'+row.id,saved.payment);
    }
    if(paymentGroup(group)&&row.payment===''&&saved._edited?.includes('payment')&&String(saved.payment??'').trim()!==''){
     const contract=state.contracts.find(x=>same(x.clientId,c.id)&&same(x.id,row.id));
     rememberPayment(contract,group,saved.payment);
    }
   }
  }
  for(const group of ['contracts','loans'])for(const row of fresh.rows[group]){
   const contract=state.contracts.find(x=>same(x.clientId,c.id)&&same(x.id,row.id));
   const change=paymentChanges.get(fieldKey(row.id,paymentField(contract,group)));
   if(change)row.payment=change.value;
  }
  return {...fresh,...old,rows:fresh.rows,contact:{...fresh.contact,...Object.fromEntries((old.contactEdited||[]).map(k=>[k,old.contact?.[k]??fresh.contact[k]]))},sections:{...fresh.sections,...old.sections},notes:{...fresh.notes,...old.notes}};
 }
 function rememberPayment(contract,group,value){
  const field=paymentField(contract,group);
  paymentChanges.set(fieldKey(contract.id,field),{id:contract.id,field,value:paymentText(value)});
 }
 function previousPaymentOption(group,row,index){
  const value=previousPayments.get(group+'|'+row.id);
  if(value==null)return '';
  return `<button type="button" class="btn slim" data-payment-path="rows.${group}.${index}.payment" data-payment-value="${esc(value)}">Použít částku z dřívějšího přehledu · ${esc(money(value))}</button>`;
 }
 function editPayment(group,row,input){
  const contract=state.contracts.find(x=>same(x.clientId,owner)&&same(x.id,row.id));
  if(!contract)return;
  rememberPayment(contract,group,input.value);
  previousPayments.delete(group+'|'+row.id);
  for(const other of ['loans','contracts']){
   if(other===group||paymentField(contract,other)!==paymentField(contract,group))continue;
   const index=draft.rows[other].findIndex(x=>same(x.id,row.id));
   if(index<0)continue;
   previousPayments.delete(other+'|'+row.id);
   draft.rows[other][index].payment=input.value;
   const el=document.querySelector('[data-report-path="rows.'+other+'.'+index+'.payment"]');
   if(el)el.value=input.value;
  }
 }
 function applyPensionChanges(c){
  if(!pensionChanges.size)return true;
  const items=clientOutput_xPensions(c),updates=[];
  for(const [id,fields] of pensionChanges){
   const item=items.find(x=>x.kind+'-'+x.id===id);
   if(!item){alert('Penzijní produkt se změnil. Otevři přehled znovu.');return false;}
   const source=item.source, live={value:pensionCurrentValue(source,item.kind)??'',valueDate:source.pensionValueDate||source.valueDate||''};
   const row=draft.rows.pensions.find(r=>r.id===id), update={};
   for(const k of fields){
    if(String(live[k])!==String(pensionBaseline.get(id)[k])&&String(live[k])!==String(row[k])){
     alert('Ocenění penze se od otevření přehledu změnilo. Otevři přehled znovu.');return false;
    }
    if(k==='value'){
     if(row.value!==''&&(!Number.isFinite(Number(row.value))||Number(row.value)<0)){alert('Zadej nezáporný zůstatek v Kč.');return false;}
     update.pensionCurrent=row.value===''?null:Number(row.value);
    }else update.pensionValueDate=row.valueDate;
   }
   updates.push({item,update});
  }
  for(const {item,update} of updates)pensionStoreValuation(item.source,update,item.kind);
  return true;
 }
 function applyPayments(){
  const updates=[];
  for(const [key,{id,field,value}] of paymentChanges){
   const contract=state.contracts.find(x=>same(x.clientId,owner)&&same(x.id,id));
   if(!contract||(String(contract[field]??'')!==paymentBaseline.get(key)&&String(contract[field]??'')!==value)){
    alert('Smlouva se od otevření přehledu změnila. Otevři přehled znovu a zkontroluj platbu.');return false;
   }
   if(value.trim()!==''&&(!Number.isFinite(Number(value))||Number(value)<0)){
    alert('Platbu zadej jako nezápornou částku v Kč.');return false;
   }
   updates.push({contract,field,value});
  }
  for(const {contract,field,value} of updates)contract[field]=value;
  return true;
 }
 const cols={contracts:{product:'Smlouva',company:'Společnost',payment:'Platba (Kč)',number:'Číslo smlouvy',date:'Výročí'},loans:{product:'Produkt',company:'Společnost',initial:'Počáteční výše (Kč)',date:'Datum sjednání',payment:'Měsíční splátka / vklad (Kč)',rate:'Aktuální úroková sazba (%)',day:'Den platby',note:'Co služba řeší / poznámka'},investments:{product:'Fond',company:'Společnost',note:'Poznámka pro klienta'},pensions:{product:'Produkt / strategie',company:'Společnost',date:'Od kdy',value:'Aktuální zůstatek (Kč)',valueDate:'Zůstatek ke dni',note:'Poznámka'}};
 function input(path,v,type='text'){return `<input data-report-path="${esc(path)}" type="${type==='payment'?'text':type}" ${type==='payment'?'inputmode="decimal"':''} ${type==='number'?'step="any"':''} value="${esc(v??'')}">`;}
 function members(c,d){
  const seen=new Set([String(c.id)]);
  return (Array.isArray(d.members)?d.members:[]).flatMap(entry=>{
   const person=findClient(entry.clientId);
   if(!person||seen.has(String(person.id)))return [];
   seen.add(String(person.id));return [{person,entry}];
  });
 }
 function renderMembers(){
  const recipient=findClient(owner),included=members(recipient,draft);
  const related=new Set((recipient.familyLinks||[]).map(link=>String(link.clientId)));
  const choices=state.clients.filter(c=>!same(c.id,owner)&&!included.some(m=>same(c.id,m.person.id)))
   .sort((a,b)=>Number(related.has(String(b.id)))-Number(related.has(String(a.id)))||clientName(a).localeCompare(clientName(b),'cs'));
  const box=document.getElementById('reportHousehold');
  box.innerHTML=`<h3>Společný přehled domácnosti</h3><p class="note">Příjemce: ${esc(clientName(recipient))}. Přidáním člena a uložením přehledu vznikne vazba na obou klientských kartách.</p>
   <div class="actions"><select aria-label="Další člen domácnosti"><option value="">Vyberte klienta</option>${choices.map(c=>`<option value="${esc(c.id)}">${esc(clientName(c))}${related.has(String(c.id))?' · rodinná vazba':''}</option>`).join('')}</select><button class="btn" type="button" data-member-add>Přidat do přehledu</button></div>
   ${included.map(({person,entry})=>{
    const rows=defaults(person).rows;
    return `<details class="mini-card"><summary>${esc(clientName(person))}</summary><button class="btn slim" type="button" data-member-remove="${esc(person.id)}">Odebrat z přehledu</button>${Object.entries(rows).map(([group,list])=>list.length?`<h4>${esc(names[group])}</h4>${list.map(r=>`<label class="check"><input type="checkbox" data-member="${esc(person.id)}" data-group="${group}" data-row="${esc(r.id)}" ${entry.selected[group]?.includes(r.id)?'checked':''}> ${esc(r.product)} · ${esc(r.company)}</label>`).join('')}`:'').join('')}</details>`;
   }).join('')}`;
  box.onclick=e=>{
   if(e.target.closest('[data-member-add]')){
    const person=findClient(box.querySelector('select').value);
    if(!person||same(person.id,owner)||included.some(m=>same(person.id,m.person.id)))return;
    const selected=Object.fromEntries(Object.entries(defaults(person).rows).map(([g,rows])=>[g,[...new Set(rows.map(r=>r.id))]]));
    (draft.members||=[]).push({clientId:person.id,selected});renderMembers();
   }else if(e.target.closest('[data-member-remove]')){
    draft.members=draft.members.filter(m=>!same(m.clientId,e.target.closest('[data-member-remove]').dataset.memberRemove));renderMembers();
   }
  };
  box.onchange=e=>{
   const {member,group,row}=e.target.dataset;
   if(!member)return;
   const entry=draft.members.find(m=>same(m.clientId,member));
   const ids=new Set(entry.selected[group]);if(e.target.checked)ids.add(row);else ids.delete(row);
   entry.selected[group]=[...ids];
  };
 }
 function linkMembers(c,d){
  for(const {person} of members(c,d)){
   for(const [from,to] of [[c,person],[person,c]]){
    from.familyLinks||=[];
    if(from.familyLinks.some(l=>same(l.clientId,to.id)))continue;
    const opposite=to.familyLinks?.find(l=>same(l.clientId,from.id));
    const type=({child:'parent',parent:'child'})[opposite?.type]||opposite?.type||'other';
    from.familyLinks.push({clientId:to.id,type,note:opposite?.note||'',managedByParent:!!opposite?.managedByParent});
   }
  }
 }
 function open(id){const c=findClient(id);if(!c)return;owner=c.id;draft=syncTone(c,load(c));crmExtraModal('completeReport','Export klientských dat · '+clientName(c),`<section id="reportHousehold"></section><p class="note">Vyberte, co klient uvidí. Po uložení se upravená platba zapíše i do příslušné smlouvy. U penze se zůstatek a datum ocenění uloží k penzijnímu produktu. Ostatní úpravy platí pro tento přehled. Rodné číslo ani datum narození se nepřebírají. Chybějící údaje můžete doplnit, prázdná částka není nula.</p><label class=field>Oslovení v přehledu<select data-report-path="toneOverride"><option value="" ${!draft.toneOverride?'selected':''}>Podle karty klienta · ${c.communicationTone==='informal'?'tykání':'vykání'}</option><option value="informal" ${draft.toneOverride==='informal'?'selected':''}>Tykání</option><option value="formal" ${draft.toneOverride==='formal'?'selected':''}>Vykání</option></select></label><p class=note>Volba platí pro tento export i navazující dotazník. Vlastní texty zůstávají zachované a můžete je upravit níže.</p><div class="form-grid">${Object.entries({name:'Jméno',address:'Adresa',phone:'Telefon',email:'E-mail'}).map(([k,l])=>`<label class=field>${l}${input('contact.'+k,draft.contact[k])}</label>`).join('')}</div>${Object.entries(cols).map(([g,fields])=>`<details open><summary><label><input type=checkbox data-report-path="sections.${g}" ${draft.sections[g]?'checked':''}> ${names[g]}</label></summary><label class=field>Úvod pro klienta<textarea data-report-path="notes.${g}">${esc(draft.notes[g]||'')}</textarea></label>${draft.rows[g].map((r,i)=>`<details class=mini-card><summary><label><input type=checkbox data-report-path="rows.${g}.${i}.selected" ${r.selected?'checked':''}> ${esc(r.product)} · ${esc(r.company)}</label></summary><div class=form-grid>${Object.entries(fields).filter(([k])=>g!=='loans'||k!==(r.mortgage?'day':'rate')).map(([k,l])=>g==='investments'&&k!=='note'?`<p>${l}: ${esc(r[k])}</p>`:`<label class=field>${l}${input('rows.'+g+'.'+i+'.'+k,r[k],['date','valueDate'].includes(k)?'date':k==='payment'?'payment':['value','initial'].includes(k)?'number':'text')}${k==='payment'?previousPaymentOption(g,r,i):''}</label>`).join('')}</div></details>`).join('')||'<p class=note>V této části zatím není evidovaná položka.</p>'}</details>`).join('')}<details open><summary><label><input type=checkbox data-report-path="sections.closing" ${draft.sections.closing?'checked':''}> Poděkování a dědický / krizový plán</label></summary><textarea data-report-path="closing" rows=5 style="width:100%">${esc(draft.closing)}</textarea><p class=note>Osobní odkaz vede na dotazník Majetek a plán. Odpovědi se po nahrání přiřadí podle odkazu ke klientovi.</p></details><div class=actions><button class=btn onclick="CrmCompleteReport.save()">Uložit nastavení</button><button class=btn onclick="CrmCompleteReport.preview()">Náhled / PDF</button><button class="btn primary" onclick="CrmCompleteReport.download()">Stáhnout HTML</button><button class="btn" onclick="CrmCompleteReport.prepareMail()">Připravit e-mail klientovi</button></div><p class=note>V náhledu zvolte Tisk / Uložit PDF. Jednotlivé části začínají na nové stránce, dlouhé seznamy mohou pokračovat na další. Připravený report nic neodesílá.</p>${history(c)}`);document.getElementById('completeReport').onclick=e=>{
   const button=e.target.closest('[data-payment-path]');
   if(!button)return;
   const field=document.querySelector('[data-report-path="'+button.dataset.paymentPath+'"]');
   field.value=button.dataset.paymentValue;edit({target:field});button.remove();
  };document.getElementById('completeReport').oninput=edit;document.getElementById('completeReport').onchange=edit;renderMembers();}
 function edit(e){const path=e.target.dataset.reportPath;if(!path||!draft)return;const parts=path.split('.');let target=draft;for(const part of parts.slice(0,-1))target=target[part];target[parts.at(-1)]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(path==='toneOverride'){syncTone(findClient(owner),draft);document.querySelectorAll('#completeReport textarea[data-report-path]').forEach(el=>{const k=el.dataset.reportPath;el.value=k==='closing'?draft.closing:draft.notes[k.split('.')[1]];});}if(parts[0]==='contact')draft.contactEdited=[...new Set([...(draft.contactEdited||[]),parts.at(-1)])];if(parts[0]==='rows'&&parts[1]==='pensions'&&['value','valueDate'].includes(parts.at(-1))){
  if(!pensionChanges.has(target.id))pensionChanges.set(target.id,new Set());
  pensionChanges.get(target.id).add(parts.at(-1));return;
 }if(parts[0]==='rows'&&paymentGroup(parts[1])&&parts.at(-1)==='payment'){editPayment(parts[1],target,e.target);return;}if(parts[0]==='rows'&&parts.at(-1)!=='selected'){target._edited=[...new Set([...(target._edited||[]),parts.at(-1)])];}}
 async function reportTicket(d){
  if(!d.sections.closing)return true;
  if(d.delivery?.expires>Date.now()+86400000)return true;
  try{const t=await CrmForms.issueTicket(d.requestId,'family');d.delivery={expires:t.expires,signature:t.signature};return true;}
  catch{alert('Pro přímé předání dotazníku připojte ve Formulářích složku z Google Disku nebo vypněte závěrečnou stránku s dotazníkem.');return false;}
 }
 function familyLink(c,d){const fields={clientName:d.contact.name,email:d.contact.email,phone:d.contact.phone,address:d.contact.address};const ctx={fields,tone:tone(c,d),brand:clientManagementId(c)==='mantra'?'mantra':'fairlife'};let binary='';new TextEncoder().encode(JSON.stringify(ctx)).forEach(b=>binary+=String.fromCharCode(b));return 'https://filipsolar202-blip.github.io/filip-crm/assets/family-plan/dotaznik.html?v=2026.11.18-4#request='+encodeURIComponent(d.requestId)+'&context='+encodeURIComponent(btoa(binary))+(d.delivery?'&'+new URLSearchParams(d.delivery):'');}
 function save(){const c=findClient(owner);if(!c||!draft)return false;const before=copy(state);if(!applyPayments()||!applyPensionChanges(c)){state=before;return false;}linkMembers(c,draft);c.completeClientReport=copy(draft);
 for(const row of c.completeClientReport.rows.pensions){
  if(pensionChanges.has(row.id))row._edited=(row._edited||[]).filter(k=>!pensionChanges.get(row.id).has(k));
 }
 for(const group of ['contracts','loans'])for(const row of c.completeClientReport.rows[group]){
  const old=previousPayments.get(group+'|'+row.id);
  if(old==null)continue;
  const contract=state.contracts.find(x=>same(x.clientId,owner)&&same(x.id,row.id));
  if(!contract||paymentChanges.has(fieldKey(row.id,paymentField(contract,group))))continue;
  row.payment=old;row._edited=[...new Set([...(row._edited||[]),'payment'])];
 }
c.completeClientReport.updatedAt=new Date().toISOString();if(draft.sections.closing){c.clientForms||=[];if(!c.clientForms.some(r=>r.id===draft.requestId))c.clientForms.push({id:draft.requestId,formId:'family',source:'client-report',name:'Zájem o dědický a krizový plán',url:familyLink(c,draft),updatedAt:new Date().toISOString(),responses:[]});const request=c.clientForms.find(r=>r.id===draft.requestId);if(request?.source==='client-report'){request.url=familyLink(c,draft);request.updatedAt=new Date().toISOString();}}if(!persist()){state=before;return false;}for(const [key,change] of paymentChanges)paymentBaseline.set(key,change.value);paymentChanges.clear();
 for(const [id,fields] of pensionChanges){
  const row=draft.rows.pensions.find(r=>r.id===id);
  row._edited=(row._edited||[]).filter(k=>!fields.has(k));
  for(const k of fields)pensionBaseline.get(id)[k]=row[k];
 }
 pensionChanges.clear();saveToast('Přehled uložen');return true;}
 // The exported HTML also uses this function when the client prints it later.
 function installFundPrintLayout(){
  const investment=document.querySelector('.complete-investments');
  const chart=investment?.querySelector('.portfolio-timeline');
  if(!chart)return;
  let placeholder=null,pages=null;
  function arrange(){
   if(pages)return;
   placeholder=document.createComment('investment-section');
   investment.before(placeholder);
   (document.querySelector('.household-summary')||document.querySelector('.complete-contact')).after(investment);
   pages=document.createElement('div');
   pages.className='fund-print-pages';
   chart.after(pages);
   let count=0,sheet=null,previousGroup=null;
   for(const fund of investment.querySelectorAll('.report-area .report-fund-detail')){
    if(fund.hidden)continue;
    const group=fund.closest('.report-provider-block,.report-fund-details');
    if(count%2===0){
     sheet=document.createElement('section');sheet.className='fund-print-sheet';pages.append(sheet);previousGroup=null;
    }
    if(group&&group!==previousGroup){
     const heading=group.querySelector('.report-provider-head')||group.querySelector('h2');
     if(heading)sheet.append(heading.cloneNode(true));
     previousGroup=group;
    }
    const card=fund.cloneNode(true);
    card.removeAttribute('id');
    card.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    card.querySelectorAll('.report-transactions').forEach(el=>el.open=true);
    sheet.append(card);count++;
   }
   investment.classList.add('print-paginated');
  }
  window.addEventListener('beforeprint',arrange);
  window.addEventListener('afterprint',()=>{
   if(!pages)return;
   pages.remove();pages=null;investment.classList.remove('print-paginated');placeholder.replaceWith(investment);
  });
 }
 function portfolioTotals(active,pen){
  return {
   classic:active.filter(x=>x.area!=='FKI').reduce((n,x)=>n+x.amount,0),
   fki:active.filter(x=>x.area==='FKI').reduce((n,x)=>n+x.amount,0),
   pensions:pen.reduce((n,r)=>n+(Number(r.value)||0),0),
   unknown:pen.filter(r=>r.value==null||r.value==='').length
  };
 }
 function householdCard(people){
  const total={classic:0,fki:0,pensions:0,unknown:0};
  const owners=people.map(person=>{
   const active=clientOutput_xClientInvestments(person),pending=clientOutput_xPendingInvestments(person);
   const {contracts,loans,pensions}=defaults(person).rows;
   const sums=portfolioTotals(active,pensions);
   for(const k of Object.keys(total))total[k]+=sums[k];
   const loanIds=new Set(loans.map(r=>r.id));
   const products=[
    ...active.map(r=>[r.area,r.product,r.company,money(r.amount)]),
    ...pensions.map(r=>['DPS / penze',r.product,r.company,money(r.value)]),
    ...pending.map(r=>['Čeká na připsání',r.product,r.company,money(r.amount)+' sjednáno']),
    ...loans.map(r=>['Úvěr / financování',r.product,r.company,r.payment?'Platba '+money(r.payment):'—']),
    ...contracts.filter(r=>!loanIds.has(r.id)).map(r=>['Smlouva',r.product,r.company,r.payment?'Platba '+money(r.payment):'—'])
   ];
   return `<section class="mini-card"><div class="toolbar"><h3>${esc(clientName(person))}</h3><b>${money(sums.classic+sums.fki+sums.pensions)}</b></div>${products.length?`<div style="overflow-x:auto"><table><thead><tr><th>Typ</th><th>Produkt</th><th>Společnost</th><th>Částka</th></tr></thead><tbody>${products.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v||'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p class="note">Bez evidovaných produktů.</p>'}</section>`;
  });
  const tiles=[['Celkem za domácnost',total.classic+total.fki+total.pensions],['Investice',total.classic],['FKI',total.fki],['DPS / penze',total.pensions]];
  return `<section id="householdPortfolio"><div class="client-summary-strip">${tiles.map(([label,value])=>`<div class="client-summary-tile"><small>${label}</small><b>${money(value)}</b></div>`).join('')}</div>${total.unknown?`<p class="note">Počet penzijních produktů bez zůstatku: ${total.unknown}. Součet zahrnuje známé hodnoty.</p>`:''}${owners.join('')}</section>`;
 }
 function html(c,d){
  d=syncTone(c,copy(d));const t=(formal,informal)=>tone(c,d)==='informal'?informal:formal;const isMantra=clientManagementId(c)==='mantra';

  const others=members(c,d),shared=others.length>0,holdings=[],pending=[],totals=[];
  const people=[{person:c,rows:d.rows},...others.map(({person,entry})=>{
   const rows=defaults(person).rows;
   for(const [group,list] of Object.entries(rows))for(const r of list)r.selected=entry.selected[group]?.includes(r.id)===true;
   return {person,rows};
  })];
  const combined={contracts:[],loans:[],investments:[],pensions:[]};
  for(const {person,rows} of people){
   const name=clientName(person),chosen=new Set(rows.investments.filter(r=>r.selected).map(r=>r.id));
   const label=item=>shared?{...item,product:item.product+' · '+name}:item;
   const active=d.sections.investments?clientOutput_xClientInvestments(person).filter(x=>chosen.has(key(x))):[];
   holdings.push(...active.map(label));
   if(d.sections.investments)pending.push(...clientOutput_xPendingInvestments(person).filter(x=>chosen.has('pending|'+x.kind+'|'+x.id)).map(label));
   for(const [g,list] of Object.entries(rows))combined[g].push(...list.filter(r=>r.selected).map(label));
   const pen=d.sections.pensions?rows.pensions.filter(r=>r.selected):[];
   totals.push({name,...portfolioTotals(active,pen)});
  }
  d.rows=combined;
  const investmentHtml=clientOutput_xReportHtml(c,{summary:true,investments:true,fki:true,pending:true,notice:true},'',{holdings,pending});
  const doc=new DOMParser().parseFromString(investmentHtml,'text/html');
  doc.querySelectorAll('.hero,.print,.report-fund-overview').forEach(el=>el.remove());
  doc.querySelectorAll('.report-area-banner').forEach(el=>el.hidden=true);
  // Only chosen investments are embedded; report controls cannot reveal omitted holdings.
  const styles=[...doc.querySelectorAll('style')].map(s=>s.textContent).join('\n'),scripts=[...doc.querySelectorAll('script')].map(s=>s.outerHTML).join('');doc.querySelectorAll('script').forEach(s=>s.remove());
  const inv=doc.querySelector('.wrap')?.innerHTML||'';
  let page=0;const section=(g,body)=>`<section class="complete-page complete-${g}"><div class=eyebrow>${String(++page).padStart(2,'0')} / ${esc(g==='closing'?t(names[g],'Další krok pro Tvou rodinu'):names[g])}</div><h2>${esc(g==='closing'?t(names[g],'Další krok pro Tvou rodinu'):names[g])}</h2>${d.notes[g]?`<p class=lead>${esc(d.notes[g])}</p>`:''}${body}</section>`;
  const table=(headers,rows)=>`<div class=table-wrap><table><thead><tr>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')||'<tr><td colspan='+headers.length+'>Bez vybraných položek.</td></tr>'}</tbody></table></div>`;
  const contact=`<header class="complete-contact"><div class="complete-brand"><div>${isMantra?'<img alt="Mantra" class="complete-logo mantra" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGoAAAATCAYAAAB4DJieAAACB0lEQVR4nO1ZQY7DIAx0oxVP2Wekl3yrOTRv2N/0Uj60955WlUCyvGOwgWy7UkZCUSnGxgO2Q07fn190AOKSWsaW2kswvUrxAR8+nONnIjqz31uj/LPdU4sNcsRkn/9xaH3E+lcwT4aUzeC60Zy8T86F+lemn/sS2n5yhD4ZCrwhoVX+VnBeluPzLsmptT7NhgfZsDD7ZN8qbA7pOYvxyA5pY/AQpTmZGxh3kLc6jSqkoFOmkdVDlKYnGHygIVhzlEXBuoO8JhPJDxmeoqKvRqZHj+xH69Fs+YUaUUhBdOYmLdxJPVLmAmRC2sn56cUimsQ5zR2AjVl/biUHb8zOIPI6sgXpcxGFdvrV4OgMT04q7eYNyEQnWdK5aDcjh3qRbY0FP6BQX8zVJaJQKJAGlKCdCmvhIeWoI3RoY56bbiRQtEFVnGYPrypNRPU4ORtnCXl/hfsb6SmNiS1E9TgZhcyWnPJOJIxCU3iddiCpN2SWXhwRRuSVt8c0OOT1ynvJmAeU1NaT2roh0KbzFF+/iOotxUs3D15cDXPPlbf80cj+adkckqwbWM/FSpRWiluVjyweojL/Iy0yP/eEZsOtcq1FRj/y9SDiIFEteaVW2vaGPO1aaR5wU2HFqPK9FJlMJ3TqyCsl5aO+3SyVebYd3oV6bmHIcFtBLXemntvzAy/E8eGQ/gd+APqIoYLybdq1AAAAAElFTkSuQmCC">':'<img alt="FairLife" class="complete-logo" src="data:image/jpeg;base64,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zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz3jzfznLzjzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzywRU9e2i9rzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzmD/HrH+DfTzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzziH3165574z07nzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzX733rj333rr321n/zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzxnr33Hzzz5zz733Lbzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzy5f3176ry535333v3zzzrDDDzzzznb/zzz/LzzzL/wA+81888888888888899xut2t8t5yu995c88896xx9888+5d888p/8APPHu/fOdPPPPPPPPPPPPPP6vatPLvPHvKvSFvPPPPfvPP9bWODlj2jaf/PPLP/vzUxT2N/PPPPPPPPPPffWfVZOhuHvfU/PPPPXfftsbtQvVPunaf/PPP/qP3srHnLPPPPPPPPPPD/fff6/e3/PffTfPPPPff/piGXQPVPvvKf8Azzz/AOo/+c8//q8888888888p9y9/wDDevIPduXPPPPPfvPFWbfQPVPvvKf/AP8A9/8AqP8A6v8A7H0888888888891/9e11uR99r6888882288J3yWC9e298qxxx170tx/su7/+88888888888q99Wp969W9J1888888888888888888888888888888888888888888888sx519999w90c88888888888888888888888888888888888888888888888M+9999cN888888888888888888888888888888888888888888888888889+99Gc88888888888888888888888888888888888888888888888888888Pu88888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888//2gAMAwEAAgADAAAAEPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPuPN/PdPM/PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPFFjlZ7JqPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPxu+ePtt1PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPOMQgo4dUQsAss/PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPUgghhDQghhygkhdPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPAyQgivLHH/ADwoIIHfzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzugIKKObzlLMIIKR/wA88zwww8888/28888+88883+899/8APPPPPPPPPPPPKgmknjQfLxRjwplfPPPKiQQf/PPOwl/PPK/vPPPNf/8AJ/zzzzzzzzzzzzzwUkXzwXzw3ysKAXzzzyr/AM88iCA8Cfo3Wr+888nWX+u2utf+8888888888FiCR+FwR/4iCC88888qzyzvGPR/C8rpvr+888VU8+8g7NY48888888888sCCCccJMcoCCC98888q989u0GhUC8r38r+888VU/+/X4++88888888888uCeCU4De8wCiFc8888q/88hK1BUC8rV8r+++6VU/+/e+1lM8888888888/BoCBnNpehCAW88888l288bMSnXP3md8s+++tWX++18sy1888888888888mLCCFz75KCuv888888888888888888888888888888888888888888888sCFpCCCCUHc88888888888888888888888888888888888888888888888sMHCCCCov88888888888888888888888888888888888888888888888888vhCBt888888888888888888888888888888888888888888888888888888Me88888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888888//xAAuEQACAgECBAUEAgIDAAAAAAABAgADEQQQEiExQRMUIDJRIjNQcTBSI2FCcID/2gAIAQIBAT8A/wC61GSBLKmrOG2ND+Hx7AZ5Syhq1BPfZaWZS3b8kMOgz3jaIcQIPKYmo0uPqSafThPqbrLEDqVMp0gXm/MzVnFWPyIBJwIl9lahSvSLrUPURdTU3eBgekZ1XqY2qqHeHWj/AIiW2WWjmvL8hXp2bmeQiVqnTYop6iHT1ntDpR2MGkXuYKKx2gUDoNrKFf8AcspZOvT8ZXUbDgSulU/e7sFGTBfWe8BB6blgOph1FY7+izTK3NeUZSpwfxWkPUQOCcDfVtyC7ZxBa46GGxz1O9DcSDdXBOO81BzYfxSFs4XvK0CLgbvSrtlp5ev4j6ZMZGyKGYAwaasTy9fxK6wnIb315HEvURmLHJ9C6d2GRPLWTy1k8tZ6QCTgQaQ46x1KnB9CIXbhE8pb6KtIzrxE4l1DVdem1dD2e2HRWfIhGDg/zUHFg2V+InHQRm4QTBqnHWV6hX5dDLjis7KcEGZ7x9Uo5Lzi6liwB6bB/q4TCcDPpq9gjWKvUzxq/meNX8w9fRW3CwMFqEZzLnDvkejSfdHppvQoATgzV3KwCrzgGTiKoUBRH1aK3DGOWJ/mQ4YGaizgXl1MpXhQCWDKEb6hs1j/AHva2aB/vasZcDbUggBx2jODUWHx6avYJq+o3RC5wImnRevOeEnxLtOAOJNvAr+JYAHIESmsqDiDT8TnsIaEVTgTSfdHp09NbVgsJq61QjhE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"><span class="complete-advisor">Filip Solár</span>'}</div><span class=eyebrow>Vytvořeno ${date(today())}</span></div><h1>${esc(d.contact.name)}</h1><p>${[d.contact.address,d.contact.phone,d.contact.email].filter(Boolean).map(esc).join(' · ')}</p><h2>${shared?'Rodinný finanční přehled':t('Váš finanční přehled','Tvůj finanční přehled')}</h2></header>`;
  let content=contact;
  if(shared){
   const columns=[...(d.sections.investments?[['classic','Investice'],['fki','FKI']]:[]),...(d.sections.pensions?[['pensions','DPS / penze']]:[])];
   content+=`<section class="card household-summary"><h2>Společný přehled domácnosti</h2>`;
   if(columns.length){
    const sum={name:'Celkem za domácnost',classic:0,fki:0,pensions:0};
    for(const row of totals)for(const [field] of columns)sum[field]+=row[field];
    content+=table(['Člen domácnosti',...columns.map(x=>x[1]),'Celkem'],[...totals,sum].map(row=>[row.name,...columns.map(([field])=>money(row[field])),money(columns.reduce((n,[field])=>n+row[field],0))]));
    const count=totals.reduce((n,r)=>n+r.unknown,0);
    if(count)content+=`<p>Počet penzijních produktů bez uvedeného zůstatku: ${count}. Součet zahrnuje známé hodnoty.</p>`;
   }else content+=`<p>${totals.map(r=>esc(r.name)).join(' · ')}</p>`;
   content+='</section>';
  }
  if(d.sections.contracts)content+=section('contracts',table(['Smlouva','Společnost','Platba','Číslo smlouvy','Výročí'],d.rows.contracts.filter(r=>r.selected).map(r=>[r.product,r.company,money(r.payment),r.number,date(r.date)])));
  if(d.sections.loans){
   const loans=d.rows.loans.filter(r=>r.selected);
   const rates=loans.some(r=>r.mortgage), days=loans.some(r=>!r.mortgage);
   content+=section('loans',table(['Produkt / společnost','Počáteční výše','Sjednáno','Měsíční splátka / vklad',...(rates?['Aktuální úroková sazba']:[]),...(days?['Den platby']:[]),'Poznámka'],
    loans.map(r=>[r.product+' · '+r.company,money(r.initial),date(r.date),money(r.payment),...(rates?[r.mortgage?displayRate(r.rate):'—']:[]),...(days?[r.mortgage?'—':r.day||'Neuvedeno']:[]),r.note])));
  }
  if(d.sections.investments)content+=section('investments',inv+d.rows.investments.filter(r=>r.selected&&r.note).map(r=>`<p><b>${esc(r.product)}</b> · ${esc(r.note)}</p>`).join(''));
  if(d.sections.pensions)content+=section('pensions',table(['Produkt','Společnost','Od kdy','Aktuální zůstatek','Zůstatek ke dni','Poznámka'],d.rows.pensions.filter(r=>r.selected).map(r=>[r.product,r.company,date(r.date),money(r.value),date(r.valueDate),r.note]))+`<aside class=complete-cta><h3>${t('Jak může vypadat Váš státní důchod?','Jak může vypadat Tvůj státní důchod?')}</h3><p>V aplikaci IDA od ČSSZ si po přihlášení ${t('ověříte','ověříš')} evidované doby pojištění a orientační odhad důchodu. Konečná výše se stanoví až při jeho přiznání.</p><a href="https://eportal.cssz.cz/web/portal/-/sluzby/informativni-duchodova-aplikace" target="_blank" rel="noopener noreferrer">Otevřít IDA na ePortálu ČSSZ ↗</a></aside>`);
  if(d.sections.closing)content+=`<section class=complete-cta><h2>${t('Aby se v tom vyznali i Vaši blízcí','Aby se v tom vyznali i Tvoji blízcí')}</h2><p>${esc(d.closing).replace(/\n/g,'<br>')}</p><a class=complete-button href="${esc(familyLink(c,d))}" target="_blank" rel="noopener noreferrer">Zajímá mě dědický a krizový plán</a><p class=note>Po vyplnění stačí kliknout na „Předat vyplněný dotazník poradci“.</p></section>`;
  return `<!doctype html><html lang=cs><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=referrer content=no-referrer><title>Finanční přehled · ${esc(d.contact.name)}</title><style>${styles}\n${css()}</style></head><body><nav class=complete-tools><button onclick="window.print()">Tisk / Uložit PDF</button></nav><main class=complete-wrap>${content}<footer>${isMantra?'Mantra':'Filip Solár · FairLife'} · ${esc(clientSenderEmail(c))}<br>Údaje odpovídají evidenci k ${date(today())}. Pokud se něco změnilo, společně přehled upravíme.</footer></main>${d.sections.investments?scripts+'<script>('+installFundPrintLayout.toString()+')();</script>':''}</body></html>`;
 }
 function css(){return `.household-summary{margin:18px 0;break-inside:avoid}.household-summary tbody tr:last-child{font-weight:700;background:#edf5fa}.household-summary td:not(:first-child){text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.complete-brand{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:22px}.complete-brand>div{display:flex;align-items:center;gap:20px}.complete-logo{width:150px;height:65px;object-fit:contain}.complete-logo.mantra{width:155px;height:36px}.complete-advisor{font-size:18px;font-weight:650;color:#163c57}@media(max-width:650px){.complete-brand{align-items:flex-start;flex-direction:column;gap:8px}.complete-brand>div{gap:12px}.complete-logo{width:125px;height:52px}}body{background:#f5f8fa;color:#163c57;font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}.complete-wrap{max-width:1060px;margin:30px auto;padding:38px;background:white;border-radius:24px}.complete-contact{padding:10px 0 24px;border-bottom:2px solid #30b3c5}.complete-contact h1{font-size:36px;margin:8px 0}.complete-page{padding:28px 0}.complete-page h2{font-size:27px;margin:8px 0 14px}.eyebrow{text-transform:uppercase;letter-spacing:.12em;color:#54829d;font-size:10px}.complete-page table{width:100%;border-collapse:collapse;font-size:12px}.complete-page th{text-align:left;color:#5d7d93;font-size:10px;text-transform:uppercase}.complete-page td,.complete-page th{padding:12px 8px;border-bottom:1px solid #dfe8ee;overflow-wrap:anywhere}.complete-cta{padding:26px;border-radius:20px;background:#edf7f9;margin:20px 0;break-inside:avoid}.complete-button{display:inline-block;background:#174f73;color:white;padding:12px 20px;border-radius:12px;text-decoration:none}.complete-tools{max-width:1100px;margin:20px auto}.complete-tools button{padding:12px 18px;border:0;border-radius:12px;background:#174f73;color:white;cursor:pointer}.complete-wrap footer{margin-top:25px;font-size:11px;color:#607b90}.complete-wrap .card{box-shadow:none}.complete-wrap .report-selection{display:none}.table-wrap{overflow:auto}thead{display:table-header-group}tr{break-inside:avoid}@media(max-width:650px){.complete-wrap{padding:16px;margin:8px}.complete-contact h1{font-size:28px}.complete-cta{padding:18px}}@page{size:A4;margin:14mm}@media print{body{background:white;font-size:10pt}.complete-wrap{margin:0;padding:0;border-radius:0;max-width:none}.complete-tools{display:none}.complete-page{break-before:page;padding:0}.complete-contact+.complete-page{break-before:auto;padding-top:16px}.complete-page h2{font-size:20pt}.complete-page table{font-size:8pt}.complete-page td,.complete-page th{padding:7px 5px}.table-wrap{overflow:visible}.complete-wrap .card{break-inside:auto}.complete-wrap .portfolio-timeline{break-inside:avoid}.complete-wrap .lead{font-size:10pt}.complete-contact h1{font-size:25pt}.complete-wrap .report-fund-detail{display:block;page-break-inside:avoid;break-inside:avoid-page;margin:0 0 3mm;padding:3mm}.complete-wrap .report-provider-funds,.complete-wrap .report-area,.complete-wrap .report-provider-block,.complete-wrap .report-fund-details{display:block;overflow:visible;break-inside:auto}.complete-wrap .report-provider-head,.complete-wrap .report-fund-head{break-after:avoid-page}.complete-wrap .fund-transactions tr{break-inside:avoid-page}.complete-wrap .report-transactions .report-table-scroll{overflow:visible}.complete-wrap .report-fund-details,.complete-wrap .report-provider-block{break-before:auto}.complete-wrap .portfolio-summary-card{gap:6px;padding:8px;margin:8px 0}.complete-wrap .portfolio-summary-block{padding:8px;gap:7px;grid-template-columns:1.4fr repeat(5,minmax(0,1fr))}.complete-wrap .portfolio-summary-block.total{grid-template-columns:2fr 2fr 1fr}.complete-wrap .portfolio-summary-block.fki .portfolio-summary-name{grid-column:auto}.complete-wrap .portfolio-summary-block b{font-size:11px}.complete-wrap .portfolio-summary-name h2{font-size:13px}.complete-wrap .portfolio-timeline{padding:8px;margin:8px 0}.complete-wrap .portfolio-timeline>svg{height:165px}.complete-wrap .timeline-allocation{grid-template-columns:90px 1fr;padding-top:7px;gap:10px}.complete-wrap .timeline-donut{width:85px;height:85px}.complete-wrap .timeline-center small{font-size:8px}.complete-wrap .timeline-center{inset:29% 15%}.complete-wrap .timeline-center b{font-size:9px}.complete-wrap .timeline-fund{padding:3px 0}.complete-wrap .timeline-readout{font-size:9px;gap:6px;padding:5px}.complete-wrap .timeline-note{font-size:8px;line-height:1.3}.complete-wrap .timeline-key{font-size:8px}.complete-wrap .portfolio-timeline h3{font-size:15px}.complete-wrap .report-area{margin:12px 0}.complete-wrap .report-fund-overview{padding:8px;margin:8px 0}.complete-wrap .report-fund-overview h2{font-size:14px}.complete-wrap .section-head{margin-bottom:5px}.complete-wrap .report-fund-overview td,.complete-wrap .report-fund-overview th{padding:5px 3px;font-size:8px}.complete-wrap [data-report-section=notice]{font-size:8px;padding:7px;margin:8px 0}a{color:#174f73}
  .complete-investments.print-paginated .report-area{display:none!important}
  .complete-investments.print-paginated .portfolio-timeline,.fund-print-sheet{break-before:page;page-break-before:always}
  .fund-print-sheet{display:block;margin:0;padding:0}
  .fund-print-sheet .report-provider-head{margin:0 0 3mm;padding:2mm 0;break-after:avoid-page}
  .fund-print-sheet .report-provider-head h2{margin:0;font-size:15pt}
  .fund-print-sheet .report-fund-detail{margin:0 0 4mm;overflow:visible}
  .fund-print-sheet .report-fund-detail .metrics{margin:2mm 0}
  .fund-print-sheet .fund-transactions td,.fund-print-sheet .fund-transactions th{padding:1.2mm;font-size:7.5pt}
  .fund-print-sheet .fund-transactions thead{display:table-header-group}
 }`;}
 function history(c){return `<details><summary>Historie přehledů a odeslání</summary>${(c.completeReportHistory||[]).slice().reverse().map(r=>`<p>${esc(new Date(r.createdAt).toLocaleString('cs-CZ'))} · ${esc(r.format)}${r.sentDate?' · Odesláno '+esc(date(r.sentDate)):' · Odeslání nepotvrzeno'}</p>${r.sentDate?`<details><summary>Odeslaný e-mail</summary><p>${esc(r.to)} · ${esc(r.subject)}</p><pre style="white-space:pre-wrap">${esc(r.body)}</pre></details>`:''}`).join('')||'<p>Zatím bez vygenerovaného přehledu.</p>'}</details>`;}
 function generated(format){const c=findClient(owner),before=copy(state),r={id:crypto.randomUUID(),createdAt:new Date().toISOString(),format,settings:copy(draft)};c.completeReportHistory||=[];c.completeReportHistory.push(r);if(!persist()){state=before;return null;}return r;}
 async function preview(){const d=draft,w=window.open('','_blank');if(!await reportTicket(d)||d!==draft||!save()){w?.close();return;}if(!w)return alert('Povolte otevření náhledu v nové kartě.');const output=html(findClient(owner),draft);if(!generated('Náhled / podklad pro PDF')){w.close();return;}w.document.open();w.document.write(output);w.document.close();}
 async function download(){const d=draft;if(!await reportTicket(d)||d!==draft||!save())return;const output=html(findClient(owner),draft);if(!generated('HTML'))return;downloadHtmlFile(output,'klientsky-prehled-'+normId(draft.contact.name)+'.html');}
 function emailText(c,style){const informal=style==='informal',brand=clientManagementId(c)==='mantra'?'Mantra':'Filip Solár';return informal?`Ahoj,

posílám Ti přehled služeb a financí, které spolu řešíme. Na jednom místě tak najdeš vybrané smlouvy, částky a další důležité informace. Přehled je v příloze.

V klidu si ho projdi. Pokud se něco změnilo nebo Tě k něčemu napadne otázka, odpověz mi na tento e-mail. Rád to s Tebou projdu a údaje společně aktualizujeme.

Děkuji za důvěru a měj se hezky.
${brand}`:`Dobrý den,

posílám Vám přehled služeb a financí, které spolu řešíme. Na jednom místě tak najdete vybrané smlouvy, částky a další důležité informace. Přehled je v příloze.

V klidu si ho projděte. Pokud se něco změnilo nebo Vás k něčemu napadne otázka, odpovězte mi na tento e-mail. Rád to s Vámi projdu a údaje společně aktualizujeme.

Děkuji za důvěru a přeji hezký den.
${brand}`;}
 function prepareMail(){if(!save())return;const c=findClient(owner),rows=c.completeReportHistory||[];if(!rows.length)return alert('Nejprve vygenerujte HTML nebo otevřete náhled pro PDF.');mailDraft={clientId:c.id,id:crypto.randomUUID()};crmExtraModal('reportMail','Odeslat klientský přehled',`<label class=field>Přehled<select id="reportMailRecord">${rows.slice().reverse().map(r=>`<option value="${esc(r.id)}">${esc(new Date(r.createdAt).toLocaleString('cs-CZ'))} · ${esc(r.format)}${r.sentDate?' · již odesláno':''}</option>`).join('')}</select></label><label class=field>Odesílatel<input readonly value="${esc(clientSenderEmail(c))}"></label><label class=field>Komu<input id="reportMailTo" type="email" required value="${esc(c.email||'')}"></label><label class=field>Oslovení<select id="reportMailTone" onchange="CrmCompleteReport.mailTone()"><option value="formal">Vykání</option><option value="informal">Tykání</option></select></label><label class=field>Předmět<input id="reportMailSubject" value="Váš finanční přehled"></label><label class=field>Text e-mailu<textarea id="reportMailBody" rows="12"></textarea></label><p class=note>Do připraveného e-mailu přiložte stažené HTML nebo PDF vybraného přehledu. Příloha se nepřidává automaticky.</p><button class=btn onclick="CrmCompleteReport.mail()">Otevřít připravený e-mail</button><label class=field>Skutečné datum odeslání<input id="reportMailDate" type=date value="${today()}" max="${today()}" onchange="updateEmailReminder('reportMail')"></label><label class=field>Připomenout dne<input id="reportMailReminder" type=date value="${emailReminderDate(today())}" oninput="this.dataset.manual='1'"></label><label><input id="reportMailConfirmed" type=checkbox> E-mail s přiloženým přehledem jsem skutečně odeslal.</label><p class=note>Teprve potvrzení níže uloží kontakt a připomínku do historie klienta.</p><button id="reportMailSent" class="btn primary" onclick="CrmCompleteReport.sent()">E-mail odeslán klientovi</button>`);setVal('reportMailTone',tone(c,draft));mailTone();}
 function mailTone(){if(!mailDraft)return;setVal('reportMailBody',emailText(findClient(mailDraft.clientId),val('reportMailTone')));setVal('reportMailSubject',val('reportMailTone')==='informal'?'Tvůj finanční přehled':'Váš finanční přehled');}
 function mail(){if(!mailDraft||!document.getElementById('reportMailTo').reportValidity())return;prepareClientEmail(findClient(mailDraft.clientId),{externalTracking:true,to:val('reportMailTo'),subject:val('reportMailSubject'),body:val('reportMailBody')});}
 function sent(){if(!mailDraft)return;const c=findClient(mailDraft.clientId),r=c?.completeReportHistory?.find(x=>x.id===val('reportMailRecord')),sentDate=val('reportMailDate'),reminder=val('reportMailReminder');if(!r||!document.getElementById('reportMailTo').reportValidity())return;if(r.sentDate)return alert('Odeslání tohoto přehledu už je zaznamenané. Pro nové odeslání vygenerujte nový přehled.');if(!document.getElementById('reportMailConfirmed').checked)return alert('Potvrďte skutečné odeslání e-mailu s přílohou.');if(!sentDate||sentDate>today()||reminder&&reminder<sentDate)return alert('Zkontrolujte datum odeslání a připomenutí.');const before=copy(state);Object.assign(r,{sentDate,to:val('reportMailTo').trim(),subject:val('reportMailSubject'),body:val('reportMailBody'),sender:clientSenderEmail(c),tone:val('reportMailTone'),reminderDate:reminder});addActivity(c.id,'Email','Odeslán klientský finanční přehled · '+r.subject,true);Object.assign(state.activities.at(-1),{date:sentDate,completedAt:sentDate,reportId:r.id});if(reminder)state.activities.push({id:activities_aUid(),clientId:c.id,type:'Email',recordKind:'activity',date:reminder,text:'Navázat na odeslaný finanční přehled',completed:false,createdAt:today(),reportId:r.id});if(!persist()){state=before;return;}mailDraft=null;closeModal('reportMail');renderActiveView();saveToast('Odeslání přehledu a připomínka uloženy');}
 return {householdCard,open,save,preview,download,defaults,html,key,prepareMail,mailTone,mail,sent};
})();
