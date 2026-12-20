'use strict';
const assert=require('node:assert/strict'),g=require('../../server/game');
const seat=(id,hand)=>({id,name:id,influences:hand.slice(),coins:3,alive:true,ready:true,connected:true,intrigueVisibility:hand.map(()=>0),privateInvestigations:{}});
function fixture(hand=['courtesan','kingpin'],treasuryMode=false){const r=g.createGame('GOSSIP',seat('a',['courtesan','lord']));Object.assign(r,{players:[seat('a',['courtesan','lord']),seat('b',hand),seat('c',['swordsman','assassin'])],status:'playing',challengeTimerEnabled:false,deck:['swordsman','magistrate'],treasuryMode,treasuryCoins:12,totalCoins:21,economyWinThreshold:12});return r;}
const ok=r=>assert.equal(r.ok,true,r.error),known=(r,viewer,target)=>g.privateState(r,viewer).privateInvestigations[target]||{};
function declare(r){ok(g.performAction(r,'a','intrigue','b'));for(const id of ['b','c'].filter(id=>r.players.some(p=>p.id===id)))ok(g.passChallenge(r,id));ok(g.chooseCounter(r,'b','courtesan'));}
const exchanges=r=>r.log.filter(s=>s.includes('uses Gossip with')).length;
const count=r=>r.deck.length+r.discard.length+r.revealedCards.length+r.players.reduce((n,p)=>n+p.influences.length,0);
for(const mode of [false,true])for(const hand of [['courtesan','kingpin'],['kingpin','courtesan'],['courtesan'],['courtesan','courtesan']])for(const challenger of ['a','c']){
 const r=fixture(hand,mode),total=count(r),slot=hand.indexOf('courtesan');declare(r);ok(g.challenge(r,challenger));
 assert.equal(r.players[1].influences[slot],'magistrate');assert.equal(r.discard[0],'courtesan');
 assert.equal(exchanges(r),0);assert.deepEqual(known(r,'a','b'),{});assert.deepEqual(known(r,'b','a'),{});
 assert(g.lossDecision(r,challenger));assert(!g.chooseCard(r,'a',0).ok);ok(g.loseInfluence(r,challenger,0));
 if(hand.length>1)ok(g.chooseCard(r,'b',slot));
 if(challenger!=='a')ok(g.chooseCard(r,'a',1));
 assert.equal(r.pending.kind,'look');assert.equal(exchanges(r),1);assert.equal(r.turnNumber,0);
 assert.deepEqual(known(r,'a','b'),{[slot]:'magistrate'},'A new proof replacement can be shown');
 assert.deepEqual(known(r,'b','a'),{[challenger==='a'?0:1]:'lord'});
 assert.deepEqual(known(r,'c','b'),{});assert.equal(g.privateState(r,'spectator'),null);
 assert(!JSON.stringify(g.publicState(r)).includes('privateInvestigations'));
 assert(!g.sharePrivateIntel(r,'a','b',slot).ok);assert.equal(count(r),total);assert(g.treasuryInvariant(r));
 const proof=r.log.findIndex(s=>s.includes('discards the proved')),loss=r.log.findIndex(s=>s.includes('loses an influence')),exchange=r.log.findIndex(s=>s.includes('uses Gossip with'));
 assert(proof>=0&&proof<loss&&loss<exchange);
 for(const id of ['a','b'])ok(g.closeLook(r,id,g.privateState(r,id).lookId));
 assert.equal(r.pending,null);assert.equal(r.turnNumber,1);assert(g.treasuryInvariant(r));
}
for(const twoPlayers of [false,true]){
 const r=fixture();if(twoPlayers)r.players.pop();r.players[0].influences=['courtesan'];declare(r);ok(g.challenge(r,'a'));
 assert.equal(r.players[0].alive,false);assert.equal(exchanges(r),0);assert.equal(r.status,twoPlayers?'finished':'playing');
}
{
 const r=fixture();r.deck=[];r.discard=['assassin'];declare(r);ok(g.challenge(r,'a'));
 assert.equal(r.players[1].influences[0],'assassin');assert.deepEqual(r.discard,['courtesan'],'Do not shuffle in the proved card');
}
// Unchallenged bluffs and genuine claims exchange normally; a caught bluff does not.
for(const hand of [['courtesan','kingpin'],['swordsman','kingpin']]){
 const r=fixture(hand);declare(r);ok(g.passChallenge(r,'a'));ok(g.passChallenge(r,'c'));assert.equal(exchanges(r),0);ok(g.chooseCard(r,'a',0));assert.deepEqual(known(r,'b','a'),{});
 assert(!g.chooseCard(r,'a',1).ok);ok(g.chooseCard(r,'b',1));assert.equal(exchanges(r),1);assert.deepEqual(known(r,'a','b'),{1:hand[1]});assert.deepEqual(known(r,'b','a'),{0:'courtesan'});
}
{
 const r=fixture(['swordsman','kingpin']);declare(r);const deck=r.deck.slice();ok(g.challenge(r,'a'));assert.equal(exchanges(r),0);assert.equal(r.pending.loserId,'b');ok(g.loseInfluence(r,'b',0));assert.equal(r.pending.kind,'information');assert.deepEqual(r.deck,deck);ok(g.chooseCounter(r,'b','revealAll'));assert.deepEqual(known(r,'a','b'),{0:'kingpin'});assert.deepEqual(known(r,'b','a'),{});
}
console.log('Proved Gossip: replacement and loss before exchange, chosen cards only, both challengers/slots, recycling, elimination, privacy, normal bluffs and Treasury passed.');
