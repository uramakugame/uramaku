/* Use the same bot decisions on the server and at the local review table. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const game=node?require('./game'):root.URAMAKU_GAME;
const knowledge=node?require('./bot-knowledge'):root.URAMAKU_BOT_KNOWLEDGE;
const strategy=node?require('./bot-strategy'):root.URAMAKU_BOT_STRATEGY;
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
  const humans=room.players.filter(p=>!p.bot);
  if(!humans.some(p=>p.connected))return;
  const bots=room.players.filter(p=>p.bot&&p.alive);
  const eligible=id=>bots.find(p=>p.id===id)?.id;
  if(room.challengeLosses?.length)return room.challengeLosses.map(q=>eligible(q.loserId)).find(Boolean);
  const q=room.pending;
  if(!q){
    // Leave the private reveal up until the human closes it.
    if(humans.some(p=>p.alive&&p.connected&&p.lastInvestigation))return;
    return eligible(room.players.filter(p=>p.alive)[room.turn]?.id);
  }
  switch(q.kind){
    case 'claim':case 'counterClaim':{
      const responders=bots.filter(p=>q.claimantId!==p.id&&!q.passedBy?.includes(p.id));
      // Let a threatened last card respond before another bot can close the
      // window. Humans still have the same simultaneous response window.
      const threatened=responders.find(p=>p.id===q.targetId&&p.influences.length===1);
      return (threatened||responders[0])?.id;
    }
    case 'payment':case 'information':case 'counterOffer':return eligible(q.targetId);
    case 'look':return bots.find(p=>q.viewers.includes(p.id))?.id;
    case 'gossip':return bots.find(p=>q.choosers.includes(p.id))?.id;
    case 'lose':return eligible(q.loserId);
    default:return eligible(q.claimantId);
  }
}

// Observations live only for the lifetime of a table. Each seat sees its
// own snapshots, even when a decision runs against a transactional clone.
function createTable(){
  const seats=new Map();
  function memory(id){
    if(!seats.has(id))seats.set(id,{});
    return seats.get(id);
  }
  return {
    observe(room,you){knowledge.observe(memory(you.id),room,you);},
    decide(room,you,random){return strategy.decide(room,you,random,memory(you.id));}
  };
}
const tables=new WeakMap();
function tableFor(room){
  if(!tables.has(room))tables.set(room,createTable());
  return tables.get(room);
}
function step(room,id,table=tableFor(room)){
  if(!id||actor(room)!==id)return {ok:false,error:'That bot decision has expired.'};
  const [method,...args]=table.decide(game.publicState(room),game.privateState(room,id));
  return game[method](room,id,...args);
}
const api={add,actor,decide:strategy.decide,step,createTable,tableFor};
if(node)module.exports=api;
else root.URAMAKU_BOTS=api;
})(typeof window!=='undefined'?window:null);
