/* Provider reports are proposals first. Parsing and planning never mutate CRM. */
(function () {
  'use strict';
  const s = value => String(value ?? '').trim();
  const normal = value => s(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
  const header = value => normal(value).replace(/[^a-z0-9]/g,'');
  const copy = value => JSON.parse(JSON.stringify(value));
  const same = (a,b) => s(a)===s(b);
  const timestamp = () => new Date().toISOString();
  const uuid = () => crypto.randomUUID();
  const empty = value => value==null || s(value)==='';
  const near = (a,b,tolerance=.005) => a!==null&&b!==null&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tolerance;
  const canonical = value => JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((out,k)=>(out[k]=v[k],out),{}):v);
  function hash(value) {const text=typeof value==='string'?value:canonical(value);let a=2166136261,b=2246822519;for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),3266489917);}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');}
  function number(value) {
    if(empty(value))return null;if(typeof value==='number')return Number.isFinite(value)?value:null;
    let text=s(value).replace(/[\s\u00a0\u202f]/g,'').replace(/(?:Kč|CZK|EUR|USD|%)$/i,'');
    if(text.includes(',')&&text.includes('.'))text=text.lastIndexOf(',')>text.lastIndexOf('.')?text.replace(/\./g,'').replace(',','.'):text.replace(/,/g,'');
    else text=text.replace(',','.');
    return /^[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(text)&&Number.isFinite(+text)?+text:null;
  }
  function identifier(value) {
    if(empty(value))return '';
    if(typeof value==='number')return Number.isSafeInteger(value)&&value>=0?String(value):'';
    const text=s(value).replace(/[\s/\-]/g,'');
    return /^\d+$/.test(text)?text:'';
  }
  function iso(year,month,day) {const d=new Date(Date.UTC(+year,+month-1,+day));return d.getUTCFullYear()===+year&&d.getUTCMonth()===+month-1&&d.getUTCDate()===+day?`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:'';}
  function date(value,date1904=false) {
    if(empty(value))return '';
    if(value instanceof Date)return Number.isFinite(+value)?iso(value.getUTCFullYear(),value.getUTCMonth()+1,value.getUTCDate()):'';
    if(typeof value==='number'){
      if(!Number.isFinite(value)||value<1||(!date1904&&Math.floor(value)===60))return '';
      const serial=Math.floor(value),base=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,31),offset=date1904?serial:serial-(serial>60?1:0),d=new Date(base+offset*86400000);
      return d.getUTCFullYear()>=1900&&d.getUTCFullYear()<=2200?iso(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate()):'';
    }
    const text=s(value);let m=text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);if(m)return iso(m[1],m[2],m[3]);
    m=text.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/);return m?iso(m[3],m[2],m[1]):'';
  }
  function rowObjects(raw) {
    if(!Array.isArray(raw))return [];
    if(Array.isArray(raw[0])){const keys=raw[0].map(s);return raw.slice(1).map((r,i)=>({data:Object.fromEntries(keys.map((k,j)=>[k,r[j]??''])),rowNumber:i+2})).filter(x=>Object.values(x.data).some(v=>!empty(v)));}
    return raw.filter(r=>r&&typeof r==='object').map((r,i)=>({data:r,rowNumber:Number.isInteger(r.__rowNum__)?r.__rowNum__+1:i+2}));
  }
  function read(row,...names) {const namesSet=new Set(names.map(header));const key=Object.keys(row).find(k=>namesSet.has(header(k)));return key===undefined?'':row[key];}
  function normalizedIds(row) {const birthId=identifier(read(row,'RČ','RC','Rodné číslo','birthId')),companyId=identifier(read(row,'IČO','ICO','companyId'));return {birthId,companyId,strongIds:[...(birthId?['rc:'+birthId]:[]),...(companyId?['ico:'+companyId]:[])]};}
  const txName = value => ({platba:'Platba',odkup:'Odkup',konverze:'Konverze',prevod:'Převod'})[normal(value)]||s(value);
  const txDirection = row => Math.sign(row.units||row.amount||row.current||0);
  function sourceKey(row) {return row.strongIds.length&&row.isin&&row.orderId?JSON.stringify(['avant',row.strongIds.slice().sort(),row.isin,row.orderId,normal(row.transactionType),row.direction]):'';}
  function parsedBase(provider,options) {return {schemaVersion:1,provider,area:options.area||'fki',fileName:s(options.fileName),reportDate:date(options.reportDate),rows:[],errors:[],warnings:[]};}
  function providerImportParseAvant(rawrows,options={}) {
    const result=parsedBase('avant',options),objects=rowObjects(rawrows),first=objects[0]?.data||{};
    const required=['Investor','ISIN','Pokyn','Fond','Typ transakce','Čistá investice','Počet vydaných CP/Počet odkupovaných CP','Aktuální hodnota investice'];
    const missing=required.filter(name=>!Object.keys(first).some(key=>header(key)===header(name)));
    if(missing.length){result.errors.push('Chybí sloupce Avant: '+missing.join(', '));return result;}
    for(const {data:r,rowNumber} of objects){
      const ids=normalizedIds(r),row={rowNumber,...ids,investor:s(read(r,'Investor')),isin:s(read(r,'ISIN')).toUpperCase().replace(/\s/g,''),fund:s(read(r,'Fond')),securityType:s(read(r,'Typ CP')),orderId:identifier(read(r,'Pokyn')),contractRef:identifier(read(r,'Spis')),transactionType:txName(read(r,'Typ transakce')),currency:s(read(r,'Měna')).toUpperCase(),amount:number(read(r,'Čistá investice')),units:number(read(r,'Počet vydaných CP/Počet odkupovaných CP')),issueNav:number(read(r,'Emisní kurs Platba/Odkup')),nav:number(read(r,'Poslední schválená hodnota CP')),current:number(read(r,'Aktuální hodnota investice')),entryFee:number(read(r,'Vstupní poplatek')),paymentDate:date(read(r,'Datum připsání platby/datum podání žádosti o odkup'),options.date1904),emissionDate:date(read(r,'Datum emise/zpětného odkupu'),options.date1904),valuationDate:date(read(r,'Poslední schválená hodnota do'),options.date1904),errors:[],warnings:[]};
      row.direction=txDirection(row);row.key=sourceKey(row);
      if(!row.strongIds.length)row.errors.push('Chybí jednoznačné RČ nebo IČO.');
      if(row.birthId&&row.companyId)row.errors.push('Řádek obsahuje současně RČ a IČO; ověř vlastníka.');
      if(!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(row.isin))row.errors.push('Chybí platný formát ISIN.');
      if(!row.orderId)row.errors.push('Chybí identifikátor pokynu.');
      const emissionCell=read(r,'Datum emise/zpětného odkupu');
      const awaitingIssue=row.transactionType==='Platba' && row.amount>0 && row.units===0 && row.issueNav===0 && (empty(emissionCell)||emissionCell===false);
      if(!row.paymentDate||(!row.emissionDate&&!awaitingIssue)||!row.valuationDate)row.errors.push('Chybí nebo není platné datum platby, emise či ocenění.');
      if(row.amount===null||row.units===null||row.current===null||row.issueNav===null||row.nav===null)row.errors.push('Některá číselná hodnota chybí nebo není platná; prázdná hodnota není nula.');
      if(row.currency!=='CZK')row.errors.push('Měna není CZK; import bez převodu měny vyžaduje ruční kontrolu.');
      if(['Platba','Odkup'].includes(row.transactionType)){
        const expected=row.transactionType==='Odkup'?-1:1;
        if([row.amount,row.units,row.current].some(v=>v!==null&&v!==0&&Math.sign(v)!==expected))row.errors.push('Znaménko částky nebo CP neodpovídá typu transakce.');
      }else row.warnings.push('Převod, konverze nebo jiná transakce vyžaduje ruční zpracování.');
      result.rows.push(row);
    }
    const byKey=new Map();result.rows.forEach(r=>{if(!r.key)return;if(!byKey.has(r.key))byKey.set(r.key,[]);byKey.get(r.key).push(r);});
    byKey.forEach(rows=>{if(rows.length>1)rows.forEach(row=>row.errors.push('Stejná identita transakce je ve výpisu vícekrát.'));});
    const dates=result.rows.map(r=>r.valuationDate).filter(Boolean).sort();result.reportDate=result.reportDate||dates.at(-1)||'';
    return result;
  }
  // Exact export class -> ISIN, checked against CODYA's class factsheets.
  // In particular DIRECT VIGO R is not VIGO PUBLIC A. Do not trim share classes.
  const codyaClasses=new Map([
    ['1FRH SICAV tř.PRIA_CZK','CZ0008045374'],
    ['DIRECT PRO PODFOND tř.R_CZK','CZ1005201499'],
    ['DIRECT VIGO SICAV tř.R_CZK','CZ0008043429'],
    ['FČB RETAIL PODFOND tř.RIA_CZK','CZ1005205128','investice'],
    ['FIDUROCK NEM PODFOND tř.I1_CZK','CZ0008052206','investice'],
    ['FIDUROCK PODFOND tř.PIAA_CZK','CZ1005202968'],
    ['JULIUS MEINL SUB-FUND 2024 tř.A_CZK','CZ0008052529'],
    ['KOOR PODFOND tř.D_CZK','CZ0008049020'],
    ['PENTA EQUITY PODFOND tř.D_CZK','CZ0008053642'],
    ['PENTA HCI PODFOND tř.A EUR_EUR','CZ1005205169','investice'],
    ['PENTA HCI PODFOND tř.B CZK_CZK','CZ1005205227','investice'],
    ['PENTA HCI PODFOND tř.C EUR_EUR','CZ1005205219','investice'],
    ['PENTA HCI PODFOND tř.D CZK_CZK','CZ1005205201','investice'],
    ['PENTA HCI PODFOND tř.I CZK_CZK','CZ1005205193','investice'],
    ['PENTA RE tř.D_CZK','CZ0008053691'],
    ['PFFL I.PODFOND tř.PIA_CZK','CZ0008046448'],
    ['SENIOR CARE PODFOND tř.PIA_CZK','CZ0008049293'],
    ['SILVERLINE PODFOND RE tř.A_CZK','CZ0008048154'],
    ['SILVERLINE PODFOND RE tř.B_CZK','CZ0008048162'],
    ['VIGO PUBLIC I.PODFOND tř.A_CZK','CZ0008051265','investice'],
    ['ZDR PODFOND RE tř.A_CZK','CZ0008042892']
  ].map(([label,isin,area='fki'])=>[header(label),{isin,area}]));
  function codyaArea(name) {
    return codyaClasses.get(header(name))?.area||
      (/vigo public|retail opf|otevreny podilovy|\bopf\b|^(?:fcb retail|fidurock nem |penta hci |velaris sfn )/.test(normal(name))?'investice':'fki');
  }
  function providerImportParseCodya(rawrows,options={}) {
    const result=parsedBase('codya',options),objects=rowObjects(rawrows),meta=new Set(['rodnecislo','jmeno','prijmeni','datumsmlouvy','majetekvczk','poslednitransakce','datumposlednitransakce','ico']);
    const mixed=result.area==='all',dates=options.fundDates||{},seen=new Set();
    result.allowManual=options.allowManual===true;
    if(!mixed&&!result.reportDate)result.errors.push('Vyber skutečné datum ocenění výpisu Codya.');
    if(!objects.length||!Object.keys(objects[0].data).some(k=>header(k)==='rodnecislo')){result.errors.push('Chybí sloupec RODNÉ ČÍSLO.');return result;}
    for(const {data:r,rowNumber} of objects){
      const ids=normalizedIds(r),investor=[read(r,'JMÉNO'),read(r,'PŘÍJMENÍ','PŘIJMENÍ')].map(s).filter(Boolean).join(' ');
      const columns=Object.entries(r).filter(([fund])=>!meta.has(header(fund))&&!fund.startsWith('__'));
      const total=number(read(r,'MAJETEK V CZK')),nonzero=columns.map(([,v])=>number(v)).filter(Boolean);
      if(mixed&&total!==null&&!near(nonzero.reduce((a,b)=>a+b,0),total,(nonzero.length+1)*.5))
        result.errors.push('Řádek '+rowNumber+' – součet fondů nesouhlasí s majetkem v CZK. Ověř celý řádek a měny.');
      columns.forEach(([fund,value])=>{
        const area=codyaArea(fund),isin=codyaClasses.get(header(fund))?.isin||'',fundId=isin||header(fund);
        if(!mixed&&area!==result.area)return;
        const row={rowNumber,...ids,investor,area,isin,fundId,fund:s(fund),current:number(value),blank:empty(value),currency:s(fund).match(/_([a-z]{3})$/i)?.[1].toUpperCase()||'CZK',valuationDate:mixed?date(dates[fundId]):result.reportDate,errors:[],warnings:[],key:JSON.stringify(['codya',ids.strongIds.slice().sort(),fundId,area])};
        if(seen.has(row.key)&&ids.strongIds.length&&!result.errors.some(x=>x.startsWith('Duplicitní')))result.errors.push('Duplicitní klient nebo třída fondu ve výpisu. Ověř řádek '+rowNumber+'.');
        seen.add(row.key);
        if(!ids.strongIds.length)row.errors.push('Chybí jednoznačné RČ nebo IČO.');
        if(ids.birthId&&ids.companyId)row.errors.push('Současné RČ a IČO vyžaduje ověření vlastníka.');
        if(!row.blank&&row.current===null)row.errors.push('Aktuální hodnota není platné číslo.');
        if(row.current!==null&&row.current<0)row.errors.push('Záporný souhrnný majetek vyžaduje ruční kontrolu.');
        if(row.currency!=='CZK'&&row.current)row.errors.push('Cizoměnovou třídu ověř ručně.');
        if(!row.valuationDate&&!mixed)row.errors.push('Chybí datum ocenění.');
        result.rows.push(row);
      });
    }
    if(mixed){
      result.fundDates={...dates};
      result.reportDate=result.rows.map(r=>r.valuationDate).filter(Boolean).sort().at(-1)||'';
    }
    return result;
  }

  function clientIds(client) {const generic=identifier(client.birthId||client['RČ']||client.rc||''),ico=identifier(client.companyId||client.ico||client['IČO']||'');return {generic,ico};}
  function clientMatches(client,row) {const ids=clientIds(client);return row.birthId?ids.generic===row.birthId:!!row.companyId&&(ids.ico===row.companyId||ids.generic===row.companyId);}
  // Old spreadsheets sometimes lost the leading zero in RČ. Only repair identity
  // when the explicit RC_ link already preserves the full, matching identifier.
  function recordBirthId(record) {
    const raw=normalizedIds(record).birthId,prefixed=/^RC[_-]/i.test(s(record.ClientID))?identifier(s(record.ClientID).replace(/^RC[_-]/i,'')):'';
    if(raw&&prefixed&&/^0\d{9}$/.test(prefixed)&&/^\d{9}$/.test(raw)&&prefixed.slice(1)===raw)return prefixed;
    return raw||prefixed;
  }
  function recordOwner(record,client,row) {
    const ids=normalizedIds(record),rc=recordBirthId(record);
    if(rc&&row.birthId&&rc!==row.birthId||ids.companyId&&row.companyId&&ids.companyId!==row.companyId)return false;
    if(record._providerClientId!=null)return same(record._providerClientId,client.id);
    if(row.birthId&&rc)return rc===row.birthId;
    if(row.companyId&&ids.companyId)return ids.companyId===row.companyId;
    return !!(record.ClientID!=null&&!/^RC[_-]/i.test(s(record.ClientID))&&same(record.ClientID,client.id));
  }
  function strictRecordClients(source,record) {
    const ids=normalizedIds(record),prefixed=/^RC[_-]/i.test(s(record.ClientID))?identifier(s(record.ClientID).replace(/^RC[_-]/i,'')):'';
    return (source.clients||[]).filter(client=>{
      if(record._providerClientId!=null&&!same(record._providerClientId,client.id))return false;
      if(ids.birthId||ids.companyId||prefixed)return clientMatches(client,{...ids,birthId:recordBirthId(record)});
      return record._providerClientId!=null?same(record._providerClientId,client.id):/^\d+$/.test(s(record.ClientID))&&same(record.ClientID,client.id);
    });
  }
  const recordIsin = record => s(record.ISIN||record['rp.ISIN']||record.isin).toUpperCase();
  const recordFund = record => s(record.Fond||record.fund||record.Produkt||record.product);
  function rawRecordKey(record) {
    if(typeof invRecordKey==='function')return invRecordKey(record);
    return hash(record);
  }
  function recordBasis(record) {
    const transactionType=txName(record['Typ transakce']||record.transactionType||'Platba'),withdrawal=transactionType==='Odkup';
    let amount=number(record['Čistá investice']??record.investment??record.amount),units=number(record['Počet vydaných CP']??record.qty);
    if(withdrawal){if(amount!==null)amount=-Math.abs(amount);if(units!==null)units=-Math.abs(units);}
    return {amount,units,issueNav:number(record['Upisovací hodnota']??record.subscribeValue),paymentDate:date(record['Datum připsání platby']||record.paymentDate||record.date),emissionDate:date(record['Datum emise']||record.emissionDate),transactionType};
  }
  function exactLegacy(record,row) {
    const base=recordBasis(record),order=identifier(record.Pokyn||record.orderId||''),contract=identifier(record.Spis||record.contractRef||'');
    if(normal(base.transactionType)!==normal(row.transactionType))return false;
    if(order)return order===row.orderId&&(!contract||!row.contractRef||contract===row.contractRef)&&Math.sign(base.units||base.amount||0)===row.direction;
    return near(base.amount,row.amount)&&near(base.units,row.units,.000001)&&!!base.paymentDate&&base.paymentDate===row.paymentDate;
  }
  function awaitingPurchase(record,row){
    const base=recordBasis(record),order=identifier(record.Pokyn||record.orderId||''),contract=identifier(record.Spis||record.contractRef||'');
    if(contract && row.contractRef && contract!==row.contractRef)return false;
    return base.transactionType==='Platba' && row.transactionType==='Platba' && !base.emissionDate &&
      !base.units && !base.issueNav && near(base.amount,row.amount) && !!base.paymentDate &&
      (!order||order===row.orderId) && (!record._providerTransactionKey||record._providerTransactionKey===row.key);
  }
  function sameMovement(a,b){
    return !!a.key && a.key===b.key && ['transactionType','isin','orderId','contractRef','paymentDate','emissionDate','amount','units','issueNav','currency','entryFee','securityType'].every(k=>a[k]===b[k]);
  }
  // A dated cash entry and a settled order may have different dates. This
  // fallback only locates a candidate. It never authorizes a change of dates.
  function settledCandidate(record,row){
    if(record._providerTransactionKey||record._providerSource?.key||!['Platba','Odkup'].includes(row.transactionType))return false;
    const base=recordBasis(record),order=s(record.Pokyn||record.orderId),contract=s(record.Spis||record.contractRef);
    if(order||contract&&(!row.contractRef||identifier(contract)!==row.contractRef))return false;
    return !!row.amount&&!!row.units&&row.issueNav>0&&base.transactionType===row.transactionType&&
      near(base.amount,row.amount)&&near(base.units,row.units,.000001)&&near(base.issueNav,row.issueNav,.000001);
  }
  function routineRevaluation(previous,row){
    if(previous.errors?.length||!sameMovement(previous,row))return false;
    if(['valuationDate','nav','current'].every(k=>previous[k]===row[k]))return true;
    return row.valuationDate>previous.valuationDate&&row.nav>0&&!!row.current&&!!row.units&&near(row.current,row.units*row.nav,.01);
  }
  function wholeUnitRemainder(entry,record){
    const r=entry.incoming,change=entry.changes[0];
    if(r.transactionType!=='Platba'||!r.emissionDate||!manual(record,'record')||
        entry.changes.length!==1||change.field!=='current'||!near(change.before,r.amount))return false;
    // At issue, the manually recorded deposit may include the small unused
    // balance after purchasing the maximum possible number of whole units.
    return r.nav>0&&r.nav===r.issueNav&&r.units>0&&Number.isSafeInteger(r.units)&&
      Math.floor(r.amount/r.issueNav)===r.units&&near(r.current,r.units*r.nav)&&
      r.amount>r.current&&r.amount-r.current<r.issueNav&&r.amount-r.current<=2;
  }
  const retained = e => e && ['kept','dismissed'].includes(e.status);
  function retainDecision(entry,prior,reason){
    entry.status=prior.status;entry.resolvedAt=prior.resolvedAt;entry.reason=reason;
    if(prior.inputFingerprint===entry.inputFingerprint&&prior.fieldDecisions)entry.fieldDecisions=copy(prior.fieldDecisions);
  }
  function priorPositionKeys(batch,entry){
    const keys=(batch.entries||[]).filter(e=>same(e.clientId,entry.clientId)&&e.isin===entry.isin&&e.targetKey?.kind==='record').map(e=>e.targetKey.key);
    return [...new Set(keys)].sort();
  }
  // Earlier ledgers recorded an unmatched movement and a missing CRM record
  // separately. Require both confirmations from the same statement.
  function reviewedMovement(entry,prior,previousBatch){
    if(!retained(prior)||!routineRevaluation(prior.incoming,entry.incoming)||prior.identityConflict)return false;
    if(entry.dateCandidate||entry.settlementCandidate){
      if(prior.targetKey)return !!prior.dateCandidate===!!entry.dateCandidate&&!!prior.settlementCandidate===!!entry.settlementCandidate&&
        prior.targetKey.key===entry.targetKey.key&&prior.targetHash===entry.targetHash;
      if(!entry.dateCandidate)return false;
      if(!prior.newPosition||prior.canAccept)return false;
      const missing=previousBatch.entries.filter(e=>e.incoming?.missing&&same(e.clientId,entry.clientId)&&e.isin===entry.isin&&e.targetKey?.key===entry.targetKey.key);
      return missing.length===1&&retained(missing[0]);
    }
    if(!entry.newPosition||!prior.newPosition||prior.targetKey||prior.canAccept!==entry.canAccept)return false;
    // A previous decision to skip a transaction is not consent to create it,
    // or to associate it with a different holding that appeared since then.
    if(prior.positionSignature)return prior.positionSignature===entry.positionSignature;
    return hash(priorPositionKeys(previousBatch,entry))===entry.positionSignature;
  }
  function targetFor(record,kind='record') {return {kind,key:kind==='record'?rawRecordKey(record):s(record.id)};}
  function findTarget(source,target) {
    if(!target)return null;
    const rows=target.kind==='snapshot'?(source.investmentSnapshots||[]):(source.investmentRecords||[]);
    const found=rows.filter(record=>target.kind==='snapshot'?same(record.id,target.key):rawRecordKey(record)===target.key);
    return found.length===1?found[0]:null;
  }
  function signature(source) {return hash({clients:source.clients||[],records:source.investmentRecords||[],snapshots:source.investmentSnapshots||[],fundValues:source.fundValues||{},opportunities:source.opportunities||[],deals:source.deals||[],contracts:source.contracts||[]});}
  function reviewSignature(source){
    return hash((source.providerImports||[]).map(b=>[b.id,b.updatedAt,(b.entries||[]).map(e=>[e.id,e.status,e.updatedAt,e.fieldDecisions])]));
  }
  const LABELS={transactionType:'Typ transakce',amount:'Čistá investice',units:'Počet CP',issueNav:'Upisovací hodnota CP',paymentDate:'Datum platby / žádosti',emissionDate:'Datum emise / odkupu',current:'Aktuální hodnota',nav:'Aktuální hodnota CP',valuationDate:'Datum ocenění'};
  const firstNumber = (...values) => values.map(number).find(v=>v!==null) ?? null;
  function valuationOf(record,kind,source) {
    let current=kind==='snapshot'?number(record.current):record.fkiValuationMode==='manual'?firstNumber(record.fkiManualCurrent,record.providerValuation?.current,record['Aktuální hodnota investice']):firstNumber(record.providerValuation?.current,record.codyaImportedCurrent,record['Aktuální hodnota investice'],record.current);
    if(kind==='snapshot'&&source&&typeof investmentSnapshotValuation==='function'){
      const valuation=investmentSnapshotValuation(record,source),quote=valuation.kind==='nav'&&typeof investmentSnapshotFundValue==='function'?investmentSnapshotFundValue(record,source):null;
      return {current:valuation.value,nav:quote?number(quote.nav):firstNumber(record.providerValuation?.nav,record['Poslední schválená hodnota CP']),valuationDate:date(valuation.date)};
    }
    if(kind==='record'&&source&&typeof invValuation==='function'){
      const valuation=invValuation(record,source),quote=typeof invNavQuote==='function'?invNavQuote(record,source):null;
      const withdrawalQuote=valuation.kind==='withdrawal'&&quote?.nav>0&&quote.date===valuation.date&&
        near(valuation.value,recordBasis(record).units*quote.nav);
      return {current:valuation.value,nav:(valuation.kind==='nav'||withdrawalQuote)&&quote?number(quote.nav):firstNumber(record.providerValuation?.nav,record['Poslední schválená hodnota CP']),valuationDate:date(valuation.date)};
    }
    if(kind==='record'&&source&&typeof providerStorageCurrentValue==='function')current=providerStorageCurrentValue(record,source);
    return {current,nav:firstNumber(record.providerValuation?.nav,record['Poslední schválená hodnota CP']),valuationDate:date(record.providerValuation?.date||record.codyaImportDate||record['Poslední schválená hodnota do']||record.date)};
  }
  function changesFor(record,row,kind='record',source) {
    const before={...(kind==='record'?recordBasis(record):{}),...valuationOf(record,kind,source)},fields=kind==='record'&&row.amount!==undefined?Object.keys(LABELS):['current','valuationDate'];
    return fields.filter(field=>row[field]!==undefined&&row[field]!==null&&row[field]!==''&&(typeof row[field]==='number'?!near(before[field],row[field],field==='units'||field==='issueNav'||field==='nav'?.000001:.005):before[field]!==row[field])).map(field=>({field,label:LABELS[field],before:before[field]??null,after:row[field]}));
  }
  function manual(record,kind) {return kind==='snapshot'?!!(record.manualAumOverride&&!record._providerSource)||!!record.manualPerformanceOverride:record.fkiValuationMode==='manual'||record.fkiManualCurrent!==undefined&&record.fkiManualCurrent!==null&&record.fkiManualCurrent!=='';}
  function newestValuationDate(source,record,kind) {
    const dates=[valuationOf(record,kind,source).valuationDate];
    if(kind==='record'&&typeof invNavQuote==='function')dates.push(date(invNavQuote(record,source).date));
    relatedFunds(source,recordIsin(record),record).forEach(([,f])=>dates.push(date(f.date||f.navDate)));
    return dates.filter(Boolean).sort().at(-1)||'';
  }
  function relatedFunds(source,isin,record) {
    const key=record&&typeof invPositionKey==='function'?invPositionKey(record):'',fund=record?normal(recordFund(record)):'',
      normalizeIsin=typeof fundNavIsin==='function'?fundNavIsin:value=>s(value).replace(/\s+/g,'').toUpperCase(),isinKey=normalizeIsin(isin);
    return Object.entries(source.fundValues||{}).filter(([k,f])=>{
      if(isinKey){
        const identity=typeof fundNavIdentity==='function'?fundNavIdentity(k,f):normalizeIsin(f.isin||(/^(?:investment-)?isin\|/i.test(k)?k.split('|')[1]:''));
        return identity===isinKey;
      }
      return k===key||fund&&normal(f.fond||f.product||f.fund)===fund;
    });
  }
  function contextHash(source,clientId,isin,record) {const c=(source.clients||[]).find(c=>same(c.id,clientId));return hash({client:c?clientIds(c):null,funds:relatedFunds(source,isin,record)});}
  function sourceComparable(row) {const clean=copy(row);['rowNumber','provider','errors','warnings'].forEach(k=>delete clean[k]);return clean;}
  function newEntry(row) {return {id:uuid(),clientId:null,isin:row.isin||'',fund:row.fund,status:'pending',reason:'',changes:Object.keys(LABELS).filter(field=>!empty(row[field])).map(field=>({field,label:LABELS[field],before:null,after:row[field]})),incoming:copy(row),targetKey:null,recordKey:'',canAccept:false,createdAt:timestamp(),updatedAt:timestamp()};}
  function sameSourceRecord(record,row) {return record._providerSource&&canonical(sourceComparable(record._providerSource))===canonical(sourceComparable(row));}
  function finishExisting(entry,record,kind,source,provider) {
    const row=entry.incoming;entry.targetKey=targetFor(record,kind);entry.recordKey=kind==='record'?entry.targetKey.key:'';entry.targetHash=hash(record);entry.contextHash=contextHash(source,entry.clientId,entry.isin,record);entry.changes=changesFor(record,row,kind,source);entry.canAccept=true;
    if(!entry.changes.length&&sameSourceRecord(record,row)){entry.status='unchanged';entry.reason='Tato data již jsou uložená.';return;}
    if(!entry.changes.length){entry.status='auto';entry.reason='Ověřená transakce; doplní se pouze vazba na výpis.';return;}
    if(row.current===0){entry.reason='Nulová aktuální hodnota existující pozice vyžaduje potvrzení.';return;}
    if(entry.changes.some(x=>['amount','units','issueNav','paymentDate','emissionDate'].includes(x.field))){entry.reason='Liší se vklad, CP nebo data transakce. Nejprve ověř změnu.';return;}
    if(provider==='avant'&&wholeUnitRemainder(entry,record)){
      entry.status=sameSourceRecord(record,row)?'unchanged':'auto';entry.autoFields=[];
      entry.reason='Platba i emise souhlasí. Rozdíl odpovídá zůstatku po nákupu celých CP. Ruční ocenění v CRM zůstává beze změny.';
      return;
    }
    if(manual(record,kind)){entry.reason='V CRM je ručně upravené ocenění nebo výnos; výpis je automaticky nepřepíše.';return;}
    const latest=newestValuationDate(source,record,kind);
    if(latest&&row.valuationDate<latest){entry.reason='Výpis má starší datum ocenění než CRM.';return;}
    if(latest&&row.valuationDate===latest&&entry.changes.some(x=>x.field==='current'||x.field==='nav')){entry.reason='Jiné ocenění ke stejnému datu vyžaduje kontrolu.';return;}
    if(record._providerSource){
      const prior=record._providerSource,local=kind==='record'?{...recordBasis(record),...valuationOf(record,kind)}:valuationOf(record,kind);
      if(Object.keys(LABELS).some(field=>prior[field]!=null&&local[field]!=null&&(typeof prior[field]==='number'?!near(prior[field],local[field],.000001):prior[field]!==local[field]))){entry.reason='Údaje v CRM byly od posledního výpisu změněny.';return;}
    }else if(record._source==='local-fki'&&record._updatedAt){entry.reason='Lokální záznam byl ručně upraven; zkontroluj první spojení s výpisem.';return;}
    entry.status='auto';entry.reason='Jednoznačná shoda a novější ocenění při stejném základu investice.';
  }
  function codyaHolding(record){
    const company=normal(record.company||record['Investiční společnost']||record['Investicni spolecnost']||record.Společnost||'').split(/\s[-–]\s/)[0];
    return ['codya','codie','kodya','vigo public'].includes(company)||record._providerSource?.provider==='codya'||record.providerValuation?.provider==='codya';
  }
  function codyaMatches(record,row){
    if(record.portfolioReplacedBy||!codyaHolding(record))return false;
    if(row.isin)return recordIsin(record)===row.isin;
    return normal(recordFund(record))===normal(row.fund);
  }
  // Each cell is a balance for an entire share class, not a transaction.
  // Build independent checks from clients with one settled lot and known units.
  function codyaMembership(group){
    const key=r=>group.snap?s(r.id):rawRecordKey(r);
    return hash({all:group.all.map(key).sort(),active:group.active.map(key).sort()});
  }
  function codyaIndex(source,parsed){
    const groups=new Map(),prices=new Map(),records=(source.investmentRecords||[]).filter(codyaHolding),
      snapshots=(source.investmentSnapshots||[]).filter(codyaHolding);
    for(const row of parsed.rows){
      const snap=row.area==='investice',pool=snap?snapshots:records;
      const candidates=pool.filter(r=>codyaMatches(r,row));
      if(!candidates.length&&(row.blank||row.current===0))continue;
      const clients=(source.clients||[]).filter(c=>clientMatches(c,row));
      if(clients.length!==1){if(!row.blank&&row.current!==0)groups.set(row,{clients});continue;}
      const client=clients[0],all=candidates.filter(r=>snap?same(r.clientId,client.id):recordOwner(r,client,row));
      if(!all.length&&(row.blank||row.current===0))continue;
      const active=all.filter(r=>snap||!(typeof investmentRecordIsPending==='function'?investmentRecordIsPending(r):!recordBasis(r).emissionDate));
      const group={clients,all,active,snap,waiting:all.length-active.length};
      groups.set(row,group);
      if(!snap&&row.isin&&row.current>0&&!row.errors.length&&all.length===1&&active.length===1){
        const {units,transactionType,paymentDate,emissionDate}=recordBasis(active[0]);
        if(transactionType!=='Platba'||!(units>10000)||emissionDate<paymentDate)continue;
        const price=Math.round(row.current/units*1e4)/1e4;
        if(price>0&&near(price*units,row.current,.500001)){
          if(!prices.has(row.isin))prices.set(row.isin,new Set());
          prices.get(row.isin).add(price);
        }
      }
    }
    return {groups,prices};
  }
  function codyaPlan(entry,group,prices,source,parsed){
    const row=entry.incoming,{snap,active,waiting,all}=group,kind=snap?'snapshot':'record';
    entry.waitingCount=waiting;
    if(row.errors.length||parsed.errors?.length){entry.reason=[...row.errors,...(parsed.errors||[])].join(' ');return;}
    if(!all.length){entry.reason='Třída fondu nemá u klienta odpovídající pozici. Ověř ISIN a vazbu klienta.';return;}
    if(row.blank){entry.reason='Prázdná buňka nemění stav investice.';return;}
    if(!snap&&active.some(r=>{const b=recordBasis(r);return b.emissionDate&&b.paymentDate&&b.emissionDate<b.paymentDate;})){
      entry.dateConflict=true;entry.targetHash=hash(active.map(recordBasis));
      entry.reason='Datum emise v CRM předchází platbě. Ověř obě data podle potvrzení o úpisu.';
      entry.changes=active.map(recordBasis).filter(b=>b.emissionDate<b.paymentDate).map(b=>({field:'emissionDate',label:'Emise před platbou '+b.paymentDate,before:b.emissionDate,after:null}));
      return;
    }
    if(!active.length){
      entry.status='unchanged';entry.changes=[];entry.waitingOnly=true;
      entry.reason=row.current?'Výpis už obsahuje hodnotu. V CRM ještě chybí dokončená emise.':'Nákup stále čeká na emisi. Nulový stav výpisu jej neruší.';
      return;
    }
    if(!row.valuationDate){entry.reason='Doplň datum ocenění této třídy.';return;}
    if(active.length>1&&snap){entry.reason='Více pozic OPF stejné třídy. Ověř souhrnný stav.';return;}
    if(!snap&&active.some(r=>recordBasis(r).transactionType!=='Platba')){
      entry.reason='Souhrn obsahuje také odkup nebo převod. Nelze jej připsat jednomu nákupu.';return;
    }
    const keys=active.map(r=>targetFor(r,kind).key);
    if(new Set(keys).size!==keys.length){entry.identityConflict=true;entry.reason='Duplicitní pozice stejné třídy.';return;}
    // Never divide a balance by the number of purchases. A unique price must be
    // independently corroborated by another account and explain the entire cell.
    const quantities=active.map(r=>recordBasis(r).units),quotes=prices.get(row.isin),price=quotes?.size===1?[...quotes][0]:null;
    const verified=price&&quantities.every(q=>q>0)&&near(quantities.reduce((a,b)=>a+b,0)*price,row.current,.500001);
    const before=active.reduce((a,r)=>a+valuationOf(r,kind,source).current,0);
    if((active.length>1||waiting)&&!verified){
      entry.changes=[{field:'current',label:'Součet vydaných pozic',before,after:row.current}];
      entry.reason='Součet nelze nezávisle ověřit podle počtu CP. Výpis se nerozdělí mezi nákupy.';return;
    }
    if(!snap&&row.isin&&quantities[0]>10000&&quotes?.size&&row.current>0&&!verified){
      entry.reason='Hodnota na jeden CP se u klientů stejné třídy liší. Zkontroluj počet kusů.';return;
    }
    const parts=active.map((record,i)=>{
      const incoming=active.length===1?row:{...row,current:Math.round(quantities[i]*price*1e6)/1e6};
      const part=newEntry(incoming);part.clientId=entry.clientId;
      finishExisting(part,record,kind,source,'codya');
      const latest=newestValuationDate(source,record,kind),prior=record._providerSource;
      const local=valuationOf(record,kind,source);
      const unchangedSinceImport=prior?.provider==='codya'&&prior.key===row.key&&near(local.current,prior.current)&&local.valuationDate===prior.valuationDate;
      const protect=manual(record,kind)&&!parsed.allowManual&&!unchangedSinceImport;
      if(!row.current||latest>row.valuationDate||latest===row.valuationDate&&!near(local.current,incoming.current,.500001)){
        part.status='pending';
        part.reason=!row.current?'Nulový zůstatek vydané pozice vyžaduje kontrolu.':latest>row.valuationDate?'CRM už obsahuje novější ocenění.':'Změna hodnoty ke stejnému dni vyžaduje kontrolu.';
      }else if(near(local.current,incoming.current,.500001)&&local.valuationDate===row.valuationDate){
        part.status='unchanged';part.reason='Ocenění souhlasí po zaokrouhlení na koruny.';
      }else if(protect){
        part.status='pending';part.reason='Ruční ocenění je chráněné.';
      }else if(row.isin&&row.valuationDate>latest&&(!prior||unchangedSinceImport||parsed.allowManual&&manual(record,kind))){
        part.status='auto';part.reason='Shodný klient, ISIN a třída. Aktualizuje se pouze ocenění.';
      }
      return part;
    });
    if(parts.length===1){Object.assign(entry,parts[0]);return;}
    entry.parts=parts;entry.canAccept=true;entry.targetHash=hash(parts.map(p=>p.targetHash));
    entry.changes=[{field:'current',label:'Celkem za '+parts.length+' vydané nákupy',before,after:row.current}];
    const conflict=parts.find(p=>p.status==='pending');
    entry.status=conflict?'pending':parts.some(p=>p.status==='auto')?'auto':'unchanged';
    entry.reason=conflict?.reason||'Součet souhlasí s počtem CP a cenou odvozenou nezávisle u jiné pozice stejné třídy. Čekající platby zůstávají stranou.';
  }
  function providerImportBuildPlan(source,parsed) {
    const stamp=timestamp(),batch={id:uuid(),schemaVersion:parsed.provider==='avant'?4:3,provider:parsed.provider,area:parsed.area,fileName:parsed.fileName,reportDate:parsed.reportDate,createdAt:stamp,updatedAt:stamp,fingerprint:'',entries:[],errors:[...(parsed.errors||[])],warnings:[...(parsed.warnings||[])],sourceSignature:signature(source)};
    batch.reviewSignature=reviewSignature(source);
    const mixed=parsed.provider==='codya'&&parsed.area==='all',index=mixed?codyaIndex(source,parsed):null;
    if(mixed){
      batch.schemaVersion=5;batch.fundDates={...parsed.fundDates};batch.allowManual=parsed.allowManual;
      batch.funds=[];
      for(const [row,g] of index.groups){
        if(!row.current&&!g.active?.length)continue;
        let f=batch.funds.find(f=>f.id===row.fundId);
        if(!f){f={id:row.fundId,label:row.fund,area:row.area,count:0,total:0};batch.funds.push(f);}
        if(row.current>0){f.count++;f.total+=row.current;}
      }
      if(!batch.funds.length)batch.errors.push('Ve výpisu nebyly nalezeny pozice k ocenění.');
      if(batch.funds.some(f=>!date(batch.fundDates[f.id])))batch.errors.push('Doplň datum ocenění pro každou třídu fondu.');
    }
    const normalizedRows=(parsed.rows||[]).map(row=>{const x=copy(row);delete x.rowNumber;return x;}).sort((a,b)=>canonical(a).localeCompare(canonical(b)));
    batch.fingerprint=parsed.provider+':'+hash({area:parsed.area,reportDate:parsed.provider==='codya'?parsed.reportDate:'',rows:normalizedRows});
    const previous=(source.providerImports||[]).find(b=>b.fingerprint===batch.fingerprint) ||
      (parsed.provider==='avant' && (source.providerImports||[]).find(b=>{
        if(b.provider!=='avant'||b.area!==batch.area||b.schemaVersion!==2)return false;
        const prior=(b.entries||[]).filter(e=>e.incoming&&!e.incoming.missing).map(e=>canonical(sourceComparable(e.incoming))).sort();
        return prior.length===normalizedRows.length && canonical(prior)===canonical(normalizedRows.map(r=>canonical(sourceComparable(r))).sort());
      }));
    if(previous){
      batch.id=previous.id;batch.createdAt=previous.createdAt;batch.replacesBatchId=previous.id;
      const reconsiderManual=mixed&&batch.allowManual&&!previous.allowManual&&previous.entries.some(e=>e.status==='pending');
      if(!reconsiderManual&&previous.schemaVersion===batch.schemaVersion&&previous.appliedStateSignature===batch.sourceSignature){
        batch.duplicateOf=previous.id;batch.entries=copy(previous.entries||[]);return batch;
      }
    }
    const batches=(source.providerImports||[]).filter(b=>b.provider===parsed.provider && b.area===parsed.area);
    const history=batches.flatMap(b=>b.entries||[]).reverse(),batchFor=new Map();
    for(const b of batches)for(const e of b.entries||[])batchFor.set(e,b);
    const addressed=new Set(),addressedSnapshots=new Set(),strongClients=new Set();
    for(const row of mixed?index.groups.keys():parsed.rows||[]){
      const entry=newEntry(row);batch.entries.push(entry);
      const clients=mixed?index.groups.get(row).clients:(source.clients||[]).filter(c=>clientMatches(c,row));
      if(parsed.provider==='codya'&&clients.length!==1&&(row.blank||row.current===0)){batch.entries.pop();continue;}
      if(clients.length!==1){entry.reason=clients.length?'Více klientů má stejné silné ID. Vyřeš duplicitu klientů.':'Klienta nelze jednoznačně spojit podle RČ/IČO. Jméno samo nestačí.';continue;}
      const client=clients[0];entry.clientId=client.id;entry.contextHash=contextHash(source,client.id,entry.isin,row);strongClients.add(s(client.id));
      if(mixed){
        const group=index.groups.get(row);
        group.all.forEach(r=>group.snap?addressedSnapshots.add(s(r.id)):addressed.add(rawRecordKey(r)));
        codyaPlan(entry,group,index.prices,source,parsed);
        entry.membership=codyaMembership(group);
        continue;
      }
      const owned=(source.investmentRecords||[]).filter(r=>!r.portfolioReplacedBy&&recordOwner(r,client,row));
      if(parsed.provider==='avant'){
        const fundRows=owned.filter(r=>recordIsin(r)===row.isin),exact=fundRows.filter(r=>r._providerTransactionKey===row.key),legacy=fundRows.filter(r=>!r._providerTransactionKey&&exactLegacy(r,row)),matches=[...exact,...legacy];
        if(!matches.length && !row.errors.length){
          const candidates=fundRows.filter(r=>awaitingPurchase(r,row)&&Math.abs(Date.parse(recordBasis(r).paymentDate)-Date.parse(row.paymentDate))<=86400000);
          matches.push(...candidates);
        }
        if(!matches.length&&!row.errors.length){
          const candidates=fundRows.filter(r=>settledCandidate(r,row));
          if(candidates.length===1)entry.dateCandidate=true;
          matches.push(...candidates);
        }
        fundRows.forEach(r=>{if(matches.includes(r))addressed.add(rawRecordKey(r));});
        if(row.errors?.length){entry.reason=row.errors.join(' ');continue;}
        if(batch.errors.length){entry.reason=batch.errors.join(' ');continue;}
        if(!['Platba','Odkup'].includes(row.transactionType)){entry.reason='Převod nebo konverzi zpracuj ručně po kontrole obou stran pohybu. Výpis se uchová pro kontrolu.';continue;}
        if(matches.length>1){entry.identityConflict=true;entry.reason='Více pozic odpovídá jedné transakci. Vyber správnou vazbu ručně v evidenci.';continue;}
        if(matches.length===1){
          const record=matches[0];
          finishExisting(entry,record,'record',source,'avant');
          if(entry.dateCandidate){
            entry.status='pending';
            entry.reason='V CRM je stejný pohyb podle klienta, ISIN, částky, počtu CP a kurzu. Liší se data. Ověř přiřazení ke stávajícímu záznamu.';
            continue;
          }
          if(awaitingPurchase(record,row)){
            if(recordBasis(record).paymentDate!==row.paymentDate){
              entry.settlementCandidate=true;entry.status='pending';entry.reason='Nalezen čekající nákup stejného klienta, ISIN a částky. Datum platby se liší o den; ověř přiřazení a údaje.';continue;
            }
            if(!row.emissionDate || (row.units>0 && row.issueNav>0 && row.emissionDate>=row.paymentDate)){
              entry.autoFields=row.emissionDate?['units','issueNav','emissionDate']:[];
              entry.changes=entry.changes.filter(c=>entry.autoFields.includes(c.field));
              entry.status=sameSourceRecord(record,row)&&!entry.changes.length?'unchanged':'auto';
              entry.reason=row.emissionDate?'Emise se doplní ke stávajícímu nákupu.':'Spárováno se stávající platbou; čeká na emisi.';
            }
          }
          continue;
        }
        const otherSameFund=fundRows;
        entry.positionSignature=hash(otherSameFund.map(rawRecordKey).sort());
        const ambiguous=otherSameFund.some(r=>{const basis=recordBasis(r),order=identifier(r.Pokyn||r._providerSource?.orderId),contract=identifier(r.Spis||r._providerSource?.contractRef);return !order||order===row.orderId||basis.paymentDate===row.paymentDate||contract&&row.contractRef===contract;});
        entry.canAccept=!!row.key&&!ambiguous&&(row.transactionType!=='Odkup'||otherSameFund.length>0);
        entry.newPosition=true;entry.reason=otherSameFund.length?'Nový nebo nespárovaný pokyn u existujícího fondu. Potvrď pouze pokud jde o samostatnou novou transakci.':'Ve výpisu je nová pozice. Vytvoří se pouze po tvém potvrzení.';
        if(!entry.canAccept)entry.reason='Nelze vyloučit existující ruční pozici nebo chybí původní nákup. Nejprve oprav vazbu v evidenci; nová kopie se nevytvoří.';
      }else{
        const records=owned.filter(r=>codyaMatches(r,row)),snapshots=(source.investmentSnapshots||[]).filter(r=>same(r.clientId,client.id)&&codyaMatches(r,row)),kind=parsed.area==='investice'?'snapshot':'record',matches=kind==='snapshot'?snapshots:records;
        records.forEach(r=>addressed.add(rawRecordKey(r)));
        if(!matches.length&&(row.blank||row.current===0)){batch.entries.pop();continue;}
        if(row.errors?.length){entry.reason=row.errors.join(' ');continue;}
        if(batch.errors.length){entry.reason=batch.errors.join(' ');continue;}
        if(row.blank){entry.reason='Prázdná buňka není nula; CRM se nezmění.';continue;}
        if(matches.length!==1){entry.reason=matches.length?'Souhrnnou hodnotu fondu nelze automaticky rozdělit mezi více pozic.':'Není jednoznačná shoda celého názvu fondu včetně třídy. Hodnota se nepřiřadí podle podobnosti.';continue;}
        const target=matches[0];entry.isin=recordIsin(target)||s(target.isin);entry.incoming.isin=entry.isin;
        finishExisting(entry,target,kind,source,'codya');
      }
    }
    // Absence in a full report is a review item, never an instruction to remove assets.
    const belongsToProvider=record=>{const company=normal(s(typeof invCompany==='function'?invCompany(record):record['Investiční společnost']||record['Investicni spolecnost']||record.Společnost||record.Spolecnost||record.Producent||record.company).split(/\s[-–]\s/)[0]);return record._providerSource?.provider===parsed.provider||record.providerValuation?.provider===parsed.provider||(parsed.provider==='avant'?/^avant(?:a)?(?:$| invest)/.test(company):['codya','codie','kodya'].includes(company))||parsed.provider==='codya'&&parsed.area==='investice'&&company==='vigo public';};
    (source.investmentRecords||[]).filter(belongsToProvider).forEach(record=>{
      if(parsed.provider==='codya'&&parsed.area==='investice')return;
      if(record.portfolioReplacedBy||addressed.has(rawRecordKey(record)))return;
      const entry=newEntry({key:'missing:'+rawRecordKey(record),missing:true,isin:recordIsin(record),fund:recordFund(record),errors:[]});
      const candidates=strictRecordClients(source,record);
      entry.clientId=candidates.length===1?candidates[0].id:null;entry.targetKey=targetFor(record);entry.recordKey=entry.targetKey.key;entry.targetHash=hash(record);entry.contextHash=contextHash(source,entry.clientId,entry.isin,record);entry.reason='Pozice vedená v CRM v tomto výpisu chybí. CRM ji ponechává beze změny.';batch.entries.push(entry);
    });
    if(parsed.provider==='codya'&&(mixed||parsed.area==='investice'))(source.investmentSnapshots||[]).filter(belongsToProvider).forEach(record=>{if(record.portfolioReplacedBy||addressedSnapshots.has(s(record.id))||batch.entries.some(e=>e.targetKey?.kind==='snapshot'&&same(e.targetKey.key,record.id)))return;const entry=newEntry({key:'missing-snapshot:'+record.id,missing:true,isin:recordIsin(record),fund:s(record.product),errors:[]});entry.clientId=(source.clients||[]).some(c=>same(c.id,record.clientId))?record.clientId:null;entry.targetKey=targetFor(record,'snapshot');entry.targetHash=hash(record);entry.contextHash=contextHash(source,entry.clientId,entry.isin,record);entry.reason='Pozice vedená v CRM v tomto výpisu chybí. Zůstává beze změny.';batch.entries.push(entry);});
    const targetCounts=new Map();batch.entries.filter(e=>e.targetKey&&!e.incoming.missing).forEach(e=>{const key=canonical(e.targetKey);targetCounts.set(key,(targetCounts.get(key)||0)+1);});
    batch.entries.forEach(entry=>{
      if(entry.targetKey&&!entry.incoming.missing&&targetCounts.get(canonical(entry.targetKey))>1){entry.status='pending';entry.identityConflict=true;entry.canAccept=false;entry.reason='Více řádků výpisu míří na stejnou pozici CRM. Nejprve ověř jednotlivé pokyny.';}
      entry.inputFingerprint=hash({provider:batch.provider,clientId:entry.clientId,incoming:sourceComparable(entry.incoming)});
      if(entry.identityConflict||entry.incoming.errors?.length||batch.errors.length||entry.clientId==null)return;
      const old=history.find(e=>e.inputFingerprint===entry.inputFingerprint&&(['kept','accepted','dismissed','reviewed'].includes(e.status)||e.status==='pending'&&Object.keys(e.fieldDecisions||{}).length>0)&&e.targetHash===entry.targetHash&&e.contextHash===entry.contextHash&&!e.identityConflict&&
        (!entry.newPosition||e.newPosition&&entry.canAccept===e.canAccept&&e.positionSignature===entry.positionSignature));
      if(mixed&&entry.dateConflict){
        const last=history.find(e=>e.incoming?.key===entry.incoming.key&&same(e.clientId,entry.clientId));
        if(last?.dateConflict&&retained(last)&&last.targetHash===entry.targetHash&&last.membership===entry.membership){
          retainDecision(entry,last,'Nesoulad dat již byl zkontrolován. Ocenění zůstává beze změny.');return;
        }
      }
      if(parsed.provider==='avant'){
        const row=entry.incoming;
        if(row.missing && entry.targetKey){
          const last=history.find(e=>same(e.clientId,entry.clientId) && canonical(e.targetKey)===canonical(entry.targetKey));
          if(last?.incoming?.missing && ['kept','dismissed'].includes(last.status)){
            entry.status=last.status;entry.resolvedAt=last.resolvedAt;
            entry.reason='Stejná pozice ve výpisu nadále chybí. Dřívější potvrzení zůstává v platnosti.';return;
          }
        }
        const prior=history.find(e=>same(e.clientId,entry.clientId) && e.incoming?.key===row.key && row.key &&
          !(batchFor.get(e)===previous&&previous?.schemaVersion<4&&e.status==='pending'&&!Object.keys(e.fieldDecisions||{}).length));
        if((entry.dateCandidate||entry.settlementCandidate||entry.newPosition)&&reviewedMovement(entry,prior,batchFor.get(prior))){
          retainDecision(entry,prior,entry.targetKey?
            'Spárováno se stávajícím pohybem. Podle předchozí kontroly zůstávají data a hodnoty v CRM beze změny.':
            'Tento pokyn už byl zkontrolován. Původní rozhodnutí platí, další pozice se nevytvoří.');
          return;
        }
        if(entry.status==='pending'&&(prior?.issuePreserved||prior?.status==='auto'&&prior.autoFields?.includes('emissionDate'))&&
            prior.targetKey?.key===entry.targetKey?.key&&prior.targetHash===entry.targetHash&&prior.inputFingerprint===entry.inputFingerprint&&
            entry.changes.every(c=>['current','nav','valuationDate'].includes(c.field))){
          entry.issuePreserved=true;entry.status='unchanged';entry.reason='Emise už je doplněna. Původní ocenění v CRM zůstává zachováno.';return;
        }
        const kept=retained(prior);
        if(kept && sameMovement(prior.incoming,row) && !entry.targetKey && !prior.targetKey && !entry.canAccept &&
            ['Převod','Konverze'].includes(row.transactionType)){
          entry.status=prior.status;entry.resolvedAt=prior.resolvedAt;
          entry.reason='Tento pohyb už byl zkontrolován v předchozím výpisu. Původní rozhodnutí platí.';return;
        }
        if(entry.status==='pending' && prior && entry.targetKey && sameMovement(prior.incoming,row) &&
            entry.reason==='Výpis má starší datum ocenění než CRM.' &&
            ['accepted','auto','unchanged','kept'].includes(prior.status)){
          entry.status='unchanged';entry.reason='Pohyb je známý a CRM má novější ocenění.';return;
        }
      }
      if(old&&(old.status!=='accepted'||entry.status==='unchanged')){entry.status=old.status;entry.reason=old.status==='pending'?entry.reason+' Již provedená rozhodnutí jsou zachována.':'Stejné údaje u nezměněné pozice již byly zkontrolovány. Rozhodnutí je zachováno v historii.';entry.resolvedAt=old.resolvedAt;entry.fieldDecisions=copy(old.fieldDecisions||{});}
    });
    // A fully transferred holding is not a new purchase for the former owner.
    // Require both reviewed legs, a zero balance, and one existing destination lot.
    if(parsed.provider==='avant'&&!batch.errors.length){
      for(const entry of batch.entries){
        const r=entry.incoming;
        if(!entry.newPosition||entry.status!=='pending'||!entry.canAccept||r.transactionType!=='Platba'||!(r.units>0)||r.errors.length)continue;
        const group=batch.entries.filter(e=>e.isin===entry.isin&&!e.incoming.missing);
        const own=group.filter(e=>same(e.clientId,entry.clientId));
        if(own.length!==2)continue;
        const out=own.find(e=>e!==entry),a=out?.incoming;
        if(!a||!retained(out)||a.transactionType!=='Převod'||a.errors.length||!near(a.units,-r.units,.000001)||
          !near(a.current,-r.current)||a.valuationDate!==r.valuationDate||a.emissionDate<r.emissionDate)continue;
        const inbound=group.filter(e=>e.clientId!=null&&!same(e.clientId,entry.clientId)&&e.incoming.transactionType==='Převod'&&
          e.incoming.emissionDate===a.emissionDate&&near(e.incoming.units,r.units,.000001)&&near(e.incoming.amount,-a.amount)&&
          near(e.incoming.current,r.current)&&e.incoming.valuationDate===r.valuationDate);
        if(inbound.length!==1||!retained(inbound[0])||inbound[0].incoming.errors.length)continue;
        const to=inbound[0].incoming,dest=source.clients.find(c=>same(c.id,inbound[0].clientId));
        const from=source.clients.find(c=>same(c.id,entry.clientId));
        const active=(source.investmentRecords||[]).filter(o=>!o.portfolioReplacedBy&&recordIsin(o)===r.isin);
        if(!dest||!from||active.some(o=>recordOwner(o,from,r)))continue;
        const match=active.filter(o=>{
          const b=recordBasis(o);
          return recordOwner(o,dest,to)&&b.transactionType==='Platba'&&near(b.units,r.units,.000001)&&
            near(b.amount,r.amount)&&b.emissionDate===r.emissionDate&&b.paymentDate===r.paymentDate;
        });
        if(match.length!==1)continue;
        entry.status='unchanged';entry.canAccept=false;entry.closedTransfer=true;
        entry.reason='Celý nákup byl převeden. Obě strany převodu souhlasí a příjemce už má pozici v CRM.';
      }
    }
    return batch;
  }

  function sourceSnapshot(row,provider) {return {...sourceComparable(row),provider};}
  function remapReferences(oldKey,newKey,currentBatch) {
    if(!oldKey||!newKey||oldKey===newKey||typeof providerStorageRemapRecordReferences!=='function')return;
    const changed=(state.investmentRecords||[]).filter(r=>r.redemptionSourceRecordKey===oldKey||r['Odkup z nákupu']===oldKey).map(record=>({record,beforeHash:hash(record),beforeKey:rawRecordKey(record)}));
    providerStorageRemapRecordReferences(oldKey,newKey);
    // Only the reference rewrite performed here may refresh another preview's hash.
    // A record already changed by the user never passes the beforeHash comparison.
    const batches=new Set([...(state.providerImports||[]),currentBatch]);
    changed.forEach(({record,beforeHash,beforeKey})=>{const afterKey=rawRecordKey(record),afterHash=hash(record);batches.forEach(batch=>(batch?.entries||[]).forEach(entry=>{if(entry.targetKey?.kind==='record'&&[beforeKey,afterKey].includes(entry.targetKey.key)&&entry.targetHash===beforeHash){entry.targetKey={kind:'record',key:afterKey};entry.recordKey=afterKey;entry.targetHash=afterHash;}}));});
  }
  function applyEntry(entry,batch,selectedFields) {
    if(entry.membership&&batch.provider==='codya'){
      const group=codyaIndex(state,{rows:[entry.incoming]}).groups.get(entry.incoming);
      if(!group?.all||entry.membership!==codyaMembership(group))throw new Error('Změnily se nákupy této třídy. Načti výpis znovu.');
    }
    if(batch.provider==='codya'&&entry.parts?.length){
      for(const part of entry.parts){
        if(hash(findTarget(state,part.targetKey))!==part.targetHash)throw new Error('Jedna z pozic se změnila. Načti výpis znovu.');
        if(part.status!=='unchanged')applyEntry(part,batch,['current','valuationDate']);
      }
      entry.targetHash=hash(entry.parts.map(p=>p.targetHash));entry.updatedAt=timestamp();
      return;
    }
    const row=entry.incoming,client=(state.clients||[]).find(c=>same(c.id,entry.clientId));
    if(!client||!clientMatches(client,row))throw new Error('Klient nebo jeho identita se změnila. Načti výpis znovu.');
    let record=findTarget(state,entry.targetKey),kind=entry.targetKey?.kind||'record';
    if(entry.contextHash&&contextHash(state,entry.clientId,entry.isin,record||row)!==entry.contextHash)throw new Error('Identita klienta nebo aktuální údaje fondu se změnily. Načti výpis znovu.');
    if(entry.targetKey&&!record)throw new Error('Původní investice již není jednoznačně dostupná. Načti výpis znovu.');
    if(record&&entry.targetHash&&hash(record)!==entry.targetHash)throw new Error('Investice byla po náhledu změněna. Načti výpis znovu.');
    if(!record){
      if(!entry.newPosition||batch.provider!=='avant'||!row.key||!['Platba','Odkup'].includes(row.transactionType))throw new Error('Tuto položku nelze vytvořit importem.');
      if((state.investmentRecords||[]).some(r=>r._providerTransactionKey===row.key))throw new Error('Transakce již existuje. Načti výpis znovu.');
      const liveFund=(state.investmentRecords||[]).filter(r=>!r.portfolioReplacedBy&&recordOwner(r,client,row)&&recordIsin(r)===row.isin);
      if(liveFund.some(r=>!r._providerTransactionKey&&(exactLegacy(r,row)||recordBasis(r).paymentDate===row.paymentDate)))throw new Error('Od náhledu byla doplněna odpovídající ruční pozice. Načti výpis znovu, aby nevznikla duplicita.');
      if(row.transactionType==='Odkup'&&!liveFund.some(r=>txName(r['Typ transakce']||r.transactionType||'Platba')==='Platba'))throw new Error('Není dostupný původní nákup pro tento odkup. Nejprve ověř transakce.');
      record={Investor:client.name||row.investor,'RČ':row.birthId,'IČO':row.companyId,ClientID:row.birthId?'RC_'+row.birthId:s(client.id),'Investiční společnost':'Avant',Fond:row.fund,ISIN:row.isin,'Typ CP':row.securityType,'Typ produktu':'FKI','Typ transakce':row.transactionType,Spis:row.contractRef,Pokyn:row.orderId,_source:'provider-import',_createdAt:timestamp()};
      state.investmentRecords=state.investmentRecords||[];state.investmentRecords.push(record);
    }
    const oldKey=kind==='record'&&!entry.newPosition?rawRecordKey(record):'',fields=new Set(Array.isArray(selectedFields)?selectedFields:entry.changes.map(x=>x.field));
    if(entry.newPosition)Object.keys(LABELS).forEach(field=>fields.add(field));
    if(!Array.isArray(selectedFields))['current','nav','valuationDate'].forEach(field=>{if(!empty(row[field]))fields.add(field);});
    const mapping={amount:'Čistá investice',units:'Počet vydaných CP',issueNav:'Upisovací hodnota',paymentDate:'Datum připsání platby',emissionDate:'Datum emise'};
    if(kind==='record')Object.entries(mapping).forEach(([field,key])=>{if(fields.has(field)&&row[field]!==undefined&&row[field]!==null&&row[field]!=='')record[key]=row[field];});
    const valuationChanged=['current','nav','valuationDate'].some(field=>fields.has(field));
    if(valuationChanged){
      const prior=record.providerValuation||{},valuation={...prior,provider:batch.provider,date:row.valuationDate||prior.date};
      if(batch.provider==='codya'&&row.nav==null)delete valuation.nav;
      if(fields.has('current')&&row.current!==null&&row.current!==undefined){valuation.current=row.current;if(kind==='snapshot'){record.current=row.current;record.currentBeforeRedemption=row.current;if(Number.isFinite(+record.invested)&&!record.manualPerformanceOverride){record.gainAmount=row.current-Number(record.invested);record.gainPct=+record.invested?record.gainAmount/+record.invested*100:0;}}else {record['Aktuální hodnota investice']=row.current;if(record.fkiValuationMode==='manual')record.fkiManualCurrent=Math.max(0,row.current);}}
      if(fields.has('nav')&&row.nav!==null&&row.nav!==undefined)valuation.nav=row.nav;
      if(kind==='snapshot')record.date=valuation.date;
      else if(batch.provider!=='codya'||manual(record,kind))record['Poslední schválená hodnota do']=valuation.date;
      record.providerValuation=valuation;
    }
    if(row.transactionType==='Odkup'&&(fields.has('amount')||valuationChanged)){record.providerValuation=record.providerValuation||{provider:batch.provider,date:row.valuationDate};record.providerValuation.redemptionValue=Math.abs(number(record['Čistá investice'])||0);}
    record._providerClientId=client.id;if(batch.provider==='avant')record._providerTransactionKey=row.key;
    record._providerSource=sourceSnapshot(row,batch.provider);record._providerImportedAt=timestamp();record._updatedAt=timestamp();
    if(kind==='record'&&valuationChanged&&!manual(record,kind))record.fkiValuationMode='statement';
    const nextTarget=targetFor(record,kind);if(kind==='record')remapReferences(oldKey,nextTarget.key,batch);
    entry.targetKey=nextTarget;entry.recordKey=kind==='record'?nextTarget.key:'';entry.targetHash=hash(record);entry.contextHash=contextHash(state,entry.clientId,entry.isin,record);entry.updatedAt=timestamp();
    return record;
  }
  function atomic(change) {
    const before=copy(state);
    try {const result=change();if(typeof persist!=='function'||persist()===false)throw new Error('Uložení se nezdařilo. Data zůstala beze změny.');return result;}
    catch(error){state=before;return {ok:false,error:error.message||String(error)};}
  }
  function providerImportCommit(batch,original=null) {
    if(!batch||!Array.isArray(batch.entries))return {ok:false,error:'Chybí platný náhled importu.'};
    if(batch.errors?.length)return {ok:false,error:batch.errors.join(' ')};
    if(signature(state)!==batch.sourceSignature||reviewSignature(state)!==batch.reviewSignature)return {ok:false,error:'CRM se během náhledu změnilo. Načti výpis znovu před potvrzením.'};
    const existing=(state.providerImports||[]).find(b=>b.fingerprint===batch.fingerprint||same(b.id,batch.replacesBatchId));
    const originals=[...(existing?.originalFiles||[])];
    const addOriginal=original && !originals.some(f=>f.dataUrl===original.dataUrl);
    if(addOriginal)originals.push(original);
    if(batch.duplicateOf&&existing&&existing.appliedStateSignature===signature(state)){
      const result={ok:true,batchId:existing.id,applied:0,duplicate:true};
      const planned=batch.entries.filter(e=>e.status==='pending'&&e.plannedDecisions?.length);
      if(!planned.length&&!addOriginal)return result;
      return atomic(()=>{
        if(addOriginal)existing.originalFiles=originals;
        for(const e of planned){
          const target=existing.entries.find(x=>x.id===e.id&&x.status==='pending');
          if(!target)throw new Error('Kontrola se změnila. Načti výpis znovu.');
          for(const d of e.plannedDecisions)result.applied+=decide(target,existing,d.action,d.fields);
        }
        existing.updatedAt=timestamp();existing.appliedStateSignature=signature(state);
        return {...result,duplicate:!planned.length};
      });
    }
    if(existing&&!same(existing.id,batch.replacesBatchId))return {ok:false,error:'Výpis již byl uložen. Načti náhled znovu.'};
    return atomic(()=>{
      const saved=copy(batch);
      if(originals.length)saved.originalFiles=originals;
      let applied=0;
      for(const entry of saved.entries){
        if(entry.plannedDecisions?.length){
          for(const d of entry.plannedDecisions)applied+=decide(entry,saved,d.action,d.fields);
          delete entry.plannedDecisions;
        }else if(entry.status==='auto'){
          applyEntry(entry,saved,entry.autoFields);applied++;
        }
      }
      saved.updatedAt=timestamp();saved.appliedStateSignature=signature(state);
      delete saved.sourceSignature;delete saved.reviewSignature;delete saved.duplicateOf;
      state.providerImports=state.providerImports||[];
      const index=state.providerImports.findIndex(b=>same(b.id,saved.id));
      if(index>=0)state.providerImports[index]=saved;else state.providerImports.push(saved);
      return {ok:true,batchId:saved.id,applied,duplicate:false};
    });
  }
  function providerImportDecisionGroups(entry) {
    const groups=[],valuation=['current','nav','valuationDate'];
    if(entry.settlementCandidate||entry.dateCandidate){
      const fields=entry.changes.map(c=>c.field);
      if(fields.some(f=>valuation.includes(f)))for(const f of valuation)if(!fields.includes(f)&&!empty(entry.incoming[f]))fields.push(f);
      return [{key:entry.settlementCandidate?'settlement':'dates',label:entry.settlementCandidate?'Přiřadit výpis k čekajícímu nákupu':'Přiřadit ke stávající transakci',fields}];
    }
    if(entry.newPosition||!entry.changes?.length)return [{key:'entry',label:'Celá položka',fields:[]}];
    for(const c of entry.changes){
      const key=valuation.includes(c.field)?'valuation':c.field;
      if(groups.some(g=>g.key===key))continue;
      groups.push({key,label:key==='valuation'?'Ocenění (hodnota, NAV a datum)':c.label||c.field,fields:key==='valuation'?valuation.filter(f=>!empty(entry.incoming[f])):[c.field]});
    }
    return groups;
  }
  function decide(entry,batch,action,selectedFields) {
    if(!['accept','keep','dismiss'].includes(action))throw new Error('Neznámé rozhodnutí.');
    if(action==='accept'&&!entry.canAccept)throw new Error('Tato položka vyžaduje ruční doplnění nebo opravu vazby v CRM.');
    const groups=providerImportDecisionGroups(entry),decisions=entry.fieldDecisions||{};
    if(Array.isArray(selectedFields)){
      if(!selectedFields.length||selectedFields.some(f=>!Object.hasOwn(LABELS,f)))throw new Error('Vyber platné údaje importu.');
      if(entry.newPosition)throw new Error('Nová transakce se přijímá jako celek.');
      for(const group of groups)if(group.fields.some(f=>selectedFields.includes(f))&&!group.fields.every(f=>selectedFields.includes(f)))throw new Error('Aktuální hodnotu, NAV a datum ocenění přijmi společně.');
    }
    const chosen=groups.filter(g=>!decisions[g.key]&&(!Array.isArray(selectedFields)||g.fields.some(f=>selectedFields.includes(f))));
    if(!chosen.length)return 0;
    if(action==='accept')applyEntry(entry,batch,entry.newPosition?undefined:chosen.flatMap(g=>g.fields));
    const at=timestamp();entry.fieldDecisions=decisions;
    for(const g of chosen)decisions[g.key]={action,fields:g.fields,at,changes:copy(entry.changes.filter(c=>g.fields.includes(c.field)))};
    const complete=groups.every(g=>decisions[g.key]);
    const actions=new Set(groups.map(g=>decisions[g.key]?.action));
    entry.status=complete?(actions.size===1?({accept:'accepted',keep:'kept',dismiss:'dismissed'}[action]):'reviewed'):'pending';
    entry.updatedAt=at;if(complete)entry.resolvedAt=at;
    entry.acceptedFields=Object.values(decisions).filter(d=>d.action==='accept').flatMap(d=>d.fields);
    const record=findTarget(state,entry.targetKey);
    if(record&&complete){entry.targetHash=hash(record);entry.contextHash=contextHash(state,entry.clientId,entry.isin,record);}
    return action==='accept'?1:0;
  }
  function providerImportResolve(batchId,entryId,action,selectedFields) {
    const batch=(state.providerImports||[]).find(b=>same(b.id,batchId)),entry=batch?.entries?.find(e=>same(e.id,entryId));
    if(!entry)return {ok:false,error:'Položka kontroly nebyla nalezena.'};
    if(entry.status!=='pending')return {ok:true,batchId:batch.id,applied:0,duplicate:true};
    return atomic(()=>{const applied=decide(entry,batch,action,selectedFields);batch.updatedAt=timestamp();batch.appliedStateSignature=signature(state);return {ok:true,batchId:batch.id,applied,duplicate:false};});
  }
  Object.assign(window,{providerImportParseAvant,providerImportParseCodya,providerImportBuildPlan,providerImportCommit,providerImportResolve,providerImportDecisionGroups});
})();
