'use strict';
const assert=require('node:assert/strict'),{harness}=require('../tutorial/browser-harness');
for(const lang of ['en','jp']){
 const h=harness(lang),presets=h.window.URAMAKU_REACTIONS,api=h.window.URAMAKU_PLAYER_REACTIONS,host=h.document.createElement('main');h.document.body.appendChild(host);
 let now=10000,language=lang,room={code:'BUB1',status:'playing',players:[{id:'a',name:'A'},{id:'b',name:'B'}]},you={id:'a'};const timers=[],sent=[],handlers={},errors=[];h.context.Date={now:()=>now};h.context.setTimeout=(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer;};h.context.clearTimeout=t=>{if(t)t.canceled=true;};
 const socket={connected:true,on:(event,handler)=>handlers[event]=handler,timeout(){return{emit(event,data,callback){sent.push({event,data,callback});}}}};
 const session=api.install({container:host,socket,getRoom:()=>room,getYou:()=>you,getLanguage:()=>language,clock:()=>now+5000,report:error=>errors.push(error)});assert.equal(api.install({container:host}),session,'Repeated installation uses one listener lifecycle');
 function paint(){host.innerHTML=api.controls({room,you,lang:language})+'<div class="player" data-player-id="a"></div><div class="player" data-player-id="b"></div>';session.sync();}
 paint();host.querySelector('[data-reaction-toggle]').click();assert(!host.querySelector('.reaction-menu').hidden);assert.equal(host.querySelectorAll('[data-reaction]').length,6);host.querySelector('[data-reaction="thinking"]').click();assert.equal(sent.length,1);assert.equal(sent[0].event,'reaction');assert.equal(sent[0].data.reaction,'thinking');assert(host.querySelector('[data-reaction-toggle]').disabled);assert.equal(h.document.body.querySelectorAll('.player-reaction-bubble').length,0,'Live bubbles await the server broadcast');sent[0].callback(null,{ok:true});
 const event={roomCode:'BUB1',playerId:'a',reaction:'thinking',expiresAt:now+5000+presets.duration};handlers.reaction(event);const bubble=h.document.body.querySelector('.player-reaction-bubble');assert(bubble);assert.equal(bubble.textContent,h.window.URAMAKU_I18N.get('reactionThinking',lang));assert.equal(h.window.URAMAKU_PRESENTATION.busy(h.app),false,'Bubbles do not hold game presentation');
 handlers.reaction(event);assert.equal(h.document.body.querySelectorAll('.player-reaction-bubble').length,1);paint();assert.equal(h.document.body.querySelector('.player-reaction-bubble'),bubble,'Rendering preserves the same bubble/lifetime');language=lang==='en'?'jp':'en';paint();assert.equal(bubble.textContent,h.window.URAMAKU_I18N.get('reactionThinking',language));
 for(const bad of [{...event,roomCode:'NOPE'},{...event,playerId:'unknown'},{...event,reaction:'<img onerror=x>'},{...event,expiresAt:now+4999}])handlers.reaction(bad);assert.equal(h.document.body.querySelectorAll('.player-reaction-bubble').length,1);
 now+=presets.duration;session.sync();assert.equal(h.document.body.querySelectorAll('.player-reaction-bubble').length,0);assert(host.querySelector('[data-reaction-toggle]').disabled);now+=presets.cooldown-presets.duration;session.sync();assert(!host.querySelector('[data-reaction-toggle]').disabled);
 host.querySelector('[data-reaction-toggle]').click();host.querySelector('.reaction-menu').onkeydown({key:'Escape'});assert(host.querySelector('.reaction-menu').hidden);assert.equal(h.document.activeElement,host.querySelector('[data-reaction-toggle]'));
 h.window.innerWidth=240;h.window.innerHeight=500;handlers.reaction({roomCode:'BUB1',playerId:'b',reaction:'bold',expiresAt:now+5000+presets.duration});const narrow=h.document.body.querySelector('.player-reaction-bubble');assert(narrow);assert(parseFloat(narrow.style.left)>=12);assert(parseFloat(narrow.style.left)+parseFloat(narrow.style.width)<=228);
 you=null;paint();assert(!host.querySelector('[data-reaction-toggle]'));assert(h.document.body.querySelector('.player-reaction-bubble'),'Spectators can receive reactions');you={id:'a'};socket.connected=false;paint();assert(host.querySelector('[data-reaction-toggle]').disabled);socket.connected=true;
 room={...room,code:'NEW2'};paint();assert.equal(h.document.body.querySelectorAll('.player-reaction-bubble').length,0);assert.equal(errors.length,0);
 // Local welcome previews are explicit; live waiting lobbies retain no React.
 const welcome=harness(lang),untouched=welcome.state();assert(welcome.app.querySelector('[data-reaction-toggle]'));welcome.click('[data-reaction-toggle]');welcome.click('[data-reaction="wellPlayed"]');assert(welcome.document.body.querySelector('.player-reaction-bubble'));assert.deepEqual(welcome.state(),untouched);assert.equal(welcome.value('tutorialStarted'),false);assert(welcome.app.querySelector('#startTutorial'));
 assert.equal(api.controls({room:{...room,status:'lobby'},you,lang}), '');assert.equal(api.controls({room:{...room,status:'lobby'},you:null,lang,preview:true}),'');
 // The tutorial uses exactly the same menu with a local-only preview.
 const preview=harness(lang);preview.click('#startTutorial');preview.value("while(tutorial.step.id!=='first-tax')handle(tutorial.step.input)");const before=preview.state();preview.click('[data-reaction-toggle]');preview.click('[data-reaction="suspicious"]');assert.equal(preview.document.body.querySelector('.player-reaction-bubble').textContent,preview.window.URAMAKU_I18N.get('reactionSuspicious',lang));assert.deepEqual(preview.state(),before);preview.click('#backStep');assert(!preview.document.body.querySelector('.player-reaction-bubble'));
}
console.log('Six bilingual preset controls/bubbles, server-confirmed display, exact expiry/cooldown, one bubble per player, responsive anchoring, spectator receive-only behavior, language/rerender survival, Escape, navigation and shared tutorial preview passed.');

