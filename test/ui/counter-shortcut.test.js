'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const {snapshot,command}=require('../../public/layouts/live');
const {render}=require('../../public/layouts/views');
const panels=require('../../public/js/components/game-panels');
const browser=require('../helpers/browser-room-harness');

function claim(action='extort',hand=['kingpin','magistrate','magistrate'],coins=5,round=1){
  const r=game.createGame('LIVE',{id:'a',name:'Sora'});
  r.players.push({id:'b',name:'Ren'},{id:'c',name:'Akira'});
  Object.assign(r,{shiki:true,seasons:true,challengeTimerEnabled:false});
  game.startGame(r,{shuffleSeats:false});
  r.roundNumber=round;
  r.players[0].coins=6;
  Object.assign(r.players[1],{influences:hand,coins});
  assert(game.performAction(r,'a',action,'b').ok);
  return r;
}
const view=(r,id)=>snapshot(game.publicState(r),game.privateState(r,id));
// Keep the picker in faction order even for an already-open offer whose
// options arrived in reverse. Held hints must never move a button.
for(const [action,order,veil] of [
  ['intrigue','lord','courtesan'],['curse','shrineMaiden','abbot'],
  ['assassinate','swordsman','assassin'],['extort','magistrate','kingpin']
]){
  const r=claim(action,[veil,'lord','lord']);
  assert(game.openCounter(r,'b').ok);
  const room=game.publicState(r),you=game.privateState(r,'b');
  const options=Object.freeze([veil,order]);
  room.pending.options=options;
  for(const lang of ['en','jp']){
    const html=panels.counter({room,you,lang});
    assert.deepEqual(html.match(/data-counter="[^"]+"|data-decline/g),
      ['data-counter="'+order+'"','data-counter="'+veil+'"','data-decline']);
  }
}
for(const layout of ['table','hand','gallery']){
  const r=claim();
  const target=view(r,'b');
  const html=render(target,layout);
  assert.match(html,/counter-choice held[^>]*data-open-counter>Counter/);
  assert.deepEqual(command(target,'open-counter'),['openCounter',{}]);
  for(const viewer of ['a','c','spectator']){
    const v=view(r,viewer);
    assert(!render(v,layout).includes('data-open-counter'));
    assert(!command(v,'open-counter'));
  }
  assert(game.openCounter(r,'b').ok);
  const picker=render(view(r,'b'),layout);
  assert(!picker.includes('data-challenge'));
  assert.equal((picker.match(/counter-choice held/g)||[]).length,2);
  assert.equal((picker.match(/data-counter="magistrate"/g)||[]).length,1);
  assert(picker.indexOf('data-counter="magistrate"')<picker.indexOf('data-counter="kingpin"'));
  assert(picker.indexOf('data-counter="kingpin"')<picker.indexOf('data-decline'));
  assert(!render(view(r,'c'),layout).includes('counter-choice'));
  assert(game.chooseCounter(r,'b','magistrate').ok);
  assert(!render(view(r,'a'),layout).includes('data-open-counter'));
}
// A shortcut does not certify a hand. Bystanders see the same waiting
// state regardless of whether Ren holds a counter or intends to bluff.
{
  const r=claim();
  const before=render(view(r,'c'),'table');
  r.players[1].influences=['lord','assassin','abbot'];
  const html=render(view(r,'b'),'table');
  assert(html.includes('data-open-counter'));
  assert(!html.includes('counter-choice held'));
  assert.equal(render(view(r,'c'),'table'),before);
  assert(game.openCounter(r,'b').ok);
  const bystander=render(view(r,'c'),'table');
  assert(!bystander.includes('data-challenge'));
  assert(bystander.includes('Ren is considering a counter'));
  assert(!render(view(r,'b'),'table').includes('counter-choice held'));
  assert(game.chooseCounter(r,'b','magistrate').ok);
}
// Holding an unaffordable Swordsman does not suggest Retaliate. Fall costs 4.
for(const [round,coins,held] of [[1,4,false],[3,3,false],[3,4,true],[1,5,true]]){
  const r=claim('assassinate',['lord','lord','swordsman'],coins,round);
  const html=render(view(r,'b'),'table');
  assert(html.includes('data-open-counter'));
  assert.equal(html.includes('counter-choice held'),held);
  assert(game.openCounter(r,'b').ok);
  const choices=render(view(r,'b'),'table');
  assert.equal(choices.includes('data-counter="swordsman"'),held);
  assert.equal(choices.includes('counter-choice held'),held);
  assert(choices.includes('data-counter="assassin"'));
  assert(game.chooseCounter(r,'b','assassin').ok,'An unheld role can be bluffed');
  assert.equal(r.players[1].coins,coins);
}
for(const action of ['hireBlade','tax','summon','divinate']){
  const r=claim(action);
  assert(!render(view(r,'b'),'table').includes('data-open-counter'));
  assert(!game.openCounter(r,'b').ok);
}
for(const [action,held,bluff] of [['curse','shrineMaiden','abbot'],['intrigue','courtesan','lord'],['extort','magistrate','kingpin']]){
  const r=claim(action,[held,'assassin','assassin']);
  const h=browser('en',false,true);
  h.value("roomCode='LIVE'");
  const paint=()=>h.handlers.state({room:game.publicState(r),you:game.privateState(r,'b')});
  const find=selector=>h.app.querySelector(selector);
  paint();
  assert(!find('[data-challenge]').classList.contains('primary'));
  assert(find('[data-open-counter]').classList.contains('held'));
  assert.equal(find('[data-pass]').textContent,'Pass');
  h.click('[data-open-counter]');
  assert.equal(h.sent.pop()[0],'openCounter');
  assert(game.openCounter(r,'b').ok);
  paint();
  assert(!find('[data-challenge]'));
  assert(find('[data-counter="'+held+'"]').classList.contains('held'));
  assert(!find('[data-counter="'+bluff+'"]').classList.contains('held'));
  h.click('[data-decline]');
  assert.equal(h.sent.pop()[0],'declineCounter');
}
console.log('Live, Table, Hand and Gallery counter shortcuts, private hints, bluffing and seasonal affordability passed.');
