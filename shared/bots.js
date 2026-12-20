/* Use the same bot decisions on the server and at the local review table. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const game=node?require('./game'):root.URAMAKU_GAME;
const botId=node?()=>require('node:crypto').randomUUID():name=>'bot-'+name.toLowerCase();

function add(room,id){
  if(room.status!=='lobby'||id!==room.hostId||room.players.length!==1||room.spectators?.length||room.visibility!=='private')
    return {ok:false,error:'Start a game with bots in an empty private lobby.'};
  if(room.maxPlayers<4)return {ok:false,error:'Allow at least four players to play with three bots.'};
  const host=room.players[0];
  host.ready=true;
  for(const name of ['Mei','Akira','Sora','Ren']){
    if(name.toLowerCase()===host.name.toLowerCase())continue;
    room.players.push({id:botId(name),name,bot:true,coins:0,influences:[],alive:true,ready:true,connected:true,commandSequence:0});
    if(room.players.length===4)break;
  }
  return {ok:true};
}

// Identify a single seat that can respond now, including simultaneous decisions.
function actor(room){
  if(room.status!=='playing'||!room.players.some(p=>p.bot))return;
  const host=room.players.find(p=>p.id===room.hostId);
  if(!host?.connected)return;
  const bots=room.players.filter(p=>p.bot&&p.alive);
  const eligible=id=>bots.find(p=>p.id===id)?.id;
  if(room.challengeLosses?.length)return room.challengeLosses.map(q=>eligible(q.loserId)).find(Boolean);
  const q=room.pending;
  if(!q){
    // Leave the private reveal up until the human closes it.
    if(host.alive&&host.lastInvestigation)return;
    return eligible(room.players.filter(p=>p.alive)[room.turn]?.id);
  }
  switch(q.kind){
    case 'claim':case 'counterClaim':
      return bots.find(p=>q.claimantId!==p.id&&!q.passedBy?.includes(p.id))?.id;
    case 'payment':case 'information':case 'counterOffer':return eligible(q.targetId);
    case 'look':return bots.find(p=>q.viewers.includes(p.id))?.id;
    case 'gossip':return bots.find(p=>q.choosers.includes(p.id))?.id;
    case 'lose':return eligible(q.loserId);
    default:return eligible(q.claimantId);
  }
}

// Decisions only use the public table and this seat's own private information.
function decide(room,you,random=Math.random){
  const pick=list=>list[Math.floor(random()*list.length)];
  const q=room.pending, held=you.influences;
  const slot=(n=held.length)=>pick(Array.from({length:n},(_,i)=>i).filter(i=>!you.selectedSlots.includes(i)));
  if(game.lossDecision(room,you.id))return ['loseInfluence',slot()];
  switch(q?.kind){
    case 'claim':case 'counterClaim':return [random()<.13?'challenge':'passChallenge'];
    case 'counterOffer':{
      const real=q.options.filter(id=>held.includes(id));
      if(real.length&&random()<.93)return ['chooseCounter',pick(real)];
      return random()<.1?['chooseCounter',pick(q.options)]:['declineCounter'];
    }
    case 'look':return ['closeLook',you.lookId];
    case 'deckChoice':return ['chooseDeck',pick(q.options)];
    case 'inspect':return ['returnInspection',q.canReorder===true&&random()<.5];
    case 'winterSummon':return ['chooseCard',slot(held.length+you.privateDraw.length)];
    case 'summon':return ['chooseSummon',random()<.7?'replace':'discard',slot()];
    case 'payment':return ['choosePayment',you.coins>=q.amount];
    case 'renounce':case 'gossip':return ['chooseCard',slot()];
    case 'information':{
      const {stage,unknownIndices,maxHide}=you.informationChoice;
      if(stage==='selectHidden')return ['revealIntrigue',pick(unknownIndices.filter(i=>!you.selectedSlots.includes(i)))];
      return ['chooseCounter',pick(['revealAll','keepOne','keepTwo','concealAll'].slice(0,maxHide+1))];
    }
  }
  const others=room.players.filter(p=>p.alive&&p.id!==you.id);
  const purge=room.riot?'overthrow':'purge',costs=room.rules.costs;
  if(room.mandatoryPurge||you.coins>=costs[purge]&&random()<.8)
    return ['performAction',purge,pick(others).id];
  const actions=[];
  function addAction(action,weight){
    if((costs[action]||0)>you.coins||action==='tax'&&room.riot)return;
    const candidates=others.filter(p=>action==='curse'?p.coins>=5:
      ['loot','extort'].includes(action)?p.coins>0:action!=='intrigue'||you.intrigueEligibleTargets.includes(p.id));
    if(game.requiresTarget(action)&&!candidates.length)return;
    const target=game.requiresTarget(action)?pick(candidates).id:undefined;
    for(let i=0;i<weight;i++)actions.push(['performAction',action,target]);
  }
  addAction(room.riot?'loot':'earn',6);
  for(const role of room.cast)addAction(game.ROLES[role].actionId,held.includes(role)?10:1);
  return pick(actions);
}

function step(room,id){
  if(!id||actor(room)!==id)return {ok:false,error:'That bot decision has expired.'};
  const [method,...args]=decide(game.publicState(room),game.privateState(room,id));
  return game[method](room,id,...args);
}
const api={add,actor,decide,step};
if(node)module.exports=api;
else root.URAMAKU_BOTS=api;
})(typeof window!=='undefined'?window:null);
