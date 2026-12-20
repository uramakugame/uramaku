'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),i18n=require('../../shared/i18n'),{harness}=require('../tutorial/browser-harness');
const app=fs.readFileSync(require.resolve('../../public/js/app.js'),'utf8');
const source=app.slice(app.indexOf('function treasurySettingsMarkup('),app.indexOf('function kickEligible('));
for(const lang of ['en','jp'])for(const shiki of [false,true])for(const supply of shiki?[5,6,7,8,9]:[5,6,7])for(const owner of [false,true]){
 const h=harness(lang),sent=[],state={shiki,treasuryMode:true,treasuryCoinsPerPlayer:supply,players:[{},{}]},ctx={state,window:h.window,t:(key,params)=>i18n.get(key,lang,params),esc:String,send:(...data)=>sent.push(data),document:h.document};vm.createContext(ctx);vm.runInContext(source,ctx);
 h.app.innerHTML=ctx.treasurySettingsMarkup(owner);const select=h.app.querySelector('#treasuryCoinsPerPlayer');assert(select);assert.equal(select.disabled,!owner);assert.deepEqual(select.querySelectorAll('option').map(o=>o.getAttribute('value')),shiki?['5','6','7','8','9']:['5','6','7']);assert.equal(select.querySelector('[selected]').getAttribute('value'),String(supply));assert(h.app.innerHTML.includes(i18n.get('treasurySupplyLabel',lang)));

 assert.equal(h.app.textContent.includes(i18n.get('wealthShortfall',lang,{total:10,goal:12})),shiki&&supply===5);
 if(owner){vm.runInContext(app.split('\n').find(line=>line.includes("getElementById('treasuryCoinsPerPlayer')?.addEventListener")),ctx);select.listeners.change[0]({target:{value:String(supply)}});assert.deepEqual(JSON.parse(JSON.stringify(sent)),[['setTreasuryMode',{coinsPerPlayer:supply}]]);}
 delete state.treasuryCoinsPerPlayer;
 h.app.innerHTML=ctx.treasurySettingsMarkup(owner);
 assert.equal(h.app.querySelector('[selected]').getAttribute('value'),shiki?'7':'5');
 state.treasuryMode=false;assert.equal(ctx.treasurySettingsMarkup(owner),'');
 assert(i18n.get('challengeDurationHint',lang).includes(lang==='jp'?'10〜60':'10–60'));assert.equal(i18n.translate('Treasury coin supply must be 5, 6 or 7 coins per player.',lang),i18n.get('treasurySupplyInvalid',lang));
 assert(h.app.textContent.includes(i18n.get(shiki?'shikiSupply':'treasurySupplyHelp',lang)));
}
{
 const game=require('../../shared/game'),guide=require('../../public/js/components/guide');
 const {snapshot}=require('../../public/layouts/live'),{render}=require('../../public/layouts/views');
 const r=game.createGame('RIOT',{id:'a',name:'Akira'});
 r.players.push({id:'b',name:'Mei'});
 game.configureShiki(r,'a',{enabled:true});
 game.configureTreasuryMode(r,'a',{enabled:true,coinsPerPlayer:5});
 game.startGame(r);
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
