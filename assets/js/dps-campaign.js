window.DpsCampaign=(()=>{
 const title='Kolik můžete mít v 65 letech, když začnete tisícovkou?';
 const body=`Dobrý den,

z vlastní tisícovky měsíčně se na penzijku může stát 1 200 Kč ještě před zhodnocením. Pokud vám zaměstnavatel přidá dalších 500 Kč, za rok se může sejít 20 400 Kč. Z toho vy sami vložíte 12 000 Kč.

Kolik by se mohlo nasbírat do vašich 65 let? V kalkulačce uvidíte vedle sebe vlastní peníze, příspěvky z práce, státní podporu i to, co může za ty roky přinést investování.

Už penzijko máte? Zkuste porovnat dvě strategie se stejnou měsíční částkou. V delším období může volba fondu výsledek výrazně změnit. Vyšší očekávaný výnos zároveň znamená větší kolísání.

[Odkaz na kalkulačku]

Přeji hezký den
Filip Solár · FairLife`;
 const disclosure='Osobní odkaz zaznamená otevření kalkulačky. Částky, které zadáte, zůstanou ve vašem zařízení. Přejete-li si podobné zprávy odhlásit, odpovězte prosím „odhlásit“.';
 const template=()=>document.getElementById('campaignTemplate')?.value==='dps';
 function select(){
   if(template()){setVal('campaignSubject',title);setVal('campaignBody',body);setVal('campaignName','Penzijko do 65 let');setVal('campaignSegment','dps');setVal('campaignOwnership','missing');}
   else{setVal('campaignSubject','');setVal('campaignBody','');setVal('campaignName','');}
   renderCampaignRecipients(true);
 }
 const path='assets/dps/kalkulacka.html';
 function message(text,url){
   const parts=text.split('[Odkaz na kalkulačku]');
   const para=str=>str.trim().split(/\n\s*\n/).filter(Boolean).map(p=>'<p>'+esc(p).replaceAll('\n','<br>')+'</p>').join('');
   return '<div style="max-width:580px;font:16px/1.6 Helvetica,Arial,sans-serif;color:#163a52"><b>FairLife · Filip Solár</b>'+para(parts[0])+'<p><a style="display:inline-block;background:#155773;color:white;border-radius:20px;padding:10px 20px;font-weight:700;text-decoration:none" href="'+esc(url)+'">Kolik můžu mít v 65 letech?</a></p>'+para(parts.slice(1).join(' '))+'<small>'+esc(disclosure)+'</small></div>';
 }
 function preview(){crmExtraModal('dpsMailPreview','Náhled e-mailu',message(val('campaignBody')||body,new URL(path,location.href).href));}
 const kinds=['visit','call'];
 function eligible(c){const age=clientAgeFromBirthId(c.birthId);return clientSenderEmail(c)==='f.solar@fair-life.cz'&&(age==null||age>=18&&age<65);}
 let preparing=false;
 async function prepare(){
   if(preparing)return;
   const selected=campaignRecipientRows.filter(x=>campaignSelectedClientIds.has(String(x.client.id)));
   const subject=val('campaignSubject').trim(),text=val('campaignBody').trim();
   if(!subject||!text||!selected.length)return alert('Vyplňte předmět, text a vyberte příjemce.');
   const addresses=new Map();
   for(const c of state.clients)for(const e of new Set(clientEmails(c).map(x=>x.toLowerCase())))addresses.set(e,(addresses.get(e)||0)+1);
   selected.splice(0,selected.length,...selected.filter(x=>eligible(x.client)&&addresses.get(x.email.toLowerCase())===1));
   if(!selected.length)return alert('Výběr neobsahuje vhodné klienty s jednoznačnou adresou FairLife.');
   if(!confirm('Připravit osobní pozvánky pro '+selected.length+' klientů? Ověřte výběr a možnost marketingového oslovení.'))return;
   preparing=true;
   const campaign={id:uid(),kind:'dps',name:val('campaignName')||subject,subject,body:text,segment:val('campaignSegment'),ownership:val('campaignOwnership'),date:today(),recipientIds:[],recipients:[]};
   try{
     for(const {client,email} of selected){
       const r={clientId:client.id,email,name:clientName(client)},params=new URLSearchParams();
       for(const kind of kinds){
         const id=crypto.randomUUID(),ticket=await CrmForms.issueTicket(id,'dps-'+kind);
         r[kind]=id;params.set(kind,id);params.set(kind+'Sig',ticket.signature);params.set(kind+'Exp',ticket.expires);
       }
       const age=clientAgeFromBirthId(client.birthId);if(age!=null)params.set('age',age);
       const url=new URL(path,'https://filipsolar202-blip.github.io/filip-crm/');url.hash=params;r.url=url.href;
       campaign.recipients.push(r);
     }
     state.campaigns.push(campaign);if(!persist()){state.campaigns=state.campaigns.filter(x=>x!==campaign);throw Error('Uložení kampaně se nezdařilo.');}
     renderCampaignHistory();saveToast('Osobní e-maily jsou připravené v historii kampaní.');
   }catch(e){document.getElementById('campaignConnect').hidden=false;alert('Pozvánky se nepodařilo připravit. Zkontrolujte připojení složky ve Formulářích. '+(e.message||''));}finally{preparing=false;}
 }
 function pair(id,client){const c=state.campaigns.find(x=>x.id===id);return [c,c?.recipients.find(x=>String(x.clientId)===String(client))];}
 function open(id,client){const [c,r]=pair(id,client);if(!r)return;prepareClientEmail(client,{to:r.email,from:'f.solar@fair-life.cz',externalTracking:true,subject:c.subject,body:(c.body.includes('[Odkaz na kalkulačku]')?c.body.replace('[Odkaz na kalkulačku]',r.url):c.body+'\n\n'+r.url)+'\n\n'+disclosure,html:message(c.body,r.url)});}
 function confirmSent(id,client){
   const [c,r]=pair(id,client);if(!r||r.sentAt||!confirm('Potvrdit skutečné odeslání e-mailu pro '+r.name+'?'))return;
   const before=structuredClone(state);r.sentAt=new Date().toISOString();c.recipientIds.push(r.clientId);
   addActivity(r.clientId,'Email',c.subject,true);Object.assign(state.activities.at(-1),{campaignId:id,sentMailSubject:c.subject});
   if(!persist()){state=before;return;}renderCampaignHistory();renderCampaignRecipients(false);
 }
 function history(c){
   return '<details class="campaign-history-card"><summary><b>'+esc(c.name)+'</b> · '+esc(c.date)+' · Odesláno '+c.recipientIds.length+' / '+c.recipients.length+'</summary>'+c.recipients.map(r=>{
     const args=Number(c.id)+','+Number(r.clientId);
     return '<div class="toolbar"><b>'+esc(r.name)+'</b><span>'+[r.sentAt?'Odesláno':'Připraveno',r.visitAt?'Otevřeno':'',r.callAt?'Žádá o zavolání':''].filter(Boolean).join(' · ')+'</span><div><button class="btn slim" onclick="DpsCampaign.open('+args+')">Otevřít e-mail</button> '+(!r.sentAt?'<button class="btn slim" onclick="DpsCampaign.confirmSent('+args+')">Potvrdit odeslání</button>':'')+'</div></div>';
   }).join('')+'</details>';
 }
 function match(id){for(const c of state.campaigns||[])if(c.kind==='dps')for(const r of c.recipients)for(const k of kinds)if(r[k]===id)return {c,r,k};}
 function accept(id,answer,at){
   const found=match(id);if(!found)return;
   const {c,r,k}=found;
   if(r[k+'At']||answer.crmFormRequest!==id||answer.formId!=='dps-'+k||!findClient(r.clientId))return;
   const before=structuredClone(state),eventTime=new Date(at||Date.now()),date=eventTime.toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'});
   r[k+'At']=eventTime.toISOString();
   const title=k==='call'?'Zavolat klientovi ohledně DPS':'Otevřena kalkulačka DPS z osobního odkazu';
   state.activities.push({id:uid(),clientId:r.clientId,campaignId:c.id,eventId:id,type:k==='call'?'Úkol':'Smart emailing',recordKind:k==='call'?'task':'history',date,text:title,completed:k==='visit',outcome:k==='call'?'agreed':'realized',createdAt:date});
   if(k==='call'&&!state.opportunities.some(o=>o.campaignEventId===id)){
     const client=findClient(r.clientId),opp={id:uid(),clientId:r.clientId,managementPartnerId:clientManagementId(client),category:'Penze',status:'Opportunity',statusDate:date,createdAt:date,updatedAt:date,product:'Penzijko · žádost o konzultaci',campaignEventId:id,campaignId:c.id,history:[{d:date,t:'Klient požádal o zavolání z kalkulačky DPS.'}]};
     state.opportunities.push(opp);state.activities.at(-1).opportunityId=opp.id;
   }
   if(!persist()){state=before;return;}
   renderCampaignHistory();badge();saveToast(r.name+' · '+title);
 }
 function badge(){
   const nav=document.querySelector('[data-view="campaigns"]');if(!nav)return;
   const count=(state.campaigns||[]).filter(c=>c.kind==='dps').reduce((n,c)=>n+c.recipients.reduce((s,r)=>s+Number(!!r.visitAt&&!r.visitRead)+Number(!!r.callAt&&!r.callRead),0),0);
   let b=nav.querySelector('.inbox-count');if(!b){b=document.createElement('span');b.className='badge inbox-count';nav.append(b);}b.hidden=!count;b.textContent=count?'Nové · '+count:'';
   const box=document.getElementById('campaignSignals');if(!box)return;
   box.innerHTML=(state.campaigns||[]).filter(c=>c.kind==='dps').flatMap(c=>c.recipients.flatMap(r=>kinds.filter(k=>r[k+'At']&&!r[k+'Read']).map(k=>'<div class="toolbar"><b>'+esc(r.name)+'</b> '+(k==='call'?'Žádá o zavolání kvůli DPS':'Otevřen osobní odkaz na kalkulačku DPS')+' · '+esc(new Date(r[k+'At']).toLocaleString('cs-CZ'))+' <button class="btn slim" onclick="DpsCampaign.read(\''+r[k]+'\')">Přečteno</button></div>'))).join('');
 }
 function read(id){const f=match(id);if(f){f.r[f.k+'Read']=true;if(!persist())delete f.r[f.k+'Read'];badge();}}
 return {template,select,preview,prepare,eligible,open,confirmSent,history,match,accept,badge,read};
})();
