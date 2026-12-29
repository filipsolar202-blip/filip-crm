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
    const shapes=[
      'M40 17C40 3 60 3 60 17Q60 24 55 27L55 32H45V27Q40 24 40 17Z',
      'M44 31Q50 35 56 31Q65 32 68 39L62 58Q57 69 62 81Q50 88 38 81Q43 69 38 58L32 39Q35 33 44 31Z',
      'M48 38Q50 36 52 38L52 76Q50 82 48 76Z',
      'M33 37Q27 39 25 52L20 72L13 90Q11 97 15 98Q20 97 22 90L31 74L39 49ZM67 37Q73 39 75 52L80 72L87 90Q89 97 85 98Q80 97 78 90L69 74L61 49Z',
      'M38 81Q50 86 62 81Q65 95 61 113L60 130L62 154Q68 163 58 162L54 159L51 130L50 104L48 132L45 159L42 162Q32 163 38 154L39 130L37 112Q33 95 38 81Z'
    ];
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
