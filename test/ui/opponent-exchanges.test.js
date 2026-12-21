'use strict';
const assert=require('node:assert/strict');
const preview=require('../helpers/preview-harness');
const {create,available}=require('../../public/layouts/scenes');
const {announcementFrames}=require('../../public/layouts/views');
const {snapshot}=require('../../public/layouts/live');
const game=require('../../shared/game');
const browser=require('../helpers/browser-room-harness');

assert(!available('renounce',{}));
assert(available('opponentSummon',{}));
assert(!preview('?scene=renounce&modes=shiki',false).find('[value="renounce"]'));

// Exercise the engine, including the extra faction choice and a challenged Abbot.
// No replacement identity may appear in the viewer's public exchange history.
for(const scene of ['renounce','opponentSummon'])for(const n of [2,4,6]){
  for(const season of [null,'spring','summer','fall','winter'])for(const factions of [false,true]){
    const model=create(scene,n,{shiki:true,seasons:!!season,season,factions,riot:true});
    const renounce=scene==='renounce';
    const start=model.snapshot();
    assert.equal(start.kind,renounce?'counterClaim':'claim');
    assert.equal(start.room.pending.claimantId,'mei');
    model.dispatch('challenge');
    const proved=model.snapshot();
    assert.equal(proved.kind,'lose');
    assert.equal(proved.room.cardMoves[0].shownRole,renounce?'abbot':'magistrate');
    model.dispatch('card',1);
    const end=model.snapshot(),{kind,room}=end;
    const reveals=announcementFrames(proved,end).filter(frame=>frame.revealRole);
    assert.deepEqual(reveals.map(f=>f.revealRole),renounce&&season!=='summer'?['assassin']:[]);
    assert.deepEqual(announcementFrames(end,end),[]);
    assert.equal(kind,'done');
    const moves=room.cardMoves.slice(1);
    assert.equal(moves.length,!renounce&&season==='winter'?2:1);
    assert.equal(room.discardPile.count,moves.length+1);
    for(const move of moves){
      assert.equal(move.playerId,'mei');
      assert.equal(move.reason,renounce?'renounce':'summon');
      assert.equal(move.shownRole,renounce&&season!=='summer'?'assassin':undefined);
      assert(!Object.hasOwn(move,'drawnRole'));
    }
  }
}
for(const layout of ['table','hand'])for(const season of ['spring','summer']){
  const h=preview('?layout='+layout+'&scene=renounce&modes=shiki,seasons,factions&season='+season,true,true);
  assert.match(h.find('.prompt').textContent,/Renounce.*your Curse/);
  h.click('[data-pass]');
  const seat=h.find('[data-seat="mei"]');
  assert(seat.querySelector('.card-discard'));
  assert(seat.querySelector('.card-arrival .hidden-role-card'));
  assert.equal(!!seat.querySelector('.card-discard .card-flip-turner'),season!=='summer');
  assert.equal(seat.textContent.includes('Assassin'),season!=='summer');
  const center=h.find('[data-reveal="renounce"]');
  if(season==='summer')assert(!center);
  else{
    assert(center.querySelector('.portrait-assassin .card-flip-turner'));
    assert.match(center.textContent,/Mei publicly discards Assassin/);
    assert(!center.querySelector('[data-influence-slot]'));
    h.fire(1500);
    assert(h.find('[data-reveal="renounce"]'),'Income must wait for the exchange to finish');
  }
  h.drain();
  assert(!h.find('.card-motion-layer'));
  assert(!h.find('[data-seat="mei"] .portrait-assassin'));
  const detail=h.find('.prompt-done').textContent;
  assert.equal(detail.includes('publicly discarded Assassin'),season!=='summer');
  assert.equal(detail.includes('Assassin'),season!=='summer');
  assert(h.sounds.indexOf('discard')>=0&&h.sounds.indexOf('draw')>h.sounds.indexOf('discard'));
}
{
  const h=preview('?scene=renounce&modes=shiki',true,true);
  h.click('[data-pass]');h.fire(1500);h.click('#reset');h.drain();
  assert(h.find('.prompt-counterClaim'));
  assert(!h.find('#preview').hasAttribute('aria-busy'));
  assert(!h.find('.card-motion-layer'));
  const classic=preview('?scene=opponentSummon');
  classic.click('[data-pass]');
  assert.match(classic.find('.prompt-done').textContent,/1 influence face down/);
  const winter=preview('?scene=opponentSummon&modes=seasons&season=winter');
  winter.click('[data-pass]');
  assert.match(winter.find('.prompt-done').textContent,/2 influences face down/);
}
{
  const h=preview('?scene=chaos&modes=riot');
  assert.equal(h.find('#preview').getAttribute('data-chaos'),'true');
  h.click('[data-view="hand"]');
  assert.equal(h.find('#preview').getAttribute('data-chaos'),'true');
  h.click('[data-view="table"]');
  h.click('.move[data-value="overthrow"]');h.click('.select-seat[data-value="mei"]');
  h.click('[data-do="play"]');
  assert.equal(h.find('#preview').getAttribute('data-chaos'),'false');
}

