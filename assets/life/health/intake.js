window.HealthIntake = (() => {
  const scopes = {
    base:'Od 15 let · pouze základní otázka podle krytí',
    short:'Od 15 let · základní otázka a otázky 1–4',
    full:'Od 15 let · celý dotazník',
    child:'Do 15 let · dětské otázky 1–6',
    childInfo:'Do 15 let · pouze údaje o pojištěném'
  };
  function editionFor(key,version) {
    let current=HealthQuestions[key];
    while (current && version!==undefined && current.version!==version) current=current.previous;
    return current || null;
  }
  function questions(key,scope,person,answers,edition) {
    const yes = id => answers[id]?.value === 'yes';
    const adult = ['base','short','full'].includes(scope);
    const extended = adult && (scope==='full' || yes('base') || HealthQuestions.nn.questions.some(q=>q.group==='adult1' && yes(q.id) && scope!=='base'));
    const groups = key==='nn' ? {base:adult,adult1:adult&&(scope!=='base'||yes('base')),adult2:extended,child1:scope==='child',insurance:true}
      : {insurance:key==='shared',general:true,medical:true,drugs:yes('drugs'),baby:person.age!=='' && Number(person.age)<3,female:person.sex==='female',male:person.sex==='male'};
    const schema=editionFor(key,edition);
    if(schema.pediatric){
      if(!/^\d{1,3}$/.test(person.age))return [];
      const age=Number(person.age),range=person.nnMinorScope;
      if(age<18 && ((age<15 && ['child','childInfo'].includes(range)) || (age>=15 && ['base','short','full'].includes(range)))){
        const nnAnswers=Object.fromEntries(Object.entries(answers).map(([id,a])=>[id.replace(/^nnMinor_/,''),a]));
        const ids=new Set(questions('nn',range,person,nnAnswers).map(q=>q.group==='child1'?q.id:'nnMinor_'+q.id));
        return schema.questions.filter(q=>ids.has(q.id));
      }
      if(age<18)return schema.questions.filter(q=>q.group==='pediatric' || (q.group==='baby' && Number(person.age)<3));
    }
    return schema.questions.filter(q=>!q.id.startsWith('nnMinor_') && groups[q.group] && (!q.when || yes(q.when)));
  }
  function valid(a,r) {
    if (!a || a.type!=='life-health-answers' || a.version!==1 || a.formId!=='life-health' || a.status!=='ready' || a.consent!==true ||
        a.crmFormRequest!==r.id || a.insurer!==r.insurer || !Object.hasOwn(HealthQuestions,a.insurer) || typeof a.edition!=='string' || !editionFor(a.insurer,a.edition) ||
        a.scope!==r.healthScope || !a.person || !a.answers || typeof a.answers!=='object' || Array.isArray(a.answers)) return false;
    if (a.insurer==='shared' && (a.scope!=='standard' || !a.declaration?.text || !Number.isFinite(Date.parse(a.declaration.confirmedAt)))) return false;
    if(a.additionalPeople!==undefined && (a.insurer!=='shared'|| !Array.isArray(a.additionalPeople) || a.additionalPeople.length>6 ||
      !a.additionalPeople.every(member=>member && member.additionalPeople===undefined && member.edition===a.edition && valid(member,r))))return false;
    const p=a.person;
    if (!['name','age','sex','height','weight','doctor','work','sport'].every(k=>typeof p[k]==='string' && p[k].length<=500) ||
        !p.name.trim() || !/^\d{1,3}$/.test(p.age) || +p.age>120 || !['male','female'].includes(p.sex) ||
        !(+p.height>0 && +p.height<=300 && +p.weight>0 && +p.weight<=700)) return false;
    if(editionFor(a.insurer,a.edition).doctorContactRequired && (!p.doctor.trim() || typeof p.doctorContact!=='string' || !p.doctorContact.trim() || p.doctorContact.length>500))return false;
    if(a.insurer==='nn' && (!Object.hasOwn(scopes,a.scope) || a.scope.startsWith('child')!==(Number(p.age)<15))) return false;
    const active=questions(a.insurer,a.scope,p,a.answers,a.edition);
    return Object.keys(a.answers).length===active.length && active.every(q=>{
      const v=a.answers[q.id];
      return v && ['yes','no'].includes(v.value) && typeof v.detail==='string' && v.detail.length<=6000 &&
        (v.value==='yes' ? !!v.detail.trim() : v.detail==='');
    });
  }
  return {questions,valid,scopes};
})();
