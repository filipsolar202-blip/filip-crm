window.InsuranceForms={"car":{"title":"Pojištění vozidla","steps":["O vás","Vozidlo","Vlastník a provozovatel","Pojištění","Kontrola"],"fields":[{"id":"clientName","label":"Jméno a příjmení kontaktní osoby","type":"text","step":0,"required":true},{"id":"email","label":"E-mail","type":"email","step":0,"required":false},{"id":"phone","label":"Telefon","type":"tel","step":0,"required":false},{"id":"birth","label":"Datum narození","type":"date","step":0,"required":false},{"id":"nationalId","label":"Rodné číslo (volitelné, lze doplnit poradci)","type":"text","step":0,"required":false},{"id":"address","label":"Trvalá adresa","type":"text","step":0,"required":false},{"id":"contactChannel","label":"Preferovaný kontakt","type":"select","step":0,"required":false,"options":[["email","E-mail"],["phone","Telefon"],["whatsapp","WhatsApp"]]},{"id":"plate","label":"Registrační značka (SPZ)","type":"text","step":1,"required":false},{"id":"vin","label":"VIN","type":"text","step":1,"required":false},{"id":"purchaseCondition","label":"Zakoupeno jako","type":"select","step":1,"required":false,"options":[["new","Nové"],["used","Ojeté"],["import","Dovoz"]]},{"id":"make","label":"Značka vozidla","type":"text","step":1,"required":true},{"id":"model","label":"Model / provedení","type":"text","step":1,"required":true},{"id":"firstRegistration","label":"Datum první registrace","type":"date","step":1,"required":false},{"id":"firstRegistrationCZ","label":"První registrace v ČR?","type":"select","step":1,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"origin","label":"Původ vozidla","type":"select","step":1,"required":false,"options":[["cz","ČR"],["eu","Dovoz z EU"],["other","Jiný dovoz"],["unknown","Nevím"]]},{"id":"firstOwner","label":"Jste první majitel?","type":"select","step":1,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"power","label":"Výkon (kW)","type":"number","step":1,"required":false},{"id":"capacity","label":"Objem motoru (cm³)","type":"number","step":1,"required":false},{"id":"fuel","label":"Palivo / pohon","type":"select","step":1,"required":false,"options":[["petrol","Benzín"],["diesel","Nafta"],["hybrid","Hybrid"],["electric","Elektro"],["gas","LPG / CNG"],["other","Jiný"]]},{"id":"mileage","label":"Celkem najeto (km)","type":"number","step":1,"required":false},{"id":"annualMileage","label":"Roční nájezd (km)","type":"number","step":1,"required":false},{"id":"value","label":"Aktuální hodnota vozidla (Kč)","type":"number","step":1,"required":false},{"id":"use","label":"Způsob použití","type":"select","step":1,"required":false,"options":[["private","Soukromě"],["business","Podnikání"],["taxi","Taxi / přeprava osob"],["rental","Pronájem"],["other","Jiné"],["drivingSchool","Autoškola"],["emergency","Vozidlo s přednostní jízdou"],["hazard","Nebezpečný náklad"],["historic","Historické vozidlo"]]},{"id":"financed","label":"Úvěr nebo leasing?","type":"select","step":1,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"financing","label":"Financující společnost a druh financování","type":"text","step":1,"required":false,"show":[["financed","yes"]]},{"id":"vatDeduction","label":"Uplatněn odpočet DPH?","type":"select","step":1,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"netValue","label":"Hodnota po odpočtu DPH (Kč)","type":"number","step":1,"required":false,"show":[["vatDeduction","yes"]]},{"id":"ownerSame","label":"Je vlastník totožný s výše uvedeným klientem?","type":"select","step":2,"required":true,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"ownerType","label":"Vlastník vozidla","type":"select","step":2,"required":false,"options":[["person","Fyzická osoba"],["company","Právnická osoba"]],"show":[["ownerSame","no"]]},{"id":"operatorSame","label":"Je provozovatel totožný s vlastníkem?","type":"select","step":2,"required":true,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"operatorType","label":"Provozovatel vozidla","type":"select","step":2,"required":false,"options":[["person","Fyzická osoba"],["company","Právnická osoba"]],"show":[["operatorSame","no"]]},{"id":"ownerName","label":"Vlastník · Jméno a příjmení","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","person"]]},{"id":"ownerBirth","label":"Vlastník · Datum narození","type":"date","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","person"]]},{"id":"ownerNationalId","label":"Vlastník · Rodné číslo (volitelné)","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","person"]]},{"id":"ownerAddress","label":"Vlastník · Adresa","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","person"]]},{"id":"ownerCompany","label":"Vlastník · Název firmy","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","company"]]},{"id":"ownerCompanyId","label":"Vlastník · IČO","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","company"]]},{"id":"ownerSeat","label":"Vlastník · Sídlo","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","company"]]},{"id":"ownerContact","label":"Vlastník · Kontaktní osoba","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","company"]]},{"id":"ownerPosition","label":"Vlastník · Funkce / pozice","type":"text","step":2,"required":false,"show":[["ownerSame","no"],["ownerType","company"]]},{"id":"ownerEmail","label":"Vlastník · E-mail vlastníka","type":"email","step":2,"required":false,"show":[["ownerSame","no"]]},{"id":"ownerPhone","label":"Vlastník · Telefon vlastníka","type":"tel","step":2,"required":false,"show":[["ownerSame","no"]]},{"id":"operatorName","label":"Provozovatel · Jméno a příjmení","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","person"]]},{"id":"operatorBirth","label":"Provozovatel · Datum narození","type":"date","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","person"]]},{"id":"operatorNationalId","label":"Provozovatel · Rodné číslo (volitelné)","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","person"]]},{"id":"operatorAddress","label":"Provozovatel · Adresa","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","person"]]},{"id":"operatorCompany","label":"Provozovatel · Název firmy","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","company"]]},{"id":"operatorCompanyId","label":"Provozovatel · IČO","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","company"]]},{"id":"operatorSeat","label":"Provozovatel · Sídlo","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","company"]]},{"id":"operatorContact","label":"Provozovatel · Kontaktní osoba","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","company"]]},{"id":"operatorPosition","label":"Provozovatel · Funkce / pozice","type":"text","step":2,"required":false,"show":[["operatorSame","no"],["operatorType","company"]]},{"id":"operatorEmail","label":"Provozovatel · E-mail provozovatele","type":"email","step":2,"required":false,"show":[["operatorSame","no"]]},{"id":"operatorPhone","label":"Provozovatel · Telefon provozovatele","type":"tel","step":2,"required":false,"show":[["operatorSame","no"]]},{"id":"coverage","label":"Co chcete pojistit?","type":"checks","step":3,"required":true,"options":[["liability","Povinné ručení"],["collision","Havarijní pojištění"],["glass","Skla"],["assistance","Asistence"],["accident","Úraz posádky"],["theft","Odcizení"],["other","Další připojištění"]]},{"id":"glassLimit","label":"Požadovaný limit skel (Kč)","type":"number","step":3,"required":false},{"id":"deductible","label":"Požadovaná spoluúčast","type":"text","step":3,"required":false},{"id":"drivers","label":"Další řidiči / mladí řidiči / změny využití","type":"textarea","step":3,"required":false},{"id":"insurer","label":"Stávající pojišťovna","type":"text","step":3,"required":false},{"id":"contractNumber","label":"Číslo smlouvy (volitelné)","type":"text","step":3,"required":false},{"id":"anniversary","label":"Výročí / požadovaný počátek","type":"date","step":3,"required":false},{"id":"claims","label":"Dosavadní škody / bonus","type":"textarea","step":3,"required":false},{"id":"notes","label":"Další informace a požadavky","type":"textarea","step":3,"required":false}],"documents":"K odpovědi poradci přiložte technický průkaz a případně stávající smlouvu nebo nové předpisy pojistného. Fotografie a dokumenty posílejte jako samostatné přílohy e-mailu; tento dotazník je nenahrává."},"property":{"title":"Pojištění nemovitosti a domácnosti","steps":["O vás","Nemovitost","Hodnoty a stav","Pojištění","Kontrola"],"fields":[{"id":"clientName","label":"Jméno a příjmení kontaktní osoby","type":"text","step":0,"required":true},{"id":"email","label":"E-mail","type":"email","step":0,"required":false},{"id":"phone","label":"Telefon","type":"tel","step":0,"required":false},{"id":"birth","label":"Datum narození","type":"date","step":0,"required":false},{"id":"nationalId","label":"Rodné číslo (volitelné, lze doplnit poradci)","type":"text","step":0,"required":false},{"id":"address","label":"Trvalá adresa","type":"text","step":0,"required":false},{"id":"contactChannel","label":"Preferovaný kontakt","type":"select","step":0,"required":false,"options":[["email","E-mail"],["phone","Telefon"],["whatsapp","WhatsApp"]]},{"id":"propertyAddress","label":"Adresa pojišťované nemovitosti","type":"text","step":1,"required":true},{"id":"ownership","label":"Vlastnictví","type":"select","step":1,"required":false,"options":[["owner","Vlastník"],["joint","Spoluvlastnictví / SJM"],["cooperative","Družstevní"],["tenant","Nájem"],["other","Jiné"]]},{"id":"buildingType","label":"Typ objektu","type":"select","step":1,"required":true,"options":[["house","Rodinný dům"],["flat","Bytová jednotka"],["cottage","Rekreační objekt"],["other","Jiný objekt"]]},{"id":"occupancy","label":"Způsob užívání","type":"select","step":1,"required":false,"options":[["permanent","Trvalé bydlení"],["recreation","Rekreace"],["rented","Pronájem"],["vacant","Neobývaná"],["business","Podnikání"]]},{"id":"floors","label":"Počet nadzemních podlaží","type":"number","step":1,"required":false,"show":[["buildingType",["house","cottage"]]]},{"id":"flatFloor","label":"Podlaží bytu","type":"text","step":1,"required":false,"show":[["buildingType","flat"]]},{"id":"flatArea","label":"Podlahová plocha bytu (m²)","type":"number","step":1,"required":false,"show":[["buildingType","flat"]]},{"id":"flatNumber","label":"Číslo bytové jednotky","type":"text","step":1,"required":false,"show":[["buildingType","flat"]]},{"id":"flatExtra","label":"Vedlejší prostory (sklep, kóje, komora)","type":"text","step":1,"required":false,"show":[["buildingType","flat"]]},{"id":"flatExtraArea","label":"Plocha vedlejších prostor (m²)","type":"number","step":1,"required":false,"show":[["buildingType","flat"]]},{"id":"floorArea1","label":"Zastavěná plocha 1. NP (m²)","type":"number","step":1,"required":false,"show":[["buildingType",["house","cottage"]]]},{"id":"floorArea2","label":"Zastavěná plocha 2. NP (m²)","type":"number","step":1,"required":false,"show":[["buildingType",["house","cottage"]]]},{"id":"floorArea3","label":"Zastavěná plocha 3. NP (m²)","type":"number","step":1,"required":false,"show":[["buildingType",["house","cottage"]]]},{"id":"floorArea4","label":"Zastavěná plocha 4. NP (m²)","type":"number","step":1,"required":false,"show":[["buildingType",["house","cottage"]]]},{"id":"attic","label":"Obytné podkroví?","type":"select","step":2,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]],"show":[["buildingType",["house","cottage"]]]},{"id":"atticArea","label":"Podlahová plocha podkroví (m²)","type":"number","step":2,"required":false,"show":[["attic","yes"],["buildingType",["house","cottage"]]]},{"id":"cellar","label":"Sklep?","type":"select","step":2,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]],"show":[["buildingType",["house","cottage"]]]},{"id":"cellarArea","label":"Plocha sklepa (m²)","type":"number","step":2,"required":false,"show":[["cellar","yes"],["buildingType",["house","cottage"]]]},{"id":"annex","label":"Vedlejší objekty na pozemku?","type":"select","step":2,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]],"show":[["buildingType",["house","cottage"]]]},{"id":"annexArea","label":"Souhrnná zastavěná plocha vedlejších objektů (m²)","type":"number","step":2,"required":false,"show":[["annex","yes"],["buildingType",["house","cottage"]]]},{"id":"annexValue","label":"Odhadovaná hodnota vedlejších objektů (Kč)","type":"number","step":2,"required":false,"show":[["annex","yes"],["buildingType",["house","cottage"]]]},{"id":"constructionYear","label":"Rok kolaudace / výstavby","type":"number","step":2,"required":false},{"id":"renovationYear","label":"Rok poslední rekonstrukce","type":"number","step":2,"required":false},{"id":"renovation","label":"Rozsah rekonstrukce","type":"textarea","step":2,"required":false},{"id":"buildingValue","label":"Odhadovaná hodnota nemovitosti (Kč)","type":"number","step":2,"required":false},{"id":"householdValue","label":"Hodnota vybavení domácnosti (Kč)","type":"number","step":2,"required":false},{"id":"security","label":"Zabezpečení objektu","type":"textarea","step":2,"required":false},{"id":"claims","label":"Předchozí škody, povodně a záplavy","type":"textarea","step":2,"required":false},{"id":"coverage","label":"Co chcete pojistit?","type":"checks","step":3,"required":true,"options":[["building","Nemovitost"],["household","Domácnost"],["liability","Odpovědnost"],["annex","Vedlejší stavby"],["other","Další připojištění"]]},{"id":"insurer","label":"Stávající pojišťovna","type":"text","step":3,"required":false},{"id":"contractNumber","label":"Číslo smlouvy (volitelné)","type":"text","step":3,"required":false},{"id":"anniversary","label":"Výročí / požadovaný počátek","type":"date","step":3,"required":false},{"id":"specialItems","label":"Cennosti, elektronika, fotovoltaika a jiné zvláštní vybavení","type":"textarea","step":3,"required":false},{"id":"notes","label":"Další informace a požadavky","type":"textarea","step":3,"required":false}],"documents":"K odpovědi poradci přiložte stávající smlouvu a případně nové předpisy pojistného, podklady k plochám a fotografie. Dokumenty posílejte jako samostatné přílohy e-mailu; tento dotazník je nenahrává."},"pets":{"title":"Pojištění mazlíčků","steps":["O vás","Mazlíček","Zdraví a ochrana","Pojištění","Kontrola"],"fields":[{"id":"clientName","label":"Jméno a příjmení kontaktní osoby","type":"text","step":0,"required":true},{"id":"email","label":"E-mail","type":"email","step":0,"required":false},{"id":"phone","label":"Telefon","type":"tel","step":0,"required":false},{"id":"birth","label":"Datum narození","type":"date","step":0,"required":false},{"id":"nationalId","label":"Rodné číslo (volitelné, lze doplnit poradci)","type":"text","step":0,"required":false},{"id":"address","label":"Trvalá adresa","type":"text","step":0,"required":false},{"id":"contactChannel","label":"Preferovaný kontakt","type":"select","step":0,"required":false,"options":[["email","E-mail"],["phone","Telefon"],["whatsapp","WhatsApp"]]},{"id":"species","label":"Druh zvířete","type":"select","step":1,"required":true,"options":[["dog","Pes"],["cat","Kočka"],["other","Jiné – upřesnit v poznámce"]]},{"id":"petName","label":"Jméno zvířete","type":"text","step":1,"required":true},{"id":"breed","label":"Plemeno / kříženec","type":"text","step":1,"required":true},{"id":"petBirth","label":"Datum narození (pokud je známé)","type":"date","step":1,"required":false},{"id":"estimatedAge","label":"Přibližný věk, pokud datum není známé","type":"text","step":1,"required":false},{"id":"sex","label":"Pohlaví","type":"select","step":1,"required":false,"options":[["male","Samec"],["female","Samice"]]},{"id":"weight","label":"Hmotnost v dospělosti (kg)","type":"number","step":1,"required":false},{"id":"chip","label":"Číslo čipu / tetování","type":"text","step":1,"required":false},{"id":"pedigree","label":"Průkaz původu","type":"select","step":1,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"purchaseValue","label":"Pořizovací hodnota (Kč)","type":"number","step":1,"required":false},{"id":"use","label":"Chov, sport, výstavy nebo pracovní využití","type":"textarea","step":1,"required":false},{"id":"health","label":"Dosavadní nemoci, úrazy, operace a probíhající léčba","type":"textarea","step":2,"required":false},{"id":"vaccinated","label":"Pravidelné očkování a preventivní péče","type":"select","step":2,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"vet","label":"Veterinář / pracoviště","type":"text","step":2,"required":false},{"id":"coverage","label":"Požadovaná ochrana","type":"checks","step":2,"required":true,"options":[["treatment","Léčení úrazu a nemoci"],["death","Úhyn"],["liability","Odpovědnost za škodu způsobenou zvířetem"],["assistance","Asistence"]]},{"id":"limit","label":"Požadovaný roční limit (Kč)","type":"number","step":2,"required":false},{"id":"deductible","label":"Přijatelná spoluúčast","type":"text","step":2,"required":false},{"id":"otherPets","label":"Další zvířata – jméno, druh, plemeno, narození a čip","type":"textarea","step":2,"required":false},{"id":"insurer","label":"Pojišťovna (pokud už je sjednána)","type":"text","step":3,"required":false},{"id":"contractNumber","label":"Číslo pojistné smlouvy (pokud existuje)","type":"text","step":3,"required":false},{"id":"anniversary","label":"Požadovaný počátek / výročí","type":"date","step":3,"required":false},{"id":"notes","label":"Další požadavky a informace","type":"textarea","step":3,"required":false}],"documents":"K odpovědím přiložte dostupný očkovací průkaz / pas, údaje o čipu a případně stávající smlouvu. Veterinární dokumentaci k dřívějším potížím doplňte po domluvě s poradcem. Přijatelnost a výluky ověří poradce u konkrétní pojišťovny."},"liability":{"title":"Odpovědnost zaměstnance","steps":["O vás","Práce","Rizika a rozsah","Pojištění","Kontrola"],"fields":[{"id":"clientName","label":"Jméno a příjmení kontaktní osoby","type":"text","step":0,"required":true},{"id":"email","label":"E-mail","type":"email","step":0,"required":false},{"id":"phone","label":"Telefon","type":"tel","step":0,"required":false},{"id":"birth","label":"Datum narození","type":"date","step":0,"required":false},{"id":"nationalId","label":"Rodné číslo (volitelné, lze doplnit poradci)","type":"text","step":0,"required":false},{"id":"address","label":"Trvalá adresa","type":"text","step":0,"required":false},{"id":"contactChannel","label":"Preferovaný kontakt","type":"select","step":0,"required":false,"options":[["email","E-mail"],["phone","Telefon"],["whatsapp","WhatsApp"]]},{"id":"employer","label":"Název zaměstnavatele","type":"text","step":1,"required":true},{"id":"employerId","label":"IČO zaměstnavatele","type":"text","step":1,"required":false},{"id":"job","label":"Povolání a konkrétní pracovní činnost","type":"textarea","step":1,"required":true},{"id":"employment","label":"Pracovní vztah","type":"select","step":1,"required":false,"options":[["employee","Pracovní poměr"],["dpp","DPP"],["dpc","DPČ"],["other","Jiný – upřesnit"]]},{"id":"grossSalary","label":"Průměrná hrubá měsíční mzda (Kč)","type":"number","step":1,"required":false},{"id":"countries","label":"Země výkonu práce / služební cesty","type":"text","step":1,"required":false},{"id":"driving","label":"Řízení při práci","type":"select","step":2,"required":true,"options":[["none","Neřídím"],["occasional","Občas řídím služební vozidlo"],["professional","Řidič z povolání"],["machines","Řídím nebo obsluhuji pracovní stroje"]]},{"id":"vehicles","label":"Druh vozidel / strojů a způsob využití","type":"textarea","step":2,"required":false,"show":[["driving",["occasional","professional","machines"]]]},{"id":"custody","label":"Svěřené věci, elektronika, náklad a jejich hodnoty","type":"textarea","step":2,"required":false},{"id":"liabilityAgreement","label":"Dohoda o odpovědnosti / hmotná odpovědnost","type":"select","step":2,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"specialRisks","label":"Přepravovaný náklad, vadná výroba, schodek či jiné zvláštní požadavky","type":"textarea","step":2,"required":false},{"id":"limit","label":"Požadovaný limit (Kč)","type":"number","step":2,"required":false},{"id":"deductible","label":"Požadovaná spoluúčast","type":"text","step":2,"required":false},{"id":"previousClaims","label":"Předchozí škody a uplatněné nároky","type":"textarea","step":2,"required":false},{"id":"insurer","label":"Pojišťovna (pokud už je sjednána)","type":"text","step":3,"required":false},{"id":"contractNumber","label":"Číslo pojistné smlouvy (pokud existuje)","type":"text","step":3,"required":false},{"id":"anniversary","label":"Požadovaný počátek / výročí","type":"date","step":3,"required":false},{"id":"notes","label":"Další požadavky a informace","type":"textarea","step":3,"required":false}],"documents":"Přiložte dostupnou pracovní náplň, stávající smlouvu a případnou dohodu o odpovědnosti. Konkrétní činnosti, schodky a zvláštní rizika musí poradce ověřit vůči výlukám a připojištěním zvolené pojišťovny."},"travel":{"title":"Cestovní pojištění","steps":["O vás","Cesta a cestující","Aktivity a ochrana","Podklady","Kontrola"],"fields":[{"id":"clientName","label":"Jméno a příjmení kontaktní osoby","type":"text","step":0,"required":true},{"id":"email","label":"E-mail","type":"email","step":0,"required":false},{"id":"phone","label":"Telefon","type":"tel","step":0,"required":false},{"id":"birth","label":"Datum narození","type":"date","step":0,"required":false},{"id":"nationalId","label":"Rodné číslo (volitelné, lze doplnit poradci)","type":"text","step":0,"required":false},{"id":"address","label":"Trvalá adresa","type":"text","step":0,"required":false},{"id":"contactChannel","label":"Preferovaný kontakt","type":"select","step":0,"required":false,"options":[["email","E-mail"],["phone","Telefon"],["whatsapp","WhatsApp"]]},{"id":"countries","label":"Cílové a tranzitní země","type":"textarea","step":1,"required":true},{"id":"departure","label":"Odjezd","type":"date","step":1,"required":true},{"id":"returnDate","label":"Návrat","type":"date","step":1,"required":true},{"id":"alreadyAbroad","label":"Jste již v zahraničí?","type":"select","step":1,"required":true,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"tripType","label":"Účel cesty","type":"select","step":1,"required":true,"options":[["holiday","Dovolená"],["work","Pracovní cesta"],["manual","Manuální práce"],["study","Studium"],["other","Jiný"]]},{"id":"travellers","label":"Další cestující: jméno, datum narození a země bydliště","type":"textarea","step":1,"required":false},{"id":"residence","label":"Země bydliště a zdravotního pojištění","type":"text","step":1,"required":false},{"id":"sports","label":"Sporty a činnosti včetně úrovně, soutěží, potápění a nadmořské výšky","type":"textarea","step":2,"required":false},{"id":"coverage","label":"Požadované krytí","type":"checks","step":2,"required":true,"options":[["medical","Léčebné výlohy a asistence"],["liability","Odpovědnost"],["baggage","Zavazadla"],["cancellation","Storno cesty"],["accident","Úraz"],["car","Autoasistence"],["sports","Rizikové sporty"]]},{"id":"health","label":"Důležité zdravotní okolnosti / těhotenství – lze probrat osobně s poradcem","type":"textarea","step":2,"required":false},{"id":"tripPrice","label":"Celková cena cesty (Kč)","type":"number","step":2,"required":false,"show":[["coverage","cancellation"]]},{"id":"bookingDate","label":"Datum rezervace / první platby","type":"date","step":2,"required":false},{"id":"cancellation","label":"Storno podmínky a uhrazené zálohy","type":"textarea","step":2,"required":false},{"id":"frequency","label":"Jednorázová cesta nebo opakované cesty","type":"select","step":2,"required":false,"options":[["single","Jednorázová"],["annual","Opakované – roční pojištění"]]},{"id":"insurer","label":"Pojišťovna (pokud už je sjednána)","type":"text","step":3,"required":false},{"id":"contractNumber","label":"Číslo pojistné smlouvy (pokud existuje)","type":"text","step":3,"required":false},{"id":"anniversary","label":"Požadovaný počátek / výročí","type":"date","step":3,"required":false},{"id":"notes","label":"Další požadavky a informace","type":"textarea","step":3,"required":false}],"documents":"Pro storno přiložte rezervaci, platební doklady a storno podmínky. Rozsah sportů, pracovních činností a zdravotní okolnosti projděte s poradcem. Dotazník sám nezajišťuje pojistnou ochranu ani asistenci v nouzi."},"claims":{"title":"Podklady k pojistné události","steps":["O vás a smlouvě","Co se stalo","Podrobnosti","Doklady a kontakt","Kontrola"],"fields":[{"id":"clientName","label":"Jméno a příjmení kontaktní osoby","type":"text","step":0,"required":true},{"id":"email","label":"E-mail","type":"email","step":0,"required":false},{"id":"phone","label":"Telefon","type":"tel","step":0,"required":false},{"id":"birth","label":"Datum narození","type":"date","step":0,"required":false},{"id":"nationalId","label":"Rodné číslo (volitelné, lze doplnit poradci)","type":"text","step":0,"required":false},{"id":"address","label":"Trvalá adresa","type":"text","step":0,"required":false},{"id":"contactChannel","label":"Preferovaný kontakt","type":"select","step":0,"required":false,"options":[["email","E-mail"],["phone","Telefon"],["whatsapp","WhatsApp"]]},{"id":"insurer","label":"Pojišťovna","type":"text","step":0,"required":false},{"id":"contractNumber","label":"Číslo pojistné smlouvy (pokud je známé)","type":"text","step":0,"required":false},{"id":"claimNumber","label":"Číslo již nahlášené události","type":"text","step":0,"required":false},{"id":"claimType","label":"Druh události","type":"select","step":1,"required":true,"options":[["life","Životní / úraz / nemoc"],["car","Vozidlo"],["property","Majetek"],["liability","Odpovědnost"],["pets","Mazlíček"],["travel","Cestování"],["other","Jiné"]]},{"id":"incidentDate","label":"Datum události / prvního zjištění","type":"date","step":1,"required":true},{"id":"incidentTime","label":"Přibližný čas","type":"text","step":1,"required":false},{"id":"location","label":"Místo události","type":"text","step":1,"required":true},{"id":"description","label":"Co se stalo a jak událost vznikla","type":"textarea","step":1,"required":true},{"id":"reported","label":"Již nahlášeno pojišťovně?","type":"select","step":1,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"reportedDate","label":"Datum nahlášení","type":"date","step":1,"required":false,"show":[["reported","yes"]]},{"id":"injuredPerson","label":"Poškozená / pojištěná osoba a vztah k pojistníkovi","type":"text","step":2,"required":false},{"id":"healthEvent","label":"Druh zdravotní události, léčba, pracovní neschopnost / hospitalizace od–do","type":"textarea","step":2,"required":false,"show":[["claimType",["life","travel"]]]},{"id":"vehicle","label":"SPZ, vozidlo a další účastníci nehody","type":"textarea","step":2,"required":false,"show":[["claimType","car"]]},{"id":"damagedItems","label":"Poškozené věci, jejich stáří a rozsah poškození","type":"textarea","step":2,"required":false,"show":[["claimType",["property","car","liability"]]]},{"id":"thirdParty","label":"Poškozený, svědci a jejich kontakt","type":"textarea","step":2,"required":false},{"id":"police","label":"Šetřila událost policie / hasiči?","type":"select","step":2,"required":false,"options":[["yes","Ano"],["no","Ne"],["unknown","Nevím"]]},{"id":"policeReference","label":"Číslo jednací a útvar","type":"text","step":2,"required":false,"show":[["police","yes"]]},{"id":"pet","label":"Zvíře, čip a veterinář","type":"textarea","step":2,"required":false,"show":[["claimType","pets"]]},{"id":"requestedAmount","label":"Odhad škody / požadované plnění (Kč)","type":"number","step":2,"required":false},{"id":"documents","label":"Jaké doklady jsou připravené a co zatím chybí?","type":"textarea","step":3,"required":false},{"id":"account","label":"Účet pro případnou výplatu a jméno majitele (volitelně)","type":"text","step":3,"required":false},{"id":"contactTime","label":"Vhodný čas pro kontakt","type":"text","step":3,"required":false},{"id":"notes","label":"Další informace","type":"textarea","step":3,"required":false}],"documents":"Přiložte dostupné fotografie, faktury a rozpočty; u nehody záznam o nehodě a případný policejní protokol; u zdravotní události lékařské zprávy, doklady o léčbě či pracovní neschopnosti; u mazlíčka veterinární zprávu a faktury; u cestování účtenky a podklady asistence. Posílejte jen podklady k dané události jako přílohy e-mailu poradci. Dotazník není nahlášení pojišťovně ani potvrzení nároku na plnění."}};

