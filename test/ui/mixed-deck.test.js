'use strict';
const assert=require('node:assert/strict');
const g=require('../../shared/game');

function deal({shiki=true,factions=false,illustrated=true}={}){
  const seat=id=>({id,name:id,influences:[],alive:true,ready:true});
  const r=g.createGame('ART',seat('a'));
  r.players.push(...[...'bcdef'].map(seat));
  assert(g.configureShiki(r,'a',{enabled:shiki,seasons:false}).ok);
  r.revealFactions=factions;
  g.startGame(r,{shuffleSeats:false,...(illustrated?{illustrated:true}:{})});
  return r;
}
// Every illustrated copy is in exactly one zone. Use the owner's snapshot for
// hands and the public snapshot for losses to verify the delivered print too.
function check(r){
  const state=g.publicState(r),prints=[];
  assert(!('art' in state));
  assert(state.players.every(p=>!('influenceArt' in p)));
  const collect=(roles,art)=>{
    assert.equal(roles.length,art.length);
    roles.forEach((role,i)=>prints.push(role+'-'+art[i]));
  };
  collect(r.deck,r.art.deck);
  collect(r.discard,r.art.discard);
  for(const {id} of r.players){
    const you=g.privateState(r,id);
    collect(you.influences,you.influenceArt);
  }
  for(const card of state.revealedCards)prints.push(card.role+'-'+card.art);
  assert.deepEqual(prints.sort(),state.cast.flatMap(role=>['a','b','c'].map(a=>role+'-'+a)).sort());
}
function claim(r,action,target){
  const id=g.publicState(r).turnPlayerId;
  assert(g.performAction(r,id,action,target).ok);
  assert(g.expireChallenge(r,Infinity));
  return id;
}
{
  const standard=deal({illustrated:false});
  assert(!standard.art);
  const partial=structuredClone(standard);
  partial.deck.pop();
  const original=structuredClone(partial);
  g.assignCardArt(partial);
  assert.deepEqual(partial,original);
  const id=claim(standard,'summon');
  const old=g.privateState(standard,id);
  assert(!old.influenceArt&&!old.summonDrawnArt);
  // Restore a match saved with the old engine during a private draw.
  const restored=JSON.parse(JSON.stringify(standard));
  g.assignCardArt(restored);
  assert.deepEqual(g.publicState(restored),g.publicState(standard));
  const drawn=g.privateState(restored,id).summonDrawnArt;
  assert.match(drawn,/^[abc]$/);
  assert.deepEqual(g.privateState(restored,id).influences,old.influences);
  const saved=structuredClone(restored.art);
  g.assignCardArt(restored);
  assert.deepEqual(restored.art,saved);
  assert(g.chooseSummon(restored,id,'replace',0).ok);
  assert.equal(g.privateState(restored,id).influenceArt[0],drawn);
  check(restored);
  const classic=deal({shiki:false});
  assert.equal(g.publicState(classic).cast.length,6);
  check(classic);
}
{
  const r=deal();
  assert.equal(r.deck.length,6);
  check(r);
  // Use the six undealt cards, then force the first discard reshuffle.
  for(let i=0;i<7;i++){
    const id=claim(r,'summon'),you=g.privateState(r,id);
    assert.match(you.summonDrawnArt,/^[abc]$/);
    assert(!g.privateState(r,id==='a'?'b':'a').summonDrawnArt);
    assert(!('summonDrawnArt' in g.publicState(r).pending));
    assert(g.chooseSummon(r,id,'replace',1).ok);
    assert.equal(g.privateState(r,id).influenceArt[1],you.summonDrawnArt);
    assert.equal(r.art.discard.at(-1),you.influenceArt[1]);
    assert(!g.publicState(r).cardMoves.at(-1).shownArt);
    check(r);
  }
  const before=g.privateState(r,'c');
  r.players[1].coins=7;
  assert(g.performAction(r,'b','purge','c').ok);
  assert(g.loseInfluence(r,'c',0).ok);
  assert.equal(g.publicState(r).revealedCards[0].art,before.influenceArt[0]);
  assert.deepEqual(g.privateState(r,'c').influenceArt,before.influenceArt.slice(1));
  check(JSON.parse(JSON.stringify(r)));
}
{
  const r=deal({factions:true});
  while(r.pending?.purpose==='draft')assert(g.chooseDeck(r,r.pending.claimantId,r.pending.options[0]).ok);
  check(r);
  // Summer Divine can reverse two cards from the same faction.
  r.seasons=true;r.roundNumber=2;
  const id=claim(r,'divinate');
  while(r.pending?.kind==='deckChoice')assert(g.chooseDeck(r,id,r.pending.options[0]).ok);
  const you=g.privateState(r,id);
  assert.equal(you.privateDrawArt.length,2);
  assert(!g.privateState(r,'b').privateDrawArt);
  const abandoned=structuredClone(r);
  assert(g.forfeitPlayer(abandoned,id).ok);
  assert.deepEqual(abandoned.art.deck.slice(-2),you.privateDrawArt.slice().reverse());
  check(abandoned);
  assert(g.returnInspection(r,id,true).ok);
  assert.deepEqual(r.art.deck.slice(-2),you.privateDrawArt);
  check(r);
}
{
  const r=deal();
  r.seasons=true;r.roundNumber=4;
  const id=claim(r,'summon'),draw=g.privateState(r,id).privateDrawArt;
  assert(g.chooseCard(r,id,2).ok&&g.chooseCard(r,id,0).ok);
  const hand=g.privateState(r,id).influenceArt;
  assert.deepEqual([hand[2],hand[0]],draw);
  check(r);
  claim(r,'intrigue','a');
  assert(g.declineCounter(r,'a').ok&&g.chooseCounter(r,'a','revealAll').ok);
  assert.deepEqual(g.privateState(r,'b').investigated.art,hand);
  assert(!g.privateState(r,'c').investigated);
}
{
  const r=deal(),a=g.privateState(r,'a'),role=a.influences[0];
  r.players[0].coins=r.players[1].coins=6;
  assert(g.performAction(r,'a',g.ROLES[role].actionId,'b').ok);
  assert(g.challenge(r,'c').ok);
  const state=g.publicState(r);
  assert.equal(state.lastChallenge.art,a.influenceArt[0]);
  assert.equal(state.cardMoves.at(-1).shownArt,a.influenceArt[0]);
  check(r);
}
console.log('Mixed-role prints stay unique through deals, draws, reshuffling, losses and proof.');
