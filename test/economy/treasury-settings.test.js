'use strict';
const assert=require('node:assert/strict'),g=require('../../server/game'),{validatePacket}=require('../../server/socket-input');
const seat=id=>({id,name:id,coins:0,influences:[],alive:true,connected:true,ready:true,privateInvestigations:{}});
function fixture(n=2){const room=g.createGame('COIN',seat('a'));room.players=Array.from({length:n},(_,i)=>seat(String.fromCharCode(97+i)));return room;}
const {validateSnapshot,readSnapshot,encode}=require('../../server/room-store');
const {returnToLobby}=require('../../server/rematch');
const setups=[
 {enabled:false},
 {enabled:true,handSize:2,seasons:false},
 {enabled:true,handSize:2,seasons:true},
 {enabled:true,handSize:2,cast:g.BASE_ROLES},
 {enabled:true,seasons:false},
 {enabled:true}
];
for(const setup of setups){
 const size=setup.handSize??(setup.enabled?3:2);
 const choices=size===2?[5,6,7]:[6,7,8],initial=size===2?1:2,goals=size===2?[10,12,14]:[12,14,16];
 const seasons=setup.seasons??setup.enabled,income=seasons?2:1;
 for(const n of [2,3,4,5,6])for(const supply of [null,...choices])for(const faction of [false,true]){
  const room=fixture(n);
  assert(g.configureShiki(room,'a',setup).ok);
  assert.equal(room.seasons,seasons);
  assert.deepEqual(g.startingEconomy(room),{coins:initial,supplies:choices,goals});
  assert.equal(g.publicState(room).startingCoins,initial);
  assert.equal(room.treasuryCoinsPerPlayer,choices[0]);
  if(supply)assert(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer:supply}).ok);
  room.revealFactions=faction;
  g.startGame(room);
  while(room.pending?.purpose==='draft')assert(g.chooseDeck(room,room.pending.claimantId,room.pending.options[0]).ok);
  assert.equal(room.players.filter(p=>p.coins===initial).length,n-1);
  assert.equal(room.players.filter(p=>p.coins===initial+income).length,1);
  assert(room.players.every(p=>p.influences.length===size));
  assert.equal(room.totalCoins,supply?n*supply:null);
  assert.equal(room.treasuryCoins,supply?n*(supply-initial)-income:null);
  assert.equal(room.economyWinThreshold,supply?goals[Math.min(n,4)-2]:null);
  if(supply)assert(room.totalCoins>=room.economyWinThreshold);
  assert(g.treasuryInvariant(room));
  assert.equal(g.publicState(room).treasuryCoinsPerPlayer,supply??choices[0]);
  validateSnapshot(room);
  const saved=JSON.stringify(room);
  assert.equal(g.configureTreasuryMode(room,'a',{coinsPerPlayer:choices[0]}).ok,false);
  assert.equal(g.configureShiki(room,'a',{enabled:true,handSize:size===2?3:2}).ok,false);
  assert.equal(JSON.stringify(room),saved,'No mid-match setup changes');
 }
 for(const coinsPerPlayer of size===2?[8,9]:[5,9]){
  const room=fixture();assert(g.configureShiki(room,'a',setup).ok);
  const saved=encode(room);
  assert.equal(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer}).ok,false);
  assert.equal(encode(room),saved,'Stale supply change must be rejected atomically');
  assert.throws(()=>validateSnapshot({...room,treasuryCoinsPerPlayer:coinsPerPlayer}),/coin supply/);
  room.treasuryMode=true;
  g.startGame(room);
  assert.throws(()=>validateSnapshot({...room,treasuryCoinsPerPlayer:coinsPerPlayer}),/coin supply/);
 }
}
{
 const room=fixture();
 assert(g.configureShiki(room,'a',{enabled:true}).ok);
 delete room.treasuryCoinsPerPlayer;
 assert.equal(g.publicState(room).treasuryCoinsPerPlayer,6);
 assert(g.configureTreasuryMode(room,'a',{enabled:true}).ok);
 g.startGame(room);
 assert.equal(room.totalCoins,12);
}
{
 const room=fixture();
 const shiki=fields=>assert(g.configureShiki(room,'a',{enabled:true,...fields}).ok);
 shiki();
 assert.equal(room.seasons,true);
 assert(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer:8}).ok);
 shiki({seasons:false});
 assert.equal(room.treasuryCoinsPerPlayer,8);
 shiki({handSize:2});
 assert.equal(room.treasuryCoinsPerPlayer,5);
 assert(g.configureTreasuryMode(room,'a',{coinsPerPlayer:6}).ok);
 shiki({cast:g.BASE_ROLES});
 assert.equal(room.seasons,false);
 assert(g.configureTreasuryMode(room,'a',{enabled:false}).ok);
 assert(g.configureTreasuryMode(room,'a',{enabled:true}).ok);
 shiki({seasons:true});
 assert.equal(room.handSize,2);
 assert.equal(room.cast.length,6);
 assert.equal(room.treasuryCoinsPerPlayer,6);
 shiki({handSize:3});
 assert.equal(room.treasuryCoinsPerPlayer,6);
 assert.equal(room.cast.length,8);
 shiki({handSize:2});
 assert.equal(room.treasuryCoinsPerPlayer,5,'Even the overlapping supply resets on hand change');
 assert(g.configureShiki(room,'a',{enabled:false}).ok);
 assert.equal(room.seasons,false);
 shiki();
 assert.equal(room.seasons,true);
 assert.equal(room.treasuryCoinsPerPlayer,6);
}
// The tightest Shiki setup can win by taking the very last coin in Chaos.
for(const seasons of [false,true]){
 const room=fixture();
 assert(g.configureShiki(room,'a',{enabled:true,handSize:2,cast:g.BASE_ROLES,seasons}).ok);
 assert(g.configureTreasuryMode(room,'a',{enabled:true}).ok);
 g.startGame(room,{shuffleSeats:false});
 const [a,b]=room.players;
 a.coins=9;b.coins=1;room.treasuryCoins=0;
 assert(g.treasuryInvariant(room));
 assert(g.performAction(room,'a','loot','b').ok);
 assert.equal(a.coins,10);
 assert.equal(room.winType,'economy');
 assert.equal(room.winner,a.name);
 assert(g.treasuryInvariant(room));
}
// Saved lobbies and rematches adopt the new ranges. Old matches keep their original deal.
for(const [handSize,supply,expected] of [[2,9,5],[3,5,6],[3,9,6],[2,6,6],[3,8,8]]){
 const r=fixture();
 assert(g.configureShiki(r,'a',{enabled:true,handSize,seasons:false}).ok);
 r.treasuryMode=true;
 const lobby=readSnapshot(encode({...r,treasuryCoinsPerPlayer:supply}));
 assert.equal(lobby.treasuryCoinsPerPlayer,expected);
 assert.equal(lobby.seasons,false);
 g.startGame(r,{shuffleSeats:false});
 // The most recent nine-coin saves include the starting coin count.
 if(handSize!==3||supply!==9)delete r.startingCoins;
 r.players[0].coins=3;r.players[1].coins=2;
 Object.assign(r,{treasuryCoinsPerPlayer:supply,totalCoins:2*supply,treasuryCoins:2*supply-5,economyWinThreshold:12});
 const restored=readSnapshot(encode(r));
 assert.deepEqual(restored,JSON.parse(encode(r)));
 assert.equal(g.publicState(restored).startingCoins,2);
 assert(g.treasuryInvariant(restored));
 restored.status='finished';
 restored.seatTokens=new Map([['a','first'],['b','second']]);
 assert(returnToLobby(restored,'a').ok);
 assert.equal(restored.treasuryCoinsPerPlayer,expected);
 assert.equal(restored.seasons,false);
 assert.equal(g.publicState(restored).startingCoins,handSize===2?1:2);
 g.startGame(restored);
 assert.equal(restored.totalCoins,2*expected);
 assert.equal(restored.economyWinThreshold,handSize===2?10:12);
}
for(const coinsPerPlayer of [0,4,9,10,5.5,'6',null,true,{},[]]){
 const room=fixture(),saved=JSON.stringify(room);assert.equal(g.configureTreasuryMode(room,'a',{enabled:true,coinsPerPlayer}).ok,false);assert.equal(JSON.stringify(room),saved,'Invalid combined setting is atomic');assert.equal(validatePacket('setTreasuryMode',{coinsPerPlayer}),false);
}
for(const settings of [null,[],{}, {enabled:'yes'}]){const room=fixture(),saved=JSON.stringify(room);assert.equal(g.configureTreasuryMode(room,'a',settings).ok,false);assert.equal(JSON.stringify(room),saved);}
for(const actor of ['b','spectator']){const room=fixture(),saved=JSON.stringify(room);assert.equal(g.configureTreasuryMode(room,actor,{enabled:true,coinsPerPlayer:5}).ok,false);assert.equal(JSON.stringify(room),saved);}
for(const supply of [5,6,7,8])assert(validatePacket('setTreasuryMode',{coinsPerPlayer:supply}));
assert(validatePacket('setTreasuryMode',{enabled:true}));assert.equal(validatePacket('setChallengeTimer',{seconds:9}),false);assert(validatePacket('setChallengeTimer',{seconds:10}));assert(validatePacket('setChallengeTimer',{seconds:60}));assert.equal(validatePacket('setChallengeTimer',{seconds:61}),false);
{
 const room=fixture();g.configureTreasuryMode(room,'a',{coinsPerPlayer:5});g.configureTreasuryMode(room,'a',{enabled:true});g.configureTreasuryMode(room,'a',{enabled:false});assert.equal(room.treasuryCoinsPerPlayer,5);g.startGame(room);assert.equal(room.totalCoins,null);assert.equal(room.treasuryCoins,null);assert.equal(room.economyWinThreshold,null,'Classic rules stay unlimited');
}
console.log('Classic and Shiki Riot supplies for 2–6 seats, initial income, wealth goals, deck changes and validation passed.');
