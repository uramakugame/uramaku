'use strict';
const assert=require('node:assert/strict');
const g=require('../../server/game');
const ok=result=>assert(result?.ok,result?.error);
const seat=id=>({id,name:id,influences:[],alive:true,coins:0,ready:true});
function game(round=1,{factions=false,riot=false,shiki=true,seasons=shiki,seats=3}={}){
  const r=g.createGame('TEST',seat('a'));
  r.players=Array.from({length:seats},(_,i)=>seat(String.fromCharCode(97+i)));
  r.challengeTimerEnabled=false;r.revealFactions=factions;r.treasuryMode=riot;
  ok(g.configureShiki(r,'a',{enabled:shiki,seasons}));
  g.startGame(r);
  while(r.pending?.purpose==='draft')ok(g.chooseDeck(r,r.pending.claimantId,r.pending.options[0]));
  r.roundNumber=round;
  return [r,...r.players];
}
function pass(r){
  const q=r.pending;
  for(const p of r.players)if(p.alive&&p.id!==q.claimantId)ok(g.passChallenge(r,p.id));
}
function declare(r,action,t){
  ok(g.performAction(r,r.players[0].id,action,t?.id));pass(r);
}
function counter(r,p,role){ok(g.chooseCounter(r,p.id,role));pass(r);}

