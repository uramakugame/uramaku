'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const i18n=require('../../shared/i18n'),game=require('../../server/game');
const browser=require('../helpers/browser-room-harness'),guide=require('../../public/js/components/guide');
const app=fs.readFileSync(require.resolve('../../public/js/app.js'),'utf8');
const seat=id=>({id,name:id,alive:true,connected:true,ready:true,coins:0,influences:[]});
const setup=(code='TEST')=>{
 const r=game.createGame(code,seat('a'));r.players.push(seat('b'));return r;
};
for(const lang of ['en','jp']){
 for(const shiki of [false,true])for(const seasons of shiki?[false,true]:[false])for(const factions of [false,true])for(const riot of [false,true]){
   const r=setup();
   assert(game.configureShiki(r,'a',{enabled:shiki,seasons}).ok);
   r.revealFactions=factions;r.treasuryMode=riot;
   const room=game.publicState(r);
   const expected=['actions','howto',...(seasons?['seasons']:[]),...(factions?['factions']:[]),...(riot?['riot']:[])];
   assert.deepEqual(guide.tabs(room),expected);
   for(const id of expected)assert.doesNotMatch(guide.content(room,lang,id),/undefined|NaN|guide[A-Z]/);
   const actions=guide.content(room,lang,'actions');
   assert.equal(actions.split('data-guide-role=').length-1,shiki?8:6);
   for(const key of ['earn','purge'])assert(actions.includes(i18n.action(key,lang)));
   assert(actions.includes(i18n.get('incomeBase',lang)));
   for(const key of ['loot','overthrow']){
     assert(!actions.includes(i18n.action(key,lang)));
     assert.equal(guide.content(room,lang,'riot').includes(i18n.action(key,lang)),riot);
   }
   assert.equal((guide.content(room,lang).match(/<li>/g)||[]).length,5);
   assert(guide.content(room,lang).includes(i18n.get('passCounterChoice',lang)));
 }
}
for(const excluded of game.SHIKI_PAIRS){
 const r=setup(),cast=Object.keys(game.ROLES).filter(id=>!excluded.includes(id));
 assert(game.configureShiki(r,'a',{enabled:true,seasons:true,handSize:2,cast}).ok);
 r.treasuryMode=r.revealFactions=true;
 for(r.roundNumber=1;r.roundNumber<=4;r.roundNumber++){
   const room=game.publicState(r);
   const actions=guide.content(room,'en','actions');
   const all=guide.tabs(room).map(t=>guide.content(room,'en',t)).join(' ');
   for(const id of excluded){
     const {action,counter,name}=game.ROLES[id];
     for(const term of [action,counter,name])assert(!all.includes(term),term+' excluded');
   }
   for(const id of cast)assert(actions.includes('data-guide-role="'+id+'"'));
 }
}
const h=browser('en',false,true),r=setup('LIVE');
const paint=()=>h.paint(game.publicState(r),game.privateState(r,'a'));
const el=x=>h.document.querySelector(x);
const click=selector=>{assert(el(selector),selector);el(selector).click();};
const page=()=>el('#guide-page').dataset.page;
paint();click('#lobbyRulesButton');assert.equal(page(),'howto');
assert.deepEqual(h.document.querySelectorAll('[role="tab"]').map(b=>b.dataset.tab),['actions','howto']);
r.treasuryMode=true;paint();click('#guide-riot');assert.equal(page(),'riot');
r.treasuryMode=false;paint();assert(!el('#guide-riot'));assert.equal(page(),'howto');
assert(game.configureShiki(r,'a',{enabled:true,seasons:true}).ok);
r.treasuryMode=true;paint();
click('#guide-actions');click('#closeRules');click('#lobbyRulesButton');assert.equal(page(),'actions');
game.startGame(r);
h.handlers.state({room:game.publicState(r),you:game.privateState(r,'a')});
assert(!el('#rulesReferenceOverlay'));
assert.equal(el('#matchRules').textContent,'How to Play');
click('#matchRules');assert.equal(page(),'howto');
assert.match(el('#guide-page').textContent,/12 coins/);
click('#guide-seasons');assert(el('.guide-season[aria-current="true"]'));
click('#closeRules');click('#matchRules');assert.equal(page(),'seasons');
el('#guide-seasons').onkeydown({key:'Home',preventDefault(){}});
assert.equal(page(),'actions');assert.match(el('#guide-page').textContent,/Collect 3 coins/);
r.roundNumber=3;paint();assert.match(el('#guide-page').textContent,/Pay 6 coins/);
click('#guide-riot');assert.match(el('#guide-page').textContent,/Pay 4 coins/);
r.roundNumber=4;paint();assert.match(el('#guide-page').textContent,/up to 2 coins/);
el('#rulesReferenceOverlay').oncancel({preventDefault(){}});
assert(!el('#rulesReferenceOverlay'));
click('#matchRules');assert.equal(page(),'riot');
r.status='finished';paint();assert(!el('#rulesReferenceOverlay'));
const lobby=app.slice(app.indexOf(" if(state.status==='lobby'){"),app.indexOf(" const roomControls="));
const header=lobby.slice(lobby.indexOf('class="lobby-intro"'),lobby.indexOf('class="lobby-panels"'));
assert(header.includes('class="lobby-intro-tools"'));assert(header.indexOf('${languageToggleMarkup()}')<header.indexOf('id="exitRoom"'),'Language control is immediately before Leave room');
const tools=lobby.slice(lobby.indexOf('class="lobby-roster-tools"'),lobby.indexOf('class="lobby-roster"'));
assert(!tools.includes('languageToggleMarkup'),'The old roster language control is removed');
assert(lobby.includes('min="10" max="60"'));assert(lobby.includes('state.challengeDurationSeconds??15'));
const css=fs.readFileSync(require.resolve('../../public/css/game.css'),'utf8');assert(css.includes('.lobby-intro-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}'));
for(const lang of ['en','jp'])assert(i18n.get('challengeDurationHint',lang).includes('15'));
console.log('Guide tabs, both languages, active roles, live season updates, keyboard controls and tab memory passed.');
