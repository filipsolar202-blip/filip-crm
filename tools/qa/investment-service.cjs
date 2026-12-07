const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {chromium,launchOptions} = require('./runtime.cjs');
const root = path.resolve(__dirname,'../..');
(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => {
      const url = new URL(route.request().url()), file = path.join(root,decodeURIComponent(url.pathname));
      if (url.hostname !== 'crm.test' || !file.startsWith(root+'/') || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
      return route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});
    });
    await page.goto('https://crm.test/FILIP-CRM.html');
    await page.evaluate(() => {
      state=normalizeState({...def(),clients:[{id:1,name:'Test Servis'}],investmentSnapshots:[
        {id:2,scope:'purchase',purchaseId:'a',clientId:1,company:'Test',product:'Fond',purchaseDate:'2020-02-29'},
        {id:3,scope:'purchase',purchaseId:'b',clientId:1,company:'Test',product:'Fond',purchaseDate:'2023-01-01'}]});
    });
    const read=()=>page.evaluate(()=>InvestmentService.schedule(findClient(1)));
    assert.equal((await read()).next,'2021-02-28');
    await page.evaluate(()=>{InvestmentService.dashboard();InvestmentService.open(1);});
    const form=page.locator('#investmentServiceModal form');
    await form.locator('[name=next]').fill('2025-11-11');
    await form.locator('button').click();
    assert.equal((await read()).next,'2025-11-11');
    await page.evaluate(()=>{
      state.investmentRecords.push({ClientID:'1',Investor:'Test Servis',Fond:'Test FKI','Typ produktu':'FKI','Čistá investice':50000,'Datum připsání platby':'2024-03-10'});
      InvestmentService.dashboard();InvestmentService.open(1);
    });
    assert.equal((await read()).next,'2025-03-10');
    assert.equal(await page.locator('#investmentServiceDue .product-row').count(),1);
    await form.locator('[name=last]').fill('2026-02-11');
    assert.equal(await form.locator('[name=next]').inputValue(),'2027-02-11');
    await form.locator('button').click();
    await page.reload();
    assert.equal((await read()).last,'2026-02-11');
    assert.equal((await read()).next,'2027-02-11');
    console.log('PASS annual investment service, first purchase, leap year, FKI priority, reschedule and reload');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
