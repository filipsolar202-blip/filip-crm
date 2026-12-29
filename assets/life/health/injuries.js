window.HealthInjuries = function(container, onChange) {
  const regions = ['Hlava a krk','Trup a orgány','Páteř a záda','Horní končetina','Dolní končetina','Celé tělo / otrava','Jiná oblast'];
  const rows = document.createElement('div');
  const controls = [];
  function button(text, action) {
    const b = document.createElement('button');
    b.type='button'; b.textContent=text; b.onclick=action;
    return b;
  }
  function collect() {
    onChange(controls.map((row,index)=>'Úraz '+(index+1)+'\n'+row.map(({name,input})=>name+' – '+input.value.trim()).join('\n')).join('\n\n'));
  }
  function add() {
    const box=document.createElement('fieldset'), legend=document.createElement('legend'), fields=[];
    legend.textContent='Údaje o úrazu'; box.append(legend);
    function field(name, choices) {
      const label=document.createElement('label'), input=document.createElement(choices?'select':'input');
      if(choices) for(const [index,text] of ['Vyberte',...choices].entries()) input.add(new Option(text,index?text:''));
      else input.maxLength=350;
      input.required=true;label.append(name,input);box.append(label);fields.push({name,input});
      input.addEventListener('input',collect);
      return input;
    }
    const region=field('Oblast těla',regions);
    const map=document.createElementNS('http://www.w3.org/2000/svg','svg');
    map.setAttribute('viewBox','0 0 100 170'); map.setAttribute('width','90'); map.setAttribute('aria-hidden','true');
    const shapes=['M40 17a10 10 0 1 0 20 0a10 10 0 1 0 -20 0','M36 35Q50 29 64 35L61 87H39Z','M47 36H53V86H47Z','M33 35L40 40L23 92L16 88ZM67 35L60 40L77 92L84 88Z','M38 89H62L67 158H58L50 108L42 158H33Z'];
    shapes.forEach((shape,i)=>{
      const part=document.createElementNS(map.namespaceURI,'path');part.setAttribute('d',shape);part.style.cursor='pointer';
      part.onclick=()=>{region.value=regions[i];region.dispatchEvent(new Event('input'));}; map.append(part);
    });
    function paint(){Array.from(map.children).forEach((part,i)=>part.setAttribute('fill',region.value===regions[i]?'#155888':i===2?'#8aadc0':'#c6dae4'));}
    region.addEventListener('input',paint);paint();box.insertBefore(map,box.children[1]);
    field('Která část těla a jaký druh poranění?');
    field('Strana',['Levá','Pravá','Obě','Netýká se']);
    field('Kdy se úraz stal? Uveďte data, případně přibližné období.');
    const count=field('Počet výskytů');count.type='number';count.min='1';count.step='1';
    field('Jak dlouho trvala léčba včetně rehabilitace? Pokud ještě probíhá, uveďte to.');
    field('Byla při poranění kloubu provedena punkce (odsátí tekutiny)?',['Ano','Ne','Nevím','Netýká se']);
    field('Pokud léčba pokračuje, užíváte při ní léky na ředění krve?',['Ano','Ne','Nevím','Léčba již skončila']);
    field('Zůstaly trvalé následky?',['Ano','Ne','Dosud nelze určit']);
    field('Jak probíhala léčba a kdy byly poslední obtíže? Uveďte léky a dávky, pohotovost či hospitalizaci, absenci v práci, operaci, plánované kontroly a následky.');
    const remove=button('Odebrat tento úraz',()=>{if(controls.length===1)return;controls.splice(controls.indexOf(fields),1);box.remove();collect();});
    box.append(remove);controls.push(fields);rows.append(box);collect();
  }
  container.append(rows,button('Přidat další úraz',add));add();
  return {collect,reset(){controls.length=0;rows.replaceChildren();add();}};
};
