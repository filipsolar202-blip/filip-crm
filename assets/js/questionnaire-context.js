/* Personal link context stays in the URL fragment, never in the HTTP request. */
window.FormContext=(()=>{
 const params=new URLSearchParams(location.hash.slice(1));let raw=window.__FORM_CONTEXT__||{};
 try{const encoded=params.get('context');if(encoded&&encoded.length<24000)raw=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))));}catch{}
 const fields={};for(const key of ['clientName','email','phone','address','birth','insurer','contractNumber','bankAccount','accountOwner','taxCountry'])if(typeof raw.fields?.[key]==='string')fields[key]=raw.fields[key].slice(0,500);
 const meeting=params.get('meeting')==='1'&&window.parent!==window;
 const tone=raw.tone==='informal'?'informal':'formal',brand=raw.brand==='mantra'?'mantra':'fairlife';
 document.documentElement.dataset.brand=brand;
 const pairs={'Vyčkejte':'Vyčkej','Zvládnete':'Zvládneš','Podporujete':'Podporuješ','Utrácíte':'Utrácíš','Chtěli':'Chtěl/a','Přišli':'Přišel/přišla','Udělali':'Udělal/a','Domluvte':'Domluv','Vydáte':'Vydáš','O vás':'O tobě','o vás':'o tobě','U vás':'U tebe','u vás':'u tebe','S vámi':'S tebou','s vámi':'s tebou','Pracujete':'Pracuješ','Cestujete':'Cestuješ','Řídíte':'Řídíš','Vlastníte':'Vlastníš','Pobíráte':'Pobíráš','Platíte':'Platíš','Splácíte':'Splácíš','Žijete':'Žiješ','Plánujete':'Plánuješ','Chováte':'Chováš','Bydlíte':'Bydlíš','Využíváte':'Využíváš','Požadujete':'Požaduješ','Věnujete':'Věnuješ','Ukládejte':'Ukládej','Otevřete':'Otevři','Klepněte':'Klepni','Projděte':'Projdi','Vyplňte':'Vyplň','Používejte':'Používej','Zkontrolujte':'Zkontroluj','Zvolte':'Zvol','Klikněte':'Klikni','Stáhněte':'Stáhni','Načtěte':'Načti','Přiložte':'Přilož','Odpovězte':'Odpověz','Odešlete':'Odešli','Ověřte':'Ověř','Předejte':'Předej','Vraťte':'Vrať','Neposílejte':'Neposílej','Přidejte':'Přidej','Nezapomeňte':'Nezapomeň','Napište':'Napiš','Neodečítejte':'Neodečítej','Představte':'Představ','Vyberte':'Vyber','Doplňte':'Doplň','Ponechte':'Ponech','Nechte':'Nech','Potvrďte':'Potvrď','Uveďte':'Uveď','Uvádějte':'Uváděj','Posílejte':'Posílej','Zašlete':'Zašli','Zadejte':'Zadej','Pokračujte':'Pokračuj','Použijte':'Použij','Obraťte':'Obrať','Máte':'Máš','Nemáte':'Nemáš','Chcete':'Chceš','Můžete':'Můžeš','Nemůžete':'Nemůžeš','Musíte':'Musíš','Nemusíte':'Nemusíš','Víte':'Víš','Nevíte':'Nevíš','Potřebujete':'Potřebuješ','Dostali':'Dostal/a','Jste':'Jsi','Nejste':'Nejsi','Budete':'Budeš','Vaše':'Tvoje','Vaši':'Tvoji','Vaší':'Tvojí','Vašem':'Tvém','Vašich':'Tvých','Vašeho':'Tvého','Vašemu':'Tvému','Váš':'Tvůj','Vám':'Ti','Vás':'Tebe','Vy':'Ty','Jistí':'jistý/á'};
 const mapping=new Map();for(const [a,b] of Object.entries(pairs)){mapping.set(a,b);mapping.set(a.toLowerCase(),b.toLowerCase());}
 const pattern=new RegExp('(?<![\\p{L}])('+[...mapping.keys()].sort((a,b)=>b.length-a.length).join('|')+')(?![\\p{L}])','gu');
 const text=s=>tone==='informal'?String(s).replace(pattern,x=>mapping.get(x)):String(s);
 function apply(){if(tone!=='informal')return;const roots=document.querySelectorAll('#clientHelp,h1,h2,h3,h4,label,legend,button,summary,.note,.muted,.hint,.q-hint,[role="status"],#heading,#status,#errors,.error,.notice,.lead,.sub,.help,.intro p');for(const root of roots){if(root.closest('.report-approved,[data-user-content]'))continue;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(n.parentElement.closest('textarea,input,script,style,[data-user-content]'))continue;const value=text(n.data);if(value!==n.data)n.data=value;}}}
 const advisor=typeof raw.advisor==='string'&&raw.advisor.trim()?raw.advisor.trim().slice(0,100):brand==='mantra'?'poradce z Mantra finance':'Filip Solár';
 const followUp=(tone==='informal'?'Ozve se ti ':'Ozve se vám ')+advisor+'.';
 function welcome(){
  const name=fields.clientName||raw.lifeSeed?.['adults.0.name'];
  const panel=document.createElement('section'),title=document.createElement('strong'),detail=document.createElement('div');
  panel.dataset.userContent='';panel.style.cssText='max-width:980px;box-sizing:border-box;margin:16px auto;padding:16px 20px;border-radius:14px;background:#ecf8f3;color:#144b40';
  title.textContent=typeof name==='string'&&name.trim()?'Dotazník vyplňuje '+name.trim():(tone==='informal'?'Vítej v dotazníku':'Vítejte v dotazníku');
  const prefilled=Object.values(fields).some(Boolean)||Object.values(raw.lifeSeed||{}).some(v=>v!=='');
  detail.textContent=(prefilled?(tone==='informal'?'Předvyplněné údaje můžeš upravit. ':'Předvyplněné údaje můžete upravit. '):'')+(tone==='informal'?'Po odeslání odpovědí se ti ozve ':'Po odeslání odpovědí se vám ozve ')+advisor+'.';
  if(meeting)detail.textContent='Společné vyplnění. Na konci společně zkontrolujte odpovědi a uložte je do CRM.';
  panel.append(title,detail);
  const header=document.querySelector('header');
  if(header)header.after(panel);else document.body.prepend(panel);
 }
 function start(){welcome();if(meeting){const help=document.getElementById('clientHelp');if(help)help.hidden=true;}if(params.has('signature')){const help=document.getElementById('clientHelp');if(help)help.innerHTML='<summary>Jak předat odpovědi</summary><p>Po vyplnění použijte tlačítko Předat vyplněný dotazník poradci a vyčkejte na potvrzení.</p>';}if(fields.contractNumber){const note=document.createElement('p');note.className='note';note.textContent='Ke smlouvě: '+[fields.insurer,fields.contractNumber].filter(Boolean).join(' · ');(document.querySelector('main')||document.body).prepend(note);}apply();let queued=false;new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;apply();});}}).observe(document.body,{childList:true,subtree:true,characterData:true});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
 const direct=meeting||params.has('signature')&&params.has('expires')&&params.has('request');
 const submitLabel=meeting?'Zkontrolovat a uložit do CRM':'Předat vyplněný dotazník poradci';
 let sending=false, previous=null;
 async function submit(data,formId){
  if(sending)return;
  sending=true;
  const request=params.get('request');
  const answer={...data,crmFormRequest:request};
  if(meeting){
   try{await window.parent.CrmForms.reviewMeeting(window,answer,formId);}
   catch(error){alert(error.message||'Odpovědi se nepodařilo předat ke kontrole.');}
   finally{sending=false;}
   return;
  }
  const fingerprint=JSON.stringify({...answer,createdAt:null,submittedAt:null});
  if(previous?.fingerprint!==fingerprint)previous={fingerprint,body:JSON.stringify({data:answer,formId,expires:Number(params.get('expires')),signature:params.get('signature')})};
  const dialog=document.createElement('dialog'),message=document.createElement('p'),close=document.createElement('button');
  dialog.append(message,close);document.body.append(dialog);close.textContent='Zavřít';close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();message.textContent='Předávám odpovědi poradci…';dialog.showModal();
  try{
   const response=await fetch('https://script.google.com/macros/s/AKfycbykeXduh895EDXk_vHTZicTvGEYWfPjfgGpKK4CZNZl9hkC1Sh9X5-NoLWtFGnuaUBf/exec',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:previous.body,signal:AbortSignal.timeout(60000)});
   const receipt=await response.json();
   if(!response.ok||receipt.ok!==true||receipt.request!==request)throw Error(receipt.error||'Příjem se nepodařilo potvrdit.');
   const title=document.createElement('h2');title.textContent='Děkujeme za vyplnění!';
   dialog.style.cssText='max-width:min(420px,85vw);text-align:center;border:0;border-radius:20px;padding:32px;color:'+(brand==='mantra'?'#202478':'#174d70');
   dialog.prepend(title);message.textContent='Dotazník byl doručen poradci. '+followUp;return true;
  }catch(error){message.textContent='Předání není potvrzené. '+(error.message||'')+' Odpovědi jsou stále ve formuláři. Zkuste předání znovu.';}
  finally{sending=false;}
 }
 function returnGuide(){
  if(meeting)return '<p>Na konci potvrďte uložení odpovědí na kartu klienta.</p>';
  if(direct)return '<p>Odpovědi předáte přímo poradci tlačítkem na konci dotazníku.</p>';
  const email=brand==='mantra'?'filip.solar@mantra-finance.cz':'f.solar@fair-life.cz';
  const steps=tone==='informal'?['Stáhni hotové odpovědi tlačítkem na této stránce. Soubor JSON najdeš ve Stažených souborech.','Otevři e-mail pro poradce','Přilož stažený soubor pomocí sponky a zprávu odešli.']:['Stáhněte hotové odpovědi tlačítkem na této stránce. Soubor JSON najdete ve Stažených souborech.','Otevřete e-mail pro poradce','Přiložte stažený soubor pomocí sponky a zprávu odešlete.'];
  return `<section class="return-guide"><h3>Jak odeslat odpovědi poradci</h3><ol><li>${steps[0]}</li><li>${steps[1]} · <a href="mailto:${email}?subject=Vypln%C4%9Bn%C3%BD%20dotazn%C3%ADk">${email}</a>.</li><li>${steps[2]}</li></ol></section>`;
 }
 const documents=Array.isArray(raw.documents)?raw.documents.filter(x=>['identity','statements','source'].includes(x)):[];return {advisor,direct,submit,submitLabel,returnGuide,fields,tone,brand,text,documents,lifeSeed:raw.lifeSeed,lifeRef:typeof raw.lifeRef==='string'&&raw.lifeRef.length<=100?raw.lifeRef:null};
})();
