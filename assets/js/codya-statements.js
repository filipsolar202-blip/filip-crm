/* CODYA account and transaction statements. All processing stays in this browser. */
(function(){
  'use strict';
  const fail=message=>{throw Error(message);};
  const expect=(ok,message)=>{if(!ok)fail(message);};
  const close=(x,y,t=.0051)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=t;
  const sum=(rows,key)=>rows.reduce((total,row)=>total+row[key],0);
  const number=text=>{
    expect(/^-?(?:\d{1,3}(?: \d{3})+|\d+)(?:,\d+)?$/.test(text),'Chybí částka nebo počet kusů v PDF.');
    const n=Number(text.replace(/ /g,'').replace(',','.'));
    expect(Number.isFinite(n),'Neplatné číslo ve výpisu.');return n;
  };
  function date(text){
    const m=/^(\d\d?)\. *(\d\d?)\. *(\d{4})$/.exec(text);
    expect(m,'Neplatný formát data v PDF.');
    const iso=[m[3],m[2].padStart(2,'0'),m[1].padStart(2,'0')].join('-');
    expect(!isNaN(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso,'Neplatné datum v PDF.');return iso;
  }
  function parse(items){
    const a=items.map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
    const field=key=>{const i=a.lastIndexOf(key);expect(i>=0&&a[i+1],'V PDF chybí údaj „'+key+'“.');return a[i+1];};
    const kind=a.includes('VÝPIS Z MAJETKOVÉHO ÚČTU')?'balance':a.includes('VÝPIS TRANSAKCÍ')?'transactions':'';
    expect(kind&&a.some(v=>v.includes('CODYA investiční společnost')),'Vyberte majetkový nebo změnový PDF výpis z Codyi.');
    const account=field('Číslo Smlouvy:'),investor=field('Investor:');
    expect(/^\d{6,16}$/.test(account),'Ve výpisu není jednoznačné číslo smlouvy.');
    const day=date(kind==='balance'?field('Výpis ze dne:'):field('Přehled za období:').split(/do\s+/).at(-1));
    const rows=[],isinAt=t=>t?.match(/\b([A-Z]{2}[A-Z0-9]{9}\d)$/)?.[1];
    if(kind==='balance'){
      const totalAt=a.indexOf('CELKEM'),stop=a.findIndex(v=>/^Vyplacené podíly/.test(v));
      expect(totalAt>0&&a[totalAt+1]==='CZK','Chybí součet v CZK.');
      for(let i=0;i<(stop>0?stop:a.length);i++){
        const isin=isinAt(a[i]);if(!isin)continue;
        expect(a[i+1]==='CZK','Neznámá měna nebo formát pozice u '+isin+'.');
        if(i>totalAt){
          const payment=date(a[i+2]),amount=number(a[i+3]);
          expect(payment<=day&&amount>0,'Neplatná čekající platba.');
          rows.push({type:'pending',isin,payment,amount});continue;
        }
        const units=number(a[i+2]),nav=number(a[i+3]);
        let k=i+4,d=a[k++];if(!/\d{4}$/.test(d))d+=' '+a[k++];
        const valuation=date(d),current=number(a[k]);
        expect(units>0&&nav>0&&valuation<=day&&close(units*nav,current),'Počet kusů, cena nebo ocenění nesouhlasí u '+isin+'.');
        rows.push({type:'balance',isin,units,nav,valuation,current});
      }
      const balances=rows.filter(r=>r.type==='balance');
      expect(new Set(balances.map(r=>r.isin)).size===balances.length&&close(balances.reduce((v,r)=>v+r.units*r.nav,0),number(a[totalAt+2]),.011),'Součet pozic se liší od celkové hodnoty v PDF.');
    }else{
      const end=a.indexOf('REALIZOVANÉ NÁKUPY CELKEM:');
      expect(end>0&&a[end+3]==='CZK','Chybí součet nákupů v CZK.');
      let isin='';
      for(let i=0;i<end;i++){
        if(a[i]==='FOND:')isin='';
        if(isinAt(a[i]))isin=isinAt(a[i]);
        if(a[i]==='Změna'&&a[i+1]==='administrátora'){
          const part=a.slice(i+2,i+9);
          expect(isin&&part[6]==='CZK','Nejasná změna administrátora.');
          rows.push({type:'transfer',isin,emission:date(part[1]),units:number(part[2]),amount:number(part[5])});i+=8;continue;
        }
        if(a[i]!=='NÁKUP')continue;
        expect(isin,'Nákup bez ISIN.');const payment=date(a[i+1]);
        if(a[i+3]==='CZK'){
          const amount=number(a[i+2]);expect(amount>0&&payment<=day,'Neplatná čekající platba.');
          rows.push({type:'pending',isin,payment,amount});i+=3;continue;
        }
        const emission=date(a[i+2]),units=number(a[i+3]),price=number(a[i+4]),fee=number(a[i+5]),amount=number(a[i+6]);
        expect(a[i+7]==='CZK'&&units>0&&price>0&&fee>=0&&payment<=emission&&emission<=day&&close(units*price+fee,amount,.011),'Nesouhlasí nákup nebo měna u '+isin+'.');
        rows.push({type:'purchase',isin,payment,emission,units,price,fee,amount});i+=7;
      }
      const bought=rows.filter(r=>r.type==='purchase'),transfers=rows.filter(r=>r.type==='transfer');
      expect(close(sum(bought,'amount'),number(a[end+2]))&&close(sum(bought,'fee'),number(a[end+1]),.01+bought.length*.005)&&
        a[end+4]==='REALIZOVANÉ PRODEJE CELKEM:'&&close(sum(transfers,'amount'),number(a[end+6]))&&
        a.slice(0,end).filter(x=>x==='CZK').length===rows.length,'Výpis obsahuje prodej, jinou operaci nebo neúplná data. Pro kontrolu použijte i majetkový výpis.');
    }
    expect(rows.length,'Ve výpisu nejsou čitelné pozice.');
    return {account,investor,day,kind,rows};
  }
  async function read(file){
    expect(file.size<=10*1024*1024,'PDF překračuje 10 MB.');
    const pdf=await import('../vendor/pdfjs/pdf.min.mjs');
    pdf.GlobalWorkerOptions.workerSrc=new URL('assets/vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;
    const bytes=await file.arrayBuffer();
    const doc=await pdf.getDocument({data:bytes.slice(0),isEvalSupported:false,useSystemFonts:false,stopAtErrors:true}).promise;
    try{
      const items=[];expect(doc.numPages<=80,'Příliš mnoho stran ve výpisu.');
      for(let i=1;i<=doc.numPages;i++){
        const page=await doc.getPage(i);const text=await page.getTextContent();
        items.push(...text.items.map(x=>x.str||''));
      }
      const parsed=parse(items);
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      const original=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve({name:file.name,size:file.size,type:'application/pdf',digest,dataUrl:reader.result});
        reader.onerror=()=>reject(reader.error);reader.readAsDataURL(new Blob([bytes],{type:'application/pdf'}));
      });
      return {...parsed,original};
    }finally{await doc.destroy();}
  }

  const keyName=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\b(phdr|mgr|mudr|rndr|ing|bc|judr|doc|prof|phd|mba)\b\.?/g,' ').replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).sort().join(' ');
  const known=o=>!o.portfolioReplacedBy&&/^codya$/i.test(o.company||o['Investiční společnost']||'');
  const cid=o=>String(o._providerClientId??o.clientId??'');
  const recIsin=o=>String(o.ISIN||o['rp.ISIN']||o.isin||'').toUpperCase();
  const clone=o=>JSON.parse(JSON.stringify(o));
  // Keep the entire batch tied to the exact ledger that was previewed.
  const signature=s=>JSON.stringify([s.clients.map(c=>[c.id,c.name,c.birthId,c.managementPartnerId,c.documents?.map(d=>[d.id,d.updatedAt,d.deletedAt])]),s.investmentRecords,s.investmentSnapshots,s.fundValues,(s.providerImports||[]).map(b=>[b.id,b.updatedAt])]);
  function matchAccount(s,doc){
    const records=[...s.investmentRecords,...s.investmentSnapshots].filter(known);
    const links=records.filter(o=>o._codyaAccount===doc.account);
    const ids=new Set(links.map(cid));
    const named=s.clients.filter(c=>keyName(c.name)===keyName(doc.investor));
    if(ids.size===1&&named.filter(c=>ids.has(String(c.id))).length===1){
      return {client:named.find(c=>ids.has(String(c.id))),bound:true};
    }
    if(!links.length&&named.length===1)return {client:named[0],bound:false};
    return {};
  }
  function plan(s,docs,confirmed={}){
    const report={changes:[],issues:[],matches:[],bindings:[],older:0,waiting:0,transfers:0,signature:signature(s)};
    const byAccount=new Map(),prices=new Map(),targets=new Set(),quotesByDay=new Map();
    for(const doc of docs){
      const bag=byAccount.get(doc.account)||{};
      expect(Object.values(bag).every(d=>keyName(d.investor)===keyName(doc.investor)),
        'U stejné smlouvy se liší jména investorů. Výpisy zkontrolujte jednotlivě.');
      for(const row of doc.rows.filter(r=>r.type==='balance')){
        const key=row.isin+'|'+row.valuation;
        expect(!quotesByDay.has(key)||quotesByDay.get(key)===row.nav,'Ve výpisech se liší cena stejného fondu ke stejnému dni.');
        quotesByDay.set(key,row.nav);
      }
      if(bag[doc.kind]&&JSON.stringify(bag[doc.kind].rows)!==JSON.stringify(doc.rows))
        fail('Pro jednu smlouvu jste vybrali dva různé výpisy stejného typu. Vyberte pouze jeden.');
      if(!bag[doc.kind]||bag[doc.kind].day<doc.day)bag[doc.kind]=doc;
      byAccount.set(doc.account,bag);
    }
    for(const [account,bag] of byAccount){
      const doc=bag.balance||bag.transactions,who=doc.investor;
      const {client,bound}=matchAccount(s,doc);
      const note=(isin,reason)=>report.issues.push({who,isin,reason});
      if(!client||(client.managementPartnerId&&client.managementPartnerId!==ownManagementId())||Object.values(bag).some(d=>keyName(d.investor)!==keyName(who))){
        note('','Číslo smlouvy a klienta se nepodařilo jednoznačně ověřit.');continue;
      }
      if(!bound&&String(confirmed[account])!==String(client.id)){
        report.bindings.push({account,who,id:client.id});continue;
      }
      const owner=o=>{
        if(!known(o)||(o._codyaAccount&&o._codyaAccount!==account))return false;
        const id=String(o['RČ']||String(o.ClientID||'').match(/^RC[_-](.+)$/i)?.[1]||'').replace(/\D/g,'');
        const strong=String(client.birthId||'').replace(/\D/g,'');
        if(id&&id!==strong)return false;
        return cid(o)?cid(o)===String(client.id):!!id&&id===strong;
      };
      const holdings=s.investmentRecords.filter(owner),snaps=s.investmentSnapshots.filter(owner);
      const history=bag.transactions?.rows||[],balances=bag.balance?.rows||[];
      const isins=new Set([...balances,...history].map(r=>r.isin));
      if(bag.balance){
        const active=[...holdings.filter(o=>!investmentRecordIsPending(o)),...snaps.filter(o=>!investmentSnapshotIsPending(o))];
        for(const isin of new Set(active.filter(o=>o._codyaAccount===account).map(recIsin))){
          if(!isins.has(isin))note(isin,'Pozice v CRM chybí na majetkovém výpisu. Zůstává beze změny.');
        }
      }
      for(const isin of isins){
        const moves=history.filter(r=>r.isin===isin);
        const tx=moves.filter(r=>r.type==='purchase');
        const balance=balances.find(r=>r.isin===isin&&r.type==='balance');
        const waiting=(bag.balance?balances:history).filter(r=>r.isin===isin&&r.type==='pending');
        const transfers=moves.filter(r=>r.type==='transfer');
        if(transfers.length){
          if(!balance&&!waiting.length&&close(sum(transfers,'units'),sum(tx,'units'))&&
              !holdings.some(r=>recIsin(r)===isin)&&!snaps.some(r=>recIsin(r)===isin)){report.transfers++;continue;}
          note(isin,'Změna administrátora vyžaduje kontrolu.');continue;
        }
        const lots=holdings.filter(o=>recIsin(o)===isin),opf=snaps.filter(o=>recIsin(o)===isin);
        const area=opf.length?'investice':'fki',list=opf.length?opf:lots;
        if(lots.some(o=>o._codyaAccount&&String(o._providerClientId)!==String(client.id))||!list.length||opf.length>1||opf.length&&lots.length||lots.some(o=>invTx(o)!=='platba')||opf.some(o=>+o.redemptionAmount)){
          note(isin,'Chybí jednoznačná pozice nebo fond obsahuje převod či odkup.');continue;
        }
        if(list.some(o=>targets.has(o))){note(isin,'Dvě smlouvy míří na stejnou pozici.');continue;}
        const changes=list.map(source=>({source,after:clone(source)}));
        const active=()=>changes.filter(x=>opf.length||!investmentRecordIsPending(x.after));
        const fund=String(list[0].Fond||list[0].product||isin),used=new Set();
        const txKeys=tx.map(x=>JSON.stringify(x));
        let issue='';
        if(new Set(txKeys).size!==txKeys.length)issue='Nerozlišitelné opakované nákupy.';
        if(lots.length){
          for(const row of [...tx,...waiting]){
            const candidates=changes.filter(({source:o})=>o['Datum připsání platby']===row.payment&&close(+o['Čistá investice'],row.amount));
            if(candidates.length!==1||used.has(candidates[0])){issue='Nákup podle data platby a částky není jednoznačný.';break;}
            const pair=candidates[0],o=pair.after;used.add(pair);
            if(row.type==='pending'){
              if(o['Datum emise']||+o['Počet vydaných CP'])issue='Čekající platba má v CRM vyplněnou emisi.';
              continue;
            }
            if((o['Datum emise']&&o['Datum emise']!==row.emission)||(+o['Počet vydaných CP']&&+o['Počet vydaných CP']!==row.units)||
              (o['Datum emise']&&+o['Upisovací hodnota']&&!close(+o['Upisovací hodnota'],row.price,.000001))){
              issue='Datum emise, počet kusů nebo kurz se liší od dříve potvrzeného nákupu.';break;
            }
            o['Datum emise']=row.emission;o['Počet vydaných CP']=row.units;o['Upisovací hodnota']=row.price;
            o._codyaFee=row.fee;
            if(norm(o['Stav scénáře'])==='ceka')o['Stav scénáře']='';
            if(!balance&&!pair.source['Datum emise']){
              const q=invNavQuote(o,s);
              if(!(q.nav>0&&q.date)){issue='Pro novou emisi chybí cena. Přidejte i majetkový výpis.';break;}
              o.fkiValuationMode='nav';delete o.fkiManualCurrent;o['Aktuální hodnota investice']=row.units*q.nav;
            }
          }
        }else if(waiting.length)issue='Čekající platbu OPF nelze přičíst k vydaným kusům.';
        else if(tx.length){
          const o=changes[0].after,knownLots=o._codyaLots||[];
          const merged=knownLots.map(clone);
          for(const r of tx){
            const old=knownLots.find(t=>t.payment===r.payment&&t.amount===r.amount);
            if(old&&(old.emission!==r.emission||old.units!==r.units||old.price!==r.price)){issue='Nesouhlasí původní nákup OPF.';break;}
            if(!old)merged.push({payment:r.payment,emission:r.emission,price:r.price,fee:r.fee,amount:r.amount,units:r.units});
          }
          if(!issue&&merged.length!==knownLots.length){
            if(!balance||!close(sum(merged,'units'),balance.units,.000001)||
              (!knownLots.length&&(!close(+o.invested,sum(merged,'amount'))||(+o.quantity&&+o.quantity!==balance.units)))||
              (knownLots.length&&(!close(+o.invested,sum(knownLots,'amount'))||!close(+o.quantity,sum(knownLots,'units'),.000001)))){
              issue='K doložení součtu OPF přidejte majetkový výpis a celou historii nákupů.';
            }else{
              merged.sort((a,b)=>a.payment.localeCompare(b.payment));
              o._codyaLots=merged;o.quantity=balance.units;o.invested=o.investedBeforeRedemption=sum(merged,'amount');
              o.purchaseDate=merged[0].payment;o.emissionDate=merged.length===1?merged[0].emission:'';
              o.subscribeValue=merged.reduce((v,t)=>v+t.units*t.price,0)/o.quantity;
            }
          }
        }
        const issued=active(),qty=issued.reduce((v,x)=>v+Number(opf.length?x.after.quantity:x.after['Počet vydaných CP']),0);
        if(!issue&&balance&&(!close(qty,balance.units,.000001)||issued.some(x=>!(+(opf.length?x.after.quantity:x.after['Počet vydaných CP'])>0))))
          issue='Počet vydaných kusů nesouhlasí. Přidejte změnový výpis pro ověření emisí.';
        if(!issue&&bag.balance&&!balance&&issued.length)issue='Majetkový výpis nepotvrzuje vydané kusy.';
        if(!issue&&balance){
          const id=(opf.length?'investment-isin|':'isin|')+isin.toLowerCase(),shared=s.fundValues[id];
          const quotes=issued.map(x=>opf.length?investmentSnapshotValuation(x.source,s):invValuation(x.source,s));
          const newer=shared?.date>balance.valuation||quotes.some(q=>q.date>balance.valuation)||
            issued.some(x=>x.source.providerValuation?.date>balance.valuation);
          if(newer){report.older++;if(changes.some(x=>JSON.stringify(x.source)!==JSON.stringify(x.after)))issue='Starší výpis by změnil zaúčtovanou pozici.';}
          else if(shared?.date===balance.valuation&&+shared.nav>0&&!close(+shared.nav,balance.nav,.000001))issue='Cena ve stejný den nesouhlasí s katalogem.';
          else{
            if(shared&&shared.date<balance.valuation){
              const prior=prices.get(id);
              expect(!prior||prior.nav===balance.nav&&prior.date===balance.valuation,'Různé ceny téže třídy. Zkontrolujte data výpisů.');
            }
            for(const {after:o,source} of issued){
              const n=Number((balance.nav*Number(opf.length?o.quantity:o['Počet vydaných CP'])).toFixed(6));
              const q=opf.length?investmentSnapshotValuation(source,s):invValuation(source,s);
              if(q.date===balance.valuation&&close(q.value,n,.0051)&&!investmentRecordIsPendingSafe(source,opf.length))continue;
              if(opf.length){
                o.date=balance.valuation;o.current=o.currentBeforeRedemption=n;o.manualAumOverride=false;
                if(!o.manualPerformanceOverride){o.gainAmount=n-o.invested;o.gainPct=+o.invested?100*o.gainAmount/o.invested:0;}
              }else{
                o['Poslední schválená hodnota do']=balance.valuation;o['Poslední schválená hodnota CP']=balance.nav;
                o['Aktuální hodnota investice']=n;o.fkiValuationMode='nav';delete o.fkiManualCurrent;
              }
              o.providerValuation={provider:'codya',date:balance.valuation,current:n,nav:balance.nav};
            }
            if(shared&&shared.date<balance.valuation)prices.set(id,{date:balance.valuation,nav:balance.nav});
          }
        }
        if(issue){note(isin,issue);continue;}
        report.waiting+=waiting.length;
        let count=0;
        for(const pair of changes){
          const {source,after}=pair;targets.add(source);
          after._codyaAccount=account;after._providerClientId=client.id;
          if(JSON.stringify(after)===JSON.stringify(source))continue;
          count++;
          report.changes.push({...pair,area,clientId:client.id,isin,who,fund});
        }
        report.matches.push({who,account,clientId:client.id,isin,area,fund,count,waiting:waiting.length,day:doc.day});
      }
    }
    report.prices=Object.fromEntries(prices);
    return report;
  }
  function investmentRecordIsPendingSafe(o,opf){return opf?investmentSnapshotIsPending(o):investmentRecordIsPending(o);}

  function apply(s,report,docs){
    expect(report.signature===signature(s),'CRM se mezitím změnilo. Načtěte výpisy znovu.');
    expect(!report.bindings.length&&report.matches.length,'Není ověřená žádná pozice.');
    const stamp=new Date().toISOString();
    const files=[];
    for(const doc of docs){
      const matches=report.matches.filter(m=>m.account===doc.account);
      if(!matches.length||!doc.original)continue;
      const owner=s.clients.find(c=>c.id===matches[0].clientId);
      const file=doc.original;
      if(owner.documents?.some(d=>d.codyaDigest===file.digest)||files.some(d=>d.file.digest===file.digest))continue;
      const title=doc.kind==='balance'?'Codya · majetkový výpis':'Codya · změnový výpis';
      files.push({owner,file,title,date:doc.day,area:matches.some(m=>m.area==='fki')?'fki':'investments'});
    }
    if(!files.length&&!report.changes.length&&!Object.keys(report.prices).length)return false;
    for(const c of report.changes){
      const pool=c.area==='fki'?s.investmentRecords:s.investmentSnapshots;
      expect(pool.includes(c.source),'Změnil se seznam investic. Načtěte výpis znovu.');
    }
    for(const {source,after,area} of report.changes){
      const old=area==='fki'?invRecordKey(source):'';
      if(!('fkiManualCurrent' in after))delete source.fkiManualCurrent;
      Object.assign(source,after,{_providerImportedAt:stamp,_updatedAt:stamp});
      if(old)providerStorageRemapRecordReferences(old,invRecordKey(source),s);
      else source.updatedAt=stamp;
    }
    for(const [id,q] of Object.entries(report.prices))Object.assign(s.fundValues[id],q,{_navUpdatedAt:stamp});
    const originalFiles=[];
    for(const {owner,file,title,date,area} of files){
      const id=crypto.randomUUID(),{digest,...attachment}=file;
      owner.documents=owner.documents||[];
      owner.documents.push({id,title,date,area,createdAt:stamp,updatedAt:stamp,sent:false,revisions:[],file:attachment,codyaDigest:digest});
      originalFiles.push({name:title+' · '+date+' · '+owner.name,clientId:owner.id,documentId:id});
    }
    const id=crypto.randomUUID();
    s.providerImports.push({id,provider:'codya',area:'pdf',schemaVersion:1,fingerprint:'pdf-'+id,
      reportDate:report.matches.map(m=>m.day).sort().at(-1),fileName:'PDF · '+docs.map(d=>d.original?.name).filter(Boolean).join(', '),
      createdAt:stamp,updatedAt:stamp,originalFiles,entries:report.matches.map(m=>({
        id:crypto.randomUUID(),clientId:m.clientId,isin:m.isin,fund:m.fund,status:m.count?'accepted':'unchanged',
        incoming:{area:m.area,isin:m.isin,investor:m.who},changes:[],reason:m.count?'Aktualizováno podle PDF z Codyi.':'Ověřeno podle PDF z Codyi.'}))});
    return true;
  }
  const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=n=>Number(n||0).toLocaleString('cs-CZ',{maximumFractionDigits:2})+' Kč';
  const describe=(o,area)=>{
    if(area==='investice')return (o.quantity||0).toLocaleString('cs-CZ')+' ks · '+money(o.current)+' · '+(o.date||'');
    return [o['Datum připsání platby'],o['Datum emise']?'emise '+o['Datum emise']:'čeká na emisi',
      (o['Počet vydaných CP']||0).toLocaleString('cs-CZ')+' ks',money(o['Aktuální hodnota investice'])].join(' · ');
  };
  function preview(docs,confirmed={}){
    const p=plan(state,docs,confirmed);
    let modal=document.getElementById('codyaPdfModal');
    if(!modal){modal=document.createElement('div');modal.id='codyaPdfModal';modal.className='modal provider-import-modal';document.body.appendChild(modal);}
    const showMatch=m=>'<li>'+h(m.who)+' · '+h(m.fund)+' · '+h(m.isin)+(m.waiting?' · čeká na emisi ('+m.waiting+')':'')+'</li>';
    modal.innerHTML='<div class="modal-box wide"><div class="toolbar"><h2>Codya · kontrola PDF</h2><button class="btn" id="codyaPdfClose">Zavřít</button></div>'+
      '<p class="note">Majetkový výpis dokládá stav a datum ocenění. Změnový výpis obsahuje jednotlivé nákupy a emise. Oba můžete vybrat najednou. Ověřená PDF se uloží na kartu klienta do Podkladů a nabídek.</p>'+
      '<div class="provider-import-summary"><b>'+docs.length+' PDF</b><span>'+p.changes.length+' změn</span><span>Čeká na emisi · '+p.waiting+'</span><span>K ověření · '+p.issues.length+'</span></div>'+
      (p.bindings.length?'<h3>Potvrďte první přiřazení smlouvy</h3>'+p.bindings.map((b,i)=>'<label><input type="checkbox" data-bind="'+i+'"> '+h(b.who)+' · smlouva končí na '+h(b.account.slice(-4))+' · potvrzuji přiřazení ke kartě '+h(state.clients.find(c=>c.id===b.id)?.name)+'</label>').join('')+'<button class="btn" id="codyaPdfBind">Zkontrolovat přiřazení</button>':'')+
      (p.issues.length?'<div class="provider-review-notice"><b>Tyto pozice zůstanou beze změny</b><ul>'+p.issues.map(x=>'<li>'+h(x.who)+' · '+h(x.isin)+' · '+h(x.reason)+'</li>').join('')+'</ul></div>':'')+
      (p.transfers?'<p>Ukončené pozice po změně správce · '+p.transfers+'. Nové investice se nevytvoří.</p>':'')+
      (p.older?'<p>Starší ocenění se nepřevezmou · '+p.older+'</p>':'')+
      (Object.keys(p.prices).length?'<p>Nové ceny v katalogu použije CRM i u ostatních držitelů těchto tříd.</p><ul>'+Object.entries(p.prices).map(([id,q])=>'<li>'+h(id.split('|').at(-1).toUpperCase())+' · '+h(q.nav)+' Kč · '+h(q.date)+'</li>').join('')+'</ul>':'')+
      (p.changes.length?'<div class="table-wrap"><table class="compact-table"><thead><tr><th>Klient a fond</th><th>V CRM</th><th>Po úpravě</th></tr></thead><tbody>'+p.changes.map(c=>'<tr><td>'+h(c.who)+' · '+(c.area==='fki'?'FKI':'OPF')+'<br>'+h(c.fund)+'</td><td>'+h(describe(c.source,c.area))+'</td><td>'+h(describe(c.after,c.area))+'</td></tr>').join('')+'</tbody></table></div>':'')+
      '<details><summary>Ověřené pozice ('+p.matches.length+')</summary><ul>'+p.matches.map(showMatch).join('')+'</ul></details>'+
      '<div class="actions"><button class="btn primary" id="codyaPdfApply" '+(p.bindings.length||!p.matches.length?'disabled':'')+'>'+(p.changes.length||Object.keys(p.prices).length?'Převzít ověřené změny a uložit PDF':'Uložit ověřené PDF')+'</button></div></div>';
    const close=()=>{closeModal(modal.id);modal.remove();};
    modal.querySelector('#codyaPdfClose').onclick=close;
    const bind=modal.querySelector('#codyaPdfBind');
    if(bind)bind.onclick=()=>{
      const next={...confirmed};
      modal.querySelectorAll('input[data-bind]:checked').forEach(el=>{const b=p.bindings[+el.dataset.bind];next[b.account]=b.id;});
      try{preview(docs,next);}catch(e){alert(e.message);}
    };
    const button=modal.querySelector('#codyaPdfApply');
    button.onclick=async()=>{
      button.disabled=true;
      try{
        expect(signature(state)===p.signature,'CRM se od náhledu změnilo. Otevřete výpisy znovu.');
        const prepared=[];
        for(const doc of docs){
          const match=p.matches.find(m=>m.account===doc.account);
          if(!match)continue;
          const owner=state.clients.find(c=>c.id===match.clientId);
          if(owner.documents?.some(d=>d.codyaDigest===doc.original.digest))continue;
          let original=doc.original;
          if(diskStorageStatus.ok){
            const r=await fetch(DISK_STORAGE_URL+'/client-file',{method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify({clientId:match.clientId,...original})});
            const data=await r.json();
            expect(r.ok&&data.ok&&data.file?.fileRef?.startsWith('clientDocuments/'+match.clientId+'/'+original.digest+'_'),
              'Soubor se nepodařilo ověřit na disku. Zkontrolujte připojení k místnímu úložišti.');
            original={...data.file,digest:original.digest};
          }
          prepared.push({...doc,original});
        }
        expect(modal.isConnected&&p.signature===signature(state),'Během načítání se změnil náhled nebo data CRM. Otevřete výpisy znovu.');
        const before=clone(state);
        let changed;
        try{
          changed=apply(state,p,prepared.length?prepared:docs);
          if(changed&&persist()===false)fail('Uložení se nezdařilo. Ověřte stav úložiště.');
        }catch(e){state=before;queueDiskSave('obnova-po-neuspesnem-ulozeni');throw e;}
        close();renderAll();saveToast(changed?'Ověřené údaje Codyi uloženy.':'Tento výpis už je uložený.');
      }catch(e){button.disabled=false;alert(e.message);}
    };
    openModal(modal.id);
  }
  async function open(files){
    if(!files.length)return;
    try{
      expect(files.length<=40&&files.reduce((n,f)=>n+f.size,0)<=16*1024*1024,'Vyberte nejvýše 40 výpisů do celkové velikosti 16 MB.');
      const docs=[];
      for(const file of files){
        try{docs.push(await read(file));}catch(e){fail(file.name+' – '+e.message);}
      }
      preview(docs);
    }catch(e){alert('PDF se nepodařilo ověřit. '+e.message);}
  }
  window.CrmCodyaPdf={parse,read,plan,apply,open,preview};
})();
