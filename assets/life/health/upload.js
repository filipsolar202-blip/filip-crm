(() => {
  const params = new URLSearchParams(location.hash.slice(1));
  const key = params.get('insurer');
  if (params.get('interactive')==='1' && Object.hasOwn(HealthQuestions,key)) return;
  const product = Object.hasOwn(HealthForms, key) && HealthForms[key];
  const form = document.getElementById('upload');
  const instructions = document.getElementById('instructions');
  if (!product || !FormContext.direct || params.get('meeting') || !(Number(params.get('expires')) > Date.now())) {
    instructions.textContent = 'Požádejte poradce o platný osobní odkaz.';
    return;
  }
  document.getElementById('insurer').textContent = product.name;
  if (product.file) {
    const link = document.createElement('a');
    link.href = product.file;
    link.download = product.file;
    link.textContent = 'Stáhnout prázdný dotazník';
    instructions.append(link, '. Vyplňte jej podle pokynů pojišťovny a uložte jako PDF.');
  } else {
    instructions.textContent = 'Použijte dotazník pro váš návrh, který vám poskytl poradce. Vyplněný dokument uložte jako PDF.';
  }
  form.hidden = false;
  form.onsubmit = async event => {
    event.preventDefault();
    if (!form.reportValidity() || !form.elements.truth.checked) return;
    const declaration = {
      text: form.elements.truth.closest('label').querySelector('span').textContent,
      confirmedAt: new Date().toISOString()
    };
    const file = document.getElementById('pdf').files[0];
    const status = document.getElementById('status');
    if (!file || file.size > 3000000 || await file.slice(0,5).text() !== '%PDF-') {
      status.textContent = 'Vyberte soubor PDF do 3 MB.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const pdf = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onerror = reject;
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(file);
      });
      const ok = await FormContext.submit({type:'life-health-pdf',formId:'life-health',status:'ready',version:1,declaration,insurer:key,pdf,consent:true}, 'life-health');
      if (ok) { form.reset(); form.hidden = true; status.textContent = 'Dotazník byl předán poradci ke kontrole.'; }
    } catch { status.textContent = 'Soubor se nepodařilo načíst. Vyberte jej znovu.'; }
    finally { button.disabled = false; }
  };
})();
