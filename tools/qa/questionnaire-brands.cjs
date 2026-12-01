const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, launchOptions } = require('./runtime.cjs');
const root = path.resolve(__dirname, '../..');

(async () => {
  const browser = await chromium.launch(launchOptions);
  try {
    const context = await browser.newContext();
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = path.join(root, url.pathname.replace(/^\/filip-crm\//, '/'));
      if (url.hostname !== 'crm.test' || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
      return route.fulfill({body: fs.readFileSync(file), contentType: type[path.extname(file)] || 'application/octet-stream'});
    });
    const crm = await context.newPage(), form = await context.newPage();
    await crm.goto('https://crm.test/FILIP-CRM.html');
    const release=await crm.locator('script[src^="assets/js/crm.js?"]').evaluate(el=>new URL(el.src).searchParams.get('v'));
    assert.equal(await crm.locator('#appVersionBadge').innerText(),'v'+release);
    const cards = await crm.evaluate(() => CrmForms.view(null));
    assert(!cards.includes('krátký dotazník'));
    const ids = [...cards.matchAll(/CrmForms\.prepare\('([^']+)'/g)].map(match => match[1]);
    assert.equal(ids.length, 11);
    for (const id of ids) {
      await crm.evaluate(id => CrmForms.prepare(id, null), id);
      for (const brand of ['mantra', 'fairlife']) {
        await crm.locator('#formsBrand').selectOption(brand);
        if (id === 'life') {
          if (brand === 'mantra') await crm.getByText('Předvyplnit životní dotazník',{exact:true}).click();
          await crm.locator('[data-life-seed="adults.0.job"]').fill('Technik');
          await crm.locator('[data-life-seed="expenses.loans"]').fill('8500');
        }
        const url = new URL(await crm.locator('#formsLink').inputValue());
        const contextData = new URLSearchParams(url.hash.slice(1)).get('context');
        assert.equal(JSON.parse(Buffer.from(contextData, 'base64')).brand, brand);
        await form.goto('https://crm.test' + url.pathname + url.search + url.hash);
        if (id === 'life') {
          assert(url.pathname.endsWith('dotaznik-' + brand + '.html'));
          assert.equal(await form.evaluate(() => d.adults[0].job), 'Technik');
          await form.evaluate(() => { d.step = 4; render(); });
          const balance = form.locator('[data-path="loanDetails.balance"]');
          assert(await balance.isVisible());
          assert(await form.evaluate(() => L.clientIssues(d,4).some(e => e.path === 'loanDetails.balance')));
          await balance.fill('320000');
          await form.locator('[data-path="loanDetails.rate"]').fill('4,5');
          await form.locator('[data-path="loanDetails.remainingYears"]').fill('7');
          const answers = await form.evaluate(() => L.clientAnswers(d,advisorBrand));
          const parsed = await crm.evaluate(async value => (await CrmForms.parse(value)).data, answers);
          assert.deepEqual(parsed.loanDetails,{balance:320000,rate:4.5,remainingYears:7});
          await form.locator('[data-path="expenses.loans"]').fill('0');
          assert(await balance.isHidden());
          assert.equal(await form.evaluate(() => d.loanDetails.balance),null);
        }
        else {
          assert.equal(await form.locator('html').getAttribute('data-brand'), brand);
          if (brand === 'mantra') assert.equal(await form.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(245, 243, 250)');
          if (id === 'consumer') {
            const field = key => form.locator('[data-field="'+key+'"]');
            await field('clientName').fill('Test Klient');
            await field('email').fill('test@example.invalid');
            await field('phone').fill('123456789');
            await form.locator('#next').click();
            await field('purpose').selectOption('purchase');
            await field('amount').fill('100000');
            await form.locator('#next').click();
            await form.locator('[value="employment"]').check();
            await field('incomeKinds_employment').fill('30000');
            await form.locator('[value="agreements"]').check();
            await field('incomeKinds_agreements').fill('2500');
            await form.locator('[value="home"]').check();
            await field('expenseKinds_home').fill('9000');
            await field('hasDebts').selectOption('yes');
            await field('payments').fill('2000');
            assert((await form.locator('#budgetSummary').textContent()).replace(/\s/g,'').includes('11000Kč'));
            await form.locator('#next').click();
            await form.locator('#next').click();
            const email=brand==='mantra'?'filip.solar@mantra-finance.cz':'f.solar@fair-life.cz';
            assert((await form.locator('.return-guide a').getAttribute('href')).startsWith('mailto:'+email+'?'));
            const download=form.waitForEvent('download');
            await form.locator('#next').click();
            const response=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
            const parsed=await crm.evaluate(async v=>(await CrmForms.parse(v)).data.fields,response);
            assert.equal(parsed.income,'32500');
            assert.equal(parsed.expenses,'9000');
            assert.equal(parsed.payments,'2000');
          }
          if (id === 'family') await form.locator(brand === 'mantra' ? '.family-mantra' : '.q-head img[alt="FairLife"]').waitFor();
        }
      }
      await crm.evaluate(() => closeModal('formsSend'));
    }
    console.log('PASS 11 complete questionnaires × 2 brands');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