// End the round with Renounce. The discard is public in Spring even if
// Summer has started by the time the server delivers the replacement.
for(const round of [1,2])for(const factions of [false,true]){
  const seat=id=>({name:id,id,connected:true,alive:true,ready:true,influences:[]});
  const r=game.createGame('SHIK',seat('Mei'));
  r.players.push(seat('Akira'),seat('Sora'));
  Object.assign(r,{shiki:true,seasons:true,challengeTimerEnabled:false});
  game.startGame(r,{shuffleSeats:false});
  Object.assign(r,{turn:2,lastTurnSeat:2,roundNumber:round,turnNumber:3*round,revealFactions:factions,deck:['kingpin','magistrate']});
  Object.assign(r.players[0],{coins:5,influences:['abbot','assassin','lord']});
  const read=id=>snapshot(game.publicState(r),game.privateState(r,id));
  assert(game.performAction(r,'Sora','curse','Mei').ok);
  assert(game.openCounter(r,'Mei').ok);
  assert(game.chooseCounter(r,'Mei','abbot').ok);
  for(const id of ['Sora','Akira'])assert(game.passChallenge(r,id).ok);
  if(factions)r.players[0].bot=true;
  const h=browser('en',false,true),timers=new Map();
  h.context.setTimeout=(fn,ms)=>{timers.set(ms,fn);return ms;};
  h.context.clearTimeout=id=>timers.delete(id);
  h.value("roomCode='SHIK'");
  const send=()=>h.handlers.state(read('Akira'));
  send();
  let prior=read('Mei');
  assert(game.chooseCard(r,'Mei',1).ok);
  if(factions){
    send();
    assert.deepEqual(announcementFrames(prior,read('Mei')),[]);
    prior=read('Mei');
    assert(game.chooseDeck(r,'Mei','order').ok);
  }
  assert.equal(r.roundNumber,round+1);
  send();send();
  const center=()=>h.app.querySelector('.table-center [data-reveal="renounce"]');
  const frames=announcementFrames(prior,read('Mei'));
  if(round===2){
    assert.deepEqual(frames,[]);
    assert(!center());
    assert(!h.app.querySelector('.prompt').textContent.includes('Assassin'));
    continue;
  }
  assert.equal(frames.length,1);
  assert.equal(frames[0].message,'You publicly discard Assassin.');
  assert.match(announcementFrames(prior,read('Mei'),'jp')[0].message,/あなた.*公開.*捨て/);
  assert.equal(h.app.querySelector('.prompt .kicker').textContent,'Sora’s turn');
  assert(center().querySelector('.portrait-assassin'));
  assert(!h.app.querySelector('[data-seat="Mei"] .portrait-magistrate'));
  assert(!center().querySelector('.portrait-magistrate'));
  timers.get(factions?require('../../shared/solo-pace').handoff:1500)();
  assert(!center());
  assert.equal(h.app.querySelector('.prompt .kicker').textContent,'Mei’s turn');
}
console.log('Public proof, private replacements, seasonal Renounce, Summon, animation cleanup and Chaos transitions passed.');
