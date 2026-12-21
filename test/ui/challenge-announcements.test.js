'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const {snapshot}=require('../../public/layouts/live');
const {render,announcementFrames}=require('../../public/layouts/views');
const feedback=require('../../public/js/components/game-feedback');
function match(shiki=false){
  const r=game.createGame('demo',{id:'a',name:'Sora'});
  r.players.push({id:'b',name:'Mei'},{id:'c',name:'Akira'});
  r.shiki=shiki;
  game.startGame(r,{shuffleSeats:false});
  r.players[0].coins=5;
  return r;
}
const read=(r,id)=>snapshot(game.publicState(r),game.privateState(r,id));
{
  const r=match(true);
  r.players[0].influences=['lord'];
  assert(game.performAction(r,'a','divinate').ok);
  const old=read(r,'b');
  assert(game.challenge(r,'c').ok);
  const next=read(r,'b');
  const frames=announcementFrames(old,next);
  assert.deepEqual(frames.map(f=>f.duration),[1200,1500,1500]);
  assert.equal(frames[0].message,'Akira challenges Sora.');
  assert.equal(frames[1].headline,'Bluff caught');
  assert(render(frames[1],'table').includes('<h2>Bluff caught</h2>'));
  assert.equal(frames[2].headline,'Sora is eliminated');
  assert.equal(frames[1].room.revealedCards.length,0);
  assert.deepEqual(announcementFrames(next,next),[]);
  assert.match(announcementFrames(old,next,'jp')[0].message,/異議/);
  for(const f of frames){
    const html=render(f,'table');
    assert(html.includes(f.message));
    assert(html.includes('<div class="kicker">Sora’s turn</div>'),'Keep the acting seat through its own elimination');
  }
  assert.equal(next.room.turnPlayerId,'b');
  assert(render(announcementFrames(old,next,'jp')[0],'table').includes('Soraの手番'));
}
{
  const r=match();
  r.players[0].influences=['assassin','lord'];
  assert(game.performAction(r,'a','assassinate','b').ok);
  const old=read(r,'a'),observer=read(r,'c');
  assert(game.challenge(r,'b').ok);
  const next=read(r,'a');
  const [action,turn]=feedback.timeline(old.room,next.room,old.you,next.you);
  assert(turn.turn);
  const frames=announcementFrames(old,{...next,...action});
  assert.deepEqual(frames.map(f=>f.duration),[1200,1500,2000]);
  assert.equal(frames[0].message,'Mei challenges you.');
  assert.equal(frames[1].message,'You reveal Assassin.');
  assert(render(frames[0],'table').includes('<h2>Challenge</h2>'));
  assert(render(frames[1],'table').includes('<h2>Claim proved</h2>'));
  assert.equal(frames[1].room.cardMoves.length,1);
  assert(!render(frames[1],'table').includes('data-reveal="proof"'));
  assert.equal(frames[1].room.players[1].influenceCount,2);
  assert.equal(frames[2].headline,'Mei is eliminated');
  assert.match(frames[2].message,/1 influence for a failed challenge and 1 to Assassinate/);
  assert.equal(frames[2].room.players[2].coins,old.room.players[2].coins);
  assert.equal(announcementFrames(observer,read(r,'c'))[0].message,'Mei challenges Sora.');
  for(const f of frames)assert(render(f,'table').includes(f.headline));
}
{
  const r=match();
  r.players[0].influences=['lord','assassin'];
  assert(game.performAction(r,'a','tax').ok);
  const old=read(r,'a');
  assert(game.challenge(r,'c').ok);
  const waiting=read(r,'a');
  const frames=announcementFrames(old,waiting);
  assert.deepEqual(frames.map(f=>f.announcement),['challenge','proof','coins']);
  assert.equal(frames[2].headline,'Sora gains 2 coins from Tax.');
  for(const f of frames)assert(render(f,'table').includes('<div class="kicker">Your turn</div>'));
  assert.match(waiting.message,/Akira is choosing/);
  assert(game.loseInfluence(r,'c',0).ok);
  assert.deepEqual(announcementFrames(waiting,read(r,'a')).map(f=>f.announcement),['loss']);
}
// A terminal proof has no exchange. Everyone sees the same card before the
// lost influence and victory, even with Factions and multiple winning cards.
for(const factions of [false,true]){
  const r=match();
  r.players.pop();
  r.revealFactions=factions;
  r.players[0].influences=['assassin','lord'];
  r.players[1].influences=['kingpin'];
  assert(game.performAction(r,'a','tax').ok);
  const old=['a','b','watcher'].map(id=>read(r,id));
  const deck=r.deck.slice();
  assert(game.challenge(r,'b').ok);
  assert.equal(r.status,'finished');
  assert.equal(r.winner,'Sora');
  assert.deepEqual(r.deck,deck);
  assert.equal(r.cardMoves.length,0);
  for(const before of old){
    const next=read(r,before.you.id);
    const frames=announcementFrames(before,next);
    assert.deepEqual(frames.map(f=>f.announcement),['challenge','proof','loss']);
    const [challenge,proof,loss]=frames.map(f=>render(f,'table'));
    const turn=before.you.id==='a'?'Your turn':'Sora’s turn';
    for(const html of [challenge,proof,loss]){
      assert(html.includes(`<div class="kicker">${turn}</div>`));
      assert(!html.includes('Match complete'));
    }
    assert(!challenge.includes('data-reveal="proof"'));
    assert.match(proof,/data-reveal="proof"><div class="room-role-card portrait-lord"/);
    assert(!proof.split('data-reveal="proof">')[1].split('</section>')[0].includes('data-influence-slot'));
    assert(!proof.includes('class="lost"'));
    assert.match(loss,/class="lost"><div class="room-role-card portrait-kingpin"/);
    assert(!loss.includes('Match complete'));
    assert(render(next,'table').includes('<div class="kicker">Match complete</div>'));
    if(before.you.id!=='a')assert(!proof.includes('portrait-assassin'));
    assert.deepEqual(announcementFrames(next,next),[]);
  }
}
{
  const r=match();
  r.players.pop();
  r.players[0].influences=['kingpin','lord'];
  r.players[1].influences=['assassin'];
  r.players[1].coins=2;
  assert(game.performAction(r,'a','extort','b').ok);
  const before=read(r,'b');
  assert(game.challenge(r,'b').ok);
  const frames=announcementFrames(before,read(r,'b'));
  assert.deepEqual(frames.map(f=>f.announcement),['challenge','proof','loss']);
  assert.equal(frames[1].revealRole,'kingpin');
  assert.match(frames[2].message,/failed challenge.*Sora extorted 2 coins from Mei/);
  assert.equal(r.winner,'Sora');
}
// The challenger's actual live controller receives the entire ending in one
// packet, then a duplicate. The dialog must wait even under reduced motion.
{
  const h=require('../helpers/browser-room-harness')('en',false,true);
  const r=match(),timers=new Map();
  r.players.pop();
  r.players[0].influences=['assassin','lord'];
  r.players[1].influences=['kingpin'];
  r.challengeTimerEnabled=false;
  h.context.setTimeout=(fn,delay)=>{timers.set(delay,fn);return delay;};
  h.context.clearTimeout=id=>timers.delete(id);
  h.value("roomCode='demo'");
  const send=()=>h.handlers.state({room:{...game.publicState(r),log:[]},you:game.privateState(r,'b')});
  assert(game.performAction(r,'a','tax').ok);
  send();
  assert(game.challenge(r,'b').ok);
  send();send();
  assert.match(h.app.querySelector('.prompt').textContent,/You challenge Sora/);
  timers.get(1200)();
  assert(h.app.querySelector('[data-reveal="proof"] .portrait-lord'));
  assert(!h.app.querySelector('.lost'));
  assert(!h.document.getElementById('victoryDialog'));
  timers.get(1500)();
  assert(h.app.querySelector('.lost .portrait-kingpin'));
  assert.match(h.app.querySelector('.prompt').textContent,/You are eliminated/);
  assert(!h.document.getElementById('victoryDialog'));
  timers.get(1500)();
  assert(h.document.getElementById('victoryDialog'));
  assert.match(h.app.querySelector('.prompt').textContent,/Sora wins/);
  assert(!h.app.querySelector('[data-seat="a"] .portrait-assassin'));
  assert(!h.document.getElementById('victoryDialog').querySelector('.portrait-assassin'));
}
// Exercise the multiplayer queue with an extra packet arriving mid-challenge.
{
  const h=require('../helpers/browser-room-harness')('en',false,true);
  const r=match();
  r.players[0].influences=['assassin','lord'];
  r.challengeTimerEnabled=false;
  const timers=new Map();
  h.context.setTimeout=(fn,delay)=>{timers.set(delay,fn);return delay;};
  h.context.clearTimeout=id=>timers.delete(id);
  const send=()=>h.handlers.state({room:game.publicState(r),you:game.privateState(r,'a')});
  h.value("roomCode='demo'");
  send();
  assert(game.performAction(r,'a','assassinate','b').ok);
  send();
  assert(game.challenge(r,'b').ok);
  send();
  send();
  for(const [duration,message] of [[1200,'Mei challenges you'],[1500,'You reveal Assassin'],
    [2000,'Mei is eliminated'],[0,'Akira is choosing']]){
    assert(h.app.querySelector('.prompt').textContent.includes(message));
    assert.equal(h.app.querySelector('.prompt .kicker').textContent,duration?'Your turn':'Akira’s turn');
    if(duration)timers.get(duration)();
  }
}
console.log('Divine, Assassinate, observers and manual challenge losses passed.');
