'use strict';
const assert=require('node:assert/strict');
const roomHarness=require('../helpers/browser-room-harness');
const serverHarness=require('../helpers/server-harness');
const g=require('../../shared/game');
const live=require('../../public/layouts/live');
const board=require('../../public/layouts/board');
const views=require('../../public/layouts/views');
const panels=require('../../public/js/components/game-panels');
const preview=require('../helpers/preview-harness');

for(const layout of ['table','hand']){
  const h=preview('?layout='+layout+'&scene=chaos&modes=riot');
  if(layout==='hand')h.click('[data-do="drawer"]');
  assert(h.find('.move[data-value="tax"]').disabled);
  if(layout==='hand')h.click('[data-do="back"]');
  h.click('.face[data-value="tax"]');
  assert.match(h.find('.prompt').textContent,/treasury is empty, so Tax would return 0 coins/);
  assert(!h.find('[data-do="play"]'));
  assert(!h.find('.select-seat'));
  h.click('[data-do="back"]');
  assert(h.find('.move[data-value="loot"]'));
}
for(const season of ['summer',null])for(const revealFactions of [false,true])for(const treasuryMode of [false,true]){
  const copy=panels.ability({season,revealFactions,treasuryMode},'shrineMaiden','action');
  assert.equal(copy.includes('if available'),treasuryMode);
  assert.equal(copy.includes('within one deck'),revealFactions&&season==='summer');
}
function fixture(){
  const seat=(id,name)=>({id,name,alive:true,connected:true,influences:[],ready:true,coins:0});
  const r=g.createGame('LIVE',seat('a','Player'));
  r.players.push(seat('b','<b>Test</b>'),seat('c','Mei'),seat('d','Sora'));
  assert(g.configureShiki(r,'a',{enabled:true}).ok);
  g.startGame(r,{shuffleSeats:false});
  return r;
}
for(const lang of ['en','jp']){
  const r=fixture(),p=r.players[0],h=roomHarness(lang,lang==='jp',true);
  p.influences=['lord','shrineMaiden','assassin'];
  h.value("roomCode='LIVE'");
  const paint=()=>h.handlers.state({room:g.publicState(r),you:g.privateState(r,p.id)});
  const find=selector=>h.app.querySelector(selector);
  const sources=()=>h.app.querySelectorAll('img').map(el=>el.getAttribute('src'));
  paint();
  if(lang==='en')h.click('.face[data-value="tax"]');
  const before=sources(),prompt=find('.prompt');
  assert(before.some(src=>src.startsWith('/assets/card-backs/')));
  assert.match(find('#matchArtwork').textContent,lang==='en'?/Ink on Ivory/:/象牙色と墨/);
  h.click('#matchArtwork');
  assert.match(find('#matchArtwork').textContent,lang==='en'?/Ember/:/残り火/);
  assert.equal(find('.prompt'),prompt);
  assert.deepEqual(sources(),before.map(src=>src.replace(/^\/assets\/portraits\/(\w+)\.(jpg|png)$/,'/assets/portraits/ember/$1.webp')));
  assert.equal(new Set(sources().filter(src=>src.endsWith('.webp'))).size,8);
  if(lang==='en')h.click('[data-do="back"]');
  paint();
  assert(sources().includes('/assets/portraits/ember/assassin.webp'));
  h.click('#matchArtwork');
  assert.deepEqual(sources().filter(src=>src.includes('/portraits/')),before.filter(src=>src.includes('/portraits/')));
  assert.deepEqual(h.sent,[]);
}
{
  const r=fixture(),p=r.players[0];
  p.coins=1;p.influences=['swordsman','assassin','abbot'];
  const h=roomHarness('en',false,true),find=selector=>h.app.querySelector(selector);
  h.value("roomCode='LIVE'");
  const paint=()=>h.handlers.state({room:g.publicState(r),you:g.privateState(r,p.id)});
  paint();
  assert(!find('.identity b b'));
  assert(!find('[data-layout]'));
  {
    for(const [id,requirement] of [['hireBlade',/Requires 5 coins/],['assassinate',/Requires 3 coins/],['curse',/No opponent has 5 or more coins/]]){
      h.click('.face[data-value="'+id+'"]');
      assert.match(find('.prompt').textContent,requirement);
      assert.doesNotMatch(find('.prompt').textContent,/Choose an opponent/);
      assert(!find('.select-seat'));assert(!find('[data-do="play"]'));
      h.click('[data-do="back"]');
    }
  }
  r.treasuryMode=true;r.treasuryCoins=0;r.economyWinThreshold=16;
  const blocked=live.snapshot(g.publicState(r),g.privateState(r,p.id));
  assert(!board.select(blocked,{},'action','tax'),'no unavailable bluff from the action list');
  p.influences=['lord','shrineMaiden','assassin'];paint();
  h.click('.face[data-value="tax"]');
  assert(find('.stage.table'));
  assert.match(find('.prompt').textContent,/Tax would return 0 coins/);
  assert(!find('[data-do="play"]'));
  assert(!live.command(live.snapshot(g.publicState(r),g.privateState(r,p.id),{action:'tax'}),'play'));
  h.click('[data-do="back"]');
  h.click('.face[data-value="divinate"]');
  assert.match(find('.prompt').textContent,/Collect 1 coin if available/);
  assert.equal(find('[data-do="play"]').textContent,'Claim Shrine Maiden');
  h.click('[data-do="play"]');
  assert.deepEqual(JSON.parse(JSON.stringify(h.sent)),[['action',{action:'divinate'}]]);
  assert(g.performAction(r,'a','divinate').ok);
  for(const id of ['b','c','d'])assert(g.passChallenge(r,id).ok);
  p.commandSequence=1;paint();
  assert(find('[data-inspect="keep"]'));
  assert.equal(p.coins,1);
  const publicRoom=g.publicState(r);
  for(const id of ['b',null]){
    const other=live.snapshot(publicRoom,g.privateState(r,id));
    assert.equal(other.kind,'waiting');
    const html=views.render(other,'table');
    assert(!html.includes('data-inspect'));
    assert(!html.includes('data-draw-order'));
    assert(!html.includes('<b>Test</b>'));
    if(!id)assert(!html.includes('class="face '));
  }
}
{
  // The real home entry and the private lobby both use the normal seat,
  // handshake and startGame command. No other browser tabs are needed.
  const server=serverHarness({SHIKI_ENABLED:'true',RAILWAY_GIT_BRANCH:'main'});
  try{
    const host=server.client('one');
    const h=roomHarness('en',false,true,'?preview=lobby',false);
    assert(!h.value('exampleLobby'));
    assert.notEqual(h.value('socket.options?.autoConnect'),false);
    Object.defineProperty(Object.getPrototypeOf(h.app),'isConnected',{get(){return h.document.body.contains(this);}});
    h.context.forward=(event,data,cb)=>host.send(event,data,cb);
    h.value('socket.emit=forward');
    h.click('#playBots');
    const paint=()=>h.handlers.state(host.events.filter(e=>e.event==='state').at(-1).payload);
    paint();
    const room=server.rooms.get(h.value('roomCode'));
    assert.equal(room.status,'lobby');
    assert.equal(room.visibility,'private');
    assert.deepEqual(room.players.map(p=>p.name),['You']);
    assert.equal(h.app.querySelector('.room-name-line h1').textContent,'Your room');
    assert.equal(h.app.querySelector('.lobby-seat-detail strong').textContent,'You');
    assert.equal(h.sent.length,0);
    const timer=h.app.querySelector('#challengeTimerEnabled');
    timer.listeners.change[0]({target:{checked:false}});
    assert(host.send(...h.sent.shift()).ok);
    paint();paint();
    assert.equal(h.sent.length,0,'Updates in the solo lobby never start a match');
    assert.equal(room.players.length,1);
    h.click('#botStart');
    assert.equal(h.sent.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(h.sent[0])),['startGame',{bots:3}]);
    assert(host.send(...h.sent.shift()).ok);
    paint();
    assert.equal(room.challengeTimerEnabled,false);
    assert.equal(room.players.filter(p=>p.bot).length,3);
    assert.equal(h.app.querySelectorAll('.stage.table .seat').length,4);
    h.click('.move[data-value="intrigue"]');
    const target=h.app.querySelector('.select-seat').dataset.value;
    h.click('.select-seat');
    assert(h.app.querySelector('.stage.table'));
    h.click('[data-do="play"]');
    assert.deepEqual(JSON.parse(JSON.stringify(h.sent[0])),['action',{action:'intrigue',targetId:target}]);
    assert(host.send(...h.sent.shift()).ok);
    paint();
    assert(h.app.querySelector('.prompt-waiting'));
    assert(!h.app.querySelector('[data-challenge]'));
  }finally{server.close();}
}
console.log('Live room, private solo lobby and explicit bot start, private decisions, Table selection, disabled roles and Divine passed.');

