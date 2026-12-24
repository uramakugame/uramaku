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
  assert.equal(all('[data-cast]').length,4);
  const pairs=[['lord','courtesan'],['shrineMaiden','abbot'],['swordsman','assassin'],['magistrate','kingpin']];
  assert.deepEqual(Array.from(all('[data-cast]'),b=>b.dataset.cast),pairs.map(pair=>pair[0]));
  for(const [first,second] of pairs){
    const selector='[data-cast="'+first+'"]';
    toggle(selector);
    assert.equal(r.cast.length,6);
    assert(!r.cast.includes(first)&&!r.cast.includes(second));
    for(const button of all('[data-cast]')){
      assert.equal(button.getAttribute('aria-pressed'),String(r.cast.includes(button.dataset.cast)));
      assert(!button.disabled);
    }
  }
  toggle('[data-cast="magistrate"]');
  assert.equal(r.cast.length,8);
  toggle('[data-cast="swordsman"]');
  paint('b');
  for(const selector of ['[data-hand-size]','[data-cast]'])for(const button of all(selector))assert(button.disabled);
  paint();
  toggle('[data-hand-size="3"]');
  assert(r.seasons);assert.equal(r.cast.length,8);
  assert.equal(all('[data-cast]').length,0);
}
{
  const {h,r,paint,get}=fixture();
  let resized;
  const viewport={matches:false,addEventListener(type,fn){resized=fn;},removeEventListener(){resized=null;}};
  const media=h.window.matchMedia;
  h.window.matchMedia=query=>query==='(min-width: 861px)'?viewport:media(query);
  const sound=h.document.createElement('div');
  sound.setAttribute('id','uramakuSoundControls');h.document.body.appendChild(sound);
  g.startGame(r,{shuffleSeats:false});paint();
  assert(h.app.querySelector('.stage.table'));assert(!h.app.querySelector('[data-layout]'));
  assert(!get('matchBar').querySelector('[data-reaction-toggle]'));
  const icon=h.app.querySelector('.self [data-reaction-toggle]');
  assert(icon.querySelector('svg'));assert.equal(icon.getAttribute('aria-label'),'React');
  icon.click();assert(!get('reactionChoices').hidden);
  assert.equal(get('reactionChoices').querySelectorAll('[data-reaction]').length,6);
  paint();assert(!get('reactionChoices').hidden);
  get('reactionChoices').onkeydown({key:'Escape'});
  assert(get('reactionChoices').hidden);
  assert.equal(h.app.querySelectorAll('[data-reaction-toggle]').length,1);
  // Browser events outside a shadow root see its host as their target.
  // The inner path keeps the chooser open until the preset click is delivered.
  const board=get('liveBoard');
  board.shadowRoot={querySelector:selector=>board.querySelector(selector),querySelectorAll:selector=>board.querySelectorAll(selector)};
  const choice=board.querySelector('[data-reaction="thinking"]');
  h.value("socket.timeout=()=>({emit:(event,data,ack)=>{window.reacted={event,...data};ack(null,{ok:true});}})");
  h.click('[data-reaction-toggle]');
  h.dispatchDocument('pointerdown',{target:board,composedPath:()=>[choice,board]});
  assert(!get('reactionChoices').hidden);
  choice.click();
  assert.equal(h.window.reacted.reaction,'thinking');assert.equal(h.window.reacted.event,'reaction');
  assert(get('reactionChoices').hidden);
  assert(board.querySelector('[data-reaction-toggle]').disabled);
  for(const control of [sound,get('matchRules'),get('matchExit')])assert(get('matchBar').contains(control));
  const css=require('node:fs').readFileSync(require.resolve('../../public/css/live-match.css'),'utf8');
  const mobile=css.split('@media(max-width:860px)')[1].split('@media')[0];
  assert(mobile.includes('#matchMenuToggle[aria-expanded=false]+#matchControls {display:none}'));
  assert(mobile.includes('--live-tools:0px'));
  const toggle=get('matchMenuToggle');
  assert.equal(toggle.getAttribute('aria-controls'),'matchControls');
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  resized({matches:false});
  resized({matches:true}); // Stale desktop event after the phone tap.
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert(get('matchControls').contains(sound));
  h.dispatchDocument('keydown',{key:'Escape',preventDefault(){}});
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  assert.equal(h.document.activeElement,toggle);
  toggle.click();h.dispatchDocument('pointerdown',{target:board});
  assert.equal(toggle.getAttribute('aria-expanded'),'false');
  r.players[1].connected=false;toggle.click();paint();
  assert.equal(toggle.getAttribute('aria-expanded'),'true');
  assert(get('matchControls').querySelector('[data-kick-id="b"]'));
  assert.equal(h.app.querySelectorAll('#matchExit').length,1);
  toggle.click();
  assert.match(get('matchExit').textContent,/Leave match/);
  h.click('#matchExit');assert(get('leaveDialog'));
  get('stayMatch').click();
  assert(!get('leaveDialog'));assert.equal(h.sent.length,0);
  h.click('#matchExit');get('confirmExit').click();
  assert.equal(h.sent.pop()[0],'leaveRoom');
  assert(!get('matchBar'));assert(h.document.body.contains(sound));
  assert.equal(resized,null);
}
for(const wealth of [true,false])for(const season of [null,'spring','summer','fall','winter']){
  const {h,get,r,paint}=fixture();
  g.startGame(r,{shuffleSeats:false});
  r.seasons=!!season;
  Object.assign(r,{status:'finished',winner:wealth?'Host':'Guest',winType:wealth?'economy':'elimination',turnNumber:8});
  r.roundNumber=[null,'spring','summer','fall','winter'].indexOf(season)||1;
  if(wealth)r.players[0].coins=12;
  paint();
  assert(get('victoryDialog'));
  assert.equal(get('victoryDialog').getAttribute('data-season')||null,season);
  assert.match(get('victoryHeading').textContent,wealth?/You win/:/Guest/);
  assert.match(get('victoryDialog').textContent,wealth?/12 coins/:/Last player standing/);
  get('dismissVictory').click();
  assert(!get('victoryDialog'));get('matchMenuToggle').click();
  assert(get('matchControls').querySelector('[data-rematch]'));
  h.click('#matchExit');
  assert.equal(h.sent.pop()[0],'leaveRoom');
}
console.log('Starting hands, character toggles, guest controls, Table controls and reactions and both victory paths passed.');
