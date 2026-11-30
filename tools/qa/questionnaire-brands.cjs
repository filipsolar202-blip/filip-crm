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
    const cards = await crm.evaluate(() => CrmForms.view(null));
    assert(!cards.includes('krátký dotazník'));
    const ids = [...cards.matchAll(/CrmForms\.prepare\('([^']+)'/g)].map(match => match[1]);
    assert.equal(ids.length, 11);
    for (const id of ids) {
      await crm.evaluate(id => CrmForms.prepare(id, null), id);
      for (const brand of ['mantra', 'fairlife']) {
        await crm.locator('#formsBrand').selectOption(brand);
        const url = new URL(await crm.locator('#formsLink').inputValue());
        const contextData = new URLSearchParams(url.hash.slice(1)).get('context');
        assert.equal(JSON.parse(Buffer.from(contextData, 'base64')).brand, brand);
        await form.goto('https://crm.test' + url.pathname + url.search + url.hash);
        if (id === 'life') assert(url.pathname.endsWith('dotaznik-' + brand + '.html'));
        else {
          assert.equal(await form.locator('html').getAttribute('data-brand'), brand);
          if (brand === 'mantra') assert.equal(await form.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(245, 243, 250)');
          if (id === 'family') await form.locator(brand === 'mantra' ? '.family-mantra' : '.q-head img[alt="FairLife"]').waitFor();
        }
      }
      await crm.evaluate(() => closeModal('formsSend'));
    }
    console.log('PASS 11 complete questionnaires × 2 brands');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
