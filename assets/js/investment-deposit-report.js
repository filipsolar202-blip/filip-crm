// Balance statements can cover older purchases for AUM,
// but they are not transactions and must not hide those purchases from history.
window.InvestmentDepositReport = (() => {
  function transactions() {
    const rows = [], represented = new Set(), own = ownManagementId();
    const pending = new Map(investmentPendingRows().map(r=>[r.source,r]));
    const dealsById = new Map(state.deals.map(d=>[String(d.id),d]));
    const contractsById = new Map(state.contracts.map(c=>[String(c.id),c]));
    function reportArea(source, fallback) {
      const cid = source.sourceContractId || source._crmContractId || source.contractId ||
        (source._crmSourceType==='contract' && source._crmSourceId);
      const did = source.sourceDealId || source._crmDealId || (source._crmSourceType==='deal' && source._crmSourceId);
      const deal = dealsById.get(String(did));
      const contract = contractsById.get(String(cid || deal?.contractId || deal?.fromContractId));
      if (contract && areaForContract(contract)==='penze' || deal && areaForDeal(deal)==='penze' ||
          isPensionReportItem(source) || isPensionReportItem({product:[source['Typ produktu'],source.Fond,source.fundType].join(' ')})) return 'penze';
      return fallback;
    }
    function addPending(source) {
      const row = pending.get(source);
      if (!row) return;
      const deal = dealsById.get(String(source.sourceDealId || source._crmDealId || (source._crmSourceType==='deal' && source._crmSourceId)));
      const contract = contractsById.get(String(source.sourceContractId || source._crmContractId || (source._crmSourceType==='contract' && source._crmSourceId)));
      const tradeDate = investmentSettlementDate(row.tradeDate)
        || (deal && String(deal.clientId)===String(row.clientId) && investmentSettlementDate(deal.date))
        || (contract && String(contract.clientId)===String(row.clientId) && investmentSettlementDate(contract.dealDate));
      const date = tradeDate || row.purchaseDate || '';
      add(row.clientId,date,row.company,row.product,row.amount,reportArea(source,row.area),source['Měna'] || source.currency,false,row.reason || 'Čeká na připsání');
    }
    const available = row => !row.deletedAt && !row.portfolioReplacedBy && !row._investmentExcluded && !row._fkiExcluded;
    const link = (clientId,kind,id) => JSON.stringify([String(clientId),kind,String(id)]);
    function remember(clientId,kind,id) {
      if (id) represented.add(link(clientId,kind,id));
    }
    function add(id,date,company,product,amount,area,currency,withdrawal=false,pendingReason='') {
      const client = findClient(id);
      if (!client || clientManagementId(client)!==own || !(amount>0) || !Number.isFinite(amount)) return;
      rows.push({id:String(id),client:clientName(client),date,company:fundCompanySortName(company),product:product || 'Neuvedeno',
        amount,area,withdrawal,pendingReason,currency:String(currency || 'CZK').trim().toUpperCase()});
    }
    for (const r of portfolioReadOwnedRecords(null).filter(available)) {
      const id = portfolioRecordClientId(r), area = reportArea(r,isPensionReportItem({product:invProductType(r)}) ? 'penze' : investmentRecordArea(r));
      if (invIsWithdrawal(r)) {
        const confirmedCash = invProviderNumber(r,'redemptionValue');
        // On an Avant statement the issue date on the redemption row is the trade date.
        // On a manual request the issue field can refer to the original purchase.
        const date = investmentSettlementDate(r.redemptionRealizedDate || r['Odkup realizován'] ||
          (r.providerValuation?.provider==='avant' && confirmedCash!==null ? invEmissionDate(r) : ''));
        if (date && date<=today()) {
          const cash = confirmedCash ?? (invDeposit(r) || invWithdrawalValue(r));
          add(id,date,invCompany(r),invFund(r),Math.abs(cash),area,r['Měna'] || r.currency,true);
        }
        continue;
      }
      remember(id,'deal',r._crmDealId);
      remember(id,'contract',r._crmContractId);
      remember(id,r._crmSourceType,r._crmSourceId);
      remember(id,'scenario',r._crmScenarioLinkKey);
      if (investmentRecordIsPending(r)) {addPending(r);continue;}
      add(id,investmentSettlementInfo(r,area,'record').purchaseDate,invCompany(r),invFund(r),invDeposit(r),area,r['Měna'] || r.currency);
    }
    const snapshots = new Map(), redemptions = new Map();
    for (const s of state.investmentSnapshots.filter(available)) {
      const redemptionDate = investmentSettlementDate(s.redemptionDate);
      if (redemptionDate && redemptionDate<=today() && s.scope!=='provider-total') {
        const key = JSON.stringify([investmentSnapshotKeyForSnapshot(s),redemptionDate]);
        const old = redemptions.get(key);
        if (!old || String(s.date || '')>=String(old.date || '')) redemptions.set(key,s);
      }
      if (s.scope!=='purchase') {
        if (s.scope!=='provider-total') addPending(s);
        continue;
      }
      const key = investmentSnapshotKeyForSnapshot(s), previous = snapshots.get(key);
      if (!previous || String(s.date || '')>=String(previous.date || '')) snapshots.set(key,s);
    }
    for (const s of redemptions.values()) {
      add(s.clientId,investmentSettlementDate(s.redemptionDate),s.company,s.product,Number(s.redemptionAmount),reportArea(s,'investice'),s.currency,true);
    }
    const recordLinks = new Set(represented);
    for (const s of snapshots.values()) {
      const links = [['deal',s.sourceDealId],['contract',s.sourceContractId],['scenario',s.sourceScenarioLinkKey]];
      const counted = links.some(([kind,id])=>id && recordLinks.has(link(s.clientId,kind,id)));
      links.forEach(([kind,id])=>remember(s.clientId,kind,id));
      if (counted) continue;
      const area = reportArea(s,'investice'), info = investmentSettlementInfo(s,area);
      const amount = Number(s.investedBeforeRedemption ?? s.invested);
      if (area==='penze' && info.pending) {
        add(s.clientId,investmentSettlementDate(s.tradeDate) || info.purchaseDate,s.company,s.product,amount,area,s.currency,false,info.reason);
      } else if (info.pending) {
        addPending(s);
      } else {
        add(s.clientId,info.purchaseDate,s.company,s.product,amount,area,s.currency);
      }
    }
    for (const kind of ['deal','contract']) {
      const sources = kind==='deal' ? state.deals : state.contracts;
      for (const r of sources.filter(available)) {
        const area = reportArea(r,kind==='deal' ? areaForDeal(r) : areaForContract(r));
        if (!['fki','investice','penze'].includes(area)) continue;
        // A pension subscription may only specify a recurring contribution or an account balance.
        if (area==='penze' && !(r.purchaseDate || r.paymentDate)) continue;
        const counted = represented.has(link(r.clientId,kind,r.id)) ||
          (r.scenarioLinkKey && represented.has(link(r.clientId,'scenario',r.scenarioLinkKey))) ||
          (kind==='contract' && r.fromDealId && represented.has(link(r.clientId,'deal',r.fromDealId)));
        remember(r.clientId,kind,r.id);
        if (kind==='deal') remember(r.clientId,'contract',r.contractId || r.fromContractId);
        const info = investmentSettlementInfo(r,area,'entity');
        if (counted || r.portfolioPending) continue;
        remember(r.clientId,'scenario',r.scenarioLinkKey);
        if (info.pending) {addPending(r);continue;}
        add(r.clientId,info.purchaseDate,r.company,r.product,kind==='deal'?dealVolume(r):parseMoney(r.amount),area,r.currency);
      }
    }
    return rows;
  }

  function formatAmount(currency,value) {
    return currency==='CZK' ? money(value) : num(value)+' '+esc(currency);
  }

  function summary(rows) {
    const totals = new Map();
    for (const r of rows) {
      const t = totals.get(r.currency) || {deposited:0,withdrawn:0,waiting:0};
      if (r.pendingReason) t.waiting+=r.amount;
      else if (r.withdrawal) t.withdrawn+=r.amount;
      else t.deposited+=r.amount;
      totals.set(r.currency,t);
    }
    if (!totals.size) totals.set('CZK',{deposited:0,withdrawn:0,waiting:0});
    return [...totals].sort(([a],[b])=>a.localeCompare(b)).map(([currency,t])=>
      `<span>Vloženo <b>${formatAmount(currency,t.deposited)}</b> · Čeká <b>${formatAmount(currency,t.waiting)}</b> · Vklady včetně čekajících <b>${formatAmount(currency,t.deposited+t.waiting)}</b> · Vybráno <b>${formatAmount(currency,t.withdrawn)}</b> · Čistý vklad <b>${formatAmount(currency,t.deposited-t.withdrawn)}</b></span>`).join('<br>');
  }

  function render() {
    const out = byId('depositReportResult');
    if (!out) return;
    if (!out.dataset.initialized) {
      setVal('depositFrom',CrmWorkflow.day().slice(0,4)+'-01-01');
      setVal('depositTo',CrmWorkflow.day());
      out.dataset.initialized='1';
    }
    const from = val('depositFrom'), to = val('depositTo'), provider = byId('depositCompany'), selected = provider.value;
    const area = val('depositArea');
    const all = withPortfolioReadContext(transactions).filter(r=>!area || r.area===area);
    const companies = [...new Set(all.map(r=>r.company))].sort((a,b)=>a.localeCompare(b,'cs'));
    provider.innerHTML = '<option value="">Všechny společnosti</option>'+companies.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if (companies.includes(selected)) provider.value=selected;
    if (from && to && from>to) {out.textContent='Začátek období musí být před jeho koncem nebo ve stejný den.';return;}
    const status = val('depositStatus');
    const selection = all.filter(r=>(!provider.value || r.company===provider.value) &&
      (!status || (status==='pending' ? !!r.pendingReason : !r.pendingReason)));
    const undated = selection.filter(r=>!r.date && r.pendingReason);
    const rows = selection.filter(r=>r.date && (!from || r.date>=from) && (!to || r.date<=to))
      .sort((a,b)=>b.date.localeCompare(a.date) || a.client.localeCompare(b.client,'cs'));
    const byCompany = val('depositGroup')==='company', groups = new Map();
    for (const r of rows) {
      const key = byCompany ? r.company : r.id;
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(r);
    }
    const title = group=>byCompany ? group[0].company : group[0].client;
    const details = [...groups.values()].sort((a,b)=>title(a).localeCompare(title(b),'cs')).map(group=>
      `<details class="mini-card"><summary><strong>${esc(title(group))}</strong> · ${summary(group)}</summary><div class="table-wrap"><table class="compact-table"><thead><tr><th>Datum</th><th>Pohyb</th><th>${byCompany?'Klient':'Společnost'}</th><th>Fond / produkt</th><th>Částka</th></tr></thead><tbody>${group.map(r=>
        `<tr><td>${liquidity_fmtDate(r.date)}</td><td>${r.pendingReason?`<span class="badge orange">Čeká na připsání</span><br><small>${esc(r.pendingReason)}</small>`:r.withdrawal?'Odkup':'Vklad'}</td><td>${esc(byCompany?r.client:r.company)}</td><td>${esc(r.product)} · ${areaLabel(r.area)}</td><td class="money">${formatAmount(r.currency,r.amount)}</td></tr>`).join('')}</tbody></table></div></details>`).join('');
    const withoutDate = undated.length ? `<details class="mini-card"><summary>Čekající bez data · ${undated.length} · mimo součet období</summary><div class="table-wrap"><table class="compact-table"><thead><tr><th>Klient</th><th>Společnost</th><th>Fond / produkt</th><th>Čeká na připsání</th></tr></thead><tbody>${undated.map(r=>`<tr><td>${esc(r.client)}</td><td>${esc(r.company)}</td><td>${esc(r.product)}</td><td>${formatAmount(r.currency,r.amount)}</td></tr>`).join('')}</tbody></table></div></details>` : '';
    out.innerHTML = `<p>Celkem · ${summary(rows)}</p>${details || '<p class="note">Pro tento výběr nejsou evidované žádné pohyby s datem v období.</p>'}${withoutDate}`;
  }
  return {render};
})();
