'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game'),bots=require('../../shared/bots');
const {forecast}=require('../../shared/bot-strategy');

// Construct a public position and the responder's own snapshot. Never supply
// opponents' roles to the policy, even for a scripted position.
function position(hand,{name='Sora',coins=2,enemyCoins=2,round=0,duel=false,lastSeat=false,enemySize=2}={}){
  const self={id:'me',name,coins,influences:hand,alive:true,bot:true};
  const enemy={id:'p',name:'You',coins:enemyCoins,influences:Array(enemySize).fill('lord'),connected:true,alive:true};
  const r=game.createGame('BOTS',enemy);
  const players=lastSeat?[enemy,self]:[self,enemy];
  if(!duel)players.push({...enemy,id:'w',name:'Ren'});
  Object.assign(r,{players,status:'playing',turn:players.indexOf(self),turnNumber:1,roundNumber:round||1,
    seasons:!!round,shiki:!!round,challengeTimerEnabled:false});
  const room=game.publicState(r),you=game.privateState(r,self.id);
  function claim(action,role,targetId='me',kind='claim'){
    room.pending={kind,action,role,targetId,claimantId:'p',stage:'challenge'};
  }
  return {room,you,claim,move:(roll=.5)=>bots.decide(room,you,()=>roll)};
}
for(const name of ['Mei','Akira','Sora']){
  for(const [action,role,counter] of [
    ['assassinate','assassin','assassin'],['assassinate','assassin','swordsman'],
    ['intrigue','courtesan','lord'],['intrigue','courtesan','courtesan'],
    ['extort','kingpin','magistrate'],['extort','kingpin','kingpin'],
    ['curse','abbot','shrineMaiden'],['curse','abbot','abbot']
  ]){
    const {room,claim,move}=position([counter],{name,round:3,coins:5});
    claim(action,role);
    assert.deepEqual(move(.999),['openCounter']);
    Object.assign(room.pending,{kind:'counterOffer',options:game.counterOptions(room,action,room.players[0])});
    assert.deepEqual(move(.999),['chooseCounter',counter]);
  }
  const {room,claim,move}=position(['lord'],{name});
  claim('hireBlade','swordsman');
  assert.deepEqual(move(.999),['challenge']);
  claim('assassinate','assassin');
  assert(['challenge','openCounter'].includes(move(.999)[0]));
  room.pending.kind='counterOffer';room.pending.options=['assassin'];
  assert.deepEqual(move(.999),['chooseCounter','assassin']);
  claim('assassinate','swordsman','me','counterClaim');
  assert.deepEqual(move(.999),['challenge']);
  claim('extort','magistrate','me','counterClaim');
  room.rules.enforce=3;
  assert.deepEqual(move(.999),['challenge']);
  // A successful counter bluff is plausible, but a publicly exhausted one isn't.
  room.revealedCards=Array.from({length:game.ROLE_COPIES},()=>({role:'assassin'}));
  claim('assassinate','assassin');
  assert.deepEqual(move(.999),['challenge']);
  // Duel with a last influence and no real economic disruption.
  const duel=position(['lord'],{name,duel:true,coins:2,enemyCoins:6});
  assert.equal(duel.move()[1],'extort');
  const win=position(['lord'],{name,duel:true,coins:7,enemySize:1});
  assert.equal(win.move()[1],'purge');
}
{
  const {claim,room,you,move}=position(['lord','lord']);
  claim('assassinate','assassin','me','counterClaim');
  you.privateInvestigations={p:{0:'magistrate',1:'courtesan'}};
  assert.deepEqual(move(.999),['challenge']);
  you.privateInvestigations.p[1]='assassin';
  assert.deepEqual(move(0),['passChallenge']);
  room.pending=null;room.mandatoryPurge=true;
  room.players[0].coins=you.coins=10;
  assert.equal(move()[1],'purge');
}
{
  const {room,move}=position(['lord'],{round:2,coins:1});
  for(const roll of [0,.5,.999])assert.equal(move(roll)[1],'earn');
  const spring=position(['lord'],{round:1,coins:1});
  assert.equal(spring.move()[1],'tax');
  const fall=position(['swordsman'],{round:3,coins:4,enemySize:1,duel:true});
  assert.equal(fall.move()[1],'hireBlade');
  assert(game.counterOptions(fall.room,'assassinate',fall.you).includes('swordsman'));
  assert(!game.counterOptions(room,'assassinate',{...fall.you,coins:4}).includes('swordsman'));
}
{
  // Summer -> Fall at a seat wrap. Five coins become six, enough to Purge.
  const {room,move}=position(['abbot'],{duel:true,lastSeat:true,round:2,coins:1,enemyCoins:5});
  const enemy=room.players[0],next=forecast(room,enemy);
  assert.equal(next.rules.costs.purge,6);assert(next.purge);
  assert.equal(move()[1],'curse');
  room.roundNumber=3;
  assert.equal(forecast(room,enemy).coins,5);assert(!forecast(room,enemy).purge);
  room.roundNumber=4;
  assert.equal(forecast(room,enemy).coins,7);assert(forecast(room,enemy).purge);
  Object.assign(room,{treasuryMode:true,treasuryCoins:1,economyWinThreshold:10});
  assert.equal(forecast(room,enemy).coins,6);
  assert(forecast(room,enemy,4).purge); // Last coin unlocks Overthrow.
  assert(forecast(room,enemy,9).wealth);
}
{
  const {room,move}=position(['lord','assassin'],{coins:9,enemyCoins:3,duel:true});
  Object.assign(room,{treasuryMode:true,treasuryCoins:1,economyWinThreshold:10});
  assert.equal(move()[1],'earn');
  Object.assign(room,{riot:true,treasuryCoins:0});
  assert.equal(move()[1],'loot');
  room.pending={kind:'payment',targetId:'me',action:'enforce',claimantId:'p',amount:2};
  room.players[1].coins=8;
  assert.deepEqual(move(),['choosePayment',false]);
}
{
  // A bystander bot should never preempt another bot's final defense.
  const r=game.createGame('BOTS',{id:'h',name:'You',connected:true,influences:[]});
  bots.add(r,'h');game.startGame(r,{shuffleSeats:false});
  const target=r.players.at(-1);
  target.influences=['lord'];r.players[0].coins=5;
  assert(game.performAction(r,'h','hireBlade',target.id).ok);
  assert.equal(bots.actor(r),target.id);
  assert(bots.step(r,target.id).ok);
  assert.equal(r.lastChallenge.challengerId,target.id);
  assert(!bots.step(r,target.id).ok);
}
// A single bank coin goes to the next living seat, even across a wrap.
// Later seats can still Loot but won't win from the same automatic Income.
{
  const {room}=position(['lord','kingpin'],{round:2,enemyCoins:15,enemySize:3});
  Object.assign(room,{treasuryMode:true,treasuryCoins:1,economyWinThreshold:16});
  const [,first,second]=room.players;
  assert(forecast(room,first).wealth);
  assert(!forecast(room,second).wealth);
  assert(forecast(room,second).canWin);
  first.alive=false;
  assert(forecast(room,second).wealth);
}
// Hold cards, targets and dice constant to isolate personality differences.
function trials(name){
  const defense=position(['lord','swordsman'],{name});
  const offense=position(['lord','magistrate'],{name,coins:3});
  let direct=0,indirect=0,attacks=0,seed=10;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  for(let n=0;n<100;n++){
    defense.claim('extort','kingpin');
    direct+=Number(defense.move(n/100)[0]==='challenge');
    defense.claim('extort','kingpin','w');
    indirect+=Number(defense.move(n/100)[0]==='challenge');
    attacks+=Number(bots.decide(offense.room,offense.you,random)[1]==='assassinate');
  }
  return {direct,indirect,attacks};
}
const [mei,akira,sora]=['Mei','Akira','Sora'].map(trials);
assert(mei.direct>akira.direct&&akira.direct>sora.direct&&mei.indirect<akira.indirect);
assert(akira.attacks>mei.attacks&&akira.attacks>sora.attacks);
console.log('Counters, last defenses, seasonal decisions, Riot, duels and personality comparisons passed.',{mei,akira,sora});
