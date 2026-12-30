/* Personal inbox uses the existing notes store; links reuse native planning. */
(function(){
'use strict';
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),now=()=>new Date().toISOString(), stages=['Nápad','K posouzení','Naplánováno','Rozpracováno','Hotovo','Odloženo'];
let filter='',area='',sort='priority',query='';
const rows=()=>state.notes.filter(n=>n.idea), find=id=>rows().find(n=>String(n.id)===String(id));
// One live note in the notes directory. Keep each original ID for planning,
// dashboard updates, imports and backups. Never group by a user-entered tag.
const notebookTitle='Moje nápady a plány';
const inNotebook=n=>!!n.idea&&!n.clientId;
const notebookGroup=n=>/^dashboard-(day|week)-/.test(n.idea.key)?'Priority a cíle z plánu':
  n.idea.area==='Osobní'?'Osobní nápady':'Pracovní nápady';
const noteTime=n=>String(n.updatedAt||n.createdAt||n.date||'');
function notebookItems(q){
 const term=norm(q);
 return rows().filter(n=>inNotebook(n)&&(!term||norm([notebookGroup(n),n.title,n.text,n.date,n.idea.date,
   ...(n.idea.map?.steps||[]).map(step=>step.title)].join(' ')).includes(term)));
}
function notebookSummary(q){
 const search=norm(notebookTitle).includes(norm(q))?'':q;
 const items=notebookItems(search);
 if(!items.length)return null;
 const date=items.reduce((latest,n)=>noteTime(n)>latest?noteTime(n):latest,'').slice(0,10);
 return {title:notebookTitle,tags:'Nápady',date,search};
}
function renderNotebook(){
 const q=val('ideaNotebookSearch'),items=notebookItems(q).sort((a,b)=>noteTime(b).localeCompare(noteTime(a)));
 const entry=n=>{
   const steps=n.idea.map?.steps||[];
   const date=String(n.date||noteTime(n)).slice(0,10);
   const text=String(n.text||'').trim()!==String(n.title||'').trim()?n.text:'';
   return `<li><div><strong>${h(n.title||'Nápad')}</strong> <small>${shortDate(date)}</small></div>`+
     (text?`<p>${h(text)}</p>`:'')+
     (steps.length?`<ul>${steps.map(s=>`<li>${s.completed?'✓':'○'} ${h(s.title)}</li>`).join('')}</ul>`:'')+'</li>';
 };
 byId('ideaNotebookBody').innerHTML=['Pracovní nápady','Osobní nápady','Priority a cíle z plánu'].map(label=>{
   const group=items.filter(n=>notebookGroup(n)===label);
   if(!group.length)return '';
   return `<details${norm(q)?' open':''}><summary>${label} <span class="badge blue">${group.length}</span></summary><ul>${group.map(entry).join('')}</ul></details>`;
 }).join('')||'<p class="note">Žádný nápad ani krok neodpovídá hledání.</p>';
 byId('ideaNotebookBody').scrollTop=0;
}
function openNotebook(){
 const summary=notebookSummary(val('noteSearch'));
 if(!summary)return;
 setVal('ideaNotebookSearch',summary.search);
 renderNotebook();
 openModal('ideaNotebookModal');
}
function leaveNotebook(toMap){
 closeModal('ideaNotebookModal');
 mapOpen=toMap;area='';query='';
 showView('ideas');
}
function links(n){return [...state.dailyPriorities.filter(p=>p.ideaId===n.idea.key).map(p=>({p,kind:'day',done:focusPriorityStatus(p)==='Hotovo',period:p.date,date:p.completedAt||focusActivity(p)?.completedAt||''})),...state.weeklyGoals.filter(p=>p.ideaId===n.idea.key).map(p=>({p,kind:'week',done:weeklyGoalDisplayStatus(p,weeklyGoalProgress(p,p.weekKey),!!weeklyReviewFor(p.weekKey))==='Splněno',period:p.weekKey,date:p.completedAt||''}))];}
function sync(s){let changed=false;for(const [kind,items] of [['day',s.dailyPriorities||[]],['week',s.weeklyGoals||[]]])for(const p of items){let n=s.notes.find(n=>n.idea&&n.idea.key===p.ideaId);if(!n){const key=p.ideaId||('dashboard-'+kind+'-'+p.id);n=s.notes.find(n=>n.idea?.key===key);if(!n){n={id:s.nextId++,title:p.title||'Priorita',text:p.note||p.why||'',date:p.date||p.weekKey,createdAt:p.createdAt||now(),updatedAt:p.updatedAt||now(),clientId:null,tags:'Nápady',idea:{key,area:p.category==='Osobní'?'Osobní':'Pracovní',priority:'Střední',stage:'Naplánováno',date:p.date||p.weekKey}};s.notes.push(n);}p.ideaId=key;changed=true;}
if(p.updatedAt && p.updatedAt>n.updatedAt){n.title=p.title||n.title;n.text=p.note??p.why??n.text;n.updatedAt=p.updatedAt;changed=true;}
if(kind==='week'){const done=weeklyGoalDisplayStatus(p,weeklyGoalProgress(p,p.weekKey),!!weeklyReviewFor(p.weekKey))==='Splněno';if(p.ideaObservedDone===false&&done&&!p.completedAt)p.completedAt=dashboardToday();if(!done&&p.ideaObservedDone===true)delete p.completedAt;if(p.ideaObservedDone!==done){p.ideaObservedDone=done;changed=true;}}
}
return changed;}
function linkHtml(n){return links(n).map(x=>`<div class="note">${x.kind==='day'?'Den':'Týden'} ${h(x.period)} · ${x.done?'✓ Hotovo'+(x.date?' · Dokončeno '+h(x.date.slice(0,10)):' · Datum dokončení nebylo zaznamenáno'):h(x.p.status||'Čeká')} <button class="btn slim" onclick="CrmIdeas.openPlan('${x.kind}',${x.p.id})">Upravit plán</button></div>`).join('');}
function openPlan(kind,id){const p=(kind==='day'?state.dailyPriorities:state.weeklyGoals).find(p=>String(p.id)===String(id));if(!p)return;showView('ideas');if(kind==='day'){setVal('dailyFocusDate',p.date);renderDailyPriorities();openDailyPriority(p.slot);}else{selectWeeklyGoalsWeek(p.weekKey);if(weeklyReviewFor(p.weekKey))openWeeklyReviewModal(p.weekKey);else openWeeklyGoalModal(p.slot);}}
function mutate(fn){const backup=JSON.stringify(state);try{fn();if(!persist())throw Error('Uložení se nezdařilo.');render();}catch(e){state=JSON.parse(backup);alert(e.message);}}
function options(values,selected){return values.map(v=>`<option${v===selected?' selected':''}>${h(v)}</option>`).join('');}
function status(n){const days=state.dailyPriorities.filter(p=>p.ideaId===n.idea.key),weeks=state.weeklyGoals.filter(p=>p.ideaId===n.idea.key);return days.length+weeks.length>0&&days.every(p=>focusPriorityStatus(p)==='Hotovo')&&weeks.every(p=>weeklyGoalDisplayStatus(p,weeklyGoalProgress(p,p.weekKey),!!weeklyReviewFor(p.weekKey))==='Splněno')?'Hotovo':n.idea.stage;}
function priority(n){const v=n.idea.priority;return `<span class="idea-priority ${v==='Velká'?'high':v==='Malá'?'low':'medium'}">${v==='Malá'?'Nízká':h(v)}</span>`;}
function shortDate(d){return /^\d{4}-\d{2}-\d{2}/.test(d||'')?new Date(d.slice(0,10)+'T12:00:00').toLocaleDateString('cs-CZ'):h(d||'');}
function planCell(x,n){return `<div class="idea-plan ${x.done?'done':''}"><button class="idea-title" onclick="CrmIdeas.openPlan('${x.kind}',${x.p.id})">${x.done?'✓ ':''}${h(x.p.title)}</button><div>${priority(n)} <small>${x.done?'Hotovo'+(x.date?' · '+shortDate(x.date):' · datum nezaznamenáno'):h(x.p.status||'Čeká')}</small></div></div>`;}
let mapOpen=false;
function switchView(open){mapOpen=open;render();}
function tabs(){return `<div class="actions"><button class="btn ${mapOpen?'':'primary'}" onclick="CrmIdeas.switchView(false)">Týdenní plán</button><button class="btn ${mapOpen?'primary':''}" onclick="CrmIdeas.switchView(true)">Myšlenková mapa</button></div>`;}
function mapEntry(n){
 const m=n.idea.map, steps=m.steps, done=!!m.completed;
 return `<article class="mind-entry"><div class="mind-line"><button class="mind-check" aria-label="${done?'Znovu otevřít':'Dokončit myšlenku'}" aria-pressed="${done}" onclick="CrmIdeas.checkMap(${n.id})">${done?'✓':''}</button><strong>${h(n.title)}</strong> ${priority(n)} <button class="btn slim" aria-label="Upravit myšlenku" onclick="CrmIdeas.edit(${n.id})">✎</button></div>${done?`<small>Hotovo · ${shortDate(m.completed)}</small>`:''}
 ${n.text?`<p>${h(n.text)}</p>`:''}<div class="mind-branch">${steps.map((x,i)=>`<div class="mind-line"><button class="mind-check" aria-label="${x.completed?'Znovu otevřít krok':'Dokončit krok'}" aria-pressed="${!!x.completed}" onclick="CrmIdeas.checkMap(${n.id},${i})">${x.completed?'✓':''}</button><span>${h(x.title)}</span>${x.completed?`<small>${shortDate(x.completed)}</small>`:''}</div>`).join('')}</div>
 <form onsubmit="CrmIdeas.addStep(${n.id},this);return false"><input name="step" maxlength="300" aria-label="Nový krok" placeholder="Další krok…"><button class="btn slim">Přidat krok</button></form>
 ${linkHtml(n)}${!done?`<button class="btn slim" onclick="CrmIdeas.plan(${n.id},'day')">Na den / týden</button>`:''}</article>`;
}
function mapView(box){
 const notes=rows().filter(n=>n.idea.map);
 const branch=areaName=>{
  const items=notes.filter(n=>n.idea.area===areaName),done=items.filter(n=>n.idea.map.completed);
  return `<section class="card"><h3>${areaName==='Pracovní'?'Firemní':'Osobní'}</h3>${items.filter(n=>!n.idea.map.completed).map(mapEntry).join('')||'<p class="note">Zatím žádné otevřené myšlenky.</p>'}${done.length?`<details><summary>Hotovo (${done.length})</summary>${done.map(mapEntry).join('')}</details>`:''}</section>`;
 };
 box.innerHTML=`<style>#ideasHub .mind-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px;align-items:start}#ideasHub .mind-entry{border-top:1px solid #dbe5ee;padding:12px 0;overflow-wrap:anywhere}#ideasHub .mind-entry p{white-space:pre-wrap}#ideasHub .mind-line,#ideasHub .mind-entry form{display:flex;align-items:center;gap:8px;margin:5px 0;flex-wrap:wrap}#ideasHub .mind-check{width:22px;height:22px;padding:0;border-radius:50%;border:1px solid #7199b8;background:white;color:#235578;cursor:pointer}#ideasHub .mind-check[aria-pressed=true]{background:#deeee2}#ideasHub .mind-branch{margin-left:10px;padding-left:17px;border-left:2px solid #dbe5ee}#ideasHub .mind-line small{color:#567}#ideasHub .mind-entry input{min-width:0}#ideasHub .idea-priority{font-size:11px;border-radius:12px;padding:2px 8px}#ideasHub .low{background:#e3f4e8}#ideasHub .medium{background:#fff0d8}#ideasHub .high{background:#fde8e9}</style>
 <div class="toolbar"><h2>Rozvoj firmy</h2>${tabs()}</div><form class="card" onsubmit="CrmIdeas.capture(this);return false"><label>Myšlenka<input name="title" maxlength="300" required placeholder="Co mám v hlavě?"></label> <select name="area" aria-label="Oblast"><option value="Pracovní">Firemní</option><option>Osobní</option></select> <button class="btn primary">Přidat myšlenku</button></form><div class="mind-grid">${branch('Pracovní')}${branch('Osobní')}</div>`;
}
function capture(form){
 const title=form.elements.title.value.trim();if(!title)return;
 mutate(()=>state.notes.push({id:uid(),title,text:'',clientId:null,tags:'Nápady',date:today(),createdAt:now(),updatedAt:now(),idea:{key:crypto.randomUUID(),priority:'Střední',area:form.elements.area.value,stage:'Nápad',date:'',map:{completed:'',steps:[]}}}));
 byId('ideasHub').querySelector('[name=title]')?.focus();
}
function addStep(id,form){
 const title=form.elements.step.value.trim(),n=find(id);if(!title||!n)return;
 mutate(()=>{n.idea.map.steps.push({title,completed:''});n.idea.map.completed='';if(n.idea.stage==='Hotovo')n.idea.stage='Rozpracováno';n.updatedAt=now();});
}
function checkMap(id,index){
 const n=find(id);if(!n)return;const m=n.idea.map;
 mutate(()=>{
  if(index===undefined){
   if(!m.completed&&m.steps.some(x=>!x.completed)){alert('Nejdřív dokonči otevřené kroky.');return;}
   m.completed=m.completed?'':today();
  }else{const step=m.steps[index];step.completed=step.completed?'':today();m.completed='';}
  n.idea.stage=m.completed?'Hotovo':'Rozpracováno';n.updatedAt=now();
 });
}
function render(){if(sync(state))persist();const box=byId('ideasHub');if(!box)return;if(mapOpen){mapView(box);return;}
const list=rows().filter(n=>(!area||n.idea.area===area)&&(!query||norm(n.title+' '+n.text).includes(norm(query))));
list.sort((a,b)=>({'Velká':0,'Střední':1,'Malá':2}[a.idea.priority]??1)-({'Velká':0,'Střední':1,'Malá':2}[b.idea.priority]??1));
const pending=list.filter(n=>!links(n).length&&!n.idea.map),groups=new Map();
for(const n of list)for(const x of links(n)){const key=x.kind==='day'?weekKey(x.period):x.period;if(!groups.has(key))groups.set(key,[]);groups.get(key).push({x,n});}
const current=weekKey();for(const k of [current,weekKey(localIsoDate(new Date(Date.now()+7*86400000)))])if(!groups.has(k))groups.set(k,[]);const keys=[...groups.keys()].sort((a,b)=>a<current&&b<current?b.localeCompare(a):a<current?1:b<current?-1:a.localeCompare(b));
const emptyCell=(kind,date,slot)=>`<button class="btn slim" onclick="CrmIdeas.addCell('${kind}','${date}',${slot})">+ Přidat</button>`;
const weekTable=key=>{const range=weekRange(key),items=groups.get(key),days=Array.from({length:7},(_,i)=>{const d=new Date(range.start+'T12:00:00');d.setDate(d.getDate()+i);return {date:localIsoDate(d),name:['Pondělí','Úterý','Středa','Čtvrtek','Pátek','Sobota','Neděle'][i]};});
return `<section class="idea-week"><h3>${key===current?'Tento týden · ':''}${shortDate(range.start)} – ${shortDate(range.end)}</h3><div class="idea-table-wrap"><table class="idea-week-table"><thead><tr><th>Den</th><th>Priorita 1</th><th>Priorita 2</th><th>Priorita 3</th></tr></thead><tbody><tr class="idea-week-goals"><th>Cíle týdne</th>${[1,2,3].map(slot=>{const item=items.find(({x})=>x.kind==='week'&&+x.p.slot===slot);return `<td>${item?planCell(item.x,item.n):emptyCell('week',range.start,slot)}</td>`;}).join('')}</tr>${days.filter((d,i)=>i<5||items.some(({x})=>x.kind==='day'&&x.period===d.date)).map(d=>`<tr><th>${d.name}<small>${shortDate(d.date)}</small></th>${[1,2,3].map(slot=>{const item=items.find(({x})=>x.kind==='day'&&x.period===d.date&&+x.p.slot===slot);return `<td>${item?planCell(item.x,item.n):emptyCell('day',d.date,slot)}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div></section>`;};
box.innerHTML=`<style>
#ideasHub .idea-priority{display:inline-block;border-radius:12px;padding:2px 8px;font-size:11px;font-weight:600}#ideasHub .high{color:#a52329;background:#fde8e9}#ideasHub .medium{color:#944d05;background:#fff0d8}#ideasHub .low{color:#216b3d;background:#e3f4e8}
#ideasHub .idea-table-wrap{overflow-x:auto;border:1px solid #dbe5ee;border-radius:14px}#ideasHub table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0}#ideasHub th,#ideasHub td{padding:9px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #dbe5ee;overflow-wrap:anywhere}#ideasHub tr:last-child td,#ideasHub tr:last-child th{border-bottom:0}#ideasHub th{font-size:12px;background:#edf3f8}#ideasHub .idea-week-table th:first-child{width:110px}#ideasHub small{display:inline-block;font-size:11px;color:#607a94}#ideasHub th small{display:block;font-weight:400;margin-top:3px}#ideasHub .idea-title{border:0;background:none;color:inherit;font:inherit;font-weight:600;text-align:left;padding:0;cursor:pointer}#ideasHub .idea-plan>div{margin-top:4px}#ideasHub .done{opacity:.5}#ideasHub .idea-week{margin-top:20px}#ideasHub .idea-week h3{margin:0 0 8px}#ideasHub .idea-week-goals td{background:#f1f7fb}#ideasHub .idea-inbox th:first-child{width:40%}#ideasHub .idea-inbox td:last-child{white-space:nowrap}#ideasHub .idea-inbox .btn{padding:5px 9px}#ideasHub .idea-inbox summary{cursor:pointer}#ideasHub .idea-inbox p{white-space:pre-wrap;margin:6px 0}#ideasHub .filters{margin:10px 0}
@media(max-width:650px){#ideasHub .idea-week-table{min-width:590px}#ideasHub .idea-inbox{min-width:570px}#ideasHub .idea-table-wrap{max-width:100%}#ideasHub .filters input{min-width:0;width:100%}}
</style><div class="toolbar"><h2>Rozvoj firmy</h2>${tabs()}<div class="actions"><button class="btn primary" onclick="CrmIdeas.edit()">+ Nápad</button><button class="btn" onclick="CrmIdeas.exchange()">Předat do chatu / načíst</button></div></div><div class="filters"><input id="ideaSearch" placeholder="Hledat" value="${h(query)}"><select id="ideaArea"><option value="">Pracovní i osobní</option>${options(['Pracovní','Osobní'],area)}</select></div><h3>Nové a nezařazené nápady</h3><div class="idea-table-wrap"><table class="idea-inbox"><thead><tr><th>Nápad / budoucí plán</th><th>Priorita</th><th>Zařadit</th></tr></thead><tbody>${pending.map(n=>`<tr><td><button class="idea-title" onclick="CrmIdeas.edit(${n.id})">${h(n.title)}</button><div><small>${h(n.idea.area)}${n.idea.date?' · návrh '+shortDate(n.idea.date):''}</small></div>${n.text?`<details><summary class="note">Poznámka</summary><p>${h(n.text)}</p></details>`:''}</td><td>${priority(n)}</td><td><button class="btn slim" onclick="CrmIdeas.plan(${n.id},'day')">Na den</button> <button class="btn slim" onclick="CrmIdeas.plan(${n.id},'week')">Na týden</button></td></tr>`).join('')||'<tr><td colspan="3" class="note">Žádné nezařazené nápady.</td></tr>'}</tbody></table></div>${keys.filter(k=>k>=current).map(weekTable).join('')}${keys.some(k=>k<current)?`<details style="margin-top:20px"><summary>Minulé týdny (${keys.filter(k=>k<current).length})</summary>${keys.filter(k=>k<current).map(weekTable).join('')}</details>`:''}`;
}
function modal(content){let el=byId('ideaModal');if(!el){el=document.createElement('div');el.id='ideaModal';el.className='modal';document.body.append(el);}el.innerHTML=`<div class="modal-box wide"><div class="toolbar"><h2>Rozvoj firmy</h2><button class="btn" onclick="closeModal('ideaModal')">Zavřít</button></div>${content}</div>`;openModal('ideaModal');}
function edit(id){const n=find(id)||{title:'',text:'',idea:{priority:'Střední',area:'Pracovní',stage:'Nápad',date:''}};modal(`<div class="form-grid"><div class="field"><label>Název</label><input id="ideaTitle" value="${h(n.title)}"></div><div class="field"><label>Priorita</label><select id="ideaPriority">${options(['Malá','Střední','Velká'],n.idea.priority)}</select></div><div class="field"><label>Oblast</label><select id="ideaEditArea">${options(['Pracovní','Osobní'],n.idea.area)}</select></div><div class="field"><label>Fáze</label><select id="ideaEditStage">${options(stages,n.idea.stage)}</select></div><div class="field"><label>Plánovaný den (volitelné)</label><input type="date" id="ideaDate" value="${h(n.idea.date||'')}"></div></div><label>Poznámka</label><textarea id="ideaText" style="width:100%;min-height:160px">${h(n.text)}</textarea><p class="note">Datum je návrh. Denní prioritu nebo týdenní cíl vytvoříš tlačítkem „Na den“ nebo „Na týden“.</p><button class="btn primary" onclick="CrmIdeas.save(${id||'null'})">Uložit</button>`);}
function save(id){const title=val('ideaTitle').trim();if(!title)return alert('Doplň název.');mutate(()=>{let n=find(id);if(!n){n={id:uid(),createdAt:now(),date:today(),clientId:null,tags:'Nápady',idea:{key:crypto.randomUUID()}};state.notes.push(n);}Object.assign(n,{title,text:val('ideaText'),updatedAt:now()});Object.assign(n.idea,{priority:val('ideaPriority'),area:val('ideaEditArea'),stage:val('ideaEditStage'),date:val('ideaDate')});if(n.idea.map){if(n.idea.stage==='Hotovo'&&n.idea.map.steps.some(x=>!x.completed))throw Error('Nejdřív dokonči otevřené kroky.');n.idea.map.completed=n.idea.stage==='Hotovo'?(n.idea.map.completed||today()):'';}if(byId('ideaModal'))closeModal('ideaModal');});}
function plan(id,kind){const n=find(id);modal(`<h3>${h(n.title)}</h3><p>${kind==='week'?'Vyber libovolný den cílového týdne.':'Vyber den pro hlavní prioritu.'}</p><label>Datum</label><input type="date" id="ideaPlanDate" value="${h(/^\d{4}-\d{2}-\d{2}$/.test(n.idea.date||'')?n.idea.date:today())}"><div class="actions"><button class="btn primary" onclick="CrmIdeas.assign(${id},'day')">Denní priorita</button><button class="btn" onclick="CrmIdeas.assign(${id},'week')">Týdenní cíl</button></div><p class="note">Použije se první volné místo ze tří. Existující plán se nepřepíše.</p>`);}
function assign(id,kind,requestedSlot){const n=find(id),date=val('ideaPlanDate');if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return alert('Vyber datum.');const key=weekKey(date),arr=kind==='day'?state.dailyPriorities:state.weeklyGoals,period=p=>kind==='day'?p.date===date:p.weekKey===key;if(kind==='week'&&weeklyReviewFor(key))return alert('Tento týden je již uzavřený.');if(arr.some(p=>period(p)&&p.ideaId===n.idea.key))return alert('Tento nápad už v daném plánu je.');const slot=(requestedSlot?[requestedSlot]:[1,2,3]).find(s=>!arr.some(p=>period(p)&&+p.slot===s));if(!slot)return alert('Všechna tři místa jsou obsazená. Nic se nepřepsalo.');mutate(()=>{arr.push({id:uid(),ideaId:n.idea.key,title:n.title,slot,createdAt:now(),updatedAt:now(),...(kind==='day'?{date,note:n.text,status:'Čeká',clientId:null,activityId:null,goalId:null,target:null,unit:''}:{weekKey:key,why:n.text,category:n.idea.area,metricType:'manual',kpiLabel:'Splnění cíle',target:null,manualActual:0,dueDate:weekRange(key).end,status:'Nezahájeno'})});n.idea.stage='Naplánováno';n.idea.date=date;n.updatedAt=now();if(byId('ideaModal'))closeModal('ideaModal');});}
function addCell(kind,date,slot){modal(`<h3>${kind==='week'?'Cíl týdne':'Denní priorita'} · ${shortDate(date)}</h3><label>Nová priorita<input id="ideaCellTitle" placeholder="Co chceš dokončit?" style="width:100%"></label><label>Priorita<select id="ideaCellPriority">${options(['Malá','Střední','Velká'],'Střední')}</select></label><p>nebo vyber existující nápad</p><select id="ideaCellExisting"><option value="">Nová priorita</option>${rows().map(n=>`<option value="${n.id}">${h(n.title)}</option>`).join('')}</select><input id="ideaPlanDate" type="hidden" value="${h(date)}"><p><button class="btn primary" onclick="CrmIdeas.saveCell('${kind}',${slot})">Přidat do plánu</button></p>`);}
function saveCell(kind,slot){const selected=val('ideaCellExisting');if(selected)return assign(selected,kind,slot);const title=val('ideaCellTitle').trim(),date=val('ideaPlanDate');if(!title)return alert('Doplň název nebo vyber nápad.');const key=weekKey(date),arr=kind==='day'?state.dailyPriorities:state.weeklyGoals;if(arr.some(p=>(kind==='day'?p.date===date:p.weekKey===key)&&+p.slot===slot))return alert('Toto místo už je obsazené.');if(kind==='week'&&weeklyReviewFor(key))return alert('Tento týden je již uzavřený.');const n={id:uid(),title,text:'',date:today(),createdAt:now(),updatedAt:now(),clientId:null,tags:'Nápady',idea:{key:crypto.randomUUID(),priority:val('ideaCellPriority'),area:'Pracovní',stage:'Nápad',date}};state.notes.push(n);assign(n.id,kind,slot);}
function exchange(){modal(`<p>Export obsahuje pouze tvoje nápady a jejich návaznosti. Nahraj ho do chatu k rozboru. Z chatu sem vlož nové poznámky jako text, nebo načti export JSON. Import stejného identifikátoru nic nepřepíše; úpravy existujících nápadů provedeš v jejich detailu.</p><div class="actions"><button class="btn" onclick="CrmIdeas.download('json')">Stáhnout JSON</button><button class="btn" onclick="CrmIdeas.download('txt')">Stáhnout čitelný přehled</button></div><label>Nové poznámky – jedna na řádek</label><textarea id="ideaImportText" style="width:100%;min-height:140px"></textarea><button class="btn primary" onclick="CrmIdeas.importText()">Přidat poznámky</button><p><label>Načíst JSON <input type="file" accept=".json,application/json" id="ideaFile"></label></p>`);}
function payload(){return {format:'filip-crm-ideas',version:1,exportedAt:now(),notes:rows().map(n=>({...n,plans:{days:state.dailyPriorities.filter(p=>p.ideaId===n.idea.key),weeks:state.weeklyGoals.filter(p=>p.ideaId===n.idea.key)}}))};}
function download(type){const data=payload(),text=type==='json'?JSON.stringify(data,null,2):data.notes.map(n=>`${n.title}\n${n.idea.area} · ${n.idea.priority} · ${status(n)} · ${n.idea.date||'Bez termínu'}\n${n.text}\n${n.idea.map?n.idea.map.steps.map(step=>(step.completed?'✓ ':'○ ')+step.title+(step.completed?' · '+step.completed:'')).join('\n')+'\n':''}${JSON.stringify(n.plans)}\n`).join('\n');const url=URL.createObjectURL(new Blob([text],{type:type==='json'?'application/json':'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='moje-napady-'+today()+'.'+type;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function importRows(data){if(data.format!=='filip-crm-ideas'||data.version!==1||!Array.isArray(data.notes)||data.notes.length>1000)throw Error('Neplatný export nápadů.');let added=0;mutate(()=>{for(const x of data.notes){if(!x.idea?.key||typeof x.title!=='string'||!x.title.trim())throw Error('Chybí název nebo identifikátor.');if(rows().some(n=>n.idea.key===x.idea.key))continue;state.notes.push({id:uid(),title:x.title.slice(0,300),text:String(x.text||'').slice(0,100000),date:today(),createdAt:now(),updatedAt:now(),clientId:null,tags:'Nápady',idea:{key:String(x.idea.key),area:x.idea.area==='Osobní'?'Osobní':'Pracovní',priority:['Malá','Střední','Velká'].includes(x.idea.priority)?x.idea.priority:'Střední',...(x.idea.map?{map:{completed:/^\d{4}-\d{2}-\d{2}$/.test(x.idea.map.completed)?x.idea.map.completed:'',steps:(x.idea.map.steps||[]).map(step=>({title:String(step.title||'').slice(0,300),completed:/^\d{4}-\d{2}-\d{2}$/.test(step.completed)?step.completed:''})).filter(step=>step.title)}}:{}),stage:stages.includes(x.idea.stage)?x.idea.stage:'Nápad',date:/^\d{4}-\d{2}-\d{2}$/.test(x.idea.date)?x.idea.date:''}});added++;}if(byId('ideaModal'))closeModal('ideaModal');});return added;}
function importText(){const texts=[...new Set(val('ideaImportText').split('\n').map(x=>x.trim()).filter(Boolean))];importRows({format:'filip-crm-ideas',version:1,notes:texts.filter(t=>!rows().some(n=>n.title===t||n.text===t)).map(t=>({title:t.slice(0,300),text:t,idea:{key:crypto.randomUUID()}}))});}
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='ideaFile'){try{importRows(JSON.parse(await t.files[0].text()));}catch(err){alert(err.message);}return;}if(t.id==='ideaArea')area=t.value;else if(t.id==='ideaStage')filter=t.value;else if(t.id==='ideaSort')sort=t.value;else return;render();});
document.addEventListener('input',e=>{if(e.target.id==='ideaSearch'){query=e.target.value;const pos=e.target.selectionStart;render();byId('ideaSearch').focus();byId('ideaSearch').setSelectionRange(pos,pos);}});
window.CrmIdeas={inNotebook,notebookSummary,openNotebook,renderNotebook,leaveNotebook,switchView,capture,checkMap,addStep,addCell,saveCell,sync,links,openPlan,render,edit,save,plan,assign,exchange,download,importText,importRows,payload,status};
})();
