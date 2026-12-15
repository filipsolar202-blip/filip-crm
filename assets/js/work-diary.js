const WorkDiary = (() => {
  const day = () => CrmWorkflow.day();
  const shift = (date, n) => new Date(Date.parse(date+'T12:00Z')+n*86400000).toISOString().slice(0,10);
  let selected='', serial=0, lastDay='', timer, rawGoogle=false;
  const label = (date, options) => new Date(date+'T12:00Z').toLocaleDateString('cs-CZ', options);
  function tasks(s) {
    return (s.activities||[]).filter(a=>!a.deletedAt&&!a.emailWait&&!activityIsInformational(a)&&!['paused','cancelled'].includes(a.automation?.status));
  }
  function reconcile(s) {
    if (!Array.isArray(s.contracts)||!Array.isArray(s.activities)) return false;
    const monday=CrmAnniversaries.monday(), rows=CrmAnniversaries.rows(s);
    const existing=new Map(s.activities.filter(a=>a.anniversaryDiaryKey).map(a=>[a.anniversaryDiaryKey,a]));
    const active=new Set(rows.map(r=>r.key));
    let changed=false;
    for(const r of rows){
      if(existing.has(r.key)||/\bdavid\b/i.test(r.client?clientName(r.client):''))continue;
      const title='Výročí · '+[r.client&&clientName(r.client),r.contract.product||r.contract.company].filter(Boolean).join(' · ');
      s.activities.push({id:uid(),syncId:'anniversary-'+r.key,anniversaryDiaryKey:r.key,contractId:r.contract.id,clientId:r.contract.clientId,
        date:monday,time:'',recordKind:'activity',type:'Interní práce',calendarTitle:title,text:[title,r.cycle,...r.warnings].filter(Boolean).join(' · '),completed:false,createdAt:new Date().toISOString()});
      changed=true;
    }
    for(const [key,a] of existing){
      if(!a.completed&&!active.has(key)){a.completed=true;a.completedAt=day();a.updatedAt=new Date().toISOString();changed=true;}
    }
    return changed;
  }
  function badge(){
    const node=document.getElementById('diaryCount');
    if(!node)return;
    if(!timer){timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);}
    const today=day(), count=tasks(state).filter(a=>a.date===today&&!a.completed).length;
    node.textContent=count;node.title='Dnes zbývá úkolů: '+count;
  }
  function taskItem(a){
    return '<label class="diary-entry"><input type="checkbox" data-diary-task="'+esc(String(a.id))+'" '+(a.completed?'checked disabled':'')+'><span>'+esc([a.time,a.calendarTitle||a.text||a.type||'Úkol'].filter(Boolean).join(' '))+'</span></label>';
  }
  async function render(){
    const revision=++serial, host=byId('diaryBody'), frame=byId('workCalendarFrame');
    selected=selected||day();
    byId('diaryDate').value=selected;
    frame.hidden=!rawGoogle; host.hidden=rawGoogle;
    if(rawGoogle){if(!frame.hasAttribute('src'))frame.src=frame.dataset.src;return;}
    const monday=shift(selected,-((new Date(selected+'T12:00Z').getUTCDay()+6)%7));
    const days=Array.from({length:7},(_,i)=>shift(monday,i));
    const local=tasks(state).filter(a=>days.includes(a.date));
    const linked=new Set(local.map(a=>a.calendarLink?.eventId).filter(Boolean));
    const keys=new Set(local.map(a=>a.syncId).filter(Boolean));
    function paint(events,status){
      const buckets=new Map();
      function add(date,hour,html){const key=date+'|'+hour;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(html);}
      const hourOf=t=>!t?'all':Number(t.slice(0,2))<7?'early':Number(t.slice(0,2))>=19?'late':Number(t.slice(0,2));
      for(const a of local.slice().sort((a,b)=>(a.time||'').localeCompare(b.time||'')))add(a.date,hourOf(a.time),taskItem(a));
      for(const event of events){
        if(event.status==='cancelled'||linked.has(event.id)||keys.has(event.extendedProperties?.private?.filipCrmActivity))continue;
        const e=CrmCalendarCore.shape(event);
        for(const date of days){
          if(e.start.slice(0,10)>date||e.end<=date||e.end===date+'T00:00')continue;
          const time=!e.allDay&&e.start.startsWith(date)?e.start.slice(11,16):'';
          add(date,hourOf(time),'<div class="diary-event">'+esc([time && (time+'–'+e.end.slice(11,16)),e.summary||'Událost'].filter(Boolean).join(' '))+'</div>');
        }
      }
      const slots=['all','early',...Array.from({length:12},(_,i)=>i+7),'late'].filter(h=>!['early','late'].includes(h)||days.some(d=>buckets.has(d+'|'+h)));
      const names={all:'Bez času',early:'Před 7 h',late:'Po 19 h'};
      const cell=(d,html)=>'<td class="'+(d===selected?'diary-selected':'')+'">'+'<div class="diary-slot">'+html+'</div></td>';
      host.innerHTML='<div class="diary-status" role="status">'+esc(status)+'</div><table class="diary-grid"><thead><tr><th>Čas</th>'+days.map(d=>'<th class="'+(d===selected?'diary-selected':'')+'">'+esc(label(d,{weekday:'short',day:'numeric',month:'numeric'}))+'<small>'+local.filter(a=>a.date===d&&!a.completed).length+' úkolů</small></th>').join('')+'</tr></thead><tbody>'+slots.map(h=>'<tr><th>'+(names[h]||h+':00')+'</th>'+days.map(d=>cell(d,(buckets.get(d+'|'+h)||[]).join(''))).join('')+'</tr>').join('')+'</tbody></table>';
    }
    paint([],'Načítám schůzky z Google Kalendáře…');
    try{const events=await CrmCalendar.availability(monday,days[6]);if(revision===serial)paint(events,'');}
    catch(e){if(revision===serial)paint([],'Zobrazeny úkoly CRM. '+e.message+' Schůzky lze otevřít tlačítkem Google Kalendář.');}
  }
  function refresh(){if(document.hidden)return;const today=day();if(lastDay&&today!==lastDay&&selected===lastDay)selected=today;lastDay=today;
    if(CrmAnniversaries.monday()!==lastMonday){if(reconcile(state))persist();lastMonday=CrmAnniversaries.monday();}
    badge();if(byId('calendar')?.classList.contains('active'))render();
  }
  let lastMonday='';
  function mount(){
    render();
  }
  document.addEventListener('change',e=>{
    if(e.target.matches('[data-diary-task]'))CrmTasks.complete(e.target.dataset.diaryTask);
    if(e.target.id==='diaryDate'&&e.target.value){selected=e.target.value;render();}
  });
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-diary-action]');if(!button)return;
    const action=button.dataset.diaryAction;
    if(action==='google'){rawGoogle=!rawGoogle;button.textContent=rawGoogle?'Zpět na pracovní diář':'Google Kalendář';}
    else {rawGoogle=false;byId('diaryGoogle').textContent='Google Kalendář';selected=action==='today'?day():shift(selected,action==='prev'?-7:7);}
    render();
  });
  return {mount,badge,reconcile,refresh};
})();
