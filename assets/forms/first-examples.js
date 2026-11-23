// All examples work inside the standalone HTML as well as the hosted form.
window.FirstFormExamples = (() => {
  const kc = amount => Math.round(amount).toLocaleString('cs-CZ') + ' Kč';
  function bars(title, rows, max, caption) {
    const chart = rows.map(([label, amount], i) => `<div class="example-row"><span>${label}</span><strong>${kc(amount)}</strong><div class="example-track"><i class="tone-${i}" style="width:${100 * amount / max}%"></i></div></div>`).join('');
    return `<figure class="money-example"><h3>${title}</h3>${chart}<figcaption>${caption}</figcaption></figure>`;
  }
  function savings(fields) {
    const box = document.getElementById('savings-example');
    if (!box) return;
    const number = v => Math.max(0, Number(String(v || '').replace(/\s/g,'').replace(',','.')) || 0);
    const example = !fields.start && !fields.monthly;
    const start = example ? 0 : number(fields.start), monthly = example ? 500 : number(fields.monthly);
    const rows = [1,3,5].map(y => [y===1?'Za rok':y===3?'Za 3 roky':'Za 5 let',start+12*y*monthly]);
    box.innerHTML = bars(example?'Co se nasbírá z 500 Kč měsíčně?':'Kolik bych postupně vložil/a?', rows, Math.max(1,rows[2][1]),'Počítáme jen poslané peníze. Hodnota investice se může měnit.');
  }
  function show(id, step, fields) {
    const box = document.getElementById('fields');
    if (id==='investment-first' && step===0) {
      box.insertAdjacentHTML('beforeend','<div id="savings-example"></div>');
      for (const [field,hint] of [['start','Třeba 5 000 Kč. Pokud chci začít až z příští výplaty, napíšu 0.'],['monthly','Třeba 500 Kč měsíčně. Částku můžu jen odhadnout.']]) {
        box.querySelector('[data-field="'+field+'"]').parentElement.insertAdjacentHTML('beforeend','<small>'+hint+'</small>');
      }
      savings(fields);
    }
    if (id==='investment-first' && step===1) {
      box.insertAdjacentHTML('afterbegin',bars('Když se cena investice změní',[['Na začátku',100000],['Při poklesu',80000]],100000,'Na účtu teď vidím o 20 000 Kč méně. Další vývoj ceny dopředu neznám.'));
    }
    if (id==='life-first' && step===1) {
      const employee = bars('Když onemocní zaměstnanec',[['Běžná čistá výplata',40700],['Druhý měsíc nemoci',30000]],40700,'Na běžné výdaje zbývá asi o 10 700 Kč méně.');
      const trader = bars('Když onemocní živnostník',[['Běžně pro domácnost',40700],['Druhý měsíc nemoci',0]],40700,'Příklad řemeslníka, který nemůže pracovat, nemá jiné zakázkové příjmy a neplatí si dobrovolné nemocenské pojištění. Domácnosti chybí celých 40 700 Kč.');
      box.insertAdjacentHTML('afterbegin','<div class="example-pair">'+employee+trader+'</div><details><summary>Jak vznikl příklad</summary><p>Zaokrouhlený model pro rok 2026. Zaměstnanec celý rok pobírá 51 966 Kč hrubého měsíčně (průměr za 2. čtvrtletí), uplatňuje pouze základní slevu na poplatníka. Ukázka počítá nemocenské za 31. až 60. den nemoci. Živnostník má pro srovnání před nemocí stejnou částku pro domácnost. Běžné povinné odvody OSVČ samy nárok na nemocenské nezakládají.</p><a href="https://csu.gov.cz/rychle-informace/prumerne-mzdy-2-ctvrtleti-2026">Průměrná mzda · ČSÚ</a> · <a href="https://www.cssz.cz/web/cz/nemocenske">Nemocenské · ČSSZ</a></details>');
    }
  }
  return {show,savings};
})();