{
  const r=fixture(),[actor,target,other]=r.players;
  actor.coins=7;target.coins=6;
  const h=roomHarness('en',false,true);
  h.value("roomCode='LIVE'");
  assert(g.performAction(r,actor.id,'assassinate',target.id).ok);
  const paint=p=>h.handlers.state({room:g.publicState(r),you:g.privateState(r,p.id)});
  paint(other);assert.equal(h.app.querySelector('[data-pass]').textContent,'Pass');
  assert(!h.app.querySelector('[data-open-counter]'));
  paint(target);assert.equal(h.app.querySelector('[data-pass]').textContent,'Pass');
  assert.equal(h.app.querySelector('[data-open-counter]').textContent,'Counter');
  h.click('[data-pass]');assert.equal(h.sent.pop()[0],'passChallenge');
  for(const p of r.players.slice(1))assert(g.passChallenge(r,p.id).ok);
  assert.equal(r.pending.kind,'counterOffer');
  assert(g.chooseCounter(r,target.id,'assassin').ok);paint(actor);
  assert.equal(h.app.querySelector('[data-pass]').textContent,'Pass');
  h.handlers.state({room:g.publicState(r),you:null});
  assert(!h.app.querySelector('[data-reaction-toggle]'));
}

{
  const r=fixture(),[actor,target]=r.players;
  actor.coins=7;
  assert(g.performAction(r,actor.id,'hireBlade',target.id).ok);
  const markup=panels.challenge({room:g.publicState(r),you:g.privateState(r,target.id)});
  assert(markup.includes('data-pass>Pass</button>'),'Contract has no counter');
}

