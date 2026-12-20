'use strict';
const assert=require('node:assert/strict');
const harness=require('../helpers/server-harness');
const game=require('../../server/game');
const latest=client=>client.events.findLast(e=>e.event==='state').payload;
const ok=result=>assert(result.ok,result.error);

function table(run){
  const timers=[];
  const h=harness({},{
    setTimeout(fn,delay){const timer={fn,delay,unref(){}};timers.push(timer);return timer;},
    clearTimeout(timer){timer.canceled=true;}
  });
  try{
    const [a,b,c]=['a','b','c'].map(id=>h.client(id));
    const {code}=a.send('createRoom',{nickname:'Sora'});
    const {resumeToken}=b.send('joinRoom',{code,nickname:'Mei'});
    c.send('joinRoom',{code,nickname:'Akira'});
    const room=h.rooms.get(code);
    Object.assign(room,{status:'playing',turnNumber:1,deck:['assassin','swordsman','kingpin']});
    for(const p of room.players)Object.assign(p,{alive:true,coins:5,influences:['lord','courtesan']});
    room.players[1].influences=['magistrate','assassin'];
    ok(a.send('action',{action:'extort',targetId:'b'}));
    const packet={expectedRoom:code,expectedMatch:1,expectedTurn:1,expectedDecision:room.pending.decisionId};
    run({a,b,c,room,packet,h,timers,resumeToken});
  }finally{h.close();}
}

// The target wins the race. Replace the decision for every seat, cancel its
// timer and preserve the exact same untimed offer across a lost ACK or reload.
table(({a,b,c,room,packet,h,timers,resumeToken})=>{
  const timer=timers.at(-1);
  assert(b.send('openCounter',{}).error);
  assert(a.send('openCounter',packet).error);
  assert(c.send('openCounter',packet).error);
  assert(b.send('openCounter',{...packet,expectedDecision:'old'}).error);
  assert(b.send('counter',{...packet,counter:'magistrate'}).error);
  assert.equal(room.pending.kind,'claim');
  const request={...packet,commandId:'open',commandSequence:1};
  ok(b.send('openCounter',request));
  const offer=room.pending;
  assert.equal(offer.kind,'counterOffer');
  assert.notEqual(offer.decisionId,packet.expectedDecision);
  assert.equal(offer.challengeDeadline,undefined);
  assert(timer.canceled);
  for(const client of [a,b,c]){
    const {room:view}=latest(client);
    assert.equal(view.pending.decisionId,offer.decisionId);
    assert.equal(view.pending.kind,'counterOffer');
    assert(!view.players.some(p=>'influences' in p));
  }
  assert(b.send('openCounter',request).duplicate);
  assert(c.send('challenge',packet).error);
  assert(c.send('passChallenge',packet).error);
  assert(b.send('declineCounter',packet).error);
  assert.equal(room.log.filter(line=>line.includes('may claim a counter')).length,1);
  b.disconnect();
  const restored=h.client('restored');
  ok(restored.send('resumeSession',{code:room.code,token:resumeToken}));
  assert.equal(latest(restored).room.pending.decisionId,offer.decisionId);
  ok(restored.send('counter',{counter:'magistrate',expectedDecision:offer.decisionId}));
  const claim=room.pending;
  assert.equal(claim.kind,'counterClaim');
  assert(Number.isFinite(claim.challengeDeadline));
  assert.notEqual(claim.decisionId,offer.decisionId);
  timer.fn();
  assert(c.send('challenge',packet).error,'The old challenge must not hit the new claim');
  assert(a.send('openCounter',{expectedDecision:claim.decisionId}).error);
  assert.equal(room.pending.decisionId,claim.decisionId);
  ok(c.send('challenge',{expectedDecision:claim.decisionId}));
  assert.equal(room.lastChallenge.claimantId,'b');
  assert.equal(room.lastChallenge.challengerId,'c');
  assert(room.lastChallenge.counter);
});
// Challenge arrives first and catches the bluff. A late shortcut cannot cancel the loss.
table(({b,c,room,packet})=>{
  ok(c.send('challenge',packet));
  assert(b.send('openCounter',packet).error);
  assert.equal(game.lossDecision(room,'a').reason,'Failed claim');
  assert.equal(room.lastChallenge.proved,false);
});
// Pass waives early responses but keeps the normal counter offer.
table(({b,c,room,packet})=>{
  ok(b.send('passChallenge',packet));
  assert(b.send('openCounter',packet).error);
  assert.equal(room.pending.kind,'claim');
  ok(c.send('passChallenge',packet));
  assert.equal(room.pending.kind,'counterOffer');
});
// A different player's pass keeps the shortcut available. Allow action is final.
table(({b,c,room,packet})=>{
  ok(c.send('passChallenge',packet));
  ok(b.send('openCounter',packet));
  ok(b.send('declineCounter',{expectedDecision:room.pending.decisionId}));
  assert.equal(room.players[0].coins,7);
  assert.equal(room.players[1].coins,4,'Extort took 2, then Income added 1');
  assert.equal(room.pending,null);
  assert(c.send('challenge',packet).error);
});
// A boundary click resolves the expired window normally and cannot answer the offer.
table(({b,room,packet})=>{
  room.pending.challengeDeadline=Date.now();
  assert(b.send('openCounter',packet).error);
  assert.equal(room.pending.kind,'counterOffer');
  assert.notEqual(room.pending.decisionId,packet.expectedDecision);
});
console.log('Counter and challenge ordering, global closure, stale packets, timers, retry, reconnect and Allow action passed.');
