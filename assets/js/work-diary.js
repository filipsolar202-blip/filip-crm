const WorkDiary = (() => {
  const day = () => CrmWorkflow.day();
  let selected='', lastDay='', timer;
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
  const days=new Map();
  function entries(date){
    const local=tasks(state), events=days.get(date)?.events||[];
    const completed=new Set(state.activities.filter(a=>a.diaryEventDone).map(a=>a.diaryEventDone));
    const byEvent=new Map(local.filter(a=>a.calendarLink?.eventId).map(a=>[a.calendarLink.eventId,a]));
    const bySync=new Map(local.filter(a=>a.syncId).map(a=>[a.syncId,a]));
    const rows=new Map(local.filter(a=>a.date===date).map(a=>[a,a]));
    for(const event of events){
      if(!event.id||event.status==='cancelled')continue;
      const shape=CrmCalendarCore.shape(event);
      if(!shape.start||!shape.end||shape.start.slice(0,10)>date||shape.end.slice(0,10)<date||
        (shape.end.slice(0,10)===date&&(shape.allDay||shape.end.slice(11)==='00:00')&&shape.start.slice(0,10)!==date))continue;
      const linked=byEvent.get(event.id)||bySync.get(event.extendedProperties?.private?.filipCrmActivity);
      const time=shape.start.startsWith(date)?shape.start.slice(11,16):'';
      rows.set(linked||event.id,{...linked,time,calendarTitle:shape.summary||'Událost',eventId:event.id,
        completed:!!linked?.completed||completed.has(event.id)||shape.summary.startsWith('✓ ')});
    }
    return [...rows.values()].sort((a,b)=>Number(!!a.completed)-Number(!!b.completed)||(a.time||'24:00').localeCompare(b.time||'24:00'));
  }
  function loadDay(date){
    const previous=days.get(date);
    if(previous&&(previous.pending||Date.now()-previous.at<60000))return;
    const entry={events:previous?.events,at:Date.now(),pending:true};
    days.set(date,entry);
    CrmCalendar.availability(date,date).then(events=>{entry.events=events;},error=>{entry.error=error.message;})
      .finally(()=>{
        if(days.get(date)!==entry)return;
        entry.pending=false;
        if(date===day())badge();
        if(date===selected&&byId('calendar')?.classList.contains('active'))render();
      });
  }
  function countText(date,count){
    const data=days.get(date);
    if(data?.error)return count+(data.events?' · poslední načtení':' · jen CRM');
    return data?.events?String(count):count+' · načítání';
  }
  function badge(){
    const node=byId('diaryCount');
    if(!node)return;
    if(!timer){timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);}
    const today=day();loadDay(today);
    const count=countText(today,entries(today).filter(a=>!a.completed).length);
    byId('diaryTodayCount').textContent='Dnes zbývá: '+count;
    node.textContent=count;node.title='Dnes zbývá: '+count;
  }
  function taskItem(a){
    return '<label class="diary-entry"><input type="checkbox" '+(a.id!=null?'data-diary-task="'+esc(String(a.id))+'"':'data-diary-event="'+esc(a.eventId)+'"')+' '+(a.completed?'checked disabled':'')+'><span>'+esc([a.time,a.calendarTitle||a.text||a.type||'Úkol'].filter(Boolean).join(' '))+'</span></label>';
  }
  function render(){
    const frame=byId('workCalendarFrame');
    if(!frame.hasAttribute('src'))frame.src=frame.dataset.src;
    selected=selected||day();
    byId('diaryDate').value=selected;
    loadDay(selected);
    const items=entries(selected),cache=days.get(selected);
    byId('diaryRemaining').textContent='Zbývá: '+countText(selected,items.filter(a=>!a.completed).length);
    const warning=cache?.error?'<p class="note">'+esc(cache.error)+' <button class="btn slim" onclick="CrmCalendar.connect()">Připojit Google Kalendář</button></p>':'';
    byId('diaryBody').innerHTML=warning+(items.map(taskItem).join('')||'<p class="note">'+(cache?.events?'Na tento den nejsou naplánované žádné položky.':'V CRM nejsou na tento den žádné úkoly.')+'</p>');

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
    if(e.target.matches('[data-diary-event]')){
      const id=e.target.dataset.diaryEvent;
      const item=entries(selected).find(a=>a.eventId===id);
      if(item&&!item.completed){
        const marker={id:uid(),syncId:'diary-done:'+id,diaryEventDone:id,recordKind:'history',type:'Interní práce',
          text:item.calendarTitle,date:selected,completed:true,completedAt:day(),updatedAt:new Date().toISOString()};
        state.activities.push(marker);
        if(!persist())state.activities=state.activities.filter(a=>a.syncId!==marker.syncId);
      }
      badge();render();
    }
    if(e.target.id==='diaryDate'&&e.target.value){selected=e.target.value;render();}
  });
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-diary-action]');if(!button)return;
    selected=day();
    render();
  });
  function connectionChanged(){days.clear();refresh();}
  return {mount,badge,reconcile,refresh,connectionChanged};
})();
