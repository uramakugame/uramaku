'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game'),bots=require('../../shared/bots');
const {evidence,observe}=require('../../shared/bot-knowledge');

function setup(){
  const r=game.createGame('INFO',{id:'h',name:'You',connected:true,influences:[]});
  bots.add(r,'h');
  r.challengeTimerEnabled=false;
  game.startGame(r,{shuffleSeats:false});
  const [opponent,me,other]=r.players;
  me.influences=['lord','magistrate'];
  const room=game.publicState(r),you=game.privateState(r,me.id);
  return {r,room,you,me,other,p:room.players[0],opponent};
}
{
  const {room,you,p}=setup();
  const facts=evidence(room,you);
  // Two of the sixteen hidden cards are Lords.
  assert.equal(facts.probability(p,'lord'),1-14/16*13/15);
  room.revealedCards=[{role:'lord'},{role:'lord'}];
  assert.equal(evidence(room,you).probability(p,'lord'),0);
  room.revealedCards=Array(3).fill({role:'assassin'});
  assert(!evidence(room,you).canClaim('assassin'));
  room.revealFactions=true;
  p.influenceFactions=['order','order'];
  room.players[1].influenceFactions=['order','order'];
  assert.equal(evidence(room,you).probability(p,'kingpin'),0);
  assert(!evidence(room,you).canClaim('kingpin'));
  room.cast=game.BASE_ROLES.filter(id=>id!=='assassin'&&id!=='swordsman');
  assert(!evidence(room,you).canClaim('swordsman'));
}
{
  const {r,room,you,me,other,p,opponent}=setup();
  const move=()=>bots.decide(game.publicState(r),game.privateState(r,me.id),()=>.55);
  const expected=move();
  // Changing an unobserved card, another player's investigations of a
  // third seat, and deck order cannot affect a decision.
  opponent.influences=['assassin','assassin'];r.deck.reverse();
  other.privateInvestigations={[p.id]:{0:'assassin'}};
  assert.deepEqual(game.publicState(r),room);
  assert.deepEqual(game.privateState(r,me.id),you);
  assert.deepEqual(move(),expected);
}
{
  const {room,you,r,other,p}=setup(),table=bots.createTable(),memory={};
  room.pending={kind:'claim',stage:'challenge',role:'lord',claimantId:p.id,action:'tax'};
  you.privateInvestigations={[p.id]:{0:'assassin',1:'magistrate'}};
  table.observe(room,you);observe(memory,room,you);
  // The information remains known after closing the private view. No other
  // seat can inherit it from the observer, even at the same table.
  you.privateInvestigations={};
  assert.equal(evidence(room,you,memory).probability(p,'assassin'),1);
  assert.deepEqual(table.decide(room,you,()=>.999),['challenge']);
  const otherView=game.privateState(r,other.id);
  assert.deepEqual(table.decide(room,otherView,()=>.999),['passChallenge']);
  room.cardMoves=[{number:1,playerId:p.id,slot:0,reason:'summon'}];
  room.cardMoveNumber=1;
  const changed=evidence(room,you,memory);
  assert(changed.probability(p,'lord')>0);
  assert(changed.probability(p,'assassin')<1);
  assert.equal(changed.probability(p,'magistrate'),1);
  assert.deepEqual(table.decide(room,you,()=>.999),['passChallenge']);
  room.matchNumber++;room.cardMoves=[];room.cardMoveNumber=0;
  assert(evidence(room,you,memory).probability(p,'magistrate')<1);
}
{
  const {room,you,p}=setup(),memory={};
  observe(memory,room,you);
  room.revealedCards=Array(2).fill({role:'kingpin'});
  room.cardMoves=[{number:1,playerId:p.id,slot:0,reason:'proof',shownRole:'kingpin'}];
  room.cardMoveNumber=1;room.discardPile.count=1;
  assert(!evidence(room,you,memory).canClaim('kingpin'));
  room.events.push({id:2,type:'shuffle'});room.discardPile.count=0;
  assert(evidence(room,you,memory).canClaim('kingpin'));
  room.events.push({id:3,type:'challenge',claimantId:p.id,challengerId:you.id,role:'kingpin',proved:false});
  assert.equal(evidence(room,you,memory).probability(p,'kingpin'),0);
  room.cardMoves.push({number:2,playerId:p.id,slot:0,reason:'renounce'});room.cardMoveNumber++;
  assert(evidence(room,you,memory).probability(p,'kingpin')>0);
}
{
  const {room,you,p}=setup(),memory={};
  room.pending={kind:'inspect'};you.privateDraw=['assassin','assassin'];
  room.revealedCards=[{role:'assassin'}];
  observe(memory,room,you);
  room.pending=null;you.privateDraw=null;room.drawPile.count+=2;
  room.events.push({id:2,type:'returnInspection',playerId:you.id});
  const facts=evidence(room,you,memory);
  assert.equal(facts.probability(p,'assassin'),0);
  assert(facts.canClaim('assassin')); // Private knowledge isn't public evidence.
  room.drawPile.count--;
  assert(evidence(room,you,memory).probability(p,'assassin')>0);
  room.pending={kind:'summon'};you.summonDrawnRole='kingpin';
  observe(memory,room,you);
  room.pending=null;you.summonDrawnRole=null;room.discardPile.count=1;
  room.events.push({id:3,type:'summonDiscard',playerId:you.id});
  assert.equal(evidence(room,you,memory).unseen.kingpin,2);
  room.events.push({id:4,type:'shuffle'});
  assert.equal(evidence(room,you,memory).unseen.kingpin,3);
}
{
  const {room,you,p,other}=setup(),memory={};
  const defenses=()=>evidence(room,you,memory).history(p.id).defenses;
  // Seeing the same event on multiple snapshots counts just once. Seeing
  // Extort is a role claim, not evidence of an earlier Intimidate.
  room.events=[{id:1,type:'claim',playerId:p.id,action:'extort',role:'kingpin'}];
  assert.deepEqual(defenses(),{});
  for(let i=1;i<=3;i++){
    room.events.push({id:i*2,type:'counter',playerId:p.id,targetId:you.id,role:'kingpin',action:'intimidate'},
      {id:i*2+1,type:'block',playerId:p.id,targetId:you.id,role:'kingpin',action:'extort'});
    observe(memory,room,you);
    assert.equal(defenses().kingpin,i);
  }
  room.events=Array.from({length:16},(_,i)=>({id:i+8,type:'income',playerId:other.id}));
  assert.equal(defenses().kingpin,3);
  assert.deepEqual(evidence(room,you,memory).history(other.id).defenses,{});
  room.cardMoves=[{number:1,playerId:p.id,slot:0,reason:'summon'}];room.cardMoveNumber=1;
  assert.deepEqual(defenses(),{});
  room.events.push({id:24,type:'counter',playerId:p.id,role:'magistrate',action:'enforce'});
  assert.equal(defenses().magistrate,1);
  room.revealedCards.push({playerId:p.id,role:'lord'});
  room.events.push({id:25,type:'loss',playerId:p.id,count:1,first:0});
  assert.equal(defenses().magistrate,1); // Losing Lord leaves Enforce plausible.
  room.revealedCards.push({playerId:p.id,role:'magistrate'});
  room.events.push({id:26,type:'loss',playerId:p.id,count:1,first:1});
  assert.deepEqual(defenses(),{});
}
{
  const {room,you,p}=setup(),memory={};
  const defenses=()=>evidence(room,you,memory).history(p.id).defenses;
  room.events=[{id:1,type:'counter',playerId:p.id,role:'kingpin',action:'intimidate'}];
  assert.equal(defenses().kingpin,1);
  for(const role of ['lord','kingpin']){
    room.cardMoves.push({number:++room.cardMoveNumber,playerId:p.id,slot:0,reason:'proof',shownRole:role});
    assert.deepEqual(defenses(),role==='kingpin'?{}:{kingpin:1});
  }
  room.events.push({id:2,type:'counter',playerId:p.id,role:'magistrate',action:'enforce'},
    {id:3,type:'challenge',claimantId:p.id,challengerId:you.id,role:'magistrate',proved:false});
  assert.deepEqual(defenses(),{});
}
console.log('Seat privacy, physical odds, faction restrictions, inspections, exchanges, discards and rematch reset passed.');
