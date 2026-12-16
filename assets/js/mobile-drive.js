const MobileDrive = (() => {
  const params=new URLSearchParams(location.search);
  const mobile=params.get('mobil')==='1'||/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let folder=params.get('disk') || '';
  const validFolder=()=>/^[\w-]{15,100}$/.test(folder);
  const api='https://www.googleapis.com/drive/v3';
  const prefix='FILIP-CRM-mobil-';
  let token='',base=null,archive=null,archiveId='',ready=false,busy=false,db=null,desktopBusy=false;
  let queue=Promise.resolve(),generation=0;
  let connecting=false, expiresAt=0, chooseAccount=false;
  const gate=()=>document.getElementById('mobileDriveGate');
  function status(msg){const el=document.getElementById('mobileDriveStatus');if(el)el.textContent=msg;}
  function setup(){
    if(!mobile||gate())return;
    document.getElementById('macOnlyStorage').hidden=true;
    document.body.insertAdjacentHTML('afterbegin','<section id="mobileDriveGate" role="dialog" style="position:fixed;inset:0;z-index:2147483646;background:white;padding:2rem;color:#153a55"><h2>FILIP CRM na iPhonu</h2><p>Otevři svou soukromou zálohu a ulož změny na Google Disk.</p><button class="btn primary" id="mobileConnect">Připojit Google Disk</button><p id="mobileDriveStatus" role="status"></p></section>');
    const button=document.getElementById('mobileConnect');
    button.disabled=true;
    function loadLogin(){
      if(window.google?.accounts?.oauth2){button.disabled=false;button.onclick=connect;return;}
      button.disabled=true;
      const script=document.createElement('script');
      script.src='https://accounts.google.com/gsi/client';
      script.onload=()=>{button.disabled=false;button.onclick=connect;};
      script.onerror=()=>{script.remove();status('Google se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.');button.disabled=false;button.onclick=loadLogin;};
      document.head.appendChild(script);
    }
    loadLogin();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ready)refresh().catch(e=>status(e.message));});
    setInterval(()=>{if(ready&&!document.hidden)refresh().catch(e=>status(e.message));},60000);
  }
  function clearLogin(){
    token='';expiresAt=0;
    document.getElementById('mobileConnect').textContent='Připojit Google Disk';
  }
  async function connect(){
    const button=document.getElementById('mobileConnect');
    if(connecting||busy)return;
    connecting=true;button.disabled=true;
    try{
      if(!token||Date.now()>=expiresAt){
        const result=await new Promise((resolve,reject)=>{
          google.accounts.oauth2.initTokenClient({
            client_id:'416837933224-ucmiskrd4c4q2901m64m5vpin7d8a7qd.apps.googleusercontent.com',
            scope:'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file',
            include_granted_scopes:false, callback:resolve,
            error_callback:()=>reject(Error('Přihlášení se nedokončilo. Zkus to znovu.'))
          }).requestAccessToken({prompt:chooseAccount?'select_account':''});
        });
        if(!result.access_token)throw Error('Google přístup nepotvrdil.');
        chooseAccount=false;token=result.access_token;expiresAt=Date.now()+Number(result.expires_in)*1000;
      }
      status('Načítám aktuální data z Disku…');
      await refresh();
    }catch(e){status(e.message);}
    finally{connecting=false;button.disabled=false;}
  }
  async function request(url,options={}){
    const res=await fetch(url,{...options,cache:'no-store',headers:{Authorization:'Bearer '+token,...options.headers}});
    if(!res.ok){
      if(res.status===401){clearLogin();throw Error('Platnost připojení vypršela. Klepni na Připojit Google Disk.');}
      const error=await res.json().catch(()=>({}));
      if(error.error?.errors?.some(x=>x.reason==='accessNotConfigured'))throw Error('Pro propojení CRM je třeba povolit Google Drive API v projektu stávajícího přihlášení Google.');
      throw Error('Google Disk: '+res.status+'. Zkontroluj připojení a účet Google. Změny uložené v telefonu zůstanou ve frontě.');
    }
    return res;
  }
  async function list(q){
    const rows=[];let page='';
    do{
      const p=new URLSearchParams({q:"trashed = false and 'me' in owners and "+q,fields:'nextPageToken,files(id,name,shared,createdTime)',pageSize:'1000'});
      if(page)p.set('pageToken',page);
      const data=await (await request(api+'/files?'+p)).json();rows.push(...data.files);page=data.nextPageToken;
    }while(page);
    return rows.filter(x=>!x.shared);
  }
  async function database(){
    if(!db)db=await new Promise((ok,fail)=>{const r=indexedDB.open('filip-mobile-'+folder,1);
      r.onupgradeneeded=()=>r.result.createObjectStore('pending',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);});
    return db;
  }
  async function pending(action,arg){
    const d=await database();return new Promise((ok,fail)=>{
      const tx=d.transaction('pending',action==='getAll'?'readonly':'readwrite');
      const req=tx.objectStore('pending')[action](...(arg===undefined?[]:[arg]));
      tx.oncomplete=()=>ok(req.result);tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error);
    });
  }
  function capture(){
    if(!ready)return;
    const next=JSON.parse(JSON.stringify(state)), edits=MobileMerge.changes(base,next);
    if(!edits.length)return;
    generation++;base=next;
    const batch={id:crypto.randomUUID(),folder,at:new Date().toISOString(),edits};
    status('Ukládám změny v telefonu…');
    queue=queue.then(()=>pending('put',batch)).then(()=>{status('Změny uložené v telefonu. Čekají na Google Disk.');})
      .catch(e=>{ready=false;alert('Zápis do paměti telefonu se nezdařil. Nezavírej stránku. '+e.message);throw e;});
    queue.then(()=>refresh()).catch(e=>status(e.message));
  }
  async function upload(batch){
    const boundary='crm_'+crypto.randomUUID(), name=prefix+folder+'-'+batch.id+'.json';
    const meta={name,mimeType:'application/json'};
    const payload='--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(batch)+'\r\n--'+boundary+'--';
    await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body:payload});
  }
  const compare=(a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id);
  async function refresh(){
    if(busy||!token)return;
    busy=true;
    try{
      if(!validFolder()){
        const matches=await list("mimeType = 'application/vnd.google-apps.folder' and name = 'FILIP CRM – automatické zálohy'");
        if(matches.length!==1){chooseAccount=true;clearLogin();throw Error('Vyber účet, ve kterém máš soukromou složku záloh FILIP CRM.');}
        folder=matches[0].id;
      }
      const snapshots=await list("'"+folder+"' in parents and name contains 'FILIP-CRM-'");
      const newest=snapshots.filter(x=>/^FILIP-CRM-\d{8}-\d{6}-[a-f0-9]{12}\.zip$/.test(x.name)).sort((a,b)=>b.name.localeCompare(a.name))[0];
      if(!newest){chooseAccount=true;clearLogin();throw Error('Soukromá záloha se v tomto účtu nenašla. Připoj účet se zálohou.');}
      if(archiveId!==newest.id){
        const bin=await (await request(api+'/files/'+newest.id+'?alt=media')).arrayBuffer();
        archive=XLSX.CFB.read(new Uint8Array(bin),{type:'array'});archiveId=newest.id;
      }
      const entry=XLSX.CFB.find(archive,'/state/crm-state.json');
      if(!entry)throw Error('V záloze chybí CRM.');
      let merged=JSON.parse(new TextDecoder().decode(entry.content));
      if(!Array.isArray(merged.clients)||!Array.isArray(merged.contracts))throw Error('Neplatná záloha.');
      const files=await list("name contains '"+prefix+folder+"-'");
      const known=new Set(merged._mobileApplied||[]), remote=new Map();
      for(const f of files){
        const id=f.name.slice((prefix+folder+'-').length,-5);
        if(known.has(id)||remote.has(id)||f.name!==prefix+folder+'-'+id+'.json'||!/^[a-f0-9-]{36}$/.test(id))continue;
        const batch=await (await request(api+'/files/'+f.id+'?alt=media')).json();
        if(batch.id!==id||batch.folder!==folder)throw Error('Neplatná identita změny.');
        remote.set(id,batch);
      }
      await queue;
      const outbox=await pending('getAll');
      for(const batch of outbox.sort(compare)){
        if(!known.has(batch.id)&&!remote.has(batch.id)){await upload(batch);remote.set(batch.id,batch);}
        await pending('delete',batch.id);
      }
      const conflicts=[];
      for(const batch of [...remote.values()].sort(compare)){
        try{merged=MobileMerge.apply(merged,batch);}catch(e){conflicts.push(e.message);}
      }
      // Never replace an active edit dialog or a change captured during network I/O.
      await queue;
      const checkGeneration=generation;
      if((await pending('getAll')).length || generation!==checkGeneration || (ready&&document.querySelector('.modal.show,.modal.open,.modal.active')))return;
      if(!ready || JSON.stringify(merged)!==lastRendered){
        lastRendered=JSON.stringify(merged);ready=false;
        state=normalizeState(merged);selectedClientId=state.clients.some(x=>x.id===selectedClientId)?selectedClientId:state.clients[0]?.id;
        renderAll();base=JSON.parse(JSON.stringify(state));ready=true;
      }
      if(gate().getAttribute('role')==='dialog'){
        gate().removeAttribute('role');gate().style.cssText='position:sticky;top:0;z-index:100;background:#eaf5fa;padding:.4rem;color:#153a55';
        gate().querySelector('h2').remove();gate().querySelector('p').remove();
        document.getElementById('mobileConnect').textContent='Aktualizovat data';
      }
      status(conflicts.length?'Ke kontrole na Macu · '+conflicts[0]:'Google Disk · změny odeslané · záloha Macu '+newest.name.slice(10,18)+' '+newest.name.slice(19,21)+':'+newest.name.slice(21,23));
    }finally{busy=false;}
  }
  let lastRendered='';
  function file(ref){
    const entry=archive&&XLSX.CFB.find(archive,'/attachments/'+ref);
    if(!entry)return '';
    const mime=({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'})[ref.split('.').pop().toLowerCase()];
    return URL.createObjectURL(new Blob([entry.content],{type:mime||'application/octet-stream'}));
  }
  function desktopEditing(){
    return diskSaveInFlight || !diskLoadDone || document.hidden ||
      document.querySelector('.modal.show,.modal.active,.modal.open,[role="dialog"][open]') ||
      document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
  }
  async function desktop(){
    if(mobile||desktopBusy||desktopEditing())return;
    desktopBusy=true;
    try{
      const resp=await fetch(DISK_STORAGE_URL+'/mobile-changes',{cache:'no-store'});
      if(!resp.ok)return;
      const batches=await resp.json();
      if(desktopEditing())return;
      const seen=state._mobileApplied||[];
      let changed=false;const errors=[];
      for(const batch of batches.sort(compare)){
        if(seen.includes(batch.id))continue;
        try{state=MobileMerge.apply(state,batch);changed=true;}catch(e){errors.push(e.message);}
      }
      if(changed){renderAll();await saveStateToDisk('zmeny-z-iphonu',true);}
      if(errors.length)setDiskBanner(esc('Změny z telefonu čekají na kontrolu. Obě verze jsou zachované. '+errors[0]));
    }finally{desktopBusy=false;}
  }
  return {mobile,setup,capture,file,desktop,refresh};
})();
