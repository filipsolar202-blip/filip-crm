(()=>{'use strict';const id=document.body.dataset.form,schema=InsuranceForms[id],$=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let request=new URLSearchParams(location.hash.slice(1)).get('request'),step=0,fields=Object.fromEntries(schema.fields.map(f=>[f.id,window.FormContext?.fields?.[f.id]||'']));
 if(window.FormContext?.brand==='mantra'){document.querySelector('header strong').textContent='FILIP CRM · Mantra';document.querySelector('footer').textContent=id.endsWith('-first')?'Mantra · '+schema.title:id==='consumer'?'Mantra · Podklady pro spotřebitelský úvěr':'Mantra · Filip Solár · Podklady pro kontrolu pojištění';}

 const short=id.endsWith('-first'), last=schema.steps.length-1;
 function control(f){const v=fields[f.id],label=esc(f.label)+(f.required?' *':'');if(f.type==='checks')return `<fieldset class="full"><legend>${label}</legend>${f.options.map(([k,l])=>`<label><input type="checkbox" data-field="${f.id}" value="${k}" ${v.split('|').includes(k)?'checked':''}>${esc(l)}</label>`).join('')}</fieldset>`;const c=f.type==='select'?`<select data-field="${f.id}"><option value="">Vyberte…</option>${f.options.map(([k,l])=>`<option value="${k}" ${v===k?'selected':''}>${esc(l)}</option>`).join('')}</select>`:f.type==='textarea'?`<textarea data-field="${f.id}" maxlength="4000">${esc(v)}</textarea>`:`<input data-field="${f.id}" type="${['email','tel'].includes(f.type)?f.type:'text'}" ${f.type==='number'?'inputmode="decimal"':f.type==='date'?'inputmode="numeric" placeholder="DD.MM.RRRR" maxlength="10"':'maxlength="500"'} value="${esc(f.type==='date'?InsuranceIntake.displayDate(v):v)}">`;return `<label class="${f.type==='textarea'?'full':''}">${label}${c}</label>`;}
 const value=f=>{const v=fields[f.id];return f.options?v.split('|').map(x=>f.options.find(([k])=>x===k)?.[1]||'').filter(Boolean).join(', '):f.type==='date'?InsuranceIntake.displayDate(v):v;};
 function budgetGroup(group){
  const selection=schema.fields.find(f=>f.id===group);
  const selected=fields[group].split('|');
  const choices=selection.options.map(([key,title])=>{
   const checked=selected.includes(key);
   const item=schema.fields.find(f=>f.id===group+'_'+key);
   return `<div><label><input type="checkbox" data-field="${group}" value="${key}" ${checked?'checked':''}>${esc(title)}</label>${checked&&item?control({...item,label:group==='incomeKinds'?'Čistá částka za měsíc (Kč)':'Částka za měsíc (Kč)'}):''}</div>`;
  }).join('');
  return `<fieldset><legend>${group==='incomeKinds'?'Čisté příjmy':'Výdaje domácnosti'}</legend><p>${esc(selection.label)}</p>${choices}</fieldset>`;
 }
 function budgetSummary(){
  const show=v=>v!==''&&v!=null?Number(v).toLocaleString('cs-CZ')+' Kč':'—';
  const base=fields.expenses,loans=fields.hasDebts==='no'?0:Number((fields.payments||'').replace(/\s/g,'').replace(',','.'));
  const all=base!==''&&(fields.hasDebts==='no'||fields.hasDebts==='yes'&&fields.payments)&&Number.isFinite(loans)?Number(base)+loans:'';
  return 'Čisté příjmy: '+show(fields.income)+' · Výdaje včetně splátek: '+show(all);
 }
 function render(){document.title=schema.title+' · FILIP CRM';$('title').textContent=schema.title;$('stepTitle').textContent=schema.steps[step];$('progress').style.width=((step+1)/schema.steps.length*100)+'%';$('counter').textContent='Krok '+(step+1)+' z '+schema.steps.length;$('fields').innerHTML=!short&&step===last?`<dl>${schema.fields.filter(f=>InsuranceIntake.active(f,fields)&&(f.step!==-1||fields[f.id])).map(f=>`<dt>${esc(f.label)}</dt><dd>${esc(value(f)||'Neuvedeno')}</dd>`).join('')}</dl><p class="note">${esc(schema.documents)}</p>`:`<div class="grid">${schema.fields.filter(f=>f.step===step&&InsuranceIntake.active(f,fields)).map(control).join('')}</div>`;if(id==='consumer'&&step===2){
  const debts=schema.fields.filter(f=>['hasDebts','payments'].includes(f.id)&&InsuranceIntake.active(f,fields)).map(control).join('');
  $('fields').innerHTML='<div class="grid">'+budgetGroup('incomeKinds')+budgetGroup('expenseKinds')+debts+'</div><p id="budgetSummary"></p>';
 }
 if($('budgetSummary'))$('budgetSummary').textContent=budgetSummary();
 if(step===last&&!short)$('fields').insertAdjacentHTML('beforeend',FormContext.returnGuide());
 if(short)FirstFormExamples.show(id,step,fields);$('back').hidden=step===0;$('next').textContent=step===last?(FormContext.direct?FormContext.submitLabel:'Dokončit a stáhnout odpovědi'):'Pokračovat →';$('errors').hidden=true;}
 function errors(items){$('errors').hidden=false;$('errors').innerHTML=items.map(x=>'<p>'+esc(x.message)+'</p>').join('');$('errors').focus();}
 function save(ready){if(ready){const bad=InsuranceIntake.errors(id,fields);if(bad.length){step=schema.fields.find(f=>f.id===bad[0].id).step;render();errors(bad);return;}}const payload={type:id==='consumer'?'filip-consumer-intake':'filip-insurance-intake',version:1,formId:id,status:ready?'ready':'draft',createdAt:new Date().toISOString(),fields};if(request&&/^[a-f0-9-]{36}$/.test(request))payload.crmFormRequest=request;if(ready&&FormContext.direct)return FormContext.submit(payload,id);const name=(fields.clientName||'Bez-jmena').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'Bez-jmena';const d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),time=[d.getHours(),d.getMinutes(),d.getSeconds()].map(x=>String(x).padStart(2,'0')).join('-'),a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.href=u;a.download=name+'-'+id+'-'+(ready?'odpovedi':'rozpracovane')+'-'+date+'-'+time+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);$('status').textContent=ready?'Odpovědi jsou stažené. Přiložte tento JSON k e-mailu poradci a zprávu odešlete. Samotné stažení nic neodeslalo.':'Rozpracované odpovědi jsou stažené. Příště je načtěte tlačítkem Načíst rozpracované.';}
 $('fields').addEventListener('input',e=>{const el=e.target,f=schema.fields.find(f=>f.id===el.dataset.field);if(!f)return;if(f.type==='checks')fields[f.id]=[...document.querySelectorAll('input[data-field="'+f.id+'"]:checked')].map(x=>x.value).join('|');else if(f.type==='date'){const n=el.value.replace(/\D/g,'').slice(0,8),pos=el.selectionStart??el.value.length,before=el.value.slice(0,pos).replace(/\D/g,'').length;el.value=[n.slice(0,2),n.slice(2,4),n.slice(4)].filter(Boolean).join('.');let c=0,k=0;while(c<el.value.length&&k<before){if(/\d/.test(el.value[c]))k++;c++;}el.setSelectionRange(c,c);fields[f.id]=InsuranceIntake.isoDate(el.value);}else fields[f.id]=el.value;if(id==='consumer'&&step===2){
  if(['incomeKinds','expenseKinds'].includes(f.id)){
   let keys=fields[f.id].split('|').filter(Boolean);
   if(el.checked)keys=el.value==='none'?['none']:keys.filter(k=>k!=='none');
   fields[f.id]=keys.join('|');
   for(const [key] of f.options)if(!keys.includes(key)&&key!=='none')fields[f.id+'_'+key]='';
  }
  if(f.id==='hasDebts'&&el.value==='no'){fields.payments='';fields.balance='';}
  InsuranceIntake.updateBudget(fields);
  if($('budgetSummary'))$('budgetSummary').textContent=budgetSummary();
 }if(id==='investment-first'&&step===0)FirstFormExamples.savings(fields);});
 $('fields').addEventListener('change',e=>{if(e.target.tagName==='SELECT'||e.target.dataset.field==='floors'||schema.fields.some(f=>(f.show||[]).some(([key])=>key===e.target.dataset.field)))render();});
 $('next').onclick=()=>{if(step===last)return save(true);const bad=InsuranceIntake.errors(id,fields,step);if(bad.length)return errors(bad);step++;render();window.scrollTo({top:0,behavior:'smooth'});};$('back').onclick=()=>{step--;render();window.scrollTo({top:0,behavior:'smooth'});};$('draft').onclick=()=>save(false);$('load').onclick=()=>$('file').click();$('file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>150000)throw Error('Soubor je příliš velký.');const d=InsuranceIntake.parse(JSON.parse(await f.text()));if(d.formId!==id)throw Error('Soubor patří jinému typu formuláře.');if(request&&d.crmFormRequest&&request!==d.crmFormRequest)throw Error('Soubor patří k jinému odeslanému dotazníku. Otevřete původní odkaz od poradce.');request=request||d.crmFormRequest;fields=d.fields;step=0;render();$('status').textContent='Odpovědi načteny.';}catch(err){errors([{message:err.message}]);}finally{e.target.value='';}};render();})();
