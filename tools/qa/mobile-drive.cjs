const assert = require('node:assert/strict');
const merge = require('../../assets/js/mobile-merge.js');
const phone = {clients:[{id:1,email:'old',phone:'111'}],notes:[]};
const edited = structuredClone(phone);
edited.clients[0].phone='222';
edited.notes.push({id:42,text:'Schůzka',clientId:1});
const batch={id:'00000000-0000-4000-8000-000000000001',edits:merge.changes(phone,edited)};
const mac=structuredClone(phone);
mac.clients[0].email='new';
const joined=merge.apply(mac,batch);
assert.equal(joined.clients[0].email,'new');
assert.equal(joined.clients[0].phone,'222');
assert.equal(joined.notes.length,1);
assert.deepEqual(merge.apply(joined,batch),joined);
mac.clients[0].phone='333';
assert.throws(()=>merge.apply(mac,batch),/Souběžná změna/);
assert.equal(mac.notes.length,0);
mac.clients=[];
assert.throws(()=>merge.apply(mac,batch),/Kolize/);
console.log('OK: independent edits, replay, same field conflict and deleted client');

async function checkFormOpenedDuringSync() {
  const vm = require('node:vm');
  const fs = require('node:fs');
  let editing = false, rendered = 0;
  const context = {
    URLSearchParams, location:{search:''}, navigator:{userAgent:'Mac'},
    document:{querySelector:()=>editing, hidden:false}, diskLoadDone:true, diskSaveInFlight:false,
    DISK_STORAGE_URL:'test', state:structuredClone(phone), MobileMerge:merge,
    renderAll:()=>{ rendered++; }, saveStateToDisk:async()=>{},
    fetch:async()=>({ok:true,json:async()=>{ editing=true; return [batch]; }})
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../../assets/js/mobile-drive.js'),'utf8'),context);
  await vm.runInNewContext('MobileDrive.desktop()',context);
  assert.equal(rendered,0);
  assert.equal(context.state.notes.length,0);
  editing=false;
  context.fetch=async()=>({ok:true,json:async()=>[batch]});
  await vm.runInNewContext('MobileDrive.desktop()',context);
  assert.equal(rendered,1);
  assert.equal(context.state.notes.length,1);
}
checkFormOpenedDuringSync().catch(error=>{console.error(error);process.exitCode=1;});
