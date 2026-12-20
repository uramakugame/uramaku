'use strict';
// The production handlers and SQLite store run in process. Only network I/O is stubbed.
const assert=require('node:assert/strict');
const g=require('../../server/game');
const h=require('../helpers/server-harness')({SHIKI_ENABLED:'true',RATE_PACKETS_PER_SEC:'1000',RATE_IP_PACKETS_PER_SEC:'2000'});
const send=(sock,event,data={})=>{
  const result=sock.send(event,data);
  assert(result?.ok,event+' failed: '+result?.error);
  return result;
};
const last=sock=>sock.events.filter(e=>e.event==='state').at(-1).payload;
try{
  const host=h.client('a'),guest=h.client('b'),watch=h.client('w');
  const {code,resumeToken}=send(host,'createRoom',{nickname:'A'});
  const joined=send(guest,'joinRoom',{code,nickname:'B'});
  send(watch,'joinSpectator',{code,nickname:'Observer'});
  assert(guest.send('setShiki',{enabled:true}).error);
  send(host,'setShiki',{enabled:true});
  assert.equal(last(guest).room.seasons,true);
  assert.equal(last(watch).room.startingCoins,2);
  send(host,'setRevealFactions',{enabled:true});
  send(host,'setTreasuryMode',{enabled:true});
  assert.equal(last(host).room.treasuryCoinsPerPlayer,7);
  for(const coinsPerPlayer of [8,9,7]){
    send(host,'setTreasuryMode',{coinsPerPlayer});
    assert.equal(last(guest).room.treasuryCoinsPerPlayer,coinsPerPlayer);
    assert.equal(h.store.loadAll()[0].treasuryCoinsPerPlayer,coinsPerPlayer);
  }
  for(const coinsPerPlayer of [5,6,10])assert(host.send('setTreasuryMode',{coinsPerPlayer}).error);
  assert.equal(h.store.loadAll()[0].treasuryCoinsPerPlayer,7);
  send(host,'setChallengeTimer',{enabled:false});
  send(guest,'ready',{ready:true});
  send(host,'startGame');
  const room=h.rooms.get(code),[first,second]=room.players;
  let actor=first.id===host.data.playerId?host:guest;
  const other=actor===host?guest:host;
  const token=actor===host?resumeToken:joined.resumeToken;
  assert.equal(room.turnNumber,0);
  assert.equal(room.totalCoins,14);
  assert.equal(room.economyWinThreshold,12);
  assert.equal(room.treasuryCoins,10);
  assert.equal(room.pending.purpose,'draft');
  assert(other.send('chooseDeck',{faction:'order'}).error);
  assert(watch.send('chooseDeck',{faction:'order'}).error);
  assert(host.send('setShiki',{enabled:false}).error);
  const stale=room.pending.decisionId;
  for(let i=0;i<6;i++){
    assert.equal(room.pending.claimantId,i%2?second.id:first.id);
    const client=i%2?other:actor;
    const choice={faction:i%2?'underworld':'order',expectedDecision:room.pending.decisionId};
    send(client,'chooseDeck',choice);
    assert(client.send('chooseDeck',choice).error);
    assert.equal(h.store.loadAll()[0].players[i%2].influences.length,1+Math.floor(i/2));
  }
  assert.equal(room.turnNumber,1);
  assert.equal(room.treasuryCoins,8);
  assert.equal(room.players[0].coins,4);
  assert.deepEqual(last(watch).room.events,h.store.loadAll()[0].events);
  assert.equal(last(watch).room.events.at(-1).amount,2);
  assert.deepEqual(last(watch).room.players[0].influenceFactions,Array(3).fill('order'));
  assert.equal(last(watch).you,null);
  assert.equal(last(watch).room.players[1].influences,undefined);
  for(const client of [actor,other])send(client,'action',{action:'earn'});
  assert.equal(g.publicState(room).season,'summer');
  send(actor,'action',{action:'divinate'});
  send(other,'passChallenge');
  assert(actor.send('chooseDeck',{faction:'order',expectedDecision:stale}).error);
  send(actor,'chooseDeck',{faction:'order'});
  const mid=h.store.loadAll()[0],id=mid.pending.decisionId;
  assert.equal(mid.pending.drawnRoles.length,1);
  assert.equal(last(actor).you.privateDraw,null);
  assert.equal(last(watch).room.pending.drawnRoles,undefined);
  actor.disconnect();
  actor=h.client('reconnected');
  send(actor,'resumeSession',{code,token});
  assert.equal(last(actor).room.pending.decisionId,id);
  send(actor,'chooseDeck',{faction:'order',expectedDecision:id});
  const inspect=last(actor);
  assert.equal(inspect.room.pending.kind,'inspect');
  assert.deepEqual(inspect.you.privateDraw,h.store.loadAll()[0].pending.drawnRoles);
  assert.equal(last(other).you.privateDraw,null);
  assert.equal(last(other).room.pending.drawnRoles,undefined);
  assert(other.send('returnInspection',{reverse:false}).error);
  assert(watch.send('chooseCard',{cardIndex:0}).error);
  send(actor,'returnInspection',{reverse:true,expectedDecision:inspect.room.pending.decisionId});
  assert.equal(room.deck.filter(r=>g.ROLES[r].factionId==='order').at(-1),inspect.you.privateDraw[1]);
  send(other,'action',{action:'curse',targetId:first.id});
  assert(actor.send('counter',{counter:'abbot'}).error);
  send(actor,'passChallenge');
  send(actor,'declineCounter');
  assert.equal(room.pending.amount,3);
  assert(other.send('choosePayment',{pay:false}).error);
  send(actor,'choosePayment',{pay:true});
  assert.equal(g.publicState(room).season,'fall');
  assert(g.treasuryInvariant(room));
  for(const client of [actor,other])send(client,'action',{action:'earn'});
  assert.equal(g.publicState(room).season,'winter');
  send(actor,'action',{action:'summon'});
  send(other,'passChallenge');
  send(actor,'chooseDeck',{faction:'order'});
  send(actor,'chooseDeck',{faction:'underworld'});
  const pick=room.pending.decisionId;
  assert(actor.send('chooseCard',{cardIndex:5}).error);
  send(actor,'chooseCard',{cardIndex:4,expectedDecision:pick});
  assert.equal(last(other).room.pending.chosen,undefined);
  assert.deepEqual(last(actor).you.selectedSlots,[4]);
  assert.deepEqual(h.store.loadAll()[0].pending.chosen,[4]);
  assert(actor.send('chooseCard',{cardIndex:3,expectedDecision:pick}).error);
  send(actor,'chooseCard',{cardIndex:2,expectedDecision:room.pending.decisionId});
  assert.equal(room.pending,null);
  assert.equal(room.discard.length,2);
  assert.equal(room.players[0].influences.length,3);
  assert(g.treasuryInvariant(room));
  // An offline seat that has not yet drafted a card is still removable.
  const owner=h.client('newhost'),missing=h.client('missing'),third=h.client('third');
  const newCode=send(owner,'createRoom',{nickname:'Host'}).code;
  for(const c of [missing,third]){
    send(c,'joinRoom',{code:newCode,nickname:c.id});
    send(c,'ready',{ready:true});
  }
  send(owner,'setRevealFactions',{enabled:true});
  send(owner,'startGame');
  const draft=h.rooms.get(newCode);
  assert.equal(draft.turnNumber,0);
  const targetId=missing.data.playerId;
  missing.disconnect();
  send(owner,'kickPlayer',{targetId});
  assert(!draft.players.find(p=>p.id===targetId).alive);
  while(draft.pending?.purpose==='draft'){
    const player=draft.pending.claimantId===owner.data.playerId?owner:third;
    send(player,'chooseDeck',{faction:'order'});
  }
  assert.equal(draft.turnNumber,1);
  assert.equal(draft.deck.length,14);
  console.log('Shiki + Faction + Riot setup, full season cycle, private draws, stale commands, SQLite and seat recovery passed.');
}finally{h.close();}
