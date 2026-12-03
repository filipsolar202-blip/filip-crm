/* Client-facing copy shared by all questionnaire entry points. */
window.ClientMailTemplates=(()=>{
 const topics={
  'investment-first':['Co od investování očekáváte?','Co od investování očekáváš?','posílám pár krátkých otázek o tom, na co chcete spořit a jak se cítíte při kolísání investice. Odpovědi spolu projdeme.','posílám pár krátkých otázek o tom, na co chceš spořit a jak se cítíš při kolísání investice. Odpovědi spolu projdeme.'],
  'life-first':['Koho a co chcete chránit?','Koho a co chceš chránit?','posílám krátký dotazník k tomu, co by pro Vaši domácnost znamenal delší výpadek příjmu. Podle odpovědí spolu probereme, co má smysl chránit.','posílám krátký dotazník k tomu, co by pro Tvou domácnost znamenal delší výpadek příjmu. Podle odpovědí spolu probereme, co má smysl chránit.'],
  investments:['Investiční plán podle Vašich cílů','Investiční plán podle Tvých cílů','abych mohl připravit investiční plán, potřebuji vědět, na co mají peníze sloužit, kdy je budete potřebovat a jak velké výkyvy zvládnete. Odpovědi spolu projdeme.','abych mohl připravit investiční plán, potřebuji vědět, na co mají peníze sloužit, kdy je budeš potřebovat a jak velké výkyvy zvládneš. Odpovědi spolu projdeme.'],
  life:['Připravíme životní pojištění podle Vaší situace','Připravíme životní pojištění podle Tvé situace','abych mohl připravit vhodné životní pojištění, potřebuji znát pár informací o rodině, příjmech a současném zajištění.'],
  family:['Připravíme přehled majetku a další plán','Připravíme přehled majetku a další plán','abych mohl připravit přehled majetku a návrh dalšího postupu, potřebuji znát pár informací o rodině, majetku a závazcích.'],
  consumer:['Podklady ke spotřebitelskému úvěru','Podklady ke spotřebitelskému úvěru','abych mohl porovnat možnosti spotřebitelského úvěru, potřebuji znát požadovanou částku, příjmy a současné splátky.'],
  loans:['Připravíme možnosti financování','Připravíme možnosti financování','abych mohl porovnat vhodné možnosti financování, potřebuji znát pár informací o plánovaném záměru, příjmech a současných závazcích.'],
  car:['Připravíme pojištění Vašeho auta','Připravíme pojištění Tvého auta','abych mohl navrhnout vhodné pojištění auta, potřebuji znát pár informací o vozidle, jeho využití a požadovaném krytí.'],
  property:['Připravíme pojištění Vašeho bydlení','Připravíme pojištění Tvého bydlení','abych mohl navrhnout vhodné pojištění nemovitosti a domácnosti, potřebuji znát pár informací o bydlení, jeho hodnotě a vybavení.'],
  pets:['Připravíme pojištění Vašeho mazlíčka','Připravíme pojištění Tvého mazlíčka','abych mohl porovnat vhodné možnosti pojištění mazlíčka, potřebuji znát pár informací o jeho věku, zdravotním stavu a požadovaném krytí.'],
  liability:['Připravíme pojištění odpovědnosti podle Vaší práce','Připravíme pojištění odpovědnosti podle Tvé práce','abych mohl navrhnout vhodné pojištění odpovědnosti v zaměstnání, potřebuji znát pár informací o pracovní činnosti — například jakou práci vykonáváte a zda řídíte služební auto.','abych Ti mohl navrhnout vhodné pojištění odpovědnosti v zaměstnání, potřebuji znát pár informací o Tvé práci — například co děláš a zda řídíš služební auto.'],
  travel:['Připravíme pojištění na Vaši cestu','Připravíme pojištění na Tvou cestu','abych mohl navrhnout vhodné cestovní pojištění, potřebuji znát cíl a termín cesty, kdo cestuje a jaké aktivity jsou v plánu.'],
  claims:['Připravíme podklady k pojistné události','Připravíme podklady k pojistné události','abych mohl pomoci s řešením pojistné události, potřebuji vědět, co se stalo, které smlouvy se událost týká a jaké podklady jsou k dispozici.']
 };
 function build({formId,brand='fairlife',topic='',tone='formal',url='',anniversary=false,product=''}){
  const t=topics[formId];if(!t)throw Error('Pro tento formulář zatím není e-mailová šablona.');
  const informal=tone==='informal',insurance=!['loans','consumer','family','claims','investments'].includes(formId);
  const greeting=informal?'Ahoj,':'Dobrý den,';
  let intro=(informal?(t[3]||t[2]):t[2]).replace(/^abych mohl/,informal?'abych Ti mohl':'abych Vám mohl'),subject=t[informal?1:0];
  if(anniversary){subject='Kontrola smlouvy'+(product?' – '+product:'');intro=informal?'rád bych s Tebou zkontroloval, zda smlouva stále odpovídá Tvé aktuální situaci.':'rád bych s Vámi zkontroloval, zda smlouva stále odpovídá Vaší aktuální situaci.';intro+='\n\n'+(informal?'Pošli mi prosím aktuální podklady':'Zašlete mi prosím aktuální podklady')+(insurance?' od pojišťovny, případně nové předpisy pojistného.':' ke smlouvě.')+' '+(informal?'Případné změny můžeš doplnit v dotazníku. Pokud kontrolu nyní řešit nechceš, dej mi prosím vědět.':'Případné změny můžete doplnit v dotazníku. Pokud kontrolu nyní řešit nechcete, dejte mi prosím vědět.');}
  if(anniversary && ['car','property'].includes(formId)){
   const topic=formId==='car'?'auta':'nemovitosti a domácnosti';
   subject='Pojištění '+topic+' – podíváme se na cenu a krytí';
   intro=informal
    ? 'v nejbližší době Ti pojišťovna zašle podklady k pojištění '+topic+' na další období. Rád Ti pomohu ověřit, zda pojištění stále odpovídá tomu, co potřebuješ.'
    : 'v nejbližší době Vám pojišťovna zašle podklady k pojištění '+topic+' na další období. Rád Vám pomohu ověřit, zda pojištění stále odpovídá tomu, co potřebujete.';
   intro+='\n\n'+(informal
    ? 'Pokud budeš mít zájem, porovnám cenu i rozsah krytí. Podívám se, zda by šlo ušetřit při zachování stejných podmínek, nebo za podobnou cenu získat lepší ochranu.'
    : 'Pokud budete mít zájem, porovnám cenu i rozsah krytí. Podívám se, zda by šlo ušetřit při zachování stejných podmínek, nebo za podobnou cenu získat lepší ochranu.');
   intro+='\n\n'+(informal
    ? 'Až podklady od pojišťovny dorazí, stačí mi je přeposlat odpovědí na tento e-mail. Pokud se něco změnilo, můžeš změny doplnit v dotazníku níže. Jestli teď kontrolu řešit nechceš, dej mi prosím jen vědět.'
    : 'Až podklady od pojišťovny dorazí, stačí mi je přeposlat odpovědí na tento e-mail. Pokud se něco změnilo, můžete změny doplnit v dotazníku níže. Jestli teď kontrolu řešit nechcete, dejte mi prosím jen vědět.');
  }
  const instructions=url.includes('&signature=')?(informal?'Po vyplnění klikni na „Předat vyplněný dotazník poradci“. Potvrzení uvidíš přímo ve formuláři.':'Po vyplnění klikněte na „Předat vyplněný dotazník poradci“. Potvrzení uvidíte přímo ve formuláři.'):informal?'Otevřeš ho na telefonu i počítači. Po vyplnění stáhni odpovědi a soubor mi přilož k odpovědi na tento e-mail.':'Otevřete ho na telefonu i počítači. Po vyplnění stáhněte odpovědi a soubor mi přiložte k odpovědi na tento e-mail.';
  if(brand==='mantra'){
   const title=topic||subject;
   const body=[greeting,'posíláme '+(informal?'Ti':'Vám')+' dotazník k tématu „'+title+'“. '+(anniversary?'Odpovědi nám pomohou zkontrolovat současnou smlouvu.':'Podle odpovědí se náš tým připraví na další postup.'),'Vyplnit dotazník:\n'+url,instructions.replace('soubor mi přilož','soubor přilož'),(informal?'Po přijetí odpovědí se Ti ozve poradce z Mantra finance.':'Po přijetí odpovědí se Vám ozve poradce z Mantra finance.'),'Děkujeme za vyplnění.\nTým Mantra finance'];
   return {subject:'Mantra finance · '+title,body:body.join('\n\n')};
  }
  const next=informal?'Pak podklady projdu a ozvu se Ti s dalším postupem. Pokud si s něčím nebudeš vědět rady, napiš nebo zavolej.':'Pak podklady projdu a ozvu se Vám s dalším postupem. Pokud si s něčím nebudete vědět rady, napište nebo zavolejte.';
  return {subject,body:[greeting,intro,'Vyplnit dotazník:\n'+url,instructions,next,informal?'Díky,\nFilip':'Děkuji a přeji hezký den.\nFilip Solár'].join('\n\n')};
 }
 function contract(tone){const informal=tone==='informal';return informal?'Ahoj,\n\nrád bych s Tebou zkontroloval, zda smlouva stále odpovídá Tvé aktuální situaci. Pošli mi prosím aktuální podklady a napiš, co se změnilo nebo co chceš probrat.\n\nPodklady projdu a ozvu se Ti s dalším postupem. Pokud kontrolu nyní řešit nechceš, dej mi prosím vědět.\n\nDíky,\nFilip':'Dobrý den,\n\nrád bych s Vámi zkontroloval, zda smlouva stále odpovídá Vaší aktuální situaci. Zašlete mi prosím aktuální podklady a napište, co se změnilo nebo co chcete probrat.\n\nPodklady projdu a ozvu se Vám s dalším postupem. Pokud kontrolu nyní řešit nechcete, dejte mi prosím vědět.\n\nDěkuji a přeji hezký den.\nFilip Solár';}
 return {build,contract,formIds:Object.keys(topics)};
})();
