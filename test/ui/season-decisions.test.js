'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const i18n=require('../../shared/i18n');
const panels=require('../../public/js/components/game-panels');
const browser=require('../helpers/browser-room-harness');
const preview=require('../helpers/preview-harness');
const {create}=require('../../public/layouts/scenes');
const {render}=require('../../public/layouts/views');

// The multiplayer entry point loads fewer scripts than the practice boards.
// Verify the browser-side dependencies in the order the live page uses.
{
  const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
  const root=path.resolve(__dirname,'../..'),context=vm.createContext({window:{}});
  const page=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
  for(const [,url] of page.matchAll(/<script src="([^"?]+)/g)){
    if(!/\/(i18n|roles|game|action-assets|game-feedback|role-cards|game-panels)\.js$/.test(url))continue;
    const file=path.join(root,url.startsWith('/shared/')?'':'public',url);
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  const live=context.window.URAMAKU_PANELS;
  const v=create('privacy',4,{seasons:true}).snapshot();
  assert(live.actions(v).includes('Spring'));
  assert(live.seasonNote(v.room).includes('Gossip'));
}

const seasonal={
  spring:['income','tax','intrigue','gossip'],
  summer:['earn','divinate','curse','renounce'],
  fall:['hireBlade','assassinate','hireGuard','purge','overthrow'],
  winter:['income','loot','extort','enforce','summon']
};
for(const lang of ['en','jp']){
  const h=browser(lang);
  for(const [season,ids] of Object.entries(seasonal)){
    const {room}=create('turn',4,{seasons:true,season}).snapshot();
    for(const revealFactions of [false,true]){
      const divine=panels.ability({...room,revealFactions,treasuryMode:true},'shrineMaiden','action',lang);
      assert(divine.startsWith(i18n.get('divineRiotCoin',lang)),divine);
      assert.equal(divine.includes(lang==='jp'?'同じ山札':'within one deck'),season==='summer'&&revealFactions);
    }
    for(const id of new Set(Object.values(seasonal).flat())){
      const note=panels.seasonNote(room,id,lang);
      assert.equal(!!note,ids.includes(id),season+'/'+id);
      if(note){
        assert(note.includes(i18n.get(season,lang)));
        assert(!note.match(/undefined|NaN|\{count\}|note[A-Z]/));
      }
    }
    for(const [role,meta] of Object.entries(game.ROLES)){
      const changed=[meta.actionId,meta.counterId].some(id=>ids.includes(id));
      assert.equal(panels.roleHint(room,role,lang).includes(i18n.get(season,lang)+' · '),changed);
    }
    const [scene,action,role]={
      spring:['privacy','intrigue','courtesan'],summer:['curse','curse','abbot'],
      fall:['counter','assassinate','swordsman'],winter:['protect','extort','magistrate']
    }[season];
    const model=create(scene,4,{seasons:true,season});
    const v=model.snapshot(),counterId=game.ROLES[role].counterId;
    h.paint(v.room,v.you);
    const note=h.app.querySelector('.season-note').textContent;
    for(const id of [action,counterId])assert(note.includes(panels.change(v.room,id,lang)),id);
    const counter={...v.room,pending:{kind:'counterClaim',action,role,counterRole:role,claimantId:'mei',targetId:'you',stage:'challenge'}};
    const copy=panels.challenge({room:counter,you:v.you,lang});
    assert(copy.includes('class="decision-question">'+i18n.action(counterId,lang)+'</p>'));
    assert(copy.includes('data-challenge>'+i18n.get('challengeChoice',lang)+'</button>'));
    assert(panels.seasonNote(counter,null,lang).includes(panels.change(v.room,counterId,lang)));
  }
  for(const spring of [false,true]){
    const model=create('intrigue',4,{shiki:true,seasons:spring});
    const {room,you}=model.snapshot();
    h.paint(room,you);
    assert.equal(!!h.app.querySelector('[data-counter="concealAll"]'),!spring);
    assert.equal(!!h.app.querySelector('.season-note'),spring);
    assert(h.app.querySelector('[data-counter="keepTwo"]'));
    assert(h.app.querySelector('[data-counter="keepOne"]'));
    const poor=panels.information({room,you:{...you,coins:1,informationChoice:{...you.informationChoice,maxHide:1}},lang});
    assert(poor.includes('data-counter="keepTwo" disabled'));
    assert.equal(poor.includes('data-counter="concealAll"'),!spring);
    if(spring)assert.throws(()=>model.dispatch('counter','concealAll'),/Invalid Intrigue response/);
    model.dispatch('counter','keepTwo');
    model.dispatch('card',2);
    const part=model.snapshot();
    assert.equal(part.kind,'information');
    assert.deepEqual(part.you.selectedSlots,[2]);
    assert.equal(part.you.coins,5);
    model.dispatch('card',0);
    assert.equal(model.snapshot().kind,'done');
  }
}
for(const layout of ['table','hand']){
  const h=preview('?layout='+layout+'&scene=privacy&seats=6&modes=shiki,seasons&season=spring');
  assert(h.find('.season-note').textContent.includes('Gossip'));
  h.click('[data-decline]');
  assert(!h.find('[data-counter="concealAll"]'));
  h.click('[data-counter="keepTwo"]');
  assert(h.find('.prompt-information').textContent.includes('Choose 2 influences'));
  const card=i=>h.click('[data-do="card"][data-value="'+i+'"]');
  card(0);
  assert(h.find('.prompt-information').textContent.includes('Choose 1 more influence'));
  assert(h.find('.selected-card').textContent.includes('Deselect'));
  card(0);
  assert(!h.find('.selected-card'));
  assert(h.find('.prompt-information').textContent.includes('Choose 2 influences'));
  card(2);card(1);
  assert(h.find('.prompt-done'));
  h.scene('gossip');
  card(1);assert(h.find('.prompt-gossip'));
  card(1);assert(h.find('.prompt-gossip').textContent.includes('Choose 2 influences'));
  card(0);card(2);assert(h.find('.prompt-look'));
  h.select('#season','summer');h.scene('curse');h.click('[data-counter="abbot"]');
  assert(h.find('.season-note').textContent.includes('privately'));
  h.select('#season','winter');h.scene('protect');
  assert(h.find('.season-note').textContent.includes('Enforce requires 3'));
  h.select('#season','fall');h.scene('counter');
  assert(h.find('.season-note').textContent.includes('Retaliate costs 4'));
  h.click('[data-mode="seasons"]');
  assert(!h.find('.season-note'));assert(h.find('.expanded'));
  const noSeasons=create('turn',4,{shiki:true}).snapshot();
  assert(!render(noSeasons,layout).includes('season-note'));
}
console.log('Season effects, counters, challenge titles and legal Spring concealment passed in the lobby client, Table and Hand.');
