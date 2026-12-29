// A "No" applies only to questions eligible for this person at the time of answering.
window.HealthSections = function(root,questions,update){
  const byQuestion=new Map(), sections=[];
  for(const [id,title,summary,ids] of HealthSections.groups){
    const box=document.createElement('fieldset'),legend=document.createElement('legend'),prompt=document.createElement('p'),body=document.createElement('div');
    box.className='health-area';
    legend.textContent=title;prompt.textContent=summary;box.append(legend);
    const line=document.createElement('div'),state=document.createElement('span');
    line.className='area-line';state.className='area-state';
    for(const [style,text] of [['pending','K vyplnění'],['complete','Vyplněno']]){
      const label=document.createElement('span');label.className=style;label.textContent=text;state.append(label);
    }
    line.append(prompt);box.append(line);
    const scope=document.createElement('details'),caption=document.createElement('summary'),list=document.createElement('ul');
    caption.textContent='Co do této oblasti patří';scope.append(caption,list);box.append(scope);
    const section={box,prompt,summary,scope,list,body,choice:'',active:[],radios:[]};
    for(const [value,text] of [['no','Ne'],['yes','Ano']]){
      const label=document.createElement('label'),radio=document.createElement('input');
      radio.type='radio';radio.name='area_'+id;radio.value=value;radio.required=true;
      radio.onchange=()=>{section.choice=value;update();};label.append(radio,' '+text.toUpperCase());line.append(label);section.radios.push(radio);
    }
    line.append(state);
    for(const key of ids.split(' '))byQuestion.set(key,section);
    box.append(body);root.append(box);sections.push(section);
  }
  function refresh(active){
    for(const section of sections){
      const ids=[...active].filter(id=>byQuestion.get(id)===section);
      if((section.choice==='no' && ids.some(id=>!section.active.includes(id))) || !ids.length){
        section.choice='';section.radios.forEach(r=>r.checked=false);
      }
      if(ids.join()!==section.active.join()){
        const labels=ids.map(id=>questions.get(id).label);
        section.list.replaceChildren(...labels.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
        section.prompt.textContent=labels.length===1?labels[0]:section.summary;
        section.scope.hidden=labels.length<=1;
        section.active=ids;
      }
      section.box.disabled=section.box.hidden=!ids.length;
      section.body.hidden=section.choice!=='yes';
      if(section.choice==='no')section.scope.open=false;
    }
  }
  return {byQuestion,refresh};
};

HealthSections.groups=[
    ['conditions','Nemoci a zdravotní potíže','Má nebo měla pojištěná osoba onemocnění, obtíže či neobjasněné příznaky? Patří sem i duševní zdraví, zrak, sluch, změna hmotnosti a vrozené vady.',
      'k1a k1b k1c k1d k1e k1f k2a k2b k2c k2d k2e k2f k2g k2h k2i k2j k2k k3c defect weightLoss immune ent stroke bp lipids asthma sleepApnea child1b child1c child1d child1e child1f child1g child1h child1i child1j child1k child4 childOtherHistory childDevelopment nnMinor_adult1b nnMinor_adult1c nnMinor_adult1d nnMinor_adult1e nnMinor_adult1f nnMinor_adult1g nnMinor_adult1h nnMinor_adult1i nnMinor_adult1j nnMinor_adult1k nnMinor_adult9'],
    ['injuries','Úrazy a pohyb','Prodělala úraz, má po něm následky nebo měla potíže s pohybem, zády, svaly či klouby?',
      'injury k1g child1a childInjuryEffects nnMinor_adult1a nnMinor_adult3'],
    ['care','Léky, vyšetření a léčba','Užívá či užívala léky, byla odborně vyšetřována, sledována, hospitalizována či operována? Čeká na vyšetření, výsledek nebo zákrok?',
      'k3a medication monitoring exams hospital surgery child2 child3 child6 nnMinor_adult2 nnMinor_adult5 nnMinor_adult8'],
    ['habits','Alkohol a návykové látky','Týká se vás pití alkoholu, užívání jiných návykových látek nebo dřívější závislost?',
      'alcohol drugs cannabis otherDrugs dependence nnMinor_adult7'],
    ['history','Rodinná anamnéza a okolnosti narození','Vyskytla se v rodině sledovaná nemoc nebo nastaly komplikace v těhotenství, při narození či po něm?',
      'family early birthWeight child5'],
    ['insurance','Omezení a pojištění','Týká se jí pracovní neschopnost, změněná pracovní schopnost, invalidita, průkaz ZTP, žádost o plnění, jiné pojištění nebo dřívější posouzení, odmítnutí či ukončení pojištění?',
      'k3b incapacity claimHistory adult6 parallelInsurance allianzPreassessment nnMinor_base nnMinor_adult4 nnMinor_adult6 nnMinor_other']
  ];
