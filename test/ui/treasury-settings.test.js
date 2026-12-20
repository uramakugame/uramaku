'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),i18n=require('../../shared/i18n'),{harness}=require('../tutorial/browser-harness');
const app=fs.readFileSync(require.resolve('../../public/js/app.js'),'utf8');
const source=app.slice(app.indexOf('function lobbyStartingCoins('),app.indexOf('function kickEligible('));
const game=require('../../shared/game'),guide=require('../../public/js/components/guide');
for(const lang of ['en','jp'])for(const setup of [{enabled:false},{enabled:true,handSize:2},{enabled:true}]){
 const r=game.createGame('COIN',{id:'a',name:'Akira',influences:[]});
 r.players.push({id:'b',name:'Mei',influences:[]});
 assert(game.configureShiki(r,'a',setup).ok);
 const large=r.handSize===3;
 const choices=large?[7,8,9]:[5,6,7];
 const t=(key,params)=>i18n.get(key,lang,params);
 const error=large?'invalidThreeSupply':'treasurySupplyInvalid';
 assert.equal(i18n.translate(i18n.get(error,'en'),lang),t(error));
 assert(t('challengeDurationHint').includes(lang==='jp'?'10〜60':'10–60'));
 for(const supply of choices)for(const owner of [false,true]){
  assert(game.configureTreasuryMode(r,'a',{enabled:true,coinsPerPlayer:supply}).ok);
  const h=harness(lang),sent=[],state=game.publicState(r);
  const ctx={state,window:h.window,t,esc:String,send:(...data)=>sent.push(data),document:h.document};
  vm.createContext(ctx);vm.runInContext(source,ctx);
  h.app.innerHTML=ctx.treasurySettingsMarkup(owner);
  const select=h.app.querySelector('#treasuryCoinsPerPlayer');
  assert(select);assert.equal(select.disabled,!owner);
  assert.deepEqual(select.querySelectorAll('option').map(o=>o.getAttribute('value')),choices.map(String));
  assert.equal(select.querySelector('[selected]').getAttribute('value'),String(supply));
  assert(h.app.innerHTML.includes(t('treasurySupplyLabel')));
  const coins=large?t('guideCoins',{count:2}):t('guideOneCoin');
  const [low,middle,high]=choices;
  assert(h.app.textContent.includes(t('treasurySupplyHelp',{low,middle,high,coins})));
  const riot=guide.content(state,lang,'riot');
  assert(riot.includes(t('guideRiotSupply',{count:supply,coins})));
  assert(riot.includes(t('guideWealthTable',large?{two:12,three:14,more:16}:{two:10,three:12,more:14})));
  assert(guide.content(state,lang,'howto').includes(t('guideHandText',{count:r.handSize,coins})));
  if(owner){
   vm.runInContext(app.split('\n').find(line=>line.includes("getElementById('treasuryCoinsPerPlayer')?.addEventListener")),ctx);
   select.listeners.change[0]({target:{value:String(supply)}});
   assert.deepEqual(JSON.parse(JSON.stringify(sent)),[['setTreasuryMode',{coinsPerPlayer:supply}]]);
  }
  delete state.treasuryCoinsPerPlayer;
  h.app.innerHTML=ctx.treasurySettingsMarkup(owner);
  assert.equal(h.app.querySelector('[selected]').getAttribute('value'),String(choices[0]));
  state.treasuryMode=false;assert.equal(ctx.treasurySettingsMarkup(owner),'');
 }
}
{
 // An already-dealt game restored from the old five-coin Shiki rules.
 const {snapshot}=require('../../public/layouts/live'),{render}=require('../../public/layouts/views');
 const r=game.createGame('RIOT',{id:'a',name:'Akira'});
 r.players.push({id:'b',name:'Mei'});
 assert(game.configureShiki(r,'a',{enabled:true,seasons:false}).ok);
 assert(game.configureTreasuryMode(r,'a',{enabled:true}).ok);
 game.startGame(r);
 delete r.startingCoins;
 Object.assign(r,{treasuryCoinsPerPlayer:5,totalCoins:10,treasuryCoins:5});
 const room=game.publicState(r);
 assert.deepEqual(game.wealthShortfall(room),{total:10,goal:12});
 for(const lang of ['en','jp']){
  assert(guide.content(room,lang,'riot').includes(i18n.get('wealthShortfall',lang,{total:10,goal:12})));
  assert(guide.content(room,lang,'howto').includes(i18n.get('guideGoal',lang)));
 }
 assert(render(snapshot(room,null),'table').includes('Elimination only'));
 assert.equal(game.wealthShortfall({...room,totalCoins:12}),null);
}
console.log('Classic and Shiki Riot selectors in both languages, exact options, saved selection, owner-only disabled state, numeric socket command, hidden when off, matching 10–60s guide copy passed.');
