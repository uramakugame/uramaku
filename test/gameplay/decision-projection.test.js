'use strict';
const assert=require('node:assert/strict');
const g=require('../../shared/game');
const {encode,readSnapshot}=require('../../server/room-store');
const packet=(room,id)=>JSON.parse(JSON.stringify({room:g.publicState(room),you:g.privateState(room,id)}));
for(const factions of [false,true]){
  const seat=id=>({id,name:id.toUpperCase(),ready:true});
  const room=g.createGame('SAFE',seat('a'));
  room.players.push(seat('b'),seat('c'));
  room.revealFactions=factions;
  assert(g.configureShiki(room,'a',{enabled:true}).ok);
  g.startGame(room,{shuffleSeats:false});
  while(room.pending?.purpose==='draft')assert(g.chooseDeck(room,room.pending.claimantId,room.pending.options[0]).ok);
  const common={claimantId:'a',targetId:'b',decisionId:'choice'};
  const draw=['lord','assassin'];
  const claim={role:'kingpin',action:'extort',stage:'challenge',challengeDeadline:123456,challengeDurationMs:15000,passedBy:['c']};
  for(const decision of [
    {kind:'claim',...claim,responseDecisionId:'respond'},
    {kind:'counterClaim',...claim,counterRole:'kingpin'},
    {kind:'counterOffer',options:['magistrate','kingpin'],responseDecisionId:'respond'},
    {kind:'payment',action:'enforce',amount:3},
    {kind:'deckChoice',purpose:'proof',pick:1,count:1,options:['order','underworld'],slot:1,continuation:{role:'lord',challengerId:'c'}},
    {kind:'inspect',drawnRoles:draw,canReorder:true},
    {kind:'summon',drawnRole:draw[0],stage:'preview'},
    {kind:'winterSummon',drawnRoles:draw,chosen:[3]},
    {kind:'gossip',count:2,choosers:['a','b'],chosen:{a:[0],b:[1]}},
    {kind:'renounce',action:'renounce'},
    {kind:'information',unknownIndices:[1,2],hidden:[1],stage:'selectHidden',hideCount:2},
    {kind:'informationShare',roles:draw,indices:[0,1],targetName:'B'},
    {kind:'lose',loserId:'b',chosen:[1],lossCount:2,lossAction:'assassinate'},
    {kind:'look',viewers:['a'],action:'intrigue'}
  ]){
    room.pending={...common,...decision};
    if(decision.kind==='look')room.players[0].lastInvestigation={playerId:'b',roles:draw,indices:[0,1]};
    const restored=readSnapshot(encode(room));
    restored.pending.newPrivateField={note:'unpublished'};
    if(restored.pending.continuation)restored.pending.continuation.secret='unpublished';
    for(const id of ['a','b','c','spectator']){
      const data=packet(restored,id);
      assert.deepEqual(data,packet(room,id));
      assert(!JSON.stringify(data).includes('unpublished'));
      const q=data.room.pending;
      assert.equal(q.decisionId,'choice');
      for(const key of ['drawnRole','drawnRoles','viewers','chosen','slot','continuation','hidden','unknownIndices','indices','roles'])assert(!Object.hasOwn(q,key),key);
      for(const key of ['passedBy','challengeDeadline','challengeDurationMs','options','responseDecisionId','choosers','count','lossCount','hideCount','canReorder','amount']){
        if(key in decision)assert.deepEqual(q[key],decision[key]);
      }
      if(q.purpose==='proof'){assert.equal(q.provedRole,'lord');assert.equal(q.challengerId,'c');}
      if(id==='spectator'){assert.equal(data.you,null);continue;}
      const you=data.you;
      assert.deepEqual(you.privateDraw,id==='a'&&['winterSummon','inspect'].includes(q.kind)?draw:null);
      assert.equal(you.summonDrawnRole,id==='a'&&q.kind==='summon'?'lord':null);
      assert.equal(!!you.informationChoice,id==='b'&&q.kind==='information');
      assert.equal(!!you.investigationShare,id==='a'&&q.kind==='informationShare');
      assert.equal(!!you.investigated,id==='a'&&q.kind==='look');
      const selected={gossip:{a:[0],b:[1]},winterSummon:{a:[3]},lose:{b:[1]},information:{b:[1]}};
      assert.deepEqual(you.selectedSlots,selected[q.kind]?.[id]||[]);
    }
  }
}
console.log('Public decision allowlists and private selections survive reload for every recipient in both deck modes.');
