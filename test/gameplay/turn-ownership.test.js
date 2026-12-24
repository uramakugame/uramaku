'use strict';
const assert=require('node:assert/strict');
const g=require('../../server/game');
const {encode,readSnapshot}=require('../../server/room-store');

function counterAfterElimination(){
  const players=['Akira','Mei','Sora','Ren'].map((name,i)=>({id:'ABCD'[i],name,ready:true}));
  const r=g.createGame('TEST',players[0]);
  r.players=players;
  assert(g.configureShiki(r,'A',{enabled:false}).ok);
  r.challengeTimerEnabled=false;
  const random=Math.random;
  let seed=5;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  try{
    g.startGame(r,{shuffleSeats:false});
    assert(g.performAction(r,'A','tax').ok);
    assert(g.challenge(r,'B').ok);
    assert(g.loseInfluence(r,'A',0).ok);
    assert(g.performAction(r,'B','extort','C').ok);
    assert(g.challenge(r,'A').ok);
  }finally{Math.random=random;}
  assert.equal(r.pending.kind,'counterOffer');
  assert.equal(r.players[0].alive,false);
  return r;
}

const original=counterAfterElimination();
for(const stale of [false,true])for(const leave of [false,true]){
  // Old saves still point at index 1 of the shortened list.
  const r=stale?readSnapshot(encode({...original,turn:1})):structuredClone(original);
  assert.equal(g.publicState(r).turnPlayerId,'B');
  assert.equal(g.publicState(r).nextTurnPlayerId,'C');
  assert.equal(r.turnNumber,2);
  assert.equal(r.roundNumber,1);
  const before=r.players[2].coins;
  assert((leave?g.forfeitPlayer(r,'B'):g.declineCounter(r,'C')).ok);
  assert.equal(g.publicState(r).turnPlayerId,'C');
  assert.equal(r.turnNumber,3);
  assert.equal(r.roundNumber,1);
  assert.equal(r.players[2].coins,(leave?before:0)+1);
  assert.deepEqual(r.events.filter(e=>e.type==='income').map(e=>e.playerId),['A','B','C']);
}
console.log('An earlier elimination preserves the live actor, saved turn and next income, including actor departure.');
