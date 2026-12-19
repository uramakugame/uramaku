'use strict';
const assert=require('node:assert/strict');
const g=require('../../shared/game');
const harness=require('../helpers/browser-room-harness');
const seat=(id,name)=>({id,name,ready:true,alive:true,connected:true,coins:0,influences:[]});
function fixture(){
  const r=g.createGame('LIVE',seat('a','Host'));
  r.players.push(seat('b','Guest'));
  assert(g.configureShiki(r,'a',{enabled:true,seasons:true}).ok);
  const h=harness('en',false,true);
  h.value("roomCode='LIVE'");
  const get=id=>h.document.getElementById(id);
  const paint=(id='a')=>h.handlers.state({room:{...g.publicState(r),shikiAvailable:true},you:g.privateState(r,id)});
  return {h,get,paint,r};
}
{
  const {h,paint,r}=fixture(),all=selector=>h.app.querySelectorAll(selector);
  function toggle(selector){
    h.click(selector);
    const [event,data]=h.sent.pop();
    assert.equal(event,'setShiki');
    assert(g.configureShiki(r,'a',data).ok);
    paint();
  }
  paint();
  assert.equal(all('[data-hand-size]').length,2);
  assert.equal(all('[data-cast]').length,0);
  toggle('[data-hand-size="2"]');
  assert.equal(all('[data-cast]').length,8);
  const removed=r.cast.slice(0,3);
  for(const id of removed)toggle('[data-cast="'+id+'"]');
  assert.equal(r.cast.length,5);
  for(const button of all('[data-cast]')){
    const on=r.cast.includes(button.dataset.cast);
    assert.equal(button.getAttribute('aria-pressed'),String(on));
    assert.equal(!!button.disabled,on);
  }
  toggle('[data-cast="'+removed[0]+'"]');
  assert.equal(r.cast.length,6);
  paint('b');
  for(const selector of ['[data-hand-size]','[data-cast]'])for(const button of all(selector))assert(button.disabled);
  paint();
  toggle('[data-hand-size="3"]');
  assert(r.seasons);assert.equal(r.cast.length,8);
  assert.equal(all('[data-cast]').length,0);
}
for(const layout of ['table','hand']){
  const {h,r,paint,get}=fixture();
  const sound=h.document.createElement('div');
  sound.setAttribute('id','uramakuSoundControls');h.document.body.appendChild(sound);
  g.startGame(r,{shuffleSeats:false});paint();
  h.click('[data-layout="'+layout+'"]');
  assert(get('matchBar').contains(sound));
  assert.match(get('matchExit').textContent,/Leave match/);
  h.click('#matchExit');assert(get('leaveDialog'));
  get('stayMatch').click();
  assert(!get('leaveDialog'));assert.equal(h.sent.length,0);
  h.click('#matchExit');get('confirmExit').click();
  assert.equal(h.sent.pop()[0],'leaveRoom');
  assert(!get('matchBar'));assert(h.document.body.contains(sound));
}
for(const wealth of [true,false]){
  const {h,get,r,paint}=fixture();
  g.startGame(r,{shuffleSeats:false});
  Object.assign(r,{status:'finished',winner:wealth?'Host':'Guest',winType:wealth?'economy':'elimination',turnNumber:8});
  if(wealth)r.players[0].coins=12;
  paint();
  assert(get('victoryDialog'));
  assert.match(get('victoryHeading').textContent,wealth?/You win/:/Guest/);
  assert.match(get('victoryDialog').textContent,wealth?/12 coins/:/Last player standing/);
  get('dismissVictory').click();
  assert(!get('victoryDialog'));h.click('#matchExit');
  assert.equal(h.sent.pop()[0],'leaveRoom');
}
console.log('Starting hands, character toggles, guest controls, both match toolbars and both victory paths passed.');
