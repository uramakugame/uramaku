/* Local artwork comparison. Loaded only by the development preview server,
   after the role and asset dictionaries and before the shared renderers. */
(function(root){
  'use strict';
  const key='uramaku-card-art';
  const sets=['vermilion','ivory'];
  // Migrate all three old single-pose previews to the complete deck.
  let selected='vermilion';
  try{
    if(root.localStorage.getItem(key)==='ivory')selected='ivory';
  }catch{} // The selector also works when browser storage is unavailable.

  // Actual cards get a print ID with their visible face. Role references
  // (actions, guide, tutorials) always use A, independent of anyone's hand.
  const catalog={...root.URAMAKU_ACTION_ART};
  const sources=new Map(),prints=new Map();
  function portrait(role,copy){
    const paths=prints.get(role);
    return selected==='ivory'?paths.ivory:paths[copy==='b'||copy==='c'?copy:'a'];
  }
  function cover(role){
    return prints.get(role)[role==='courtesan'?'a':'c'];
  }
  for(const {id,actionId} of Object.values(root.URAMAKU_ROLES)){
    const paths={ivory:catalog[actionId]};
    for(const copy of ['a','b','c'])paths[copy]='/layouts/portraits/vermilion/'+copy+'/'+id+'.webp';
    for(const src of Object.values(paths))sources.set(src,id);
    prints.set(id,paths);
    Object.defineProperty(catalog,actionId,{enumerable:true,get:()=>portrait(id)});
  }
  root.URAMAKU_ACTION_ART=Object.freeze(catalog);

  function selector(lang){
    const t=(name,params)=>root.URAMAKU_I18N.get(name,lang,params);
    const choices=sets.map(set=>{
      const name=set==='ivory'?t('artIvory'):t('artVermilion');
      return `<option value="${set}"${set===selected?' selected':''}>${name}</option>`;
    });
    return `<label class="card-art-picker"><span>${t('cardArt')}</span><select id="cardArt" aria-label="${t('cardArt')}">${choices.join('')}</select></label>`;
  }

  // Never redraw the board or infer a hidden role. Only exchange known face
  // images already on screen, including the live table's shadow tree.
  function refresh(scope){
    for(const image of scope.querySelectorAll('img')){
      const role=sources.get(image.getAttribute('src'));
      if(role&&!image.closest('.fan-influence')){
        image.setAttribute('src',portrait(role,image.getAttribute('data-print')));
      }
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
  root.URAMAKU_CARD_ART=Object.freeze({selector,portrait,cover});
})(window);
