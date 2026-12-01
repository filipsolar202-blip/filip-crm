/* Meeting records share the forecast collection's client mapping, backup and sync. */
const PortfolioMeetings = (() => {
  let session = null;
  const percent = n => n == null ? '—' : n.toLocaleString('cs-CZ',{maximumFractionDigits:2})+' %';
  const dateLabel = d => d ? dashboardDateText(d) : 'neurčeno';
  const records = id => (state.investmentForecasts || []).filter(r => r.type==='portfolioMeeting' && String(r.clientId)===String(id)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  function entry(c) {
    return `<button class="btn primary" onclick="PortfolioMeetings.open(${Number(c.id)})">Porovnat investiční portfolio</button>`;
  }
  function history(c) {
    const rows=records(c.id);
    if(!rows.length)return '';
    return '<div class="forecast-list">'+rows.map(r=>`<div class="product-row"><div><b>${esc(r.name)}</b> · ${esc(dateLabel(r.date))} · ${esc(r.status)}<br>Další kontakt · ${esc(dateLabel(r.contactDate))}</div><button class="btn slim" onclick="PortfolioMeetings.detail(${Number(r.id)})">Záznam schůzky</button></div>`).join('')+'</div>';
  }
  function reset(){
    session=null;
    const panel=byId('meetingPanel');if(panel)panel.hidden=true;
    byId('scenarioClient').disabled=false;
  }
  function open(id){
    openInvestmentScenarioModal(id,'Investice');
    session={id,rates:new Map()};
    byId('scenarioClient').disabled=true;
    byId('meetingPanel').hidden=false;
    render();
  }
  function data(){
    const before=scenario_currentPositions();
    const remaining=scenario_remainingPositions(before,investmentScenario.dispositions||{});
    const additions=[...investmentScenario.rows,...scenario_transferRows()];
    function position(r,added){
      const key=r.positionId || r.proposalRowId || r.key;
      const fv=liquidity_findFundValue(String(r.area||'').toLowerCase(),String(r.key||'').replace(/^(Investice|FKI)\|/,''),r.isin);
      const raw=r.sourceType==='external'?r.expectedRate:(fv.expectedRate??fv.expectedYield??fv.modelRate??fv.rate);
      const numeric=raw==null||String(raw).trim()===''?NaN:Number(String(raw).replace(',','.'));
      const rate=session.rates.has(key)?session.rates.get(key):Number.isFinite(numeric)?numeric:null;
      return {key,name:r.product||r.name||'Investice',manager:r.company||'',amount:scenario_n(added?r.amount:r.current),monthly:scenario_n(r.monthly),rate,liquidity:r.liquidity||'',topup:scenario_n(r.topupAmount),year:scenario_n(r.topupYear)};
    }
    return {before:before.map(r=>position(r,false)),after:[...remaining.map(r=>position(r,false)),...additions.map(r=>position(r,true))]};
  }
  function metrics(rows){
    let capital=0,monthly=0,covered=0,result=0,liquid=0,unknown=0;
    const managers=new Map();
    for(const r of rows){
      capital+=r.amount;monthly+=r.monthly;
      if(r.rate!=null){covered+=r.amount;result+=r.amount*r.rate/100;}
      if(/^(několik dnů|do měsíce|do 30 dn[íů]|ihned)$/i.test(r.liquidity))liquid+=r.amount;
      else if(!/^(do 6 měsíců|do roka|1–3 roky|3–5 let|5\+ let)$/i.test(r.liquidity))unknown+=r.amount;
      if(r.manager)managers.set(r.manager,(managers.get(r.manager)||0)+r.amount);
    }
    const largest=[...managers].sort((a,b)=>b[1]-a[1])[0];
    return {capital,monthly,covered,result:covered?result:null,rate:covered?100*result/covered:null,coverage:capital?100*covered/capital:null,liquid,unknown,largest:largest&&capital?largest[0]+' · '+percent(100*largest[1]/capital):'—'};
  }
  function allocation(d){
    const groups=new Map();
    for(const side of ['before','after'])for(const r of d[side]){
      const key=r.manager||'Neuvedený správce';
      if(!groups.has(key))groups.set(key,{before:0,after:0});
      groups.get(key)[side]+=r.amount;
    }
    const rows=[...groups].sort((a,b)=>b[1].after-a[1].after);
    const max=Math.max(1,...rows.flatMap(([,v])=>[v.before,v.after]));
    const bar=(n,color)=>`<div style="width:${100*n/max}%;height:5px;background:${color};border-radius:4px"></div>${money(n)}`;
    return rows.length?'<h4>Rozložení podle správce</h4><div class="table-wrap"><table style="width:100%"><thead><tr><th>Správce</th><th>Dnes</th><th>Po změně</th></tr></thead><tbody>'+rows.map(([name,v])=>`<tr><td>${esc(name)}</td><td>${bar(v.before,'#869aad')}</td><td>${bar(v.after,'#147d83')}</td></tr>`).join('')+'</tbody></table></div>':'';
  }
  function comparison(d){
    const a=metrics(d.before),b=metrics(d.after);
    const rows=[['Hodnota portfolia',money(a.capital),money(b.capital)],['Pravidelné vklady za měsíc',money(a.monthly),money(b.monthly)],['Modelový výnos p.a.',percent(a.rate),percent(b.rate)],['Modelový výsledek za rok',a.result==null?'—':money(a.result),b.result==null?'—':money(b.result)],['Podíl portfolia se zadaným výnosem',percent(a.coverage),percent(b.coverage)],['Dostupné do 30 dnů dle známých údajů',money(a.liquid),money(b.liquid)],['Dostupnost neurčena',money(a.unknown),money(b.unknown)],['Největší známý správce',a.largest,b.largest]];
    const delta=a.result!=null&&b.result!=null?'<p><b>Rozdíl modelového ročního výsledku · '+money(b.result-a.result)+'</b> ('+decimal(b.rate-a.rate)+' p. b.)</p>':'';
    return '<div class="table-wrap"><table><thead><tr><th>Ukazatel</th><th>Dnes</th><th>Po změně</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+delta+allocation(d)+'<p class="note">Roční model používá pouze částky se zadaným výnosem a nezahrnuje budoucí vklady. Výsledek závisí na předpokladech a výnos není garantovaný.</p>';
  }
  function render(){
    if(!session||String(scenario_selected()?.id)!==String(session.id))return;
    const d=data();
    const unique=[...new Map([...d.before,...d.after].map(r=>[r.key,r])).values()];
    session.keys=unique.map(r=>r.key);
    byId('meetingMetrics').innerHTML=comparison(d);
    byId('meetingRates').innerHTML=unique.map((r,i)=>`<label class="field">${esc(r.name)} · % p.a.<input type="number" step="any" value="${r.rate??''}" placeholder="Nezadáno" onchange="PortfolioMeetings.rate(${i},this)"></label>`).join('');
  }
  function rate(i,input){
    if(!input.checkValidity())return input.reportValidity();
    session.rates.set(session.keys[i],input.value===''?null:input.valueAsNumber);
    byId('meetingMetrics').innerHTML=comparison(data());
  }
  function finish(){
    if(!session)return;
    crmExtraModal('meetingFinish','Výsledek schůzky',`<form onsubmit="event.preventDefault();PortfolioMeetings.save()"><div class="form-grid"><label class="field">Stav<select id="meetingStatus"><option>K rozhodnutí</option><option>Domluveno</option></select></label><label class="field">Datum schůzky<input type="date" id="meetingDate" value="${today()}" required></label><label class="field full">Shrnutí pro klienta<textarea id="meetingAgreement" required></textarea></label><label class="field">Další krok<input id="meetingNext"></label><label class="field">Ozvat se dne<input type="date" id="meetingContact"></label><label><input id="meetingTask" type="checkbox"> Přidat termín do úkolů</label><label class="field full">Interní poznámka<textarea id="meetingPrivate"></textarea></label></div><button class="btn primary">Uložit výsledek schůzky</button></form>`);
  }
  function save(){
    const c=scenario_selected();
    if(!session||String(c?.id)!==String(session.id))return;
    const contactDate=val('meetingContact'),task=byId('meetingTask').checked;
    if(task&&!contactDate)return alert('Pro vytvoření úkolu vyber datum dalšího kontaktu.');
    const agreement=val('meetingAgreement').trim();if(!agreement)return alert('Doplň shrnutí schůzky.');
    const variant=investmentScenario.variants.find(v=>v.id===investmentScenario.activeVariantId);
    const r={id:uid(),syncId:crypto.randomUUID(),clientId:c.id,type:'portfolioMeeting',createdAt:new Date().toISOString(),date:val('meetingDate'),name:val('scenarioForecastName')||'Porovnání portfolia',variant:variant?.name||'Varianta',scenario:structuredClone({years:val('scenarioYears'),rows:investmentScenario.rows,dispositions:investmentScenario.dispositions||{}}),client:clientName(c),brand:CrmLife.brand(c),status:val('meetingStatus'),agreement,next:val('meetingNext'),contactDate,internal:val('meetingPrivate'),...data()};
    state.investmentForecasts.push(r);
    let aid;
    if(task){aid=uid();state.activities.push({id:aid,clientId:c.id,recordKind:'activity',type:'Telefon',text:r.next||'Ozvat se k investičnímu portfoliu',date:contactDate,completed:false,createdAt:today()});}
    if(!persist()){state.investmentForecasts=state.investmentForecasts.filter(x=>x.syncId!==r.syncId);if(aid)state.activities=state.activities.filter(x=>x.id!==aid);persist();return;}
    closeModal('meetingFinish');closeModal('investmentScenarioModal');reset();renderClientDetail();detail(r.id);
  }
  function summary(r){
    const positions=list=>list.map(x=>`<tr><td>${esc(x.name)}<br><small>${esc(x.manager)}</small></td><td>${money(x.amount)}</td><td>${money(x.monthly)}</td><td>${percent(x.rate)}</td><td>${esc(x.liquidity||'Neuvedeno')}${x.topup?' · Dokup v roce '+num(x.year)+': '+money(x.topup):''}</td></tr>`).join('');
    return `<p>${esc(r.client)} · ${esc(dateLabel(r.date))} · ${esc(r.variant)} · ${esc(r.status)}</p>${comparison(r)}<h3>Shrnutí schůzky</h3><p style="white-space:pre-wrap">${esc(r.agreement)}</p>${r.next?'<p>Další krok · '+esc(r.next)+'</p>':''}${r.contactDate?'<p>Další kontakt · '+esc(dateLabel(r.contactDate))+'</p>':''}${[['Dnes',r.before],['Po změně',r.after]].map(([label,list])=>`<h3>${label}</h3><div class="table-wrap"><table><thead><tr><th>Investice</th><th>Hodnota</th><th>Vklad / měsíc</th><th>Model p.a.</th><th>Dostupnost</th></tr></thead><tbody>${positions(list)}</tbody></table></div>`).join('')}`;
  }
  function get(id){return state.investmentForecasts.find(r=>r.type==='portfolioMeeting'&&Number(r.id)===id);}
  function detail(id){
    const r=get(id);if(!r)return;
    crmExtraModal('meetingDetail',r.name,`<div class="actions"><button class="btn" onclick="PortfolioMeetings.output(${id},false)">Stáhnout HTML pro klienta</button><button class="btn" onclick="PortfolioMeetings.output(${id},true)">Tisk / uložit PDF</button></div>${summary(r)}${r.internal?'<h3>Interní poznámka</h3><p>'+esc(r.internal)+'</p>':''}`);
  }
  function output(id,print){
    const r=get(id);if(!r)return;
    const mantra=r.brand==='mantra';
    const html=`<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.name)}</title><style>body{font:16px/1.5 system-ui;color:#203446;max-width:920px;margin:auto;padding:32px}header{font-weight:bold;border-bottom:3px solid ${mantra?'#db1989':'#169fb5'};padding-bottom:12px;color:${mantra?'#27218b':'#12486a'}}table{border-collapse:collapse;width:100%}td,th{padding:8px;text-align:left;border-bottom:1px solid #d5dfe6}.note,small{color:#526372}.table-wrap{overflow:auto}@media print{body{padding:0;font-size:10pt}tr{break-inside:avoid}h3{break-after:avoid}.table-wrap{overflow:visible}}</style><header>${mantra?'Mantra':'FairLife · Filip Solár'}</header><h1>${esc(r.name)}</h1>${summary(r)}</html>`;
    if(!print)return downloadHtmlFile(html,'porovnani-portfolia-'+r.date+'.html');
    const page=window.open('','_blank');if(!page)return alert('Pro tisk povol otevření nového okna.');page.opener=null;page.document.write(html);page.document.close();page.focus();page.print();
  }
  return {entry,history,open,reset,render,rate,finish,save,detail,output,metrics};
})();