// A late reply must release the request without replacing the prompt or
// pausing the current animation. A subsequent notice gets its own lifetime.
for(const control of ['[data-pass]','[data-open-counter]']){
  const r=fixture(),[actor,target]=r.players;
  actor.coins=7;
  r.challengeTimerEnabled=false;
  assert(g.performAction(r,actor.id,'assassinate',target.id).ok);
  const h=roomHarness('en',false,true),timers=new Map();
  let serial=0;
  h.context.setTimeout=(fn,delay)=>{timers.set(++serial,{fn,delay});return serial;};
  h.context.clearTimeout=id=>timers.delete(id);
  h.value("roomCode='LIVE'");
  h.handlers.state({room:g.publicState(r),you:g.privateState(r,target.id)});
  const board=h.app.querySelector('#preview'),prompt=h.app.querySelector('.prompt');
  h.click(control);
  assert(board.inert);
  const label=h.app.querySelector('#liveNotice');
  const message='This decision is no longer available.';
  h.handlers.notice({message});
  assert(!board.inert&&!label.hidden);
  assert.equal(label.getAttribute('role'),'status');
  assert.equal(label.textContent,message);
  const first=serial;
  h.handlers.notice({message:'The challenge window has expired.'});
  assert(!timers.has(first));
  assert.equal(timers.get(serial).delay,3000);
  timers.get(serial).fn();
  assert(label.hidden);
  assert.equal(h.app.querySelector('.prompt'),prompt);
  assert.equal(h.sent.length,1);
}
