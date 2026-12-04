'use strict';
const field=id=>document.getElementById(id);
const money=n=>Math.round(n).toLocaleString('cs-CZ')+' Kč';
const colors=['#154467','#3798af','#c18b38','#65977c'];
const names=['Vložím sám','Přidá zaměstnavatel','Přidá stát','Modelové zhodnocení'];
const invite=new URLSearchParams(location.hash.slice(1));
if(invite.has('age')){field('age').value=invite.get('age');field('ageHint').hidden=true;}
field('age').addEventListener('input',()=>field('ageHint').hidden=true);
function project(age,own,firm,rate,pension){
  const grant=pension||own<500?0:Math.min(340,Math.floor(own*.2));
  const monthly=Math.pow(1+rate/100,1/12),points=[[0,0,0,0]];
  let balance=0;
  for(let m=1;m<=(65-age)*12;m++){
    balance=balance*monthly+own+firm+grant;
    if(m%12===0)points.push([own*m,firm*m,grant*m,balance-(own+firm+grant)*m]);
  }
  return points;
}
function draw(){
  const age=Number(field('age').value),own=Number(field('own').value),firm=Number(field('firm').value);
  field('assumptions').textContent=money(own)+' měsíčně · '+field('rate').selectedOptions[0].textContent;
  field('results').hidden=!field('inputs').checkValidity();
  if(field('results').hidden)return;
  const points=project(age,own,firm,Number(field('rate').value),field('pension').checked);
  const last=points.at(-1),sum=last.reduce((a,b)=>a+b,0);
  field('total').textContent=money(sum);field('start').textContent=age+' let';
  field('legend').innerHTML=names.map((label,i)=>'<span style="--ink:'+colors[i]+'">'+label+'<b>'+money(last[i])+'</b></span>').join('');
  const canvas=field('chart'),w=canvas.clientWidth,h=canvas.clientHeight,scale=window.devicePixelRatio||1;
  canvas.width=w*scale;canvas.height=h*scale;
  const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
  const x=i=>i*w/(points.length-1),y=(i,k)=>h-points[i].slice(0,k).reduce((a,b)=>a+b,0)*h/(sum||1);
  colors.forEach((color,k)=>{
    ctx.beginPath();points.forEach((v,i)=>i?ctx.lineTo(x(i),y(i,k+1)):ctx.moveTo(0,y(0,k+1)));
    for(let i=points.length-1;i>=0;i--)ctx.lineTo(x(i),y(i,k));
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  });
}
field('inputs').oninput=draw;field('inputs').onsubmit=e=>e.preventDefault();window.addEventListener('resize',draw);draw();
const button=field('callback'),statusLine=field('status');
async function signal(kind){
  const request=invite.get(kind),formId='dps-'+kind;
  const data={formId,crmFormRequest:request,status:'submitted'};
  const response=await fetch('https://script.google.com/macros/s/AKfycbykeXduh895EDXk_vHTZicTvGEYWfPjfgGpKK4CZNZl9hkC1Sh9X5-NoLWtFGnuaUBf/exec',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({data,formId,expires:Number(invite.get(kind+'Exp')),signature:invite.get(kind+'Sig')}),signal:AbortSignal.timeout(35000)});
  const receipt=await response.json();if(!response.ok||receipt.ok!==true||receipt.request!==request)throw Error();
}
if(['visit','call'].every(k=>invite.get(k)&&invite.get(k+'Sig')&&Number(invite.get(k+'Exp'))>Date.now())){
  button.hidden=false;
  statusLine.textContent='Filip uvidí otevření osobního odkazu. Zadané částky zůstanou ve vašem zařízení.';
  let busy=false,visited=false;
  async function visit(){if(document.hidden||visited||busy)return;busy=true;try{await signal('visit');visited=true;}catch{}finally{busy=false;}}
  document.addEventListener('visibilitychange',visit);window.addEventListener('online',visit);field('inputs').addEventListener('change',visit);visit();
  button.onclick=async()=>{button.disabled=true;try{await signal('call');statusLine.textContent='Děkuji. Žádost jsem přijal a zavolám vám na číslo, které u vás eviduji. Filip';}catch{statusLine.textContent='Přijetí žádosti se nepodařilo potvrdit. Zkuste to znovu nebo odpovězte na e-mail.';button.disabled=false;}};
}else statusLine.textContent='Pro osobní konzultaci mi napište na f.solar@fair-life.cz.';
