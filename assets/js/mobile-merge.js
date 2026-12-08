const MobileMerge = (() => {
  const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const safe = k => typeof k === 'string' && !['__proto__','constructor','prototype'].includes(k);
  const byId = a => a.every(v => object(v) && ['number','string'].includes(typeof v.id)) &&
    new Set(a.map(v => String(v.id))).size === a.length;
  const localKeys = new Set(['nextId','_diskStorage','_syncMeta','_mobileApplied']);
  function changes(before, after) {
    const edits = [];
    function walk(a,b,path) {
      if (equal(a,b)) return;
      if (object(a) && object(b)) {
        for (const key of new Set([...Object.keys(a),...Object.keys(b)])) {
          if (safe(key) && (path.length || !localKeys.has(key))) walk(a[key],b[key],[...path,key]);
        }
      } else if (Array.isArray(a) && Array.isArray(b) && byId(a) && byId(b) &&
                 equal(a.filter(v=>b.some(w=>w.id===v.id)).map(v=>v.id),b.filter(v=>a.some(w=>w.id===v.id)).map(v=>v.id))) {
        const left = new Map(a.map(v=>[v.id,v])), right = new Map(b.map(v=>[v.id,v]));
        for (const id of new Set([...left.keys(),...right.keys()])) walk(left.get(id),right.get(id),[...path,{id}]);
      } else edits.push({path,before:a,after:b});
    }
    walk(before,after,[]);
    return edits;
  }
  function apply(input, batch) {
    if (!Array.isArray(batch.edits) || !/^[a-f0-9-]{36}$/.test(batch.id)) throw Error('Neplatná změna z telefonu.');
    if (input._mobileApplied?.includes(batch.id)) return input;
    const copy = structuredClone(input);
    for (const edit of batch.edits) {
      const p=edit.path;
      if (!Array.isArray(p) || !safe(p[0]) || localKeys.has(p[0])) throw Error('Neplatné pole změny.');
      let parent=copy;
      for(let i=0;i<p.length;i++){
        const key=p[i], array=Array.isArray(parent);
        if (array ? !object(key)||!['number','string'].includes(typeof key.id) : !object(parent)||!safe(key)) throw Error('Kolize v '+p[0]);
        const at=array?parent.findIndex(v=>v?.id===key.id):key;
        const value=array&&at<0?undefined:parent[at];
        if(i<p.length-1){parent=value;continue;}
        if(equal(value,edit.after)) break;
        if(!equal(value,edit.before)) throw Error('Souběžná změna: '+p.map(k=>object(k)?k.id:k).join(' / '));
        if(array && edit.after!==undefined && edit.after?.id!==key.id) throw Error('Neplatná identita záznamu.');
        if(edit.after===undefined){if(array)parent.splice(at,1);else delete parent[at];}
        else if(array && at<0)parent.push(edit.after);
        else parent[at]=edit.after;
      }
    }
    copy._mobileApplied=[...(copy._mobileApplied||[]),batch.id];
    return copy;
  }
  return {changes,apply};
})();
if(typeof module!=='undefined')module.exports=MobileMerge;
