'use strict';
const assert=require('node:assert/strict');
const harness=require('../helpers/server-harness');
const h=harness();
try{
  const [host,a,b,c,spectator]=['owner','a','b','c','viewer'].map(id=>h.client(id));
  const {code,resumeToken}=host.send('createRoom',{nickname:'Owner'});
  const guests=[a,b,c];
  for(const other of guests){
    assert(other.send('joinRoom',{code,nickname:other.id}).ok);
    assert(other.send('ready',{ready:true}).ok);
  }
  assert(spectator.send('joinSpectator',{code,nickname:'Watcher'}).ok);
  assert(host.send('setChallengeTimer',{enabled:false}).ok);
  assert(host.send('startGame').ok);
  const room=h.rooms.get(code);
  host.disconnect();
  assert.equal(room.hostId,'owner');
  const back=h.client('rejoin');
  assert(back.send('resumeSession',{code,token:resumeToken}).ok);
  const remaining=room.players.filter(p=>p.id!=='owner');
  const offline=remaining[0].id,successor=remaining[1].id;
  guests.find(p=>p.id===offline).disconnect();
  h.store.beforeCommit=()=>{throw Error('simulated save failure');};
  assert(back.send('leaveRoom').error);
  assert.equal(room.hostId,'owner');
  assert(room.seatTokens.has('owner'));
  h.store.beforeCommit=null;
  assert(back.send('leaveRoom').ok);
  assert.equal(room.status,'playing');
  assert.equal(room.hostId,successor);
  const [saved]=h.store.loadAll();
  assert.equal(saved.hostId,successor);
  assert(!saved.seatTokens.has('owner'));
  assert(h.client('revoked').send('resumeSession',{code,token:resumeToken}).error);
  assert(spectator.send('kickPlayer',{targetId:offline}).error);
  const owner=guests.find(p=>p.id===successor);
  assert(owner.send('kickPlayer',{targetId:offline}).ok);
  assert(!room.seatTokens.has(offline));
  assert.equal(room.players.filter(p=>p.alive).length,2);
  assert(guests.find(p=>p.id===remaining[2].id).send('leaveRoom').ok);
  assert.equal(room.status,'finished');
  assert(owner.send('rematch').ok);
  assert.equal(room.hostId,successor);
  assert.equal(room.status,'lobby');
}finally{h.close();}
console.log('Permanent owner exit transfers recovery atomically to a connected human through reload, removal and rematch.');
