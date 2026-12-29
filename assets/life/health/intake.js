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
    return editionFor(key,edition).questions.filter(q=>groups[q.group] && (!q.when || yes(q.when)));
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
