'use strict';
const assert=require('node:assert/strict');
const serverHarness=require('../helpers/server-harness');
const game=require('../../shared/game');
const ok=result=>{assert(result?.ok,result?.error);return result;};

function fixture(test){
  const jobs=new Set();
  const timers={
    setTimeout(fn,ms){const job={fn,ms,unref(){}};jobs.add(job);return job;},
    clearTimeout(job){jobs.delete(job);}
  };
  const h=serverHarness({},timers);
  try{
    const clients=['a','b','c'].map(id=>h.client(id));
    const host=clients[0],created=host.send('createRoom',{nickname:'A'}),code=created.code;
    const tokens=[created,...clients.slice(1).map(c=>c.send('joinRoom',{nickname:c.id.toUpperCase(),code}))];
    ok(host.send('setChallengeTimer',{enabled:false}));
    for(const c of clients)ok(c.send('ready',{ready:true}));
    ok(host.send('startGame'));
    const room=h.rooms.get(code);
    const [actor,target,other]=room.players.map(p=>clients.find(c=>c.id===p.id));
    const initialTurn=room.turnNumber,initialCoins=room.players[1].coins;
    ok(actor.send('action',{action:'intrigue',targetId:target.id}));
    ok(target.send('passChallenge'));ok(other.send('passChallenge'));
    ok(target.send('declineCounter'));ok(target.send('counter',{counter:'revealAll'}));
    const {lookId}=game.privateState(room,actor.id);
    assert.equal(room.pending.kind,'look');
    assert(!('viewers' in game.publicState(room).pending));
    assert(!game.privateState(room,other.id).investigated);
    assert(game.privateState(room,actor.id).investigated);
    assert(target.send('action',{action:'earn'}).error);
    assert(actor.send('closeLook',{lookId:lookId+1}).error);
    assert.equal(room.turnNumber,initialTurn);
    assert.equal(room.players[1].coins,initialCoins);
    const stored=h.store.loadAll()[0];
    assert.equal(stored.pending.kind,'look');
    assert(game.privateState(stored,actor.id).investigated);
    ok(game.closeLook(stored,actor.id,lookId));
    assert.equal(stored.turnNumber,initialTurn+1);
    const baseline=new Set(jobs);
    test({room,actor,target,other,lookId,jobs,
      grace:()=>[...jobs].find(job=>job.ms===30000&&!baseline.has(job)),
      resume(){
        const client=h.client('returned');
        ok(client.send('resumeSession',{code,token:tokens[clients.indexOf(actor)].resumeToken}));
        return client;
      }
    });
    assert.equal(room.pending,null);
    assert.equal(room.turnNumber,initialTurn+1);
    assert.equal(room.players[1].coins,initialCoins+1);
    assert(!game.privateState(room,actor.id).investigated);
  }finally{h.close();}
}
fixture(({actor,lookId,jobs,grace,resume,room})=>{
  actor.disconnect();
  const stale=grace();assert(stale);
  const back=resume();assert(!jobs.has(stale));
  assert(game.privateState(room,actor.id).investigated);
  back.disconnect();
  const second=grace();assert(second);
  stale.fn();assert.equal(room.pending.kind,'look');
  const again=resume();assert(!jobs.has(second));
  ok(again.send('closeLook',{lookId}));
  assert(again.send('closeLook',{lookId}).error);
});
fixture(({actor,grace})=>{
  actor.disconnect();
  const timer=grace();assert(timer);
  timer.fn();timer.fn();
});
fixture(({actor,target,other,grace,resume,lookId})=>{
  other.disconnect();target.disconnect();actor.disconnect();
  assert(!grace(),'A room with nobody present must wait for its players');
  ok(resume().send('closeLook',{lookId}));
});
fixture(({actor})=>ok(actor.send('leaveRoom')));
console.log('Private reveal persistence, withheld income, reconnect, stale callbacks, automatic return and exit passed.');
