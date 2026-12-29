// Keep each condition and its treatment together in the CRM's readable answer.
window.HealthChildHistory = function(container,id,onChange){
  const injury=id==='childInjuryEffects', defect=id==='child4';
  const noun=injury?'úraz':defect?'vrozenou nebo získanou vadu':'onemocnění nebo potíž';
  const root=document.createElement('fieldset'),title=document.createElement('legend'),rows=document.createElement('div'),items=[];
  title.textContent='Podrobnosti';root.append(title,rows);container.append(root);
  function button(label,fn){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
  }
  function collect(){
    const text=items.map((item,i)=>[String(i+1)+'. '+item.main.value.trim(),...item.fields.filter(f=>f.box.checked).map(f=>f.label+' · '+f.detail.value.trim())].join('\n')).join('\n\n');
    items[0]?.main.setCustomValidity(text.length>6000?'Zkraťte souhrn této odpovědi na 6 000 znaků.':'');
    onChange(text);
  }
  function add(){
    const row=document.createElement('div'),label=document.createElement('label'),main=document.createElement('textarea');
    label.textContent=injury?'Druh úrazu, místo na těle a strana, rok a trvalý následek':defect?'Popište vadu a případnou léčbu':'Diagnóza nebo popis potíží, období od–do a současný stav';
    main.required=true;main.maxLength=2000;main.rows=2;main.oninput=collect;label.append(main);row.append(label);
    const item={main,fields:[]};items.push(item);
    const prompts=[
      ['Opakovaný výskyt','Kdy se potíže opakovaly a kolikrát?'],
      ['Léky','Názvy léků a období užívání. Uveďte i užívání při potížích. Pokud název neznáte, napište to.'],
      ['Pravidelné sledování','Jméno lékaře, pracoviště, adresa a četnost kontrol.'],
      ['Odborné vyšetření','Vyšetření za posledních 10 let a plánovaná či doporučená vyšetření. Uveďte druh, důvod, měsíc a rok.'],
      ['Hospitalizace','Pobyty za posledních 10 let a plánované či doporučené pobyty. Uveďte důvod, pracoviště a období.'],
      ['Operace','Provedené, plánované či doporučené operace. Uveďte druh výkonu a termín.']
    ];
    if(!defect){
      const help=document.createElement('p');help.textContent='Zaškrtněte vše, co s tím souvisí. Více léků nebo vyšetření můžete vypsat pod sebe.';row.append(help);
      for(const [text,hint] of prompts){
        if(injury && text==='Opakovaný výskyt')continue;
        const line=document.createElement('label'),box=document.createElement('input'),more=document.createElement('label'),detail=document.createElement('textarea');
        box.type='checkbox';line.append(box,' '+text);more.textContent=hint;detail.rows=2;detail.maxLength=1500;detail.required=true;more.append(detail);
        detail.disabled=more.hidden=true;
        box.onchange=()=>{detail.disabled=more.hidden=!box.checked;if(!box.checked)detail.value='';collect();};detail.oninput=collect;
        row.append(line,more);item.fields.push({label:text,box,detail});
      }
    }
    if(items.length>1)row.append(button('Odebrat položku',()=>{items.splice(items.indexOf(item),1);row.remove();collect();}));
    rows.append(row);collect();
  }
  root.append(button('Přidat další '+noun,add));add();
  return {root,collect,reset(){items.length=0;rows.replaceChildren();add();}};
};
