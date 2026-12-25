'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const i18n=require('../../shared/i18n');
const panels=require('../../public/js/components/game-panels');
const guide=require('../../public/js/components/guide');

const r=game.createGame('TEXT',{id:'p',name:'Player',influences:[]});
assert(game.configureShiki(r,'p',{enabled:true,seasons:true}).ok);
Object.assign(r,{status:'playing',treasuryMode:true,treasuryCoins:0,revealFactions:true});
const [spring,summer,fall,winter]=[1,2,3,4].map(roundNumber=>game.publicState({...r,roundNumber}));
const both=(room,id,type)=>['en','jp'].map(lang=>panels.ability(room,id,type,lang));

// These descriptions use a payment distinct from a threshold, a counter
// cost, and a conditional reward that must not alter the number inspected.
assert.deepEqual(both(summer,'abbot','action'),[
 'Choose an opponent with 5+ coins. They choose to pay 3 coins to the treasury or lose 1 influence.',
 '5コイン以上持つ相手を選ぶ。相手は宝庫に3コイン支払うか、影響力を1枚失う。']);
assert.deepEqual(both(fall,'swordsman','counter'),[
 'Pay 4 coins. Block Assassinate. The attacker loses 1 influence.',
 '4コインを支払う。暗殺を阻止する。攻撃者は影響力カード1枚を失う。']);
assert.deepEqual(both(winter,'magistrate','counter'),[
 'Block Extort. The attacker chooses to pay you 3 coins or lose 1 influence.',
 '恐喝を阻止する。攻撃者はあなたに3コイン支払うか、影響力カード1枚を失う。']);
assert.deepEqual(both(summer,'shrineMaiden','action'),[
 'Collect 1 coin if available. Privately inspect 2 cards. Reorder only within one deck.',
 '宝庫にあれば1コインを得て2枚を確認。同じ山札なら順番を選んで戻す。']);

// Use distinct nonstandard snapshot values so coincidentally correct
// hardcoded seasons, costs or numbers embedded in prose cannot pass.
spring.riot=false;
Object.assign(spring.rules,{tax:8,gossip:3});
Object.assign(summer.rules,{earn:4,curse:12,divinate:3});
Object.assign(fall.rules.costs,{assassinate:1,hireBlade:8,hireGuard:9,purge:10,overthrow:11});
Object.assign(winter.rules,{summon:4,enforce:13,extort:14,loot:3});
for(const lang of ['en','jp']){
 const numbers=copy=>copy.match(/\d+/g).map(Number);
 const effect=(room,id,type='action')=>numbers(panels.ability(room,id,type,lang));
 assert.deepEqual(effect(spring,'lord'),[8]);
 assert.deepEqual(effect(spring,'courtesan','counter'),[3,1,1]);
 assert.deepEqual(effect(summer,'abbot'),[game.CURSE_MIN_COINS,12,1]);
 assert.deepEqual(effect(summer,'shrineMaiden'),[1,3]);
 assert.deepEqual(effect(fall,'swordsman'),[8,1]);
 assert.deepEqual(effect(fall,'swordsman','counter'),[9,1]);
 assert.deepEqual(effect(fall,'assassin'),[1,1]);
 assert.deepEqual(effect(winter,'magistrate'),[4,4]);
 assert.deepEqual(effect(winter,'magistrate','counter'),[13,1]);
 assert.deepEqual(effect(winter,'kingpin'),lang==='jp'?[1,14]:[14]);
 for(const [room,id,count] of [[summer,'earn',4],[fall,'purge',10],[fall,'overthrow',11],[winter,'loot',3]]){
  assert(panels.generalHint(room,id,lang).includes(i18n.get('actionCoinCost',lang,{count})));
 }
 assert(guide.content(winter,lang,'riot').includes(i18n.get('guideWinterLoot',lang,{loot:3})));
 for(const role of Object.values(game.ROLES)){
  for(const type of ['action','counter']){
   const copy=i18n.roleEffect(role.id,type,lang);
   assert.equal(panels.ability({},role.id,type,lang),copy);
   assert.equal(i18n.translate(i18n.roleEffect(role.id,type,'en'),lang),copy);
  }
 }
}
assert.equal(panels.ability(fall,'assassin','action'),'Pay 1 coin. Target loses 1 influence.');
// A change to the surrounding prose must not rewrite other numbers.
const curse=i18n.STRINGS.roleEffects.abbotActionEffect;
const original=curse.en;
try{
 curse.en='At {threshold}+, request {curse:coins}. Leave 2 coins in reserve.';
 assert.equal(panels.ability(summer,'abbot','action'),'At 5+, request 12 coins. Leave 2 coins in reserve.');
}finally{curse.en=original;}
console.log('Seasonal EN/JP costs, counts, eligibility and conditional Divine rewards passed.');
