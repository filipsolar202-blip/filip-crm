/* Read-only illustrations. Derive a share-class trend from dated unit prices,
   then apply it to the remaining holdings, never to the withdrawal proceeds. */
const FkiEstimates = (() => {
  const YEAR = 365.25 * 86400000;
  function day(value) {
    const iso = liquidity_isoDate(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
    const t = Date.parse(iso+'T00:00:00Z');
    return Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===iso ? t : NaN;
  }
  const identity = (key,isin) => fundNavIsin(isin) || key;
  function rates(asOf) {
    return portfolioReadMemo('fki:historical-trend:'+asOf, () => {
      const byFund = new Map(), limit = day(asOf);
      for (const r of state.investmentRecords || []) {
        if (!isFkiReportRecord(r) || invIsWithdrawal(r)) continue;
        const id = identity(invPositionKey(r),invIsin(r));
        const owner = String(r._providerClientId || invClientId(r) || invBirthId(r) || invInvestor(r)).trim();
        if (!id || !owner) continue;
        const start = day(invEmissionDate(r)), quote = invNavQuote(r), end = day(quote.date);
        const price = invSubscribeValue(r) || (invQty(r)>0 ? invDeposit(r)/invQty(r) : 0);
        if (!(end>start && end<=limit && price>0 && quote.nav>0)) continue;
        if (!byFund.has(id)) byFund.set(id,new Map());
        const clients = byFund.get(id), previous = clients.get(owner), duration = end-start;
        // One observation per investor: repeated purchases do not multiply their vote.
        if (!previous || duration>previous.duration || duration===previous.duration && end>previous.end)
          clients.set(owner,{duration,end,logReturn:Math.log(quote.nav/price)});
      }
      const result=new Map();
      for (const [id,clients] of byFund) {
        let duration=0, logReturn=0;
        for (const observation of clients.values()) { duration+=observation.duration;logReturn+=observation.logReturn; }
        const rate=Math.expm1(logReturn*YEAR/duration);
        if(Number.isFinite(rate) && rate> -1) result.set(id,rate);
      }
      return result;
    });
  }
  function project(amount,from,to,rate) {
    const days=day(to)-day(from);
    if(!Number.isFinite(days)||days<0||!Number.isFinite(amount)||amount<0)return null;
    if(days===0||amount===0)return amount;
    if(!Number.isFinite(rate)||rate<=-1)return null;
    const value=amount*Math.exp(Math.log1p(rate)*days/YEAR);
    return Number.isFinite(value)?value:null;
  }
  function estimate(f,asOf=today()) {
    const rows=(f.rows||[]).filter(r=>!investmentRecordIsPending(r));
    const allocation=liquidity_redemptionAllocations(rows.filter(r=>!invIsFutureWithdrawal(r)));
    const lots=rows.filter(r=>!invIsWithdrawal(r)&&allocation.remaining(r)>0).map(r=>{
      const valuation=invValuation(r);
      return {amount:allocation.remaining(r),date:valuation.date,valuation,start:liquidity_fkiTaxStart(r)};
    });
    const rate=rates(asOf).get(identity(f.key,f.isin))??null;
    const rules=liquidity_findFundValue('fki',f.key,f.isin);
    const suspended=fundProfile_value('fki',f.key,f.isin).status==='suspended';
    const freq=rules.redemptionFrequency;
    const redemption=!suspended&&['monthly','quarterly','semiannual','yearly','anytime'].includes(freq)
      ?liquidity_toIso(liquidity_nextRedemptionDate(liquidity_localDate(asOf),freq)):'';
    function total(target,positions=lots){
      if(!target||!lots.length)return null;
      let sum=0;
      for(const lot of positions){
        if(!(lot.valuation.value>0))return null;
        const value=project(lot.amount,lot.date,target,rate);
        if(value===null)return null;
        sum+=value;
      }
      return sum;
    }
    const invested=rows.filter(r=>!invIsWithdrawal(r)).reduce((s,r)=>s+invDeposit(r),0);
    const realized=rows.filter(r=>invIsWithdrawal(r)&&!invIsFutureWithdrawal(r)).reduce((s,r)=>s+invWithdrawalValue(r),0);
    const current=total(asOf);
    const planned=rows.some(r=>invIsFutureWithdrawal(r)&&day(invPaymentDate(r))<=day(redemption));
    const later=new Map(), months=rules.taxMonths??rules.taxTestMonths;
    if(redemption && months!=null && months!=='' && Number.isFinite(Number(months)) && +months>=0){
      for(const lot of lots){
        if(!Number.isFinite(day(lot.start)))continue;
        const eligible=liquidity_addMonths(liquidity_localDate(lot.start),+months);
        const term=liquidity_toIso(liquidity_nextRedemptionDate(eligible,freq));
        if(term<=redemption)continue;
        if(!later.has(term))later.set(term,[]);
        later.get(term).push(lot);
      }
    }
    const afterTest=[...later].sort(([a],[b])=>a.localeCompare(b)).map(([date,positions])=>({
      date,value:rows.some(r=>invIsFutureWithdrawal(r)&&day(invPaymentDate(r))<=day(date))?null:total(date,positions)
    }));
    return {afterTest,rate,current,redemption,atRedemption:planned?null:total(redemption),suspended,planned,invested,
      gain:current===null?null:current+realized-invested,
      dates:[...new Set(lots.map(l=>liquidity_isoDate(l.date)).filter(Boolean))].sort()};
  }
  function block(f,asOf=today()){
    const e=estimate(f,asOf), fmt=d=>esc(liquidity_fmtDate(d)),amount=n=>n===null?'Nelze dopočítat':money(n);
    const span=e.dates.length?fmt(e.dates[0])+(e.dates.length>1?' – '+fmt(e.dates.at(-1)):''):'datum chybí';
    const confirmed=typeof f.amount==='number'&&Number.isFinite(f.amount)?money(f.amount)+' · ':'';
    const gain=e.gain!==null&&e.invested>0?` · výnos od vkladu včetně odkupů ${money(e.gain)} (${decimal(100*e.gain/e.invested)} %)`:'';
    return `<aside class="fki-estimate" style="margin:8px 0;padding:10px 14px;border:1px solid #b9d5d9;border-left:3px solid #39828a;border-radius:8px;font-size:.9em;text-align:left;white-space:normal"><strong>Orientační dopočet FKI</strong><br>Poslední evidované ocenění · ${confirmed}${span}<br>Odhad k ${fmt(asOf)} · <b>${amount(e.current)}</b>${gain}<br>${e.suspended?'Odkupy omezeny · odhad při odkupu není k dispozici.':e.redemption?'Modelový termín odkupu '+fmt(e.redemption)+' · <b>'+amount(e.atRedemption)+'</b>'+(e.planned?' · evidován budoucí výběr':'')+'<br><small>Podle frekvence fondu, před případným poplatkem. Termín závisí na podmínkách konkrétní pozice.</small>':'Termín odkupu · chybí evidovaná frekvence.'}${e.afterTest.map(p=>'<br>Po časovém testu · dotčené pozice k '+fmt(p.date)+' · <b>'+amount(p.value)+'</b>').join('')}<br><small>${e.rate===null?'Chybí srovnatelné datované ceny podílu.':'Modelová sazba '+decimal(e.rate*100)+' % p.a. vychází z cen stejné třídy fondu napříč klienty, vážených délkou držení.'} Výsledek se může od příštího ocenění lišit.</small></aside>`;
  }
  function summaryMetric(row,asOf=today()){
    const funds=(row.items||[]).filter(f=>!f.locked && f.amount>0);
    let known=0,sum=0;
    for(const fund of funds){
      if(row.client?.id==null)continue;
      const rows=fundPerformance_fkiRowsFor(row.client.id,fund.key);
      const isin=fund.isin||invIsin(rows.find(r=>!invIsWithdrawal(r)));
      const value=estimate({...fund,isin,rows},asOf).current;
      if(Number.isFinite(value)){known++;sum+=value;}
    }
    const partial=known>0 && known<funds.length;
    const label=partial?'Dílčí odhad hodnoty':'Odhad aktuální hodnoty';
    const note=!funds.length?'Bez aktivních pozic':!known?'Chybí podklady':partial?`Dopočteno ${known} z ${funds.length} fondů`:'Orientační dopočet';
    return `<div class="metric fki-estimate-metric"><span class="note">${label}</span><b>${known?money(sum):'—'}</b><small>${note} · ${esc(liquidity_fmtDate(asOf))}</small></div>`;
  }
  function overview(c){
    const funds=clientOutput_xClientInvestments(c).filter(f=>f.area==='FKI'&&f.amount>0);
    return funds.length?`<details class="mini-card"><summary>FKI · potvrzené hodnoty a orientační dopočet</summary>${funds.map(f=>`<p><b>${esc(f.product)}</b> · poslední hodnota ${money(f.amount)}</p>${block(f)}`).join('')}</details>`:'';
  }
  return {estimate,project,block,overview,summaryMetric};
})();
