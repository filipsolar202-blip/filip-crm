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
  function badge(){
    const node=document.getElementById('diaryCount');
    if(!node)return;
    if(!timer){timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);}
    const today=day(), count=tasks(state).filter(a=>a.date===today&&!a.completed).length;
    byId('diaryTodayCount').textContent='Dnes zbývá: '+count;
    node.textContent=count;node.title='Dnes zbývá úkolů: '+count;
  }
  function taskItem(a){
    return '<label class="diary-entry"><input type="checkbox" data-diary-task="'+esc(String(a.id))+'" '+(a.completed?'checked disabled':'')+'><span>'+esc([a.time,a.calendarTitle||a.text||a.type||'Úkol'].filter(Boolean).join(' '))+'</span></label>';
  }
  function render(){
    const frame=byId('workCalendarFrame');
    if(!frame.hasAttribute('src'))frame.src=frame.dataset.src;
    selected=selected||day();
    byId('diaryDate').value=selected;
    const items=tasks(state).filter(a=>a.date===selected).sort((a,b)=>
      Number(!!a.completed)-Number(!!b.completed)||(a.time||'24:00').localeCompare(b.time||'24:00'));
    byId('diaryRemaining').textContent='Zbývá: '+items.filter(a=>!a.completed).length;
    byId('diaryBody').innerHTML=items.map(taskItem).join('')||'<p class="note">Na tento den nejsou naplánované žádné úkoly.</p>';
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
    selected=day();
    render();
  });
  return {mount,badge,reconcile,refresh};
})();
