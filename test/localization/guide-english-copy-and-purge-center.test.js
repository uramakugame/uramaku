'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const i18n=require('../../shared/i18n');
const roles=require('../../shared/roles');
const app=fs.readFileSync(path.join(__dirname,'../../public/js/app.js'),'utf8');
const styles=fs.readFileSync(path.join(__dirname,'../../public/css/game.css'),'utf8');
const names={shrineMaiden:['Divine','Ward'],abbot:['Curse','Renounce'],lord:['Tax','Authority'],courtesan:['Intrigue','Gossip'],swordsman:['Contract','Retaliate'],assassin:['Assassinate','False Trail'],magistrate:['Summon','Enforce'],kingpin:['Extort','Intimidate']};
const wanted={
 shrineMaiden:['Collect 1 coin. Privately inspect the top card of a draw pile and return it face down.','Block Curse.'],
 abbot:['Choose an opponent with 5+ coins. They choose to pay 2 coins to the treasury or lose 1 influence.','Block Curse. Publicly discard one hidden influence and draw a replacement.'],
 lord:['Collect 2 coins from the treasury.','Block Intrigue.'],
 courtesan:["For each hidden influence, the target shows it to you privately or pays you 1 coin to hide it.",'Block Intrigue. Each player chooses 1 influence to show the other privately.'],
 swordsman:["Pay 5 coins. Target loses 1 influence.",'Pay 5 coins. Block Assassinate. The attacker loses 1 influence.'],
 assassin:["Pay 3 coins. Target loses 1 influence.",'Block Assassinate.'],
 magistrate:['Draw 1 card, then privately discard 1 card.','Block Extort. The attacker chooses to pay you 2 coins or lose 1 influence.'],
 kingpin:['Take 2 coins from a player.','Block Extort.'],
};
for(const [id,[action,counter]] of Object.entries(wanted)){
 assert.equal(roles[id].action,names[id][0],`${id} action name`);
 assert.equal(roles[id].counter,names[id][1],`${id} counter name`);
 assert.equal(roles[id].effect,action,`${id} English action copy`);
 assert.equal(roles[id].counterEffect,counter,`${id} English counter copy`);
}
assert.equal(i18n.get('incomeRule','en'),'Collect 1 coin from the treasury at the beginning of your turn.');
assert.equal(i18n.get('earnRule','en'),'Collect 1 coin from the treasury.');
assert.equal(i18n.get('purgeRule','en'),"Pay 7 coins. Target loses 1 influence.");
assert.equal(i18n.get('basicNoChallenge','en'),'Basic actions cannot be challenged or countered.');
assert.equal(i18n.get('basicNote','en'),'At 10+ coins after Income, you must Purge unless playing Riot.');
const game=require('../../shared/game'),guide=require('../../public/js/components/guide');
const room=game.createGame('READ',{name:'Host',id:'host',influences:[]});
for(const shiki of [false,true]){
 if(shiki)assert(game.configureShiki(room,'host',{enabled:true,seasons:true}).ok);
 const html=guide.content(game.publicState(room),'en','actions');
 for(const [id,effects] of Object.entries(wanted)){
  if(!shiki&&['shrineMaiden','abbot'].includes(id)){
   assert(!html.includes(`data-guide-role="${id}"`));
   continue;
  }
  const section=html.split(`data-guide-role="${id}"`)[1].split('</section>')[0];
  for(const text of [...names[id],...effects])assert(section.includes(text),text);
 }
}
const oldName=i18n.STRINGS.roles.kingpin.en;
try{
 i18n.STRINGS.roles.kingpin.en='Boss';
 const rich=i18n.roleEffect('magistrate','counter','en',{boldRoles:true});
 assert.equal(rich,wanted.magistrate[1],'Mechanical text is preserved when role names change');
}finally{i18n.STRINGS.roles.kingpin.en=oldName;}
assert(app.includes('${mandatoryPurgeExplainer()}${window.URAMAKU_PANELS.board('),'Notice must be inside player board');
assert(!app.includes('${mandatoryPurgeExplainer()}${content}'),'Notice must not float on overall app shell');
assert(styles.includes('.game-layout .game-players-panel .forced-purge-explainer{'));
assert(styles.includes('left:50%;right:auto;'));
assert(styles.includes('border:2px solid #9d4934;border-radius:8px;'));
assert(!styles.includes('border-left:5px solid #a22f27'));
console.log('Ability names and mechanical descriptions, paired guide actions and counters, and centered mandatory-Purge notice passed.');

const generalTooltips={
 hintEarn:'Collect 1 coin from the treasury. Cannot be challenged.',
 hintPurge:'Pay 7 coins. Target loses 1 influence. Cannot be challenged.',
 hintLoot:'Take 1 coin from a player. Cannot be challenged.',
 hintOverthrow:'Pay 5 coins. Target loses 1 influence. Cannot be challenged.'
};
for(const [key,description] of Object.entries(generalTooltips)){
 assert.equal(i18n.get(key,'en').split('\n').slice(1).join(' '),description);
 assert(i18n.get(key,'jp').includes('チャレンジ不可。'));
}
console.log('All four general-action tooltip descriptions match the requested text exactly.');