function consumerBudgetFields(id, label, options) {
  return [
    {id,label,type:'checks',step:2,required:true,options:[...options,['none','Žádné']]},
    ...options.map(([key,title])=>({
      id:id+'_'+key, label:title+' (Kč za měsíc)', type:'number', step:2, required:true, show:[[id,key]]
    }))
  ];
}
window.InsuranceForms.consumer = {
  title: 'Spotřebitelský úvěr',
  steps: ['Kontakt', 'Plánovaný úvěr', 'Příjmy a výdaje', 'Současné závazky', 'Kontrola'],
  documents: 'Pokud bude potřeba doložit další podklady, ozve se vám poradce.',
  fields: [
    ...window.InsuranceForms.car.fields.filter(f => ['clientName','email','phone'].includes(f.id)),
    {id:'purpose',label:'Na co mají peníze sloužit?',type:'select',step:1,required:true,options:[['purchase','Nákup nebo osobní výdaje'],['consolidate','Sloučení nebo splacení půjček'],['other','Jiný účel']]},
    {id:'amount',label:'Kolik si chcete půjčit (Kč)?',type:'number',step:1,required:true},
    {id:'years',label:'Za kolik let chcete úvěr splatit?',type:'number',step:1},
    {id:'budget',label:'Jaká měsíční splátka vám vyhovuje (Kč)?',type:'number',step:1},
    ...consumerBudgetFields('incomeKinds','Které peníze vám každý měsíc přijdou? Vyberte zdroje a u každého napište čistou částku.',[
      ['employment','Výplata ze zaměstnání'],['business','Příjem z podnikání po výdajích a odvodech'],
      ['rent','Příjem z pronájmu'],['investment','Výnosy z investic'],['parental','Rodičovský příspěvek'],
      ['agreements','Výdělek z dohod (DPP, DPČ)'],['pension','Důchod'],['other','Jiný čistý příjem']
    ]),
    ...consumerBudgetFields('expenseKinds','Za co vaše domácnost každý měsíc platí? Vyberte výdaje a doplňte přibližné částky.',[
      ['home','Bydlení, energie a služby'],['food','Jídlo a drogerie'],['transport','Doprava'],
      ['communication','Telefon a internet'],['leisure','Koníčky a volný čas'],['education','Škola a vzdělávání'],
      ['insurance','Pojištění'],['saving','Spoření a investice'],['other','Ostatní běžné výdaje']
    ]),
    {id:'hasDebts',label:'Splácíte už nějaké půjčky?',type:'select',step:2,required:true,options:[['yes','Ano'],['no','Ne']]},
    {id:'payments',label:'Splátky všech půjček dohromady (Kč za měsíc)',type:'number',step:2,show:[['hasDebts','yes']]},
    {id:'incomeSource',label:'Původní popis příjmů',type:'text',step:-1},
    {id:'income',label:'Čisté měsíční příjmy celkem (Kč)',type:'number',step:-1},
    {id:'expenses',label:'Běžné měsíční výdaje bez splátek (Kč)',type:'number',step:-1},
    {id:'balance',label:'Kolik přibližně zbývá doplatit (Kč)?',type:'number',step:3,show:[['hasDebts','yes']]},
    {id:'notes',label:'Co dalšího má poradce vědět?',type:'textarea',step:3}
  ]
};

