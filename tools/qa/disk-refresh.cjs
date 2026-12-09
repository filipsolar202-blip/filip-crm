const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium,launchOptions} = require('./runtime.cjs');

(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    const local = {clients:[{id:1,name:'Lokální'},{id:2,name:'Další'}],nextId:1000,notes:[{id:71,text:'Místní poznámka'}]};
    let disk = {clients:[{id:1,name:'Aktuální'}],nextId:10,_investmentRepair:'test'};
    let conflict = false;
    const postedStates = [];
    await page.route('**/*',route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'crm.test') {
        const file = path.join(__dirname,'../..',decodeURIComponent(url.pathname));
        if (fs.existsSync(file)) return route.fulfill({path:file});
      }
      if (url.hostname === '127.0.0.1' && url.pathname === '/state') {
        if (route.request().method() === 'POST') {
          postedStates.push(route.request().postDataJSON().state);
          if (conflict) return route.fulfill({status:409,json:{ok:false}});
          disk = postedStates.at(-1);
          return route.fulfill({json:{ok:true,state:disk,revision:'current'}});
        }
        return route.fulfill({json:{ok:true,hasState:true,state:disk,revision:'current'}});
      }
      return route.abort();
    });
    await page.addInitScript(seed => {
      if (!localStorage.getItem('filip_crm_main_v1')) localStorage.setItem('filip_crm_main_v1',JSON.stringify(seed));
    },local);
    await page.goto('https://crm.test/FILIP-CRM.html');
    await page.waitForFunction(()=>diskLoadDone && state.clients[0]?.name==='Aktuální');
    assert(postedStates.every(s=>s.clients.length===1 && s.clients[0].name==='Aktuální'));
    const copies = () => page.evaluate(async ()=>(await browserRecoveryStore('readonly',s=>s.getAll())).map(c=>JSON.parse(c.data)));
    assert((await copies()).some(s=>s.notes.some(n=>n.text==='Místní poznámka')));
    await page.reload();
    await page.waitForFunction(()=>diskLoadDone && state.clients[0]?.name==='Aktuální');
    assert(postedStates.every(s=>s.clients.length===1 && s.clients[0].name==='Aktuální'));
    await page.waitForTimeout(700);
    await page.waitForFunction(()=>!diskSaveInFlight);
    conflict = true;
    const before = postedStates.length;
    await page.evaluate(async ()=>{
      state.notes.push({id:93,text:'Změna při souběhu'});
      await saveStateToDisk();
    });
    assert.equal(postedStates.length,before+1);
    assert((await copies()).some(s=>s.notes.some(n=>n.text==='Změna při souběhu')));
    assert.equal(await page.evaluate(()=>state.notes.some(n=>n.id===93)),false);
    console.log('PASS automatic reload from disk, stale larger cache, recoverable local edits, 409 recovery without write-back');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
