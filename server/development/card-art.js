/* Local artwork comparison. Loaded only by the development preview server,
   after the role and asset dictionaries and before the shared renderers. */
(function(root){
  'use strict';
  const key='uramaku-card-art';
  const sets=['ivory','a','b','c'];
  let selected='ivory';
  try{
    const saved=root.localStorage.getItem(key);
    if(sets.includes(saved))selected=saved;
  }catch{} // The selector also works when browser storage is unavailable.

  // The shared action panels hold on to their catalog. Resolve each portrait
  // at render time so later deals, guides and animations use the same set.
  const catalog={...root.URAMAKU_ACTION_ART};
  const sources=new Map();
  for(const {id,actionId} of Object.values(root.URAMAKU_ROLES)){
    const paths={ivory:catalog[actionId]};
    for(const set of sets.slice(1))paths[set]='/layouts/portraits/vermilion/'+set+'/'+id+'.webp';
    for(const src of Object.values(paths))sources.set(src,paths);
    Object.defineProperty(catalog,actionId,{enumerable:true,get:()=>paths[selected]});
  }
  root.URAMAKU_ACTION_ART=Object.freeze(catalog);

  function selector(lang){
    const t=(name,params)=>root.URAMAKU_I18N.get(name,lang,params);
    const choices=sets.map(set=>{
      const name=set==='ivory'?t('artIvory'):t('artVermilion',{set:set.toUpperCase()});
      return `<option value="${set}"${set===selected?' selected':''}>${name}</option>`;
    });
    return `<label class="card-art-picker"><span>${t('cardArt')}</span><select id="cardArt" aria-label="${t('cardArt')}">${choices.join('')}</select></label>`;
  }

  // Never redraw the board or infer a hidden role. Only exchange known face
  // images already on screen, including the live table's shadow tree.
  function refresh(scope){
    for(const image of scope.querySelectorAll('img')){
      const paths=sources.get(image.getAttribute('src'));
      if(paths)image.setAttribute('src',paths[selected]);
    }
  }
  const doc=root.document;
  doc.addEventListener('change',event=>{
    const {id,value}=event.target;
    if(id!=='cardArt'||!sets.includes(value)||selected===value)return;
    selected=value;
    try{root.localStorage.setItem(key,selected);}catch{}
    refresh(doc);
    const board=doc.getElementById('liveBoard')?.shadowRoot;
    if(board)refresh(board);
  });
  const slot=doc.querySelector('[data-art-control]');
  if(slot)slot.innerHTML=selector(root.URAMAKU_I18N.getLanguage());
  root.URAMAKU_CARD_ART=Object.freeze({selector});
})(window);
