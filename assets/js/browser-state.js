// Keep small snapshots readable. When browser storage fills up, replace the same key
// atomically with a ZIP snapshot. A failed replacement leaves the previous copy intact.
const CrmBrowserState = (() => {
  const marker = 'FILIP-CRM-ZIP:';
  function read(key) {
    const value = localStorage.getItem(key);
    if (!value || !value.startsWith(marker)) return value;
    const zip = XLSX.CFB.read(value.slice(marker.length), {type:'base64'});
    const entry = XLSX.CFB.find(zip, '/state.json');
    if (!entry) throw Error('V místní kopii chybí data CRM.');
    return new TextDecoder().decode(entry.content);
  }
  function write(key, text) {
    try {
      localStorage.setItem(key, text);
    } catch (error) {
      if (error.name !== 'QuotaExceededError') throw error;
      const zip = XLSX.CFB.utils.cfb_new();
      XLSX.CFB.utils.cfb_add(zip, 'state.json', new TextEncoder().encode(text));
      const packed = XLSX.CFB.write(zip, {type:'base64', fileType:'zip', compression:true});
      localStorage.setItem(key, marker + packed);
    }
  }
  return {read, write};
})();
