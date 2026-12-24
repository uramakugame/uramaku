'use strict';
const assert=require('node:assert/strict');
const g=require('../../server/game');
const {nextSlot}=require('../../scripts/load-test');
const r=g.createGame('LOAD',{id:'a',name:'A'});
r.players.push({id:'b',name:'B'});
r.challengeTimerEnabled=false;
assert(g.configureShiki(r,'a',{enabled:true}).ok);
let seed=13;
const random=Math.random;
try{
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  g.startGame(r,{shuffleSeats:false});
  assert(g.performAction(r,'a','assassinate','b').ok);
  assert(g.challenge(r,'b').ok);
}finally{Math.random=random;}
assert.equal(r.pending.lossCount,2);
const pick=()=>nextSlot(g.privateState(r,'b'));
assert.equal(pick(),0);
assert(g.loseInfluence(r,'b',pick()).ok);
assert(!g.loseInfluence(r,'b',0).ok);
assert.equal(pick(),1);
assert(g.loseInfluence(r,'b',pick()).ok);
assert.equal(r.players[1].influences.length,1);
const drawn={influences:['kingpin'],privateDraw:['lord'],selectedSlots:[0]};
assert.throws(()=>nextSlot(drawn),/No eligible/);
assert.equal(nextSlot(drawn,true),1);
console.log('Shiki benchmark selects two distinct slots after a failed Assassinate challenge.');
