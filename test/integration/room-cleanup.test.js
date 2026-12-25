'use strict';
const assert=require('node:assert/strict');const harness=require('../helpers/server-harness');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {updateLifecycle,shouldRemove}=require('../../server/room-lifecycle');
let now=1000000;const original=Date.now;Date.now=()=>now;
const h=harness();
try{
 const host=h.client('host'),peer=h.client('peer'),viewer=h.client('viewer');
 const made=host.send('createRoom',{nickname:'Host'}),code=made.code;peer.send('joinRoom',{code,nickname:'Peer'});viewer.send('joinSpectator',{code,nickname:'Viewer'});
 const room=h.rooms.get(code);now+=600000;h.sweep();assert(h.rooms.has(code),'A quiet connected lobby never expires');
 const unchanged=h.store.db.prepare('SELECT total_changes() n').get().n;h.sweep();assert.equal(h.store.db.prepare('SELECT total_changes() n').get().n,unchanged,'Idle maintenance performs no writes');
 host.disconnect();peer.disconnect();assert.equal(room.hostId,'host','Disconnect never transfers ownership');assert.equal(room.emptyLobbySince,null,'A spectator keeps the room occupied');
 viewer.disconnect();const first=room.emptyLobbySince;assert.equal(first,now);
 now+=299999;h.sweep();assert(h.rooms.has(code));
 const back=h.client('back');assert(back.send('resumeSession',{code,token:made.resumeToken}).ok);assert.equal(room.emptyLobbySince,null);
 back.disconnect();assert.equal(room.emptyLobbySince,now);now+=299999;h.sweep();assert(h.rooms.has(code));now++;
 const intent=h.client('intent').send('prepareEntry',{kind:'join',code,nickname:'Future'});assert(intent.intentId);
 const saved=JSON.stringify(room);h.store.beforeCommit=()=>{throw Error('simulated disk failure');};h.sweep();assert(h.rooms.has(code));assert.equal(JSON.stringify(room),saved);assert.equal(h.store.loadAll().find(r=>r.code===code).emptyLobbySince,room.emptyLobbySince);
 h.store.beforeCommit=null;h.sweep();assert(!h.rooms.has(code));
 for(const table of ['rooms','seat_credentials','command_receipts','entry_intents'])assert.equal(h.store.db.prepare(`SELECT count(*) n FROM ${table}`).get().n,0,table+' cascades/revokes atomically');
 assert(h.client('expired').send('resumeSession',{code,token:made.resumeToken}).error);
 const a=h.client('active-a'),b=h.client('active-b'),active=a.send('createRoom',{nickname:'A'});b.send('joinRoom',{code:active.code,nickname:'B'});b.send('ready',{ready:true});a.send('setChallengeTimer',{enabled:false});a.send('startGame');
 const game=h.rooms.get(active.code);
 assert((game.players[game.turn].id==='active-a'?a:b).send('action',{action:'summon'}).ok);
 a.disconnect();now+=600000;h.sweep();assert(h.rooms.has(active.code),'A single player keeps the match alive');
 b.disconnect();const pending=JSON.stringify(game.pending);assert.equal(game.emptyMatchSince,now);
 now+=299999;h.sweep();assert(h.rooms.has(active.code));
 const resumed=h.client('resumed');
 assert(resumed.send('resumeSession',{code:active.code,token:active.resumeToken}).ok);
 assert.equal(game.emptyMatchSince,undefined);assert.equal(JSON.stringify(game.pending),pending,'Resume retains the unresolved choice');
 resumed.disconnect();assert.equal(game.emptyMatchSince,now);
 now+=299999;h.sweep();assert(h.rooms.has(active.code));now++;
 h.sweep();assert(!h.rooms.has(active.code),'A fresh five-minute window started on the last disconnect');
 assert(!h.store.loadAll().some(r=>r.code===active.code));
 // Requests arriving at the deadline cannot revive a room between sweeps.
 for(const method of ['resumeSession','confirmEntry','joinSpectator','prepareEntry']){
  const owner=h.client('owner-'+method),guest=h.client('guest-'+method),late=h.client('late-'+method);
  const {code,intentId,resumeToken}=owner.send('prepareEntry',{kind:'create',nickname:'Owner'});
  const credential={code,token:resumeToken,intentId};
  assert(owner.send('confirmEntry',credential).ok);
  assert(guest.send('joinRoom',{code,nickname:'Guest'}).ok);guest.send('ready',{ready:true});assert(owner.send('startGame').ok);
  owner.disconnect();guest.disconnect();now+=300000;
  const request=method==='joinSpectator'||method==='prepareEntry'?{code,kind:'spectator',nickname:'Late'}:credential;
  assert(late.send(method,request).error,method);assert(!h.rooms.has(code),method);
  assert(!h.store.loadAll().some(r=>r.code===code));
 }
 // Restoring a previously occupied room starts the timer immediately. A quick
 // second restart must preserve that timestamp even without a maintenance sweep.
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uramaku-expiry-'));
 const settings={SQLITE_PATH:path.join(dir,'rooms.sqlite')};
 let server=harness(settings);
 try{
  const owner=server.client('host'),peer=server.client('guest');
  const {code,resumeToken}=owner.send('createRoom',{nickname:'Owner'});
  peer.send('joinRoom',{code,nickname:'Peer'});peer.send('ready',{ready:true});assert(owner.send('startGame').ok);
  server.close();now+=600000;server=harness(settings);
  const since=now;
  assert.equal(server.store.loadAll()[0].emptyMatchSince,since);
  server.close();now+=299999;server=harness(settings);
  assert.equal(server.rooms.get(code).emptyMatchSince,since);
  server.close();now++;server=harness(settings);
  assert.equal(server.rooms.size,0);assert.equal(server.store.loadAll().length,0);
  assert(server.client('returning').send('resumeSession',{code,token:resumeToken}).error);
 }finally{server.close();fs.rmSync(dir,{recursive:true,force:true});}
 // Completed games stay while any player OR spectator is connected.
 const c=h.client('c'),d=h.client('d'),v=h.client('v');const done=c.send('createRoom',{nickname:'C'});d.send('joinRoom',{code:done.code,nickname:'D'});v.send('joinSpectator',{code:done.code,nickname:'V'});
 const finished=h.rooms.get(done.code);finished.status='finished';c.disconnect();d.disconnect();assert(h.rooms.has(done.code));v.disconnect();assert(!h.rooms.has(done.code));
 const expiredIntent=h.client('intent2').send('prepareEntry',{kind:'create',nickname:'Pending'});now+=120000;h.sweep();assert.equal(h.store.entry(expiredIntent.intentId),undefined);assert.equal(h.store.db.prepare('SELECT count(*) n FROM entry_intents').get().n,0);
 const metadata={status:'lobby',players:[],spectators:[],emptyLobbySince:123};updateLifecycle(metadata,1000);assert.equal(metadata.emptyLobbySince,123);assert(shouldRemove(metadata,300123,300000),'Restart must not renew an already empty lobby');
 console.log('Continuous five-minute abandonment, spectator presence, reconnect reset, no idle writes, failed-delete rollback, credential/intent cleanup and exact multiplayer admission deadlines passed.');
}finally{h.close();Date.now=original;}
