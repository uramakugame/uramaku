'use strict';

// One validation boundary for client packets. The engine still authorizes
// turns, claims and choices; shape validation never grants permission.
const text = max => value => typeof value==='string' && value.trim().length>0 && value.length<=max && !/[\u0000-\u001f\u007f-\u009f]/u.test(value);
const id=text(128), name=text(18), word=text(32);
const boolean=value=>typeof value==='boolean';
const slot=value=>Number.isInteger(value)&&value>=0&&value<=2;
const optional=check=>value=>value===undefined||check(value);
const code=value=>typeof value==='string'&&/^[a-z0-9]{4}$/i.test(value.trim());
const reactions=require('../shared/reactions');
const {startingEconomy}=require('./game');
// The engine checks the submitted supply against the current starting hand.
const supplies=new Set([2,3].flatMap(handSize=>startingEconomy({handSize}).supplies));
const createsRoom=kind=>kind==='create'||kind==='createBots';
const shapes={
  createRoom:{nickname:name}, joinRoom:{code,nickname:name}, joinSpectator:{code,nickname:name},
  prepareEntry:{kind:value=>createsRoom(value)||value==='join'||value==='spectator',code:optional(code),nickname:name},
  confirmEntry:{code,token:value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value),intentId:id},
  resumeSession:{code,token:value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value),intentId:optional(id)},
  listRooms:{query:optional(value=>typeof value==='string'&&value.length<=64&&!/[\u0000-\u001f\u007f-\u009f]/u.test(value)),offset:optional(value=>Number.isInteger(value)&&value>=0&&value<=1000000),subscribe:optional(boolean)},
  stopRoomBrowser:{},
  setRoomDetails:{name:optional(text(40)),visibility:optional(value=>['public','private'].includes(value))},
  leaveRoom:{}, kickPlayer:{targetId:id},
  reaction:{reaction:reactions.valid},
  setShiki:{enabled:boolean,seasons:optional(boolean),handSize:optional(v=>[2,3].includes(v)),cast:optional(v=>Array.isArray(v)&&v.length<=8&&v.every(word))},
  closeLook:{lookId:v=>Number.isSafeInteger(v)&&v>=0},
  chooseDeck:{faction:v=>['order','underworld'].includes(v)},
  chooseCard:{cardIndex:v=>Number.isInteger(v)&&v>=0&&v<=4,deselect:optional(boolean)},
  choosePayment:{pay:boolean},returnInspection:{reverse:boolean},
  setRevealFactions:{enabled:boolean}, setTreasuryMode:{enabled:optional(boolean),coinsPerPlayer:optional(value=>supplies.has(value))},
  setChallengeTimer:{enabled:optional(boolean),seconds:optional(value=>Number.isInteger(value)&&value>=10&&value<=60)},
  setMaxPlayers:{maxPlayers:value=>Number.isInteger(value)&&value>=2&&value<=6},
  ready:{ready:boolean}, addBots:{}, startGame:{bots:optional(v=>v===3)}, rematch:{},
  action:{action:word,targetId:optional(id)},
  passChallenge:{}, challenge:{}, openCounter:{expectedDecision:id}, loseInfluence:{cardIndex:slot,deselect:optional(boolean)}, declineCounter:{},
  counter:{counter:word},
  summonChoice:{choice:value=>['discard','replace'].includes(value),cardIndex:optional(slot)},
  intrigueReveal:{cardIndex:slot,deselect:optional(boolean)},
  intrigueSharing:{share:boolean,indices:optional(value=>Array.isArray(value)&&value.length<=2&&value.every(slot))},
  sharePrivateIntel:{targetId:id,slot}, endTurn:{}
};

function validatePacket(event,data){
  const shape=shapes[event];
  if(!shape||!data||typeof data!=='object'||Array.isArray(data))return false;
  if(data.expectedMatch!==undefined&&(!Number.isSafeInteger(data.expectedMatch)||data.expectedMatch<1))return false;
  if(data.commandId!==undefined&&(!id(data.commandId)||!Number.isSafeInteger(data.commandSequence)||data.commandSequence<1))return false;
  if(data.commandSequence!==undefined&&data.commandId===undefined)return false;
  if(data.deselect===true&&!id(data.expectedDecision))return false;
  if(data.expectedDecision!==undefined&&data.expectedDecision!==null&&!id(data.expectedDecision))return false;
  if(data.expectedRoom!==undefined&&!code(data.expectedRoom))return false;
  if(data.expectedTurn!==undefined&&(!Number.isSafeInteger(data.expectedTurn)||data.expectedTurn<0))return false;
  return Object.entries(shape).every(([key,check])=>check(data[key]));
}
function onInput(socket,event,handler,guard){
  if(!shapes[event])throw new Error('Unknown client event');
  socket.on(event,(data,callback)=>{
    if(typeof data==='function'){callback=data;data=undefined;}
    if(data===undefined)data={};
    const ack=typeof callback==='function'?callback:null;
    const reject=message=>{
      if(ack)ack({error:message});
      else socket.emit('notice',{type:'error',message});
    };
    if(guard&&!guard(event,data))return reject('Too many requests. Please wait and try again.');
    if(!validatePacket(event,data))return reject('Invalid request.');
    try { return handler(data,ack||(()=>{})); }
    catch { return reject('The request could not be completed.'); }
  });
}
module.exports={onInput,validatePacket,createsRoom};
