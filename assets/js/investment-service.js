// One annual investment review per client. Reading the schedule never creates tasks.
window.InvestmentService = (() => {
  function anniversary(date) {
    if (!date) return '';
    const year = Number(date.slice(0,4)) + 1;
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
        if (!invIsWithdrawal(r) && !isPensionReportItem(r)) include(portfolioRecordClientId(r), investmentRecordArea(r), r,
          investmentSettlementInfo(r, investmentRecordArea(r), 'record').purchaseDate);
      }
      for (const r of state.investmentSnapshots || []) {
        if (!isPensionReportItem(r)) include(r.clientId, 'investice', r, r.purchaseDate || r.paymentDate);
      }
      for (const s of state.contracts || []) include(s.clientId, areaForContract(s), s, s.purchaseDate || s.paymentDate);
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

  const label = date => date ? liquidity_fmtDate(date) : 'Neuvedeno';
  function card(c) {
    const s = schedule(c);
    if (!s) return '';
    return `<div class="mini-card toolbar"><div><b>Investiční servis</b><div>Poslední schůzka · ${s.last ? label(s.last) : 'Zatím neevidována'} &nbsp; Další servis · <b>${s.next ? label(s.next) : 'Chybí datum nákupu'}</b></div></div><button class="btn slim" onclick="InvestmentService.open(${Number(c.id)})">Upravit servis</button></div>`;
  }

  function dashboard() {
    const el = byId('investmentServiceDue');
    if (!el) return;
    const day = CrmWorkflow.day();
    const clients = withPortfolioReadContext(() => state.clients.filter(c=>!c.deletedAt)
      .map(c=>({c,s:schedule(c,day)})).filter(x=>x.s));
    const due = clients.filter(x=>x.s.next && x.s.next<=day)
      .sort((a,b)=>a.s.next.localeCompare(b.s.next)||clientName(a.c).localeCompare(clientName(b.c),'cs'));
    const missing = clients.filter(x=>!x.s.next).sort((a,b)=>clientName(a.c).localeCompare(clientName(b.c),'cs'));
    function group(key,title,rows) {
      if (!rows.length) return '';
      const expanded = el.querySelector('[data-service-group="'+key+'"]')?.open;
      return `<details class="mini-card" data-service-group="${key}" ${expanded?'open':''}><summary><strong>${title}</strong> <span class="badge ${key==='due'?'orange':''}">${rows.length}</span></summary>${rows.map(({c,s})=>`<div class="product-row"><span><b>${esc(clientName(c))}</b>${s.next?' · '+label(s.next):''}</span><button class="btn slim" onclick="InvestmentService.open(${Number(c.id)})">Upravit servis</button></div>`).join('')}</details>`;
    }
    el.hidden = !due.length && !missing.length;
    el.innerHTML = group('due','Připravit investiční servis',due) + group('missing','Doplnit termín investičního servisu',missing);
  }

  function open(id) {
    const c = findClient(id), s = c && withPortfolioReadContext(()=>schedule(c));
    if (!s) return;
    crmExtraModal('investmentServiceModal','Investiční servis · '+clientName(c),
      `<p>${s.purchase ? 'První nákup '+(s.area==='fki'?'FKI':'investice')+' · '+label(s.purchase) : 'Datum prvního nákupu chybí. Termín můžeš zadat ručně.'}</p>
      <form><div class="form-grid"><label class="field">Poslední proběhlá schůzka<input type="date" name="last" max="${CrmWorkflow.day()}" value="${s.last}"></label>
      <label class="field">Další servis<input type="date" name="next" value="${s.next}"></label></div>
      <p class="note">Po zadání proběhlé schůzky se další termín posune o rok. Podle dohody s klientem ho můžeš změnit.</p>
      <button type="submit" class="btn primary">Uložit servis</button></form>`);
    const form = byId('investmentServiceModal').querySelector('form'), {last,next} = form.elements;
    last.oninput = () => {next.value = anniversary(last.value > s.purchase ? last.value : s.purchase);};
    form.onsubmit = event => {
      event.preventDefault();
      if (last.value && next.value && next.value <= last.value) {alert('Další servis musí být po poslední schůzce.');return;}
      const automatic = anniversary(last.value > s.purchase ? last.value : s.purchase);
      const old = c.investmentService, updated = c.updatedAt;
      c.investmentService = {area:s.area,last:last.value,next:next.value===automatic?'':next.value,updatedAt:new Date().toISOString()};
      c.updatedAt = c.investmentService.updatedAt;
      if (!persist()) {
        if (old) c.investmentService=old; else delete c.investmentService;
        c.updatedAt=updated;return;
      }
      closeModal('investmentServiceModal');renderActiveView();saveToast('Investiční servis uložen');
    };
  }
  function merge(target, source) {
    const incoming = source?.investmentService;
    if (target && incoming?.updatedAt && (!target.investmentService ||
        incoming.updatedAt > target.investmentService.updatedAt)) target.investmentService = structuredClone(incoming);
  }
  return {schedule,card,dashboard,open,merge};
})();
