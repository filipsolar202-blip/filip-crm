// One annual investment review per client. Reading the schedule never creates tasks.
window.InvestmentService = (() => {
  function anniversary(date, years = 1) {
    if (!date) return '';
    const year = Number(date.slice(0,4)) + years;
    const candidate = year + date.slice(4);
    return investmentSettlementDate(candidate) || year + '-02-28';
  }

  function purchases(asOf) {
    return portfolioReadMemo('service-purchases:' + asOf, () => {
      const byClient = new Map();
      function include(id, area, row, rawDate) {
        if (!id || !['investice','fki'].includes(area) || row.deletedAt || row.portfolioReplacedBy ||
            row._investmentExcluded || row._fkiExcluded || row.portfolioPending) return;
        const key = String(id);
        if (!byClient.has(key)) byClient.set(key, {});
        const first = byClient.get(key), date = investmentSettlementDate(rawDate);
        if (date && date <= asOf && (!first[area] || date < first[area])) first[area] = date;
      }
      for (const r of state.investmentRecords || []) {
        if (!invIsWithdrawal(r) && !isPensionReportItem(r) && !isPensionReportItem({product:r['Typ produktu']})) include(portfolioRecordClientId(r), investmentRecordArea(r), r,
          investmentSettlementInfo(r, investmentRecordArea(r), 'record').purchaseDate);
      }
      for (const r of state.investmentSnapshots || []) {
        if (!isPensionReportItem(r)) include(r.clientId, 'investice', r, r.purchaseDate || r.paymentDate);
      }
      for (const s of state.contracts || []) if (!isPensionReportItem(s)) include(s.clientId, areaForContract(s), s, s.purchaseDate || s.paymentDate);
      for (const d of state.deals || []) {
        if (!d.hidden) include(d.clientId, areaForDeal(d), d, d.purchaseDate || d.paymentDate);
      }
      return byClient;
    });
  }

  function schedule(c, asOf = CrmWorkflow.day()) {
    const first = purchases(asOf).get(String(c.id)), saved = c.investmentService;
    if (!first && !saved) return null;
    const area = first?.fki ? 'fki' : 'investice', purchase = first?.[area] || '';
    const last = saved?.last || '';
    // A first FKI purchase starts a new cycle even after a classic investment review.
    const base = last > purchase ? last : purchase;
    const override = saved?.area === area ? saved.next || '' : '';
    return {area, purchase, last, next: override || anniversary(base), override};
  }

  const topics = {
    investment: {label:'Servis investice', years:1, field:'investmentService'},
    pension: {label:'Servis penze', years:1, field:'pensionService'},
    life: {label:'Servis život', years:4, field:'lifeService'}
  };

  function otherProducts(day) {
    return portfolioReadMemo('service-products:'+day, () => {
      const byClient = new Map();
      function add(id, topic, row, rawDate) {
        if (!id || row.deletedAt || row.portfolioReplacedBy || row.portfolioPending) return;
        const key = String(id), dates = byClient.get(key) || {};
        const date = investmentSettlementDate(rawDate);
        if (!(topic in dates)) dates[topic] = '';
        if (date && date <= day && (!dates[topic] || date < dates[topic])) dates[topic] = date;
        byClient.set(key, dates);
      }
      const excludedContracts = new Set(), excludedDeals = new Set();
      for (const r of state.contracts || []) {
        if (r.deletedAt || r.portfolioReplacedBy || hasStatus(r,'nechce') || hasStatus(r,'vypoved') || hasStatus(r,'vypoved_pojistovna')) {
          excludedContracts.add(String(r.id));
          if (r.fromDealId) excludedDeals.add(String(r.fromDealId));
          continue;
        }
        if (areaForContract(r)==='penze' || isPensionReportItem(r))
          add(r.clientId,'pension',r,r.purchaseDate || r.paymentDate || r.effectiveDate);
        else if (r.type==='život') add(r.clientId,'life',r,r.signedDate || r.dealDate || r.effectiveDate);
      }
      for (const d of visibleDeals()) {
        if (excludedContracts.has(String(d.contractId)) || excludedDeals.has(String(d.id))) continue;
        if (areaForDeal(d)==='penze') add(d.clientId,'pension',d,d.purchaseDate || d.paymentDate || d.effectiveDate);
        else if (norm(d.category)==='zivotni pojisteni') add(d.clientId,'life',d,d.replacementSignedDate || d.date);
      }
      for (const r of state.investmentSnapshots || [])
        if (isPensionReportItem(r)) add(r.clientId,'pension',r,r.purchaseDate || r.paymentDate);
      for (const r of state.investmentRecords || [])
        if (!invIsWithdrawal(r) && (isPensionReportItem(r) || isPensionReportItem({product:r['Typ produktu']})))
          add(portfolioRecordClientId(r),'pension',r,investmentSettlementInfo(r,'penze','record').purchaseDate);
      return byClient;
    });
  }

  function schedules(c, day = CrmWorkflow.day()) {
    const investment = schedule(c,day), result = investment ? [{...investment,topic:'investment'}] : [];
    const dates = otherProducts(day).get(String(c.id)) || {};
    for (const topic of ['pension','life']) {
      const config = topics[topic], saved = c[config.field];
      if (!(topic in dates) && !saved) continue;
      const purchase = dates[topic] || '', last = saved?.last || '';
      result.push({topic,area:topic,purchase,last,next:saved?.next || anniversary(last > purchase ? last : purchase,config.years)});
    }
    return result;
  }

  const serviceOrder = {fki:0, pension:1, investice:2, life:3};
  function compareServices(a,b) {
    return (serviceOrder[a?.area] ?? 4) - (serviceOrder[b?.area] ?? 4)
      || (a?.next || '').localeCompare(b?.next || '');
  }
  function serviceLabel(s) {
    return s.area === 'fki' ? 'Servis FKI' : topics[s.topic].label;
  }

  function directoryDue(day) {
    return withPortfolioReadContext(() => {
      const due = new Map();
      for (const c of state.clients) {
        if (c.deletedAt) continue;
        const rows = schedules(c,day).filter(s=>s.next && s.next<=day).sort(compareServices);
        if (rows.length) due.set(String(c.id),rows);
      }
      return due;
    });
  }

  const label = date => date ? liquidity_fmtDate(date) : 'Neuvedeno';
  function card(c, onlyTopic) {
    return withPortfolioReadContext(()=>schedules(c).sort(compareServices)).filter(s=>!onlyTopic || s.topic===onlyTopic).map(s=>`<div class="mini-card toolbar"><div><b>${serviceLabel(s)}</b><div>Poslední schůzka · ${s.last ? label(s.last) : 'Zatím neevidována'} &nbsp; Další servis · <b>${s.next ? label(s.next) : 'Doplnit termín'}</b></div></div><button class="btn slim" onclick="InvestmentService.open(${Number(c.id)},'${s.topic}')">Upravit servis</button></div>`).join('');
  }

  function dashboard() {
    const el = byId('investmentServiceDue');
    if (!el) return;
    const day = CrmWorkflow.day();
    const clients = withPortfolioReadContext(() => state.clients.filter(c=>!c.deletedAt)
      .map(c=>({c,s:schedule(c,day)})).filter(x=>x.s));
    const due = clients.filter(x=>x.s.next && x.s.next<=day)
      .sort((a,b)=>compareServices(a.s,b.s)||clientName(a.c).localeCompare(clientName(b.c),'cs'));
    const missing = clients.filter(x=>!x.s.next).sort((a,b)=>clientName(a.c).localeCompare(clientName(b.c),'cs'));
    function group(key,title,rows) {
      if (!rows.length) return '';
      const expanded = el.querySelector('[data-service-group="'+key+'"]')?.open;
      return `<details class="mini-card" data-service-group="${key}" ${expanded?'open':''}><summary><strong>${title}</strong> <span class="badge ${key==='due'?'orange':''}">${rows.length}</span></summary>${rows.map(({c,s})=>`<div class="product-row"><span><b>${esc(clientName(c))}</b>${s.next?' · '+label(s.next):''}</span><button class="btn slim" onclick="InvestmentService.open(${Number(c.id)})">Upravit servis</button></div>`).join('')}</details>`;
    }
    el.hidden = !due.length && !missing.length;
    el.innerHTML = group('due','Připravit investiční servis',due) + group('missing','Doplnit termín investičního servisu',missing);
  }

  function open(id, topic = 'investment') {
    const c = findClient(id), s = c && withPortfolioReadContext(()=>schedules(c).find(row=>row.topic===topic));
    if (!s) return;
    const {years,field} = topics[topic];
    crmExtraModal('investmentServiceModal',serviceLabel(s)+' · '+clientName(c),
      `<p>${s.purchase ? (topic==='life'?'Sjednání pojištění':topic==='pension'?'Začátek penzijního produktu':'První nákup '+(s.area==='fki'?'FKI':'investice'))+' · '+label(s.purchase) : 'Výchozí datum chybí. Termín můžeš zadat ručně.'}</p>
      <form><div class="form-grid"><label class="field">Poslední proběhlá schůzka<input type="date" name="last" max="${CrmWorkflow.day()}" value="${s.last}"></label>
      <label class="field">Další servis<input type="date" name="next" value="${s.next}"></label></div>
      <p class="note">Po zadání proběhlé schůzky se další termín posune o ${years===4?'čtyři roky':'rok'}. Podle dohody s klientem ho můžeš změnit.</p>
      <button type="submit" class="btn primary">Uložit servis</button></form>`);
    const form = byId('investmentServiceModal').querySelector('form'), {last,next} = form.elements;
    last.oninput = () => {next.value = anniversary(last.value > s.purchase ? last.value : s.purchase,years);};
    form.onsubmit = event => {
      event.preventDefault();
      if (last.value && next.value && next.value <= last.value) {alert('Další servis musí být po poslední schůzce.');return;}
      const automatic = anniversary(last.value > s.purchase ? last.value : s.purchase,years);
      const old = c[field], updated = c.updatedAt;
      c[field] = {area:s.area,last:last.value,next:next.value===automatic?'':next.value,updatedAt:new Date().toISOString()};
      c.updatedAt = c[field].updatedAt;
      if (!persist()) {
        if (old) c[field]=old; else delete c[field];
        c.updatedAt=updated;return;
      }
      closeModal('investmentServiceModal');renderActiveView();saveToast('Servis uložen');
    };
  }
  function merge(target, source) {
    for (const {field} of Object.values(topics)) {
      const incoming = source?.[field];
      if (target && incoming?.updatedAt && (!target[field] || incoming.updatedAt > target[field].updatedAt))
        target[field] = structuredClone(incoming);
    }
  }
  return {schedule,directoryDue,topics,compareServices,serviceLabel,card,dashboard,open,merge};
})();
