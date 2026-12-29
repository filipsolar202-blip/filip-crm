(() => {
  const params=new URLSearchParams(location.hash.slice(1)), key=params.get('insurer'), scope=params.get('scope');
  if(params.get('interactive')!=='1' || !Object.hasOwn(HealthQuestions,key)) return;
  const get=id=>document.getElementById(id), form=get('interactive'), status=get('status');
  const preview=key==='shared' && params.get('preview')==='1';
  if(!preview && (!FormContext.direct || params.has('meeting') || !(Number(params.get('expires'))>Date.now()))) return;
  const template=form.cloneNode(true);
  const primary=form.querySelector('button.primary');
  function preparePerson(form,profile,member){
    const get=id=>form.querySelector('[data-part="'+id+'"]') || document.getElementById(id);
    if(member)form.elements.birth.required=true;
    const fields=['name','age','sex','height','weight','doctor','work','sport'];
    if(key==='shared'){fields.push('birth','doctorContact');get('healthBirth').hidden=false;}
    function person(){
      const p=Object.fromEntries(fields.map(k=>[k,form.elements[k].disabled?'':form.elements[k].value.trim()]));
      const range=params.get(+p.age<15?'nnChild':'nnTeen');
      if(key==='shared' && p.age!=='' && +p.age<18 && range)p.nnMinorScope=range;
      return p;
    }
    const answers={};
    get('insurer').textContent=HealthForms[key].name;
    if (HealthForms[key].file) get('source').href=HealthForms[key].file;
    else get('source').hidden=true;
    get('edition').textContent=HealthQuestions[key].version;
    get('instructions').textContent='Vyplňte údaje za jednu pojištěnou osobu. U kladné odpovědi se otevřou doplňující otázky. Odpovědi projde váš poradce.';
    form.hidden=false;
    if(key==='koop') get('instructions').textContent+=' U kladných zdravotních odpovědí pojišťovna požaduje také lékařskou zprávu. Její předání s vámi domluví poradce.';
    if(key==='shared')get('instructions').textContent='U každé oblasti zvolte Ne, pokud se vás nic z uvedeného netýká. Po volbě Ano doplňte příslušné otázky. Další pojištěnou osobu můžete přidat na konci.';
    const nn=key==='nn';
    get('nnProfile').hidden=!(nn || key==='shared');
    form.elements.doctor.required=true;
    if (key==='shared') {
      get('insurer').hidden=true;get('source').parentElement.hidden=true;get('doctorContactRow').hidden=false;form.elements.doctorContact.required=true;
    }
    const blocks=new Map();
    const groups=key==='shared'?HealthSections(get('questions'),new Map(HealthQuestions[key].questions.map(q=>[q.id,q])),update):null;
    let injuries;
    for(const q of HealthQuestions[key].questions) {
      const box=document.createElement('fieldset'), legend=document.createElement('legend');
      const smoking=key==='shared' && q.id==='smoke';
      legend.textContent=smoking?'Kouříte?':q.label;box.append(legend);
      if(q.hint){const hint=document.createElement('p');hint.textContent=q.hint;box.append(hint);}
      for(const [v,label] of [['no','Ne'],['yes','Ano']]){
        const wrap=document.createElement('label'),input=document.createElement('input');
        input.type='radio';input.name=q.id;input.value=v;input.required=true;
        wrap.append(input,' '+(smoking?(v==='yes'?'Kuřák':'Nekuřák'):label));box.append(wrap);
        input.onchange=()=>{answers[q.id]={value:v,detail:smoking && v==='yes'?'Kuřák':''};details.value='';if (q.id==='injury' && v==='yes') injuries.collect();update();};
      }
      const follow=document.createElement('div'), prompt=document.createElement('p'), details=document.createElement('textarea');
      prompt.style.whiteSpace='pre-line';prompt.textContent=q.prompt||'Popište obtíže nebo okolnosti, kdy nastaly, průběh léčby a současný stav.';
      details.setAttribute('aria-label','Podrobnosti k odpovědi · '+q.label);details.rows=3;details.maxLength=6000;details.required=true;
      details.oninput=()=>{answers[q.id].detail=details.value;};follow.append(prompt,details);box.append(follow);
      let history;
      if(key==='shared' && (/^child1[a-k]$/.test(q.id)||['childInjuryEffects','childOtherHistory','child4'].includes(q.id))){
        details.remove();prompt.remove();
        history=HealthChildHistory(follow,q.id,text=>{if(answers[q.id]?.value==='yes')answers[q.id].detail=text;});
      }
      if (key==='shared' && q.id==='injury') {
        details.remove();
        injuries=HealthInjuries(follow,text=>{if(answers.injury?.value==='yes') answers.injury.detail=text;});
      }
      const section=groups?.byQuestion.get(q.id);
      blocks.set(q.id,{box,follow,details,section,history});(smoking?get('habitsStart'):section?.body||get('questions')).append(box);
      if(smoking)get('habitsStart').prepend(box);
    }
    if(groups){
      const panels=[...get('questions').querySelectorAll(':scope > fieldset')];
      for(const box of panels){
        const habits=box.querySelector('[name=area_habits]');
        if(habits){get('habitsStart').append(box);continue;}
        const panel=document.createElement('details'),heading=document.createElement('summary'),progress=document.createElement('small');
        heading.append(box.querySelector('legend').textContent,progress);panel.append(heading);box.before(panel);panel.append(box);
        panel.className='health-panel';
        function refreshPanel(){
          panel.hidden=box.hidden;
          const pending=[...box.elements].filter(el=>el.willValidate && !el.validity.valid);
          progress.textContent=pending.length?'K vyplnění':'Vyplněno';
        }
        new MutationObserver(refreshPanel).observe(box,{attributes:true,subtree:true,attributeFilter:['disabled','hidden']});
        form.addEventListener('input',refreshPanel);
        refreshPanel();
      }
      form.addEventListener('invalid',e=>{const panel=e.target.closest('.health-panel');if(panel)panel.open=true;},true);
    }
    const pediatric=key==='shared' && HealthQuestions.shared.pediatric;
    const declarationText=form.elements.truth.closest('label').querySelector('span');
    const adultDeclaration=declarationText.textContent;
    const guidance=document.createElement('p');
    if(pediatric)get('questions').before(guidance);
    function update(){
      const active=new Set(HealthIntake.questions(key,scope,person(),answers).map(q=>q.id));
      groups?.refresh(active);
      for(const [id,{box,follow,details,section,history}] of blocks){
        box.disabled=box.hidden=!active.has(id) || !!section && section.choice!=='yes';
        if(box.hidden){if(id==='injury' && answers[id]?.value==='yes')injuries.reset();delete answers[id];box.querySelectorAll('input[type=radio]').forEach(i=>i.checked=false);details.value='';
          if(active.has(id) && section?.choice==='no')answers[id]={value:'no',detail:'',sectionNegative:true};
        }
        if(!box.hidden && answers[id]?.sectionNegative)delete answers[id];
        details.disabled=follow.hidden=answers[id]?.value!=='yes' || key==='shared' && id==='smoke';
        if(history){
          if(follow.hidden && !history.root.disabled)history.reset();
          history.root.disabled=follow.hidden;
          if(!follow.hidden)history.collect();
        }
        if(id==='injury') follow.querySelectorAll('input,select,button').forEach(el=>el.disabled=follow.hidden);
      }
      const eligible=HealthIntake.questions(key,scope,person(),answers);
      if(eligible.length!==active.size || eligible.some(q=>!active.has(q.id))){update();return;}
      const age=form.elements.age;
      if(pediatric){
        const known=/^\d{1,3}$/.test(age.value),child=known && Number(age.value)<18;
        form.elements.doctor.closest('label').firstChild.textContent=child?'Jméno dětského praktického lékaře':'Jméno praktického lékaře';
        const work=form.elements.work;
        work.closest('label').hidden=work.disabled=!known||child;
        const sport=form.elements.sport;
        sport.closest('label').hidden=sport.disabled=!known||Number(age.value)<3;
        const wording=(child?'Jako zákonný zástupce dítěte potvrzuji, že údaje uvádím za uvedené dítě. ':'')+adultDeclaration;
        if(declarationText.textContent!==wording){declarationText.textContent=wording;form.elements.truth.checked=false;}
        guidance.textContent=!known?'Pro výběr otázek doplňte datum narození nebo věk.':child?
          'Za dítě odpovídá rodič nebo zákonný zástupce. Popište zdravotní stav dítěte od narození.'+
            (person().nnMinorScope?' Rozsah vybral poradce podle návrhu NN.':''):'';
      }
      age.setCustomValidity(nn && age.value && (Number(age.value)<15)!==scope?.startsWith('child')?'Věk neodpovídá zvolené verzi NN. Požádejte poradce o správný odkaz.':'');
    }
    for(const k of fields) if(profile[k]!=null) form.elements[k].value=String(profile[k]).slice(0,500);
    function updateAge(){
      const birth=form.elements.birth.value;
      form.elements.age.readOnly=!!birth;
      if(!birth){form.elements.birth.setCustomValidity('');return;}
      const now=new Date(),dob=new Date(birth+'T12:00:00');
      const age=now.getFullYear()-dob.getFullYear()-Number(now.getMonth()<dob.getMonth() || now.getMonth()===dob.getMonth() && now.getDate()<dob.getDate());
      form.elements.age.value=age>=0 && age<=120?age:'';
      form.elements.birth.setCustomValidity(age>=0 && age<=120?'':'Zkontrolujte datum narození.');
    }
    if(key==='shared'){updateAge();form.elements.birth.onchange=()=>{updateAge();update();};}

    if(preview){get('instructions').textContent='Náhled dotazníku. Otázky si můžete vyzkoušet. Pro odeslání použijte osobní odkaz klienta.';}
    form.elements.age.oninput=form.elements.sex.onchange=update;update();
    if(typeof profile.smoker==='boolean' && HealthIntake.questions(key,scope,person(),answers).some(q=>q.id==='smoke')){
      form.querySelector('input[name=smoke][value='+(profile.smoker?'yes':'no')+']')?.click();
    }
    function collect(){
      if(!form.reportValidity() || !form.elements.truth.checked)return null;
      const declaration = {
        text: form.elements.truth.closest('label').querySelector('span').textContent,
        confirmedAt: new Date().toISOString()
      };
      const data={type:'life-health-answers',formId:'life-health',status:'ready',version:1,declaration,insurer:key,scope,edition:HealthQuestions[key].version,person:person(),answers:structuredClone(answers),consent:form.elements.consent.checked,crmFormRequest:params.get('request')};
      if(!HealthIntake.valid(data,{id:data.crmFormRequest,insurer:key,healthScope:scope})){status.textContent='Zkontrolujte údaje a doplňte podrobnosti ke kladným odpovědím.';return;}
      return data;
    }
    return collect;
  }
  function seedParam(name,fallback){
    try{return JSON.parse(params.get(name)) || fallback;}catch{return fallback;}
  }
  const people=[];
  const tabs=document.createElement('nav'),actions=document.createElement('div'),add=document.createElement('button');
  let serial=0;
  if(key==='shared'){
    tabs.className='person-tabs';tabs.setAttribute('aria-label','Pojištěné osoby');
    document.querySelector('h1').after(tabs);
    actions.className='actions';status.before(actions);
    add.type='button';add.textContent='Přidat další pojištěnou osobu';
    primary.type='button';actions.append(add,primary);primary.hidden=preview;
    primary.onclick=submit;
    add.onclick=()=>select(addPerson({},true));
  }
  function select(person){
    for(const entry of people){
      entry.form.hidden=entry!==person;
      entry.tab.setAttribute('aria-pressed',String(entry===person));
    }
  }
  function addPerson(profile,removable){
    const member=people.length>0, panel=member?template.cloneNode(true):form;
    const number=++serial;
    if(member){
      panel.id='health-person-'+number;
      for(const node of panel.querySelectorAll('[id]')){
        node.dataset.part=node.id;node.removeAttribute('id');
      }
      panel.querySelector('button.primary').remove();
      actions.before(panel);
    }
    const collect=preparePerson(panel,profile,member);
    const tab=document.createElement('button');
    const entry={form:panel,collect,tab};people.push(entry);
    panel.onsubmit=e=>{e.preventDefault();submit();};
    if(key==='shared'){
      tab.type='button';tab.dataset.userContent='';tab.setAttribute('aria-controls',panel.id);
      const rename=()=>{tab.textContent=panel.elements.name.value.trim()||'Pojištěná osoba '+number;};
      rename();panel.elements.name.addEventListener('input',rename);tabs.append(tab);
      tab.onclick=()=>select(entry);
      if(removable){
        const remove=document.createElement('button');
        remove.type='button';remove.textContent='Odebrat tuto osobu';panel.append(remove);
        remove.onclick=()=>{
          if(!confirm('Odebrat tuto osobu a její rozepsané odpovědi?'))return;
          people.splice(people.indexOf(entry),1);panel.remove();tab.remove();add.disabled=false;select(people[0]);
        };
      }
      add.disabled=people.length>=7;
    }
    return entry;
  }
  const first=addPerson(key==='shared'?seedParam('profile',{}):{},false);
  if(key==='shared'){
    const members=seedParam('members',[]);
    if(Array.isArray(members))for(const seed of members.slice(0,6))if(seed && typeof seed==='object')addPerson(seed,false);
    select(first);
  }
  async function submit(){
    if(preview || primary.disabled)return;
    const records=[];
    for(const entry of people){
      const invalid=entry.form.querySelector(':invalid');
      if(invalid)select(entry);
      const record=entry.collect();
      if(!record){select(entry);return;}
      records.push(record);
    }
    const [data,...additional]=records;
    if(additional.length)data.additionalPeople=additional;
    primary.disabled=true;
    try{
      if(await FormContext.submit(data,'life-health')){
        for(const entry of people)entry.form.hidden=true;
        actions.hidden=tabs.hidden=true;status.textContent='Odpovědi byly předány poradci.';
      }
    }finally{primary.disabled=false;}
  }
})();
