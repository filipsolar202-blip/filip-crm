window.InsuranceIntake=(()=>{
 const active=(f,d)=>(f.show||[]).every(([k,v])=>Array.isArray(v)?v.includes(d[k]):String(d[k]||'').split('|').includes(v))&&(!/^floorArea[2-4]$/.test(f.id)||Number(d.floors)>=Number(f.id.slice(-1)));
 const number=v=>Number(String(v).replace(/\s/g,'').replace(',','.'));
 const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 function errors(formId,d,step=null){const schema=InsuranceForms[formId],out=[];for(const f of schema.fields){if(step!==null&&f.step!==step||!active(f,d))continue;const v=d[f.id]||'';if(f.required&&!v.trim())out.push({id:f.id,message:'Doplňte: '+f.label});if(!v)continue;if(v.length>4000)out.push({id:f.id,message:f.label+': text je příliš dlouhý.'});if(f.type==='number'&&(!Number.isFinite(number(v))||number(v)<0||number(v)>1e12))out.push({id:f.id,message:f.label+': zadejte nezáporné číslo.'});if(f.count&&!/^\d{1,3}$/.test(v))out.push({id:f.id,message:f.label+' Zadejte počet celým číslem.'});if(f.type==='date'&&!validDate(v))out.push({id:f.id,message:f.label+': zadejte platné datum DD.MM.RRRR.'});if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))out.push({id:f.id,message:'Opravte e-mail.'});if(formId==='consumer'&&f.type==='checks'&&v.split('|').includes('none')&&v!=='none')out.push({id:f.id,message:'Vyberte položky, nebo pouze možnost Žádné.'});if(f.options&&!v.split('|').every(x=>f.options.some(([k])=>k===x)))out.push({id:f.id,message:f.label+': neplatná možnost.'});}if(formId==='travel'&&(step===null||step===1)&&validDate(d.departure)&&validDate(d.returnDate)&&d.returnDate<d.departure)out.push({id:'returnDate',message:'Návrat musí být nejdříve v den odjezdu.'});return out;}
 function updateBudget(fields){
  for(const [group,total] of [['incomeKinds','income'],['expenseKinds','expenses']]){
   const selected=(fields[group]||'').split('|').filter(Boolean);
   if(!selected.length){fields[total]='';continue;}
   const amounts=selected.filter(key=>key!=='none').map(key=>fields[group+'_'+key]);
   fields[total]=amounts.every(v=>v?.trim()&&Number.isFinite(number(v)))?String(Math.round(amounts.reduce((sum,v)=>sum+number(v),0)*100)/100):'';
  }
 }
 function parse(value){if(!value||value.type!==(value.formId==='consumer'?'filip-consumer-intake':'filip-insurance-intake')||value.version!==1||!InsuranceForms[value.formId]||!['ready','draft'].includes(value.status)||!value.fields||Array.isArray(value.fields))throw Error('Neplatný pojistný dotazník.');if(JSON.stringify(value).length>150000)throw Error('Soubor je příliš velký.');const fields={};for(const f of InsuranceForms[value.formId].fields){const v=value.fields[f.id]??'';if(typeof v!=='string'||v.length>4000)throw Error('Neplatný údaj: '+f.label);fields[f.id]=v;}if(value.formId==='consumer'){
  for(const [group,total] of [['incomeKinds','income'],['expenseKinds','expenses']]){
   if(!(group in value.fields)&&fields[total]){fields[group]=number(fields[total])===0?'none':'other';if(fields[group]==='other')fields[group+'_other']=fields[total];}
  }
  updateBudget(fields);
 }if(value.status==='ready'&&errors(value.formId,fields).length)throw Error(errors(value.formId,fields)[0].message);return {type:value.type,version:1,formId:value.formId,status:value.status,fields,createdAt:String(value.createdAt||''),...(value.crmFormRequest?{crmFormRequest:String(value.crmFormRequest)}:{})};}
 const displayDate=v=>validDate(v)?v.split('-').reverse().join('.'):v;
 const isoDate=v=>/^\d{2}\.\d{2}\.\d{4}$/.test(v)?v.split('.').reverse().join('-'):v;
 return {active,errors,updateBudget,parse,displayDate,isoDate};
})();
