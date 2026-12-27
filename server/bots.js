'use strict';
const bots=require('../shared/bots');
const pace=require('../shared/solo-pace');

// Only public events affect the wait. Keep this clock outside saved rooms.
// A pass, retry or reconnect during an announcement must not restart it.
const clocks=new WeakMap();
function delay(room,now=Date.now()){
  const previous=clocks.get(room);
  const events=room.events||[];
  const sameMatch=previous&&previous.match===room.matchNumber;
  const fresh=sameMatch?events.filter(e=>e.id>previous.event):[];
  const q=room.pending;
  let reading=0;
  for(const e of fresh){
    if(e.type==='challenge')reading+=pace.challenge+(e.proved?pace.proof:pace.bluff);
    if(e.type==='loss')reading+=pace.loss;
  }
  const coins=fresh.find(e=>e.type==='coins');
  if(coins&&!q){
    if(['enforce','curse','intrigue'].includes(coins.action))reading+=pace.payment;
    else if(room.challengeLosses?.length||fresh.some(e=>e.type==='loss'))reading+=pace.coins;
  }
  // A regular handoff takes the place of the longer announcement sequence.
  if(!reading&&room.turnNumber>1&&fresh.some(e=>e.type==='income'))reading=pace.handoff;
  const until=Math.max(now,sameMatch?previous.until:0)+reading;
  clocks.set(room,{match:room.matchNumber,event:events.at(-1)?.id||0,until});

  return until-now+thinkTime(room);
}
function thinkTime(room){
  const q=room.pending;
  if(room.challengeLosses?.length)return 1400;
  if(!q)return 1800;
  if(q.purpose==='draft')return 850;
  if(q.stage==='challenge'){
    // Keep the first response readable, then let quiet passes go by quickly.
    if(q.passedBy?.length)return 700;
    const humans=room.players.filter(p=>!p.bot&&p.alive&&p.id!==q.claimantId);
    if(humans.length)return humans.some(p=>p.id===q.targetId)?3000:2400;
  }
  return 1400;
}

module.exports={...bots,delay};
