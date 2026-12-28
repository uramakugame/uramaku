/* Shared influence card renderer: one markup path for the game and guided tutorial. */
(function(root){
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const selectionStyles={
    choose:{className:'selectable-replace',attribute:'data-choose-card'},
    lose:{className:'selectable-loss',attribute:'data-lose'},
    conceal:{className:'selectable-conceal',attribute:'data-intrigue-reveal'},
    replace:{className:'selectable-replace',attribute:'data-summon-replace'},
  };
  const node=typeof module==='object'&&module.exports;
  const roles=node?require('../../../shared/roles'):root.URAMAKU_ROLES;
  const art=node?require('../config/action-assets'):root.URAMAKU_ACTION_ART;
  function portrait(role,copy){
    return root?.URAMAKU_CARD_ART?.portrait(role,copy)??art[roles[role].actionId];
  }
  function revealed({role,art:copy,name,status='',classes=[],tooltip=null,select=null,dataRole=null,slot=null,revealIndex=null,extraHtml=''}){
    const printAttr=copy?` data-print="${esc(copy)}"`:'';
    const selection=selectionStyles[select?.type];
    const selectionAttr=selection?`${selection.attribute}="${Number(select.index)}" tabindex="0" role="button"${classes.includes('card-chosen')?' aria-pressed="true"':''}`:'';
    const label=select?`${select.label}: ${name}`:(tooltip||`${name} role abilities`);
    const tooltipAttr=!select&&tooltip?`data-tooltip="${esc(tooltip)}"`:'';
    const dataRoleAttr=dataRole?`data-role="${esc(dataRole)}"`:'';
    const slotAttr=Number.isInteger(slot)&&slot>=0?`data-influence-slot="${slot}"`:'';
    const revealAttr=Number.isInteger(revealIndex)&&revealIndex>=0?`data-reveal-index="${revealIndex}"`:'';
    const classNames=['room-role-card',`portrait-${role}`,...classes,selection?.className].filter(Boolean).map(esc).join(' ');
    return `<div class="${classNames}" ${selectionAttr} ${tooltipAttr} ${dataRoleAttr} ${slotAttr} ${revealAttr} aria-label="${esc(label)}"><img src="${esc(portrait(role,copy))}"${printAttr} alt=""><div class="role-card-bottom"><span class="role-card-name">${esc(name)}</span>${status?`<small>${esc(status)}</small>`:''}${extraHtml}</div>${select?`<span class="influence-choice-overlay">${esc(select.label)}</span>`:''}</div>`;
  }
  const backPath=id=>'/assets/card-backs/'+id+'.png';
  const warmed=new Map();
  // Only warm the deck in use. Never block a live decision on an image,
  // and let an ordinary card retry a failed request.
  function warmBacks(factions){
    if(!root?.Image)return;
    for(const id of factions?['order','underworld']:['standard']){
      if(warmed.has(id))continue;
      const image=new root.Image();
      warmed.set(id,image);
      image.onerror=()=>warmed.delete(id);
      image.src=backPath(id);
    }
  }
  function hidden({faction=null,slot=null}={}){
    const shown=faction==='order'||faction==='underworld';
    const slotAttr=Number.isInteger(slot)&&slot>=0?`data-influence-slot="${slot}"`:'';
    const back=shown?faction:'standard';
    return `<div class="room-role-card hidden-role-card default-hidden-portrait${shown?' faction-hidden-card faction-portrait '+faction:''}" ${slotAttr} aria-label="${shown?'Hidden role, '+(faction==='order'?'Order':'Veil')+' faction':'Hidden role'}"><div class="default-hidden-art" aria-hidden="true"><img class="card-back-image" src="${backPath(back)}" alt=""></div></div>`;
  }
  const api=Object.freeze({revealed,hidden,portrait,backPath,warmBacks});
  if(root)root.URAMAKU_ROLE_CARDS=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:null);
