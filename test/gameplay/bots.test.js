'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game'),bots=require('../../server/bots');
const lifecycle=require('../../server/room-lifecycle');
const harness=require('../helpers/server-harness');
const owner=()=>({id:'host',name:'Mei',connected:true,ready:false,influences:[]});
const server=harness();
try{
  const host=server.client('solo'),peer=server.client('guest');
  const {code,resumeToken}=host.send('createRoom',{nickname:'Mei'});
  const room=server.rooms.get(code);
  assert(!host.send('startGame',{bots:4}).ok);
  assert(host.send('startGame',{bots:3}).ok);
  assert.equal(room.status,'playing');
  assert.equal(room.players.length,4);
  assert.equal(room.seatTokens.size,1);
  const metrics=require('../../server/engagement').report(server.store.db).totals;
  assert.equal(metrics.playerSeatJoins,1);
  assert.equal(metrics.playerParticipations,1);
  assert.equal(new Set(room.players.map(p=>p.name.toLowerCase())).size,4);
  assert.equal(game.publicState(room).players.filter(p=>p.bot).length,3);
  assert.equal(game.publicState(room).turnPlayerId,room.hostId);
  assert(!peer.send('joinSpectator',{nickname:'Other',code}).ok);
  assert(host.send('action',{action:'earn'}).ok);
  assert.equal(bots.actor(room),room.players[1].id);
  host.disconnect();
  assert.equal(bots.actor(room),undefined);
  assert(!lifecycle.connected(room));
  assert(lifecycle.shouldRemove(room,room.emptyLobbySince+501,500));
  assert(peer.send('resumeSession',{code,token:resumeToken}).ok);
  assert.equal(bots.actor(room),room.players[1].id);
  assert(peer.send('leaveRoom').ok);
  assert(!server.rooms.has(code));
}finally{server.close();}
for(const props of [{maxPlayers:3},{visibility:'public'},{spectators:[{name:'Other'}]},{players:[owner(),owner()]}]){
  const r=Object.assign(game.createGame('SOLO',owner()),props);
  assert(!bots.add(r,'host').ok);assert(!r.players.some(p=>p.bot));
}

// Play both sides using only their own snapshots. The tester acts only when
// all computer seats are waiting, just as on a single connected client.
const original=Math.random;
let seed=42,completed=0;
try{
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  for(const setup of [{enabled:false},{enabled:true,seasons:false},{enabled:true}])
  for(const treasuryMode of [false,true])for(const revealFactions of [false,true])for(let i=0;i<10;i++){
    const r=game.createGame('SOLO',owner());
    assert(game.configureShiki(r,'host',setup).ok);
    Object.assign(r,{challengeTimerEnabled:false,treasuryMode,revealFactions});
    assert(bots.add(r,'host').ok);
    game.startGame(r,{shuffleSeats:false});
    for(let n=0;n<750&&r.status==='playing';n++){
      const id=bots.actor(r);
      let result;
      if(id)result=bots.step(r,id);
      else{
        const own=game.privateState(r,'host');
        if(own.investigated)result=game.closeLook(r,'host',own.lookId);
        else{
          const [method,...args]=bots.decide(game.publicState(r),own);
          result=game[method](r,'host',...args);
        }
      }
      assert(result.ok,JSON.stringify([result.error,r.pending?.kind,r.turnNumber,id]));
    }
    assert.equal(r.status,'finished');
    completed++;
  }
}finally{Math.random=original;}
console.log('Solo room creation, privacy, cleanup and '+completed+' full games with bots passed.');