for(const shiki of [false,true])for(const seats of [2,3,4,5,6]){
  const [r,a,b]=game(1,{riot:true,shiki,seats});
  assert.equal(r.totalCoins,seats*(shiki?7:5));
  assert.equal(r.economyWinThreshold,Math.min(14,6+2*seats)+(shiki?2:0));
  assert.equal(r.deck.length,(shiki?24:18)-seats*(shiki?3:2));
  assert.equal(a.coins,shiki?4:2);
  assert.equal(b.coins,shiki?2:1);
  assert.equal(g.publicState(r).season,shiki?'spring':null);
  assert(g.treasuryInvariant(r));
}
{
  const r=g.createGame('CAST',seat('a'));
  r.players.push(seat('b'));
  const cast=['lord','courtesan','swordsman','assassin','abbot','shrineMaiden'];
  const before=JSON.stringify(r);
  for(const bad of [cast.slice(0,4),[...cast,'kingpin'],[...cast.slice(0,5),'magistrate'],[...cast.slice(0,5),'assassin']]){
    assert(!g.configureShiki(r,'a',{enabled:true,cast:bad,handSize:2}).ok);
    assert.equal(JSON.stringify(r),before);
  }
  assert(!g.configureShiki(r,'a',{enabled:true,cast}).ok,'Six players need room for a two-card draw');
  ok(g.configureShiki(r,'a',{enabled:true,cast,handSize:2,seasons:false}));
  g.startGame(r);
  const a=r.players[0];
  assert.equal(g.publicState(r).season,null);
  assert.equal(a.coins,2);
  assert.equal(a.influences.length,2);
  assert(!g.performAction(r,a.id,'summon').ok);
  assert.equal(g.publicState(r).roles.kingpin,undefined);
}
{
  // Removing the first seat does not delay or skip the season transition.
  const [r,a,b,c]=game();
  ok(g.performAction(r,a.id,'earn'));
  ok(g.forfeitPlayer(r,a.id));
  assert.equal(g.publicState(r).turnPlayerId,b.id);
  ok(g.performAction(r,b.id,'earn'));ok(g.performAction(r,c.id,'earn'));
  assert.equal(g.publicState(r).season,'summer');
  const before=b.coins;
  ok(g.performAction(r,b.id,'earn'));
  assert.equal(b.coins,before+2);
  ok(g.performAction(r,c.id,'earn'));
  assert.equal(g.publicState(r).season,'fall');
  assert.deepEqual(g.rules(r).costs,{purge:6,overthrow:4,hireBlade:4,assassinate:2,hireGuard:4});
  ok(g.performAction(r,b.id,'purge',c.id));ok(g.loseInfluence(r,c.id,2));
  const ending=b.coins;
  ok(g.performAction(r,c.id,'purge',b.id));ok(g.loseInfluence(r,b.id,2));
  assert.equal(g.publicState(r).season,'winter');
  assert.equal(b.coins,ending);
  ok(g.performAction(r,b.id,'earn'));ok(g.performAction(r,c.id,'earn'));
  assert.equal(g.publicState(r).season,'spring');
  assert.equal(b.coins,ending+3);
}
{
  const [r,a,b,c]=game();
  b.coins=5;
  declare(r,'intrigue',b);ok(g.declineCounter(r,b.id));
  assert(!g.chooseCounter(r,b.id,'concealAll').ok);
  ok(g.chooseCounter(r,b.id,'keepTwo'));
  const balances=[a.coins,b.coins];
  ok(g.revealIntrigue(r,b.id,2));assert(!g.revealIntrigue(r,b.id,2).ok);
  assert(!g.revealIntrigue(r,c.id,2,true).ok);
  assert(!g.revealIntrigue(r,b.id,1,true).ok);
  assert.deepEqual(g.privateState(r,b.id).selectedSlots,[2]);
  assert.equal(g.publicState(r).pending.hidden,undefined);
  ok(g.revealIntrigue(r,b.id,2,true));
  assert.deepEqual(g.privateState(r,b.id).selectedSlots,[]);
  assert.equal(a.lastInvestigation,null);
  assert(!g.revealIntrigue(r,b.id,2,true).ok);
  ok(g.revealIntrigue(r,b.id,0));ok(g.revealIntrigue(r,b.id,2));
  assert(!g.revealIntrigue(r,b.id,2,true).ok);
  assert.deepEqual([a.coins,b.coins],balances);
  assert.deepEqual(a.lastInvestigation.indices,[1]);
  assert.equal(a.coins,6);
  assert.equal(c.lastInvestigation,null);
  assert(!g.sharePrivateIntel(r,a.id,b.id,1).ok);
  ok(g.closeLook(r,a.id,a.lookId));assert.deepEqual(a.privateInvestigations,{});
}
{
  const [r,a,b,c]=game();
  declare(r,'intrigue',b);counter(r,b,'courtesan');
  for(const p of [a,b])ok(g.chooseCard(r,p.id,2));
  assert.equal(a.lastInvestigation,null);
  assert.equal(g.publicState(r).pending.chosen,undefined);
  assert.deepEqual(g.privateState(r,c.id).selectedSlots,[]);
  ok(g.chooseCard(r,a.id,2,true));
  assert.deepEqual(g.privateState(r,a.id).selectedSlots,[]);
  assert.deepEqual(g.privateState(r,b.id).selectedSlots,[2]);
  ok(g.chooseCard(r,b.id,0));
  assert(!g.chooseCard(r,b.id,0,true).ok);
  assert.equal(a.lastInvestigation,null);
  ok(g.chooseCard(r,a.id,2));ok(g.chooseCard(r,a.id,1));
  assert.deepEqual(b.lastInvestigation.indices,[1,2]);
  assert.deepEqual(a.lastInvestigation.indices,[0,2]);
  assert.equal(c.lastInvestigation,null);
}
for(const round of [1,2]){
  const [r,a,b]=game(round,{riot:true});
  r.treasuryCoins-=2;b.coins=4;
  assert(!g.performAction(r,a.id,'curse',b.id).ok);
  r.treasuryCoins--;b.coins++;
  const bank=r.treasuryCoins,amount=round===2?3:2;
  declare(r,'curse',b);
  assert.deepEqual(r.pending.options,['shrineMaiden','abbot']);
  ok(g.declineCounter(r,b.id));
  assert.equal(r.pending.amount,amount);
  ok(g.choosePayment(r,b.id,true));
  assert.equal(a.coins,4);
  assert.equal(r.treasuryCoins,bank+amount-g.rules(r).income);
  assert(g.treasuryInvariant(r));
}
for(const role of ['shrineMaiden','abbot',null])for(const round of [1,2]){
  const [r,a,b]=game(round);
  b.coins=5;
  declare(r,'curse',b);
  if(role)counter(r,b,role);
  if(role==='abbot'){
    const old=b.influences[2],next=r.deck.at(-1);
    ok(g.chooseCard(r,b.id,2));
    assert.equal(b.influences[2],next);
    assert.equal(r.discard.at(-1),old);
    const publicMove=g.publicState(r).cardMoves.at(-1);
    assert.equal(publicMove.shownRole,round===2?undefined:old);
    const event=g.publicState(r).events.find(e=>e.type==='renounce');
    assert.equal(event.role,round===2?undefined:old);
    assert.deepEqual(Object.keys(event).sort(),round===2?['id','playerId','type']:['id','playerId','role','type']);
    assert.equal(r.log.some(line=>line.includes('publicly discards')),round!==2);
  }else if(!role){
    ok(g.declineCounter(r,b.id));ok(g.choosePayment(r,b.id,false));
    ok(g.loseInfluence(r,b.id,2));
    assert.equal(b.influences.length,2);
  }else assert.equal(r.discard.length,0);
  assert.equal(b.coins,5+g.rules(r).income);
  assert.equal(r.pending,null);
}
{
  // A proof is not recycled into its own replacement, even with both piles empty.
  const [r,a,b]=game(1,{factions:true});
  a.influences[0]='lord';r.deck=[];r.discard=['abbot','magistrate'];
  ok(g.performAction(r,a.id,'tax'));ok(g.challenge(r,b.id));
  assert.equal(r.pending.purpose,'proof');
  assert.equal(g.publicState(r).pending.continuation,undefined);
  assert.deepEqual(r.discard,[]);
  ok(g.chooseDeck(r,a.id,'underworld'));
  assert.equal(a.influences[0],'abbot');
  assert.deepEqual(r.discard,['lord']);
  ok(g.loseInfluence(r,b.id,2));
  assert.equal(a.coins,7);
}
{
  const [r,a,b]=game(2,{factions:true});
  r.deck=['lord','kingpin'];r.discard=['magistrate'];
  declare(r,'divinate');
  ok(g.chooseDeck(r,a.id,'order'));
  assert.equal(r.pending.kind,'inspect');
  assert.deepEqual(g.privateState(r,a.id).privateDraw,['lord','kingpin']);
  assert.equal(g.privateState(r,b.id).privateDraw,null);
  assert.deepEqual(r.discard,['magistrate']);
  assert(!g.returnInspection(r,a.id,true).ok);
  ok(g.returnInspection(r,a.id));
  assert.deepEqual(g.publicState(r).factionPiles.draw,{order:1,underworld:1});
}
{
  // With one card left, take it first. The second card can come from either refilled pile.
  const [r,a]=game(4,{factions:true});
  r.deck=['lord'];r.discard=['abbot','magistrate'];
  declare(r,'summon');
  assert.equal(r.pending.pick,2);
  assert.deepEqual(r.pending.drawnRoles,['lord']);
  assert.deepEqual(r.pending.options,['order','underworld']);
  ok(g.chooseDeck(r,a.id,'underworld'));
  ok(g.chooseCard(r,a.id,0));ok(g.chooseCard(r,a.id,2));
  assert.equal(a.influences[0],'lord');assert.equal(a.influences[2],'abbot');
  assert.equal(r.discard.length,2);
}
{
  const [r,a,b]=game(3);
  a.coins=2;b.coins=4;b.influences=['abbot','abbot','abbot'];
  ok(g.performAction(r,a.id,'assassinate',b.id));
  assert.equal(a.coins,0);
  assert(!g.chooseCounter(r,b.id,'swordsman').ok);
  pass(r);
  ok(g.chooseCounter(r,b.id,'swordsman'));assert.equal(b.coins,0);
  ok(g.challenge(r,a.id));assert.equal(r.pending.lossCount,2);
  ok(g.loseInfluence(r,b.id,0));
  assert.equal(b.influences.length,3);
  assert.equal(r.revealedCards.length,0);
  assert.deepEqual(g.privateState(r,b.id).selectedSlots,[0]);
  assert.deepEqual(g.privateState(r,a.id).selectedSlots,[]);
  assert.equal(g.publicState(r).pending.chosen,undefined);
  assert(!g.loseInfluence(r,a.id,0,true).ok);
  ok(g.loseInfluence(r,b.id,0,true));
  assert.deepEqual(g.privateState(r,b.id).selectedSlots,[]);
  ok(g.loseInfluence(r,b.id,2));ok(g.loseInfluence(r,b.id,1));
  assert.equal(b.influences.length,1);
  assert.equal(r.revealedCards.length,2);
  assert.equal(b.coins,1,'No refund for bluffing');
}
for(const round of [3,4]){
  const [r,a,b,c]=game(round,{riot:true});
  r.treasuryCoins=0;a.coins=b.coins=c.coins=7;
  if(round===3){
    ok(g.performAction(r,a.id,'overthrow',b.id));
    assert.equal(r.treasuryCoins,4);
    assert(!g.publicState(r).riot);
    ok(g.loseInfluence(r,b.id,2));
    assert.equal(b.influences.length,2);
  }else{
    ok(g.performAction(r,a.id,'loot',b.id));
    assert.equal(a.coins,9);assert.equal(b.coins,5);
    ok(g.performAction(r,b.id,'divinate'));pass(r);
    assert.equal(r.pending.kind,'inspect');assert.equal(b.coins,5);
    ok(g.returnInspection(r,b.id));
  }
  assert(g.treasuryInvariant(r));
}
{
  const [r,a,b]=game(4);
  a.coins=3;b.coins=4;
  declare(r,'extort',b);counter(r,b,'magistrate');
  assert.equal(r.pending.amount,3);
  ok(g.choosePayment(r,a.id,true));
  assert.equal(a.coins,0);assert.equal(b.coins,7);
  ok(g.performAction(r,b.id,'extort',r.players[2].id));pass(r);
  ok(g.declineCounter(r,r.players[2].id));
  assert.equal(b.coins,9,'Take only available coins');
}
{
  const [r,a,b,c]=game(2,{factions:true,seats:3});
  b.influences[0]='assassin';
  declare(r,'assassinate',b);
  ok(g.chooseCounter(r,b.id,'assassin'));
  ok(g.challenge(r,c.id));
  assert.equal(r.pending.purpose,'proof');
  ok(g.forfeitPlayer(r,a.id));
  assert.equal(r.pending.claimantId,b.id);
  ok(g.chooseDeck(r,b.id,'underworld'));
  ok(g.loseInfluence(r,c.id,0));
  assert.equal(c.influences.length,2);
  assert.equal(g.publicState(r).turnPlayerId,b.id);
  assert.equal(r.pending,null);
}
console.log('Printed Shiki setup, seasons, card selection, secrecy, proof and deck exhaustion, losses, thresholds and Chaos passed.');
