'use strict';
const assert=require('node:assert/strict');
const harness=require('../helpers/server-harness');
const game=require('../../shared/game'),bots=require('../../server/bots');
const {RoomTransitions}=require('../../server/room-transitions');
const {shouldRemove}=require('../../server/room-lifecycle');
const ok=result=>assert(result?.ok,result?.error);

// Use the two-step browser entry. A repeated confirmation must not seat a second trio.
const h=harness({RATE_CREATE_PER_10_MIN:'1'});
try{
  let owner=h.client('host');
  const {code,resumeToken,intentId}=owner.send('prepareEntry',{kind:'createBots',nickname:'You'});
  assert(code&&resumeToken&&intentId);
  const credential={code,token:resumeToken,intentId};
  ok(owner.send('confirmEntry',credential));ok(owner.send('confirmEntry',credential));
  const room=h.rooms.get(code),trio=room.players.filter(p=>p.bot);
  assert.equal(room.status,'lobby');assert.equal(room.visibility,'private');
  assert.equal(room.seatTokens.size,1);
  assert.deepEqual(trio.map(p=>p.name),['Mei','Akira','Sora']);
  assert(trio.every(p=>p.ready&&p.connected&&!p.influences.length));
  assert.equal(owner.events.filter(e=>e.event==='state').at(-1).payload.room.players.length,4);
  assert(owner.send('setMaxPlayers',{maxPlayers:3}).error);
  const guests=['A','B','C','D'].map(id=>h.client(id));
  assert(guests[0].send('prepareEntry',{kind:'create',nickname:'A'}).error,'Bot creation shares the creation quota');
  for(const bot of trio.slice(0,2))ok(owner.send('kickPlayer',{targetId:bot.id}));
  owner.disconnect();owner=h.client('owner-back');
  ok(owner.send('confirmEntry',credential));
  assert.equal(room.players.length,2,'Recovering the original entry cannot restore kicked bots');
  for(const client of guests){
    const entry=client.send('prepareEntry',{kind:'join',code,nickname:client.id});
    ok(client.send('confirmEntry',{code,token:entry.resumeToken,intentId:entry.intentId}));
  }
  const botId=trio[2].id;
  assert.equal(room.players.length,6);assert.equal(room.seatTokens.size,5);
  assert(!room.seatTokens.has(botId));
  assert(h.client('extra').send('joinRoom',{code,nickname:'Extra'}).error);
  assert(guests[0].send('kickPlayer',{targetId:botId}).error);
  assert(guests[0].send('startGame').error);assert(owner.send('startGame').error);
  for(const guest of guests)ok(guest.send('ready',{ready:true}));
  ok(owner.send('startGame'));
  assert.equal(room.status,'playing');assert(room.players.every(p=>p.influences.length===2));
  assert(owner.send('kickPlayer',{targetId:botId}).error);
  ok(owner.send('leaveRoom'));
  assert(h.rooms.has(code));assert(room.seatTokens.has(room.hostId));
  const successor=guests.find(c=>c.data.playerId===room.hostId);
  assert(successor,'Another human inherits the mixed match');
  const tx=new RoomTransitions(h.store,h.rooms);
  for(const p of room.players.filter(p=>p.alive&&p.id!==room.hostId)){
    ok(tx.run(code,null,'finishFixture',{},next=>game.forfeitPlayer(next,p.id)));
  }
  ok(successor.send('rematch'));
  assert.equal(room.players.length,5);
  const retained=room.players.find(p=>p.id===botId);
  assert(retained?.bot&&retained.ready&&retained.connected&&!retained.influences.length);
  assert.equal(room.seatTokens.size,4);
  ok(successor.send('kickPlayer',{targetId:botId}));
  assert(!room.players.some(p=>p.bot));
}finally{h.close();}

// A friend taking over the lobby can play solo even if bots were seated first.
const lobby=harness();
try{
  const host=lobby.client('owner'),guest=lobby.client('friend');
  const {code}=host.send('createRoom',{nickname:'Owner'});
  ok(host.send('addBots'));ok(guest.send('joinRoom',{code,nickname:'Friend'}));
  ok(host.send('leaveRoom'));
  const room=lobby.rooms.get(code);
  assert.equal(room.hostId,guest.id);
  for(const bot of room.players.filter(p=>p.bot).slice(0,2))ok(guest.send('kickPlayer',{targetId:bot.id}));
  ok(guest.send('ready',{ready:true}));ok(guest.send('startGame'));
  assert.equal(game.publicState(room).turnPlayerId,guest.id);
  assert.equal(room.players.length,2);
  ok(guest.send('leaveRoom'));assert(!lobby.rooms.has(code));
}finally{lobby.close();}

// A bot can act while the host is offline if another player is connected.
const jobs=new Set();
const server=harness({EMPTY_LOBBY_TTL_MS:'500'},{
  setTimeout(fn){const job={fn,unref(){}};jobs.add(job);return job;},
  clearTimeout(job){jobs.delete(job);}
});
try{
  const host=server.client('owner'),guest=server.client('guest');
  const {code}=host.send('createRoom',{nickname:'Owner'}),room=server.rooms.get(code);
  ok(host.send('addBots'));assert.equal(room.status,'lobby');
  assert(host.send('addBots').error);
  ok(guest.send('joinRoom',{code,nickname:'Guest'}));
  assert(guest.send('addBots').error);
  ok(guest.send('ready',{ready:true}));ok(host.send('startGame'));
  while(!room.players[room.turn].bot){
    const client=room.players[room.turn].id===host.id?host:guest;
    ok(client.send('action',{action:'earn'}));
  }
  const scheduled=new Set(jobs);
  host.disconnect();
  assert.equal(bots.actor(room),room.players[room.turn].id);
  const before=room.revision;
  const pending=[...jobs].find(job=>!scheduled.has(job));
  assert(pending);pending.fn();
  assert(room.revision>before,'Server committed a bot move without the owner');
  guest.disconnect();
  assert.equal(bots.actor(room),undefined);
  assert(Number.isFinite(room.emptyMatchSince));
  assert(!shouldRemove(room,room.emptyMatchSince+299999,500));
  assert(shouldRemove(room,room.emptyMatchSince+300000,500));
}finally{server.close();}
console.log('Mixed lobby entry, bot removal, six seats, owner transfer, rematch, bot turns and abandonment passed.');
