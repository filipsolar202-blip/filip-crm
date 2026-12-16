// Isolate the local folder service. No test invitation leaves the browser.
exports.install = context => context.route('http://127.0.0.1:48730/form-ticket', route =>
  route.fulfill({json:{ok:true,expires:Date.now()+86400000,signature:'test-ticket'}}));
exports.link = async page => {
  await page.waitForFunction(()=>document.querySelector('#formsLink')?.value.includes('&signature='));
  return page.locator('#formsLink').inputValue();
};
exports.submit = async page => {
  const pattern='https://script.google.com/macros/s/*/exec';
  let answer;
  await page.route(pattern, route=>{
    answer=route.request().postDataJSON().data;
    return route.fulfill({json:{ok:true,request:answer.crmFormRequest}});
  });
  try {
    await page.locator('#next').click();
    await page.getByText('Děkujeme za vyplnění!',{exact:true}).waitFor();
    return answer;
  } finally { await page.unroute(pattern); }
};
