/* A board only receives public state and the current seat's private snapshot.
   Layouts can inspect unavailable claims. Only legal decisions produce commands. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const feedback=node?require('../js/components/game-feedback'):root.URAMAKU_FEEDBACK;

  function selection(room,you,action){
    const needsTarget=game.requiresTarget(action);
    const reason=action?feedback.unavailableReason(room,you,action,'en'):'';
    const eligible=!needsTarget||reason?[]:room.players.filter(p=>p.alive&&p.id!==you.id&&
      (action!=='curse'||p.coins>=game.CURSE_MIN_COINS)&&(!['extort','loot'].includes(action)||p.coins>0)&&
      (action!=='intrigue'||you.intrigueEligibleTargets.includes(p.id))).map(p=>p.id);
    return {needsTarget,eligible,reason};
  }

  function choosing(kind,you){
    return ['lose','gossip','summon','winterSummon','renounce'].includes(kind)||
      (kind==='information'&&you.informationChoice?.stage==='selectHidden');
  }
  function canPick(view,slot){
    const {you,kind}=view;
    if(!view.chooseCard||!Number.isInteger(slot)||slot<0||slot>=you.influences.length+(kind==='winterSummon'?you.privateDraw.length:0))return false;
    return kind!=='information'||you.informationChoice.unknownIndices.includes(slot);
  }
  function cardCommand(view,cardIndex){
    if(!canPick(view,cardIndex))return null;
    if(view.kind==='summon')return ['summonChoice',{choice:'replace',cardIndex}];
    const event={lose:'loseInfluence',information:'intrigueReveal'}[view.kind]||'chooseCard';
    return [event,game.cardInput(view.you,cardIndex)];
  }
  function select(view,state,cmd,value){
    if(cmd==='back'){Object.assign(state,{action:null,target:null,drawer:false});return true;}
    if(view.kind!=='turn')return false;
    if(cmd==='drawer'){state.drawer=!state.drawer;return true;}
    if(cmd==='action'){
      const general=view.room.riot?['loot','overthrow']:['earn','purge'];
      if(!general.includes(value)&&!view.room.cast.some(id=>game.ROLES[id].actionId===value))return false;
      // Only a held influence may open an unavailable role's explanation.
      if(feedback.unavailableReason(view.room,view.you,value,'en')&&
          !view.you.influences.some(id=>game.ROLES[id].actionId===value))return false;
      Object.assign(state,{action:value,target:null,drawer:false});return true;
    }
    if(cmd==='target'&&view.eligible.includes(value)){state.target=value;return true;}
    return false;
  }

  function bind(container,run,comparing=false){
    if(!comparing)for(const name of ['pass','challenge','open-counter','decline','counter','deck','inspect','payment','choose-card']){
      const attr='data-'+name;
      for(const button of container.querySelectorAll('['+attr+']')){
        button.onclick=()=>run(name==='choose-card'?'card':name,button.getAttribute(attr));
        if(name==='choose-card')button.onkeydown=e=>{
          if(e.key==='Enter'||e.key===' '){e.preventDefault();button.click();}
        };
      }
    }
    for(const button of container.querySelectorAll('[data-do]')){
      if(comparing&&button.dataset.do!=='open')continue;
      button.onclick=()=>run(button.dataset.do,button.dataset.value);
    }
  }
  const api={bind,choosing,canPick,cardCommand,selection,select};
  if(node)module.exports=api;
  else root.URAMAKU_BOARD=api;
})(typeof window==='undefined'?null:window);