Object.assign(window.InsuranceForms, {
  "investment-first": {
    "title": "Investice · první představa",
    "steps": [
      "Moje přání a peníze",
      "Když cena klesne"
    ],
    "fields": [
      {
        "id": "clientName",
        "label": "Jméno a příjmení",
        "type": "text",
        "step": 0,
        "required": true
      },
      {
        "id": "email",
        "label": "E-mail",
        "type": "email",
        "step": 0
      },
      {
        "id": "dream",
        "label": "Co by mi udělalo radost nebo přineslo klid?",
        "type": "checks",
        "options": [
          [
            "home",
            "🏠 Vlastní bydlení"
          ],
          [
            "trip",
            "🌍 Velká cesta"
          ],
          [
            "family",
            "🎓 Pomoc dětem"
          ],
          [
            "time",
            "🌱 Méně práce ve stáří"
          ],
          [
            "cushion",
            "☂️ Peníze pro případ nouze"
          ],
          [
            "unsure",
            "💭 Ještě hledám inspiraci"
          ]
        ],
        "step": 0
      },
      {
        "id": "goal",
        "label": "Mám jiné přání?",
        "type": "text",
        "step": 0
      },
      {
        "id": "target",
        "label": "Kolik by moje přání asi stálo? (Kč, stačí odhad)",
        "type": "number",
        "step": 0
      },
      {
        "id": "start",
        "label": "Kdybych začal/a dnes, kolik korun můžu použít z úspor?",
        "type": "number",
        "step": 0
      },
      {
        "id": "monthly",
        "label": "Kolik korun mi může každý měsíc po zaplacení účtů zbýt na moje přání?",
        "type": "number",
        "step": 0
      },
      {
        "id": "years",
        "label": "Za kolik let budu peníze potřebovat?",
        "type": "number",
        "step": 0
      },
      {
        "id": "reserve",
        "label": "Mám peníze stranou pro nečekané výdaje?",
        "type": "select",
        "step": 1,
        "options": [
          [
            "1",
            "Ano"
          ],
          [
            "2",
            "Jen malou rezervu"
          ],
          [
            "3",
            "Zatím ne"
          ]
        ]
      },
      {
        "id": "feeling",
        "type": "select",
        "label": "Jak bych se při takovém poklesu cítil/a?",
        "options": [
          [
            "calm",
            "V klidu"
          ],
          [
            "uneasy",
            "Bylo by mi to nepříjemné"
          ],
          [
            "worried",
            "Měl/a bych velký strach"
          ],
          [
            "unsure",
            "Zatím nevím"
          ]
        ],
        "step": 1
      },
      {
        "id": "drop",
        "label": "Představím si, že moje investice dočasně klesla ze 100 000 Kč na 80 000 Kč. Co bych udělal/a?",
        "type": "select",
        "step": 1,
        "options": [
          [
            "1",
            "Peníze chci vybrat"
          ],
          [
            "2",
            "Počkám"
          ],
          [
            "3",
            "Zvážím další nákup"
          ],
          [
            "4",
            "Nevím, chci to probrat"
          ]
        ]
      },
      {
        "id": "priority",
        "label": "Co je pro mě důležitější?",
        "type": "select",
        "step": 1,
        "options": [
          [
            "1",
            "Klid a menší výkyvy"
          ],
          [
            "2",
            "Rovnováha mezi klidem a růstem"
          ],
          [
            "3",
            "Možnost většího růstu i za cenu výkyvů"
          ],
          [
            "4",
            "Zatím nevím"
          ]
        ]
      }
    ],
    "documents": ""
  },
  "life-first": {
    "title": "Životní pojištění · co chci chránit",
    "steps": [
      "Kdo je u nás doma",
      "Co by nám při nemoci chybělo"
    ],
    "fields": [
      {
        "id": "clientName",
        "label": "Jméno a příjmení",
        "type": "text",
        "step": 0,
        "required": true
      },
      {
        "id": "email",
        "label": "E-mail",
        "type": "email",
        "step": 0
      },
      {
        "id": "adults",
        "label": "Kolik dospělých u nás doma žije, včetně mě?",
        "type": "number",
        "count": true,
        "step": 0
      },
      {
        "id": "children",
        "label": "Kolik dětí u nás doma žije?",
        "type": "number",
        "count": true,
        "step": 0
      },
      {
        "id": "risk",
        "label": "Čeho se obávám nejvíc?",
        "type": "select",
        "step": 0,
        "options": [
          [
            "1",
            "Dlouhé nemoci"
          ],
          [
            "2",
            "Trvalé ztráty příjmu"
          ],
          [
            "3",
            "Že rodina zůstane bez mé podpory"
          ],
          [
            "4",
            "Chci to společně probrat"
          ]
        ]
      },
      {
        "id": "gap",
        "label": "Kdybych dlouho nemohl/a pracovat, kolik by doma každý měsíc chybělo (Kč)?",
        "type": "number",
        "step": 1
      },
      {
        "id": "months",
        "label": "Na kolik měsíců by nám vystačily úspory?",
        "type": "number",
        "step": 1
      },
      {
        "id": "debt",
        "label": "Kolik ještě potřebujeme splatit na úvěrech (Kč)?",
        "type": "number",
        "step": 1
      },
      {
        "id": "assets",
        "label": "Kdyby úspory došly, připadal by v úvahu prodej majetku?",
        "type": "select",
        "step": 1,
        "options": [
          [
            "1",
            "Ano"
          ],
          [
            "2",
            "Jen kdyby nebyla jiná možnost"
          ],
          [
            "3",
            "Ne"
          ],
          [
            "4",
            "Nevím"
          ]
        ]
      },
      {
        "id": "protect",
        "label": "Co bych chtěl/a rodině zachovat?",
        "type": "text",
        "step": 1
      },
      {
        "id": "why",
        "label": "Co mě přivedlo k úvaze o pojištění?",
        "type": "text",
        "step": -1
      },
      {
        "id": "family",
        "label": "Kdo počítá s mým příjmem?",
        "type": "text",
        "step": -1
      }
    ],
    "documents": ""
  }
});
