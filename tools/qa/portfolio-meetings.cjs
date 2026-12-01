const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {chromium, launchOptions} = require('./runtime.cjs');
const root = path.resolve(__dirname, '../..'), fixture = structuredClone(require('./fixture.cjs'));
(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const context = await browser.newContext({viewport:{width:1440, height:1000}});
    await context.route('**/*', route => {
      const u = new URL(route.request().url()), file = path.join(root, decodeURIComponent(u.pathname));
      if (u.hostname === 'crm.test' && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({body:fs.readFileSync(file), contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.png')?'image/png':'text/html'});
      return route.abort();
    });
    await context.addInitScript(data => {if (location.hostname === 'crm.test' && !localStorage.getItem('filip_crm_main_v1')) localStorage.setItem('filip_crm_main_v1', JSON.stringify(data));}, fixture);
    const page = await context.newPage(), errors = [], dialogs = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', async dialog => {dialogs.push(dialog.message()); await dialog.dismiss();});
    await page.goto('https://crm.test/FILIP-CRM.html');
    const initial=await page.evaluate(()=>{
      selectedClientId=1;
      PortfolioMeetings.open(1);
      const baseline=JSON.stringify([state.deals,state.investmentRecords,state.externalInvestments]);
      investmentScenario.rows.push({product:'Test fondu',company:'Test správce',amount:100000,monthly:2000,proposalRowId:'test',rate:8});
      renderInvestmentScenario();
      return baseline;
    });
    await page.locator('#meetingRates').evaluate(el=>el.parentElement.open=true);
    const rate=page.locator('#meetingRates input').last();
    await rate.fill('8');await rate.press('Tab');
    await page.locator('#meetingPanel button').click();
    await page.locator('#meetingAgreement').fill('Schváleno na další schůzku');
    await page.locator('#meetingPrivate').fill('INTERNI_QA');
    await page.locator('#meetingContact').fill('2026-12-15');
    await page.locator('#meetingTask').check();
    await page.locator('#meetingFinish button').last().click();
    await page.locator('#meetingDetail.show').waitFor();
    const download=page.waitForEvent('download');
    await page.getByText('Stáhnout HTML pro klienta',{exact:true}).click();
    const html=fs.readFileSync(await (await download).path(),'utf8');
    assert(html.includes('Schváleno na další schůzku')&&html.includes('Test fondu')&&!html.includes('INTERNI_QA'));
    const popupEvent=page.waitForEvent('popup');
    await page.getByText('Tisk / uložit PDF',{exact:true}).click();
    const printPage=await popupEvent;
    assert((await printPage.locator('body').innerText()).includes('Test fondu'));
    const pdfPage=await context.newPage();
    await pdfPage.setContent(await printPage.content());
    const pdf=await pdfPage.pdf({format:'A4'});
    await pdfPage.close();
    assert(pdf.subarray(0,4).toString()==='%PDF');
    await printPage.close();
    await page.reload();
    const result=await page.evaluate(()=>{
      const r=state.investmentForecasts.find(x=>x.type==='portfolioMeeting');
      const sample=PortfolioMeetings.metrics([{amount:100000,monthly:0,rate:8},{amount:300000,monthly:0,rate:null}]);
      return {id:r.clientId,added:r.after.find(x=>x.name==='Test fondu'),sample,task:state.activities.filter(x=>x.date==='2026-12-15'&&x.text==='Ozvat se k investičnímu portfoliu').length,base:JSON.stringify([state.deals,state.investmentRecords,state.externalInvestments])};
    });
    assert.equal(result.id,1);assert.equal(result.added.rate,8);assert.equal(result.sample.coverage,25);
    assert.equal(result.sample.result,8000);assert.equal(result.task,1);assert.equal(result.base,initial);
    assert.deepEqual(errors,[]);console.log('PASS client meeting, stored comparison, return task and client-only export');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
