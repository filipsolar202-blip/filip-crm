const WorkDiary = (() => {
  const day = () => CrmWorkflow.day();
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
  let started=false, lastMonday='';
  function refresh(){
    if(document.hidden)return;
    const monday=CrmAnniversaries.monday();
    if(monday!==lastMonday){lastMonday=monday;if(reconcile(state))persist();}
  }
  function start(){
    if(started)return;
    started=true;setInterval(refresh,60000);window.addEventListener('focus',refresh);
  }
  return {start,reconcile};
})();
