'use strict';
const assert=require('node:assert/strict');
const g=require('../../server/game');
const {RoomStore,cloneRoom,readSnapshot,encode}=require('../../server/room-store');
const {RoomTransitions}=require('../../server/room-transitions');
const feedback=require('../../public/js/components/game-feedback');
const seat=id=>({id,name:id,influences:['lord','kingpin'],coins:5,alive:true,ready:true,connected:true,
  privateInvestigations:{},intrigueVisibility:[0,0]});
function fixture(code,bank){
  const [a,b]=['a','b'].map(seat);
  return Object.assign(g.createGame(code,a),{status:'playing',players:[a,b],treasuryMode:true,treasuryCoins:bank,
    totalCoins:bank+10,economyWinThreshold:10,turnNumber:1,roundNumber:1,lastTurnSeat:0,
    log:Array.from({length:30},(_,i)=>'Previous line '+i),seatTokens:new Map(),challengeTimerEnabled:false});
}
const store=new RoomStore(':memory:'),rooms=new Map(),tx=new RoomTransitions(store,rooms);
try{
  // Compare an unrestricted local match with actual committed server snapshots.
  const r=fixture('LONG',0),reference=cloneRoom(r);
  tx.create(r);
  for(let i=0;i<1000;i++){
    const id=i%2?'b':'a',target=i%2?'a':'b';
    const play=next=>g.performAction(next,id,'loot',target);
    assert(play(reference).ok);
    assert(tx.run(r.code,id,'action',{},play).ok);
    assert.equal(r.log.length,30);
    assert.deepEqual(r.log,reference.log.slice(-30));
    assert(g.treasuryInvariant(r));
  }
  const persisted=JSON.parse(store.db.prepare('SELECT state_json FROM rooms WHERE code=?').get(r.code).state_json);
  assert.equal(persisted.log.length,30);
  assert.deepEqual(g.publicState(store.loadAll()[0]),g.publicState(r));

  // Older snapshots may have long histories, a pending choice and a marker.
  assert(tx.run(r.code,'a','action',{},next=>g.performAction(next,'a','extort','b')).ok);
  const old=cloneRoom(r);
  old.log=reference.log.concat(old.log);
  old.treasuryLine=old.log.length-1;
  const restored=readSnapshot(encode(old));
  assert.equal(restored.treasuryLine,29);
  assert.deepEqual(g.publicState(restored),g.publicState(r));
  assert(g.passChallenge(restored,'b').ok);
  assert.equal(restored.pending.kind,'counterOffer');
  assert(g.declineCounter(restored,'b').ok);
  assert.equal(restored.turnNumber,r.turnNumber+1);

  // At the limit, trimming during an action would break Income's line count.
  for(const bank of [1,2]){
    const t=fixture('BANK'+bank,bank);
    tx.create(t);
    const before=g.publicState(t);
    const earn=next=>g.performAction(next,'a','earn');
    store.beforeCommit=()=>{throw Error('rollback');};
    assert.throws(()=>tx.run(t.code,'a','action',{},earn),/rollback/);
    assert.deepEqual(g.publicState(t),before);
    store.beforeCommit=null;
    assert(tx.run(t.code,'a','action',{},earn).ok);
    const after=g.publicState(t),frames=feedback.timeline(before,after);
    assert.equal(frames.length,3);
    assert.match(frames[0].room.log.at(bank===1?-2:-1),/takes Earn/);
    assert.equal(after.events.at(-1).lines,bank);
    assert.match(after.log.at(-bank),/Income/);
    assert.match(after.log.at(bank===1?-2:-1),/treasury is empty/);
    assert.equal(after.log.length,30);
    assert.deepEqual(g.publicState(store.loadAll().find(x=>x.code===t.code)),after);
  }
  console.log('Bounded room history preserves long Riot exchanges, legacy pending decisions, rollback and Income ordering.');
}finally{store.close();}
