'use strict';
const assert=require('node:assert/strict'),g=require('../../server/game'),{validatePacket}=require('../../server/socket-input');
const seat=id=>({id,name:id,coins:0,influences:[],alive:true,connected:true,ready:true,privateInvestigations:{}});
function fixture(n=2){const room=g.createGame('COIN',seat('a'));room.players=Array.from({length:n},(_,i)=>seat(String.fromCharCode(97+i)));return room;}
const base=fixture();assert.equal(base.treasuryCoinsPerPlayer,5);assert.equal(g.publicState(base).treasuryCoinsPerPlayer,5);
for(const shiki of [false,true]){
 const choices=shiki?[5,6,7,8,9]:[5,6,7],initial=shiki?2:1;
 assert.deepEqual(g.treasurySupplies(shiki),choices);
 for(const n of [2,3,4,5,6])for(const supply of choices)for(const faction of [false,true]){
  const room=fixture(n);
  assert(g.configureShiki(room,'a',{enabled:shiki}).ok);
  assert.equal(room.treasuryCoinsPerPlayer,shiki?7:5);
  assert(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer:supply}).ok);
  room.revealFactions=faction;
  g.startGame(room);
  while(room.pending?.purpose==='draft')assert(g.chooseDeck(room,room.pending.claimantId,room.pending.options[0]).ok);
  assert.equal(room.totalCoins,n*supply);
  assert.equal(room.treasuryCoins,n*(supply-initial)-1);
  assert.equal(room.players.filter(p=>p.coins===initial).length,n-1);
  assert.equal(room.players.filter(p=>p.coins===initial+1).length,1);
  assert(g.treasuryInvariant(room));
  assert.equal(room.economyWinThreshold,(n===2?10:n===3?12:14)+(shiki?2:0));
  assert.equal(g.publicState(room).treasuryCoinsPerPlayer,supply);
  const saved=JSON.stringify(room);
  assert.equal(g.configureTreasuryMode(room,'a',{coinsPerPlayer:choices[0]}).ok,false);
  assert.equal(JSON.stringify(room),saved,'No mid-match supply changes');
 }
 for(const coinsPerPlayer of shiki?[4,10,6.5]:[8,9]){
  const room=fixture();assert(g.configureShiki(room,'a',{enabled:shiki}).ok);
  const saved=JSON.stringify(room);
  assert.equal(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer}).ok,false);
  assert.equal(JSON.stringify(room),saved,'Invalid deck supply is rejected atomically');
 }
}
{
 const room=fixture();
 assert(g.configureShiki(room,'a',{enabled:true}).ok);
 delete room.treasuryCoinsPerPlayer;
 assert.equal(g.publicState(room).treasuryCoinsPerPlayer,7);
 assert(g.configureTreasuryMode(room,'a',{enabled:true}).ok);
 g.startGame(room);
 assert.equal(room.totalCoins,14);
}
{
 const room=fixture();
 assert(g.configureShiki(room,'a',{enabled:true}).ok);
 assert(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer:9}).ok);
 assert(g.configureShiki(room,'a',{enabled:true,handSize:2,seasons:true}).ok);
 assert.equal(room.treasuryCoinsPerPlayer,9);
 assert(g.configureShiki(room,'a',{enabled:false}).ok);
 assert.equal(room.treasuryCoinsPerPlayer,5);
 assert(g.configureShiki(room,'a',{enabled:true}).ok);
 assert.equal(room.treasuryCoinsPerPlayer,7);
}
for(const coinsPerPlayer of [0,4,10,5.5,'6',null,true,{},[]]){
 const room=fixture(),saved=JSON.stringify(room);assert.equal(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer}).ok,false);assert.equal(JSON.stringify(room),saved,'Invalid combined setting is atomic');assert.equal(validatePacket('setTreasuryMode',{coinsPerPlayer}),false);
}
for(const settings of [null,[],{}, {enabled:'yes'}]){const room=fixture(),saved=JSON.stringify(room);assert.equal(g.configureTreasuryMode(room,'a',settings).ok,false);assert.equal(JSON.stringify(room),saved);}
for(const actor of ['b','spectator']){const room=fixture(),saved=JSON.stringify(room);assert.equal(g.configureTreasuryMode(room,actor,{enabled:true,coinsPerPlayer:5}).ok,false);assert.equal(JSON.stringify(room),saved);}
for(const supply of [5,6,7,8,9])assert(validatePacket('setTreasuryMode',{coinsPerPlayer:supply}));
assert(validatePacket('setTreasuryMode',{enabled:true}));assert.equal(validatePacket('setChallengeTimer',{seconds:9}),false);assert(validatePacket('setChallengeTimer',{seconds:10}));assert(validatePacket('setChallengeTimer',{seconds:60}));assert.equal(validatePacket('setChallengeTimer',{seconds:61}),false);
{
 const room=fixture();g.configureTreasuryMode(room,'a',{coinsPerPlayer:5});g.configureTreasuryMode(room,'a',{enabled:true});g.configureTreasuryMode(room,'a',{enabled:false});assert.equal(room.treasuryCoinsPerPlayer,5);g.startGame(room);assert.equal(room.totalCoins,null);assert.equal(room.treasuryCoins,null);assert.equal(room.economyWinThreshold,null,'Classic rules stay unlimited');
}
console.log('Classic and Shiki Riot supplies for 2–6 seats, initial income, wealth goals, deck changes and validation passed.');
