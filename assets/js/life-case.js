window.LifeCase = (() => {
  const cleanId = value => String(value||'').replace(/\D/g,'');
  const same = (a,b) => String(a)===String(b);
  function family(c,data,record) {
    const people=[...Life.active(data).slice(1).map(p=>[p,'partner']),...data.children.map(p=>[p,'child'])];
    record.familyReview=[];
    for(const [p,type] of people){
      const name=p.name.trim();
      if(!name)continue;
      const birthId=cleanId(p.nationalId), birth=p.birth || '', named=state.clients.filter(x=>norm(clientName(x))===norm(name));
      const exact=state.clients.filter(x=>birthId && cleanId(x.birthId)===birthId);
      const candidates=exact.length?exact:named.filter(x=>(!birthId || !x.birthId || cleanId(x.birthId)===birthId) &&
        ((birth && CrmLife.identity(x).birth===birth) || (c.familyLinks||[]).some(l=>same(l.clientId,x.id)&&l.type===type && (!birth || !CrmLife.identity(x).birth || CrmLife.identity(x).birth===birth))));
      if(candidates.length>1 || !candidates.length && named.length || candidates[0]===c){
        record.familyReview.push(name);continue;
      }
      let relative=candidates[0];
      if(!relative){
        relative={id:uid(),name,birthDate:birth,birthId:p.nationalId||'',createdAt:today(),managementPartnerId:clientManagementId(c)};
        state.clients.push(relative);
      }
      const inverse=type==='child'?'parent':'partner';
      const links=[[c,relative,type],[relative,c,inverse]];
      if(links.some(([from,to,kind])=>(from.familyLinks||[]).some(l=>same(l.clientId,to.id)&&l.type!==kind))){
        record.familyReview.push(name);continue;
      }
      for(const [from,to,kind] of links){
        from.familyLinks||=[];
        if(!from.familyLinks.some(l=>same(l.clientId,to.id)))from.familyLinks.push({clientId:to.id,type:kind,note:data.household==='married'&&kind==='partner'?'Manželství':'',managedByParent:false});
      }
    }
  }
  function received(c,r,data,id,at) {
    if(!same(id,r.id) || !same(id,data.crmFormRequest))return false;
    if(r.responses?.some(x=>x.deliveryId===id))return true;
    const person=data.adults[0];
    if(person.nationalId && c.birthId && cleanId(person.nationalId)!==cleanId(c.birthId))return false;
    const before=structuredClone(state);
    const receivedAt=new Date(Number(at)||Date.now()).toISOString();
    (r.responses||=[]).push({id:crypto.randomUUID(),deliveryId:id,filename:'Životní dotazník',data:structuredClone(data),receivedAt});
    r.updatedAt=receivedAt;
    family(c,data,r);
    const o=state.opportunities.find(o=>same(o.clientId,c.id)&&same(o.id,r.opportunityId));
    if(o)(o.history||=[]).push({d:today(),t:'Přijat životní dotazník'});
    const reminder=state.activities.find(a=>same(a.id,r.reminderId));
    if(reminder)reminder.completed=true;
    if(persist())return true;
    state=before;return false;
  }
  function contact(o,label,next){
    if(!next || next<today())return false;
    (o.history||=[]).push({d:today(),t:label});
    o.updatedAt=o.lastContactDate=today();o.lastContactMethod='Email';o.nextContactDate=next;
    const a={id:activities_aUid(),clientId:o.clientId,opportunityId:o.id,type:'Telefon',recordKind:'activity',date:next,text:'Navazující kontakt · '+label,completed:false,outcome:'agreed',createdAt:today()};
    state.activities.push(a);return a;
  }
  function offer(id){
    const o=state.opportunities.find(x=>same(x.id,id)),c=o&&findClient(o.clientId);
    if(!c)return;
    const offers=o.lifeOffers||[], people=CrmHealthForms.candidates(c,o.id);
    crmExtraModal('lifeOffer','Nabídka životního pojištění',`<p>${esc(clientName(c))} · ${esc(o.product||o.category)}</p><label class="field">Nabízené varianty<textarea id="lifeOfferText"></textarea></label><label class="field">Další kontakt<input id="lifeOfferNext" type="date" min="${today()}" required></label><div class="actions"><button id="lifeOfferDraft" class="btn">Připravit e-mail</button><button id="lifeOfferSent" class="btn primary">Potvrdit odeslání nabídky</button></div>${offers.length?`<p>Poslední nabídka · ${esc(offers.at(-1).date)} · ${esc(offers.at(-1).text)}</p><label class="field">Varianta vybraná klientem<input id="lifeChoice" value="${esc(o.lifeVariant||'')}"></label><fieldset id="lifeInsured"><legend>Pojištěné osoby ve vybrané variantě</legend>${people.map((p,i)=>`<label class="field"><span><input type="checkbox" value="${i}" ${(o.lifeInsuredPeople?o.lifeInsuredPeople.includes(p.key):i===0)?'checked':''}> ${esc(p.role)} · ${esc(p.profile.name)}</span></label>`).join('')}</fieldset><button id="lifeChosen" class="btn">Uložit výběr a připravit zdravotní dotazník</button>`:''}`);
    const value=()=>val('lifeOfferText').trim();
    byId('lifeOfferDraft').onclick=()=>{if(!value())return alert('Doplňte nabízené varianty.');prepareClientEmail(c,{externalTracking:true,subject:'Nabídka životního pojištění',body:'Dobrý den,\n\nzasílám Vám nabídku životního pojištění.\n\n'+value()+'\n\nProsím dejte mi vědět, která varianta Vám vyhovuje.'});};
    byId('lifeOfferSent').onclick=()=>{
      if(!value() || !byId('lifeOfferNext').reportValidity())return;
      const before=structuredClone(state);
      const follow=contact(o,'Odeslána nabídka · '+value(),val('lifeOfferNext'));if(!follow)return;
      (o.lifeOffers||=[]).push({date:today(),text:value(),next:val('lifeOfferNext'),reminderId:follow.id});
      if(!persist()){state=before;return;}
      closeModal('lifeOffer');renderActiveView();offer(id);
    };
    if(offers.length)byId('lifeChosen').onclick=()=>{
      const choice=val('lifeChoice').trim();if(!choice)return alert('Uveďte vybranou variantu.');
      const before=structuredClone(state);
      const selected=[...byId('lifeInsured').querySelectorAll('input:checked')].map(el=>people[Number(el.value)].key);
      if(!selected.length)return alert('Vyberte pojištěné osoby.');
      if(selected.length>7)return alert('Jeden dotazník může zahrnout nejvýše sedm osob.');
      if(o.lifeVariant!==choice)(o.history||=[]).push({d:today(),t:'Vybrána varianta · '+choice});
      const follow=state.activities.find(a=>same(a.id,offers.at(-1).reminderId));if(follow)follow.completed=true;
      o.lifeVariant=choice;
      o.lifeInsuredPeople=selected;
      if(!persist()){state=before;return;}
      closeModal('lifeOffer');CrmHealthForms.open(c.id,o.id);
    };
  }
  return {family,received,contact,offer};
})();
