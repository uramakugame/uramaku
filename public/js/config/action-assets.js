/* Shared by the match, the guide and the tutorials. Keep the catalog object
   stable so components that hold a reference always see the selected art. */
(function(root){
  'use strict';
  const roles=root?root.URAMAKU_ROLES:require('../../../shared/roles');
  const key='uramaku-artwork';
  let ember=false;
  if(root){
    try{ember=localStorage.getItem(key)==='ember';}catch{} // Storage may be blocked.
  }
  const actions={
    earn:'/assets/icons/earn-coins.svg',
    loot:'/assets/icons/chaos-loot.svg',
    purge:'/assets/icons/purge-scroll.svg',
    overthrow:'/assets/icons/chaos-overthrow.svg'
  };
  const toEmber=new Map(),toIvory=new Map();
  for(const {id,actionId} of Object.values(roles)){
    const printed=id==='shrineMaiden'||id==='abbot';
    const original='/assets/portraits/'+id+(printed?'.png':'.jpg');
    const alternate='/assets/portraits/ember/'+id+'.webp';
    toEmber.set(original,alternate);
    toIvory.set(alternate,original);
    Object.defineProperty(actions,actionId,{enumerable:true,get:()=>ember?alternate:original});
  }
  Object.freeze(actions);
  if(root){
    root.URAMAKU_ACTION_ART=actions;
    root.URAMAKU_ARTWORK=Object.freeze({
      get ember(){return ember;},
      toggle(){
        ember=!ember;
        try{localStorage.setItem(key,ember?'ember':'ivory');}catch{}
        return ember?toEmber:toIvory;
      }
    });
  }
  if(typeof module==='object'&&module.exports)module.exports=actions;
})(typeof window!=='undefined'?window:null);