// Use measured bounds, including the leftward rotation, with the host and
// other players on opposite sides of the board. A loss keeps the same anchor.
for(const size of [2,3]){
 const h=harness('en'),room={code:'SHOW',matchNumber:1,status:'playing',players:[{id:'a'},{id:'b'}]};
 const container=h.document.createElement('main');h.document.body.appendChild(container);
 const seat=h.document.createElement('div');seat.id='liveBoard';container.appendChild(seat);
 const session=h.window.URAMAKU_PLAYER_REACTIONS.install({container,getRoom:()=>room,getYou:()=>({id:'a'}),getLanguage:()=>'en',clock:()=>1});
 const box=(left,top,width,height)=>()=>({left,top,width,height,right:left+width,bottom:top+height});
 for(let lost=0;lost<size;lost++){
  const x=size===2?510:420;
  seat.innerHTML='<div class="stage"><div class="prompt"></div><article data-seat="a"><div class="own-hand"><div class="cards">'+
   '<button></button>'.repeat(size-lost)+'<div class="lost"></div>'.repeat(lost)+'</div><button data-reaction-toggle></button></div><div class="identity"></div></article><article data-seat="b"></article></div>';
  const cards=seat.querySelector('.cards'),toggle=seat.querySelector('[data-reaction-toggle]');
  toggle.getBoundingClientRect=box(x+size*120+9,494,40,40);
  cards.getBoundingClientRect=box(x,500,size*120,170);
  cards.children[0].getBoundingClientRect=box(x-10,496,126,174);
  h.window.innerWidth=1300;
  session.receive({playerId:'a',reaction:'bold',expiresAt:5000,roomCode:'SHOW'});
  const bubble=h.document.querySelector('.player-reaction-bubble');
  Object.defineProperty(bubble,'offsetHeight',{configurable:true,get:()=>bubble.classList.contains('bubble-compact')?28:36});
  function aligned(){
   const button=toggle.getBoundingClientRect();
   assert.equal(parseFloat(bubble.style.top)+bubble.offsetHeight/2,button.top+button.height/2);
  }
  for(const season of ['spring','summer','fall','winter',null]){
   room.season=season;room.seasons=!!season;session.sync();
   assert.equal(bubble.getAttribute('data-season')||null,season);
   assert(parseFloat(bubble.style.left)+parseFloat(bubble.style.width)<x-10);
   assert(bubble.classList.contains('bubble-left'));aligned();
  }
  h.window.innerWidth=375;cards.getBoundingClientRect=box(42,510,291,150);
  cards.children[0].getBoundingClientRect=box(34,504,102,155);
  toggle.getBoundingClientRect=box(326,504,36,36);
  session.sync();assert(bubble.classList.contains('bubble-compact'));aligned();
  assert(parseFloat(bubble.style.left)>=0&&parseFloat(bubble.style.left)<34);
  assert(parseFloat(bubble.style.left)+parseFloat(bubble.style.width)<136);
  cards.getBoundingClientRect=box(117,510,158,150);
  cards.children[0].getBoundingClientRect=box(108,504,82,155);
  session.sync();
  assert(bubble.classList.contains('bubble-left'));
  assert(parseFloat(bubble.style.left)+parseFloat(bubble.style.width)<108);aligned();
 }
 session.reset();
}

