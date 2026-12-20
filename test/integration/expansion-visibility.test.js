'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {runtimeConfig}=require('../../server/runtime-config');
const harness=require('../helpers/server-harness');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uramaku-rollout-'));
const SQLITE_PATH=path.join(dir,'rooms.sqlite');
const latest=c=>c.events.filter(e=>e.event==='state').at(-1).payload.room;
const ok=r=>{assert(r.ok,r.error);return r;};
const start=env=>harness({SQLITE_PATH,RATE_PACKETS_PER_SEC:'200',...env});
for(const setting of [undefined,'','false','0','off','ture'])assert.equal(runtimeConfig({SHIKI_ENABLED:setting}).shikiEnabled,false);
for(const setting of ['true','1',' TRUE '])assert.equal(runtimeConfig({SHIKI_ENABLED:setting}).shikiEnabled,true);
let h=start();
try{
  const closed=h.client('closed');
  ok(closed.send('createRoom',{nickname:'Owner'}));
  assert.equal(latest(closed).shikiAvailable,false);
  assert(closed.send('setShiki',{enabled:true,seasons:true}).error);
  assert(!latest(closed).shiki);
  h.close();h=start({SHIKI_ENABLED:'true'});
  function setup(id,play){
    const a=h.client(id),b=h.client(id+'-guest');
    const {code,resumeToken}=ok(a.send('createRoom',{nickname:'Host'}));
    const guest=ok(b.send('joinRoom',{code,nickname:'Guest'}));
    ok(a.send('setRoomDetails',{visibility:'public'}));
    assert.equal(latest(a).shikiAvailable,true);
    ok(a.send('setShiki',{enabled:true}));ok(a.send('setTreasuryMode',{enabled:true}));
    assert.equal(latest(a).seasons,true);
    assert.equal(latest(b).handSize,3);
    if(play){
      ok(b.send('ready',{ready:true}));ok(a.send('startGame'));
      const room=latest(a);
      assert.equal(room.season,'spring');
      assert.deepEqual(room.players.map(p=>p.influenceCount),[3,3]);
      for(const p of room.players)assert.equal(p.coins,p.id===room.turnPlayerId?4:2);
    }
    return {code,hostToken:resumeToken,guestToken:guest.resumeToken,hand:h.rooms.get(code).players[0].influences.slice()};
  }
  const waiting=setup('waiting',false),active=setup('active',true);
  assert.equal(active.hand.length,3);
  h.close();h=start({SHIKI_ENABLED:'false'});
  const resume=(name,room,token)=>{
    const c=h.client(name);
    ok(c.send('resumeSession',{code:room.code,token}));
    return c;
  };
  const owner=resume('waiting-restored',waiting,waiting.hostToken);
  const lobby=latest(owner);
  assert.equal(lobby.shikiAvailable,false);
  assert.equal(lobby.shiki,false);
  assert.equal(lobby.seasons,false);
  assert.equal(lobby.handSize,2);
  assert.equal(lobby.cast.length,6);
  assert.equal(lobby.treasuryCoinsPerPlayer,5);
  assert.equal(lobby.treasuryMode,true);
  assert(!owner.send('listRooms').rooms.find(o=>o.code===waiting.code).shiki);
  assert(owner.send('setShiki',{enabled:true}).error);
  const host=resume('active-restored',active,active.hostToken);
  const guest=resume('guest-restored',active,active.guestToken);
  assert.deepEqual(h.rooms.get(active.code).players[0].influences,active.hand);
  assert(latest(host).shiki);
  ok(guest.send('leaveRoom'));
  assert.equal(latest(host).status,'finished');
  ok(host.send('rematch'));
  assert.equal(latest(host).shiki,false);
  assert.equal(latest(host).shikiAvailable,false);
  assert.equal(latest(host).handSize,2);
  assert.equal(h.store.loadAll().filter(r=>r.shiki).length,0);
  console.log('Shiki is opt-in, rejects hidden requests and resets waiting rooms and rematches without rewriting active hands.');
}finally{h.close();fs.rmSync(dir,{recursive:true,force:true});}
