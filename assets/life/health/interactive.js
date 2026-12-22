(() => {
  const params=new URLSearchParams(location.hash.slice(1)), key=params.get('insurer'), scope=params.get('scope');
  if(params.get('interactive')!=='1' || !Object.hasOwn(HealthQuestions,key)) return;
  const get=id=>document.getElementById(id), form=get('interactive'), status=get('status');
  if(!FormContext.direct || params.has('meeting') || !(Number(params.get('expires'))>Date.now())) return;
  const fields=['name','age','sex','height','weight','doctor','work','sport'];
  const person=()=>Object.fromEntries(fields.map(k=>[k,form.elements[k].value.trim()]));
  const answers={};
  get('insurer').textContent=HealthForms[key].name;
  get('source').href=HealthForms[key].file;
  get('edition').textContent=HealthQuestions[key].version;
  get('instructions').textContent='Vyplňte údaje za jednu pojištěnou osobu. U kladné odpovědi se otevřou doplňující otázky. Odpovědi projde váš poradce.';
  form.hidden=false;
  if(key==='koop') get('instructions').textContent+=' U kladných zdravotních odpovědí pojišťovna požaduje také lékařskou zprávu. Její předání s vámi domluví poradce.';
  const nn=key==='nn';
  get('nnProfile').hidden=!nn;
  form.elements.doctor.required=true;
  const blocks=new Map();
  for(const q of HealthQuestions[key].questions) {
    const box=document.createElement('fieldset'), legend=document.createElement('legend');
    legend.textContent=q.label;box.append(legend);
    if(q.hint){const hint=document.createElement('p');hint.textContent=q.hint;box.append(hint);}
    for(const [v,label] of [['no','Ne'],['yes','Ano']]){
      const wrap=document.createElement('label'),input=document.createElement('input');
      input.type='radio';input.name=q.id;input.value=v;input.required=true;
      wrap.append(input,' '+label);box.append(wrap);
      input.onchange=()=>{answers[q.id]={value:v,detail:''};details.value='';update();};
    }
    const follow=document.createElement('div'), prompt=document.createElement('p'), details=document.createElement('textarea');
    prompt.style.whiteSpace='pre-line';prompt.textContent=q.prompt||'Popište obtíže nebo okolnosti, kdy nastaly, průběh léčby a současný stav.';
    details.setAttribute('aria-label','Podrobnosti k odpovědi · '+q.label);details.rows=3;details.maxLength=6000;details.required=true;
    details.oninput=()=>{answers[q.id].detail=details.value;};follow.append(prompt,details);box.append(follow);
    blocks.set(q.id,{box,follow,details});get('questions').append(box);
  }
  function update(){
    const active=new Set(HealthIntake.questions(key,scope,person(),answers).map(q=>q.id));
    for(const [id,{box,follow,details}] of blocks){
      box.disabled=box.hidden=!active.has(id);
      if(box.hidden){delete answers[id];box.querySelectorAll('input').forEach(i=>i.checked=false);details.value='';}
      details.disabled=follow.hidden=answers[id]?.value!=='yes';
    }
    const age=form.elements.age;
    age.setCustomValidity(nn && age.value && (Number(age.value)<15)!==scope?.startsWith('child')?'Věk neodpovídá zvolené verzi NN. Požádejte poradce o správný odkaz.':'');
  }
  form.elements.age.oninput=form.elements.sex.onchange=update;update();
  form.onsubmit=async e=>{
    e.preventDefault();
    const data={type:'life-health-answers',formId:'life-health',status:'ready',version:1,insurer:key,scope,edition:HealthQuestions[key].version,person:person(),answers:structuredClone(answers),consent:form.elements.consent.checked,crmFormRequest:params.get('request')};
    if(!HealthIntake.valid(data,{id:data.crmFormRequest,insurer:key,healthScope:scope})){status.textContent='Zkontrolujte údaje a doplňte podrobnosti ke kladným odpovědím.';return;}
    const button=form.querySelector('button');button.disabled=true;
    try{if(await FormContext.submit(data,'life-health')){form.hidden=true;status.textContent='Odpovědi byly předány poradci.';}}finally{button.disabled=false;}
  };
})();
