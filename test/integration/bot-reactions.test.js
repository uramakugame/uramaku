'use strict';
const assert=require('node:assert/strict');
const {createBotReactions}=require('../../server/reactions');
const presets=require('../../shared/reactions');
const harness=require('../helpers/server-harness');

const players=['You','Mei','Akira','Sora'].map((name,i)=>({id:name,name,bot:i!==0,connected:true}));
const room={status:'playing',players,turnNumber:1,matchNumber:1,events:[]};
const react=createBotReactions(),zero=()=>0;
const add=event=>room.events.push({...event,id:room.events.length+1});
const claim=targetId=>add({type:'claim',action:'extort',playerId:'You',targetId});
const tick=(n,roll=zero)=>react(room,n*presets.cooldown,roll);
assert.equal(tick(0),undefined);
claim('Mei');
assert.deepEqual(tick(1),{playerId:'Mei',reaction:'suspicious'});
claim('Sora');assert.equal(tick(2),undefined);
assert.equal(tick(3),undefined); // No delayed replay.
claim('Mei');assert.equal(tick(3),undefined);
claim('Sora');assert.deepEqual(tick(4),{playerId:'Sora',reaction:'thinking'});
claim('Akira');assert.deepEqual(tick(6),{playerId:'Akira',reaction:'bold'});
add({type:'challenge',proved:false,challengerId:'You',claimantId:'Mei'});
assert.equal(tick(8).reaction,'ouch');
add({type:'block',playerId:'Sora'});assert.equal(tick(10).reaction,'wellPlayed');
claim('Mei');assert.equal(tick(12,()=>.999),undefined);
players[0].connected=false;claim('Mei');assert.equal(tick(14),undefined);
players[0].connected=true;assert.equal(tick(16),undefined);
room.status='finished';room.winner='Sora';
assert.equal(tick(17).reaction,'wellPlayed');assert.equal(tick(25),undefined);
assert.equal(createBotReactions()(room,100000,zero),undefined);
room.status='playing';room.matchNumber++;room.events=[];claim('Mei');
assert.equal(tick(26).reaction,'suspicious');

// Check the real event and transport path without a socket listener or timer.
const server=harness(),saved=Math.random;
try{
  const client=server.client('solo'),{code}=client.send('createRoom',{nickname:'You'});
  assert(client.send('startGame',{bots:3}).ok);
  const r=server.rooms.get(code),mei=r.players[1];
  assert.equal(client.events.filter(e=>e.event==='reaction').length,0);
  const revision=r.revision;
  Math.random=zero;
  assert(client.send('action',{action:'extort',targetId:mei.id}).ok);
  const reactions=client.events.filter(e=>e.event==='reaction');
  assert.equal(reactions.length,1);
  const event=reactions[0].payload;
  assert.equal(event.roomCode,code);assert.equal(event.playerId,mei.id);
  assert.equal(event.matchNumber,r.matchNumber);
  assert(presets.valid(event.reaction));assert(event.expiresAt>Date.now());
  assert.equal(r.revision,revision+1);
  assert.equal(r.pending.kind,'claim');
  assert(!JSON.stringify(r).includes('suspicious'));
  assert(client.send('reaction',{reaction:'bold',expectedMatch:r.matchNumber}).ok);
  assert.equal(client.events.at(-1).payload.playerId,r.hostId);
  assert.equal(r.revision,revision+1);
}finally{Math.random=saved;server.close();}
console.log('Personality presets, contextual triggers, cooldowns, rematch, disconnect and transient transport passed.');