// A new live snapshot can arrive while the old season's outcome is still
// visible. Exercise both an existing bubble and a new one during that pause.
const game=require('../../shared/game'),browser=require('../helpers/browser-room-harness');
const pace=require('../../shared/solo-pace');
for(const round of [1,2,3,4]){
 const r=game.createGame('TEST',{id:'a',name:'You'});
 r.players.push({id:'b',name:'Mei',bot:true});
 assert(game.configureShiki(r,'a',{enabled:true}).ok);
 game.startGame(r,{shuffleSeats:false});
 r.roundNumber=round;
 assert(game.performAction(r,'a','earn').ok);
 const h=browser('en',false,true),timers=new Map();
 h.value(require('node:fs').readFileSync(require.resolve('../../public/js/audio.js'),'utf8'));
 h.window.UramakuAudio.renderToggle();
 h.context.setTimeout=(fn,ms)=>{timers.set(ms,fn);return ms;};
 h.context.clearTimeout=ms=>timers.delete(ms);
 h.value("roomCode='TEST'");
 const paint=()=>h.handlers.state({room:game.publicState(r),you:game.privateState(r,'a')});
 const react=playerId=>h.handlers.reaction({roomCode:'TEST',playerId,reaction:'bold',expiresAt:Date.now()+3800});
 function check(season){
  assert.equal(h.app.querySelector('.stage').getAttribute('data-season'),season);
  assert.equal(h.app.querySelector('#uramakuSoundControls').getAttribute('data-season'),season);
  const bubbles=h.document.querySelectorAll('[data-player-reaction]');
  assert.equal(bubbles.length,2);
  for(const bubble of bubbles)assert.equal(bubble.getAttribute('data-season'),season);
 }
 paint();react('a');
 const before=game.publicState(r).season;
 assert(game.performAction(r,'b','earn').ok);
 const after=game.publicState(r).season;
 assert.notEqual(before,after);
 paint();react('b');check(before);
 timers.get(pace.handoff)();check(after);
 h.value('liveMatch.clear()');
 assert(!h.document.getElementById('uramakuSoundControls').getAttribute('data-season'));
}
console.log('Both live reaction bubbles follow the visible table across all four season changes.');
