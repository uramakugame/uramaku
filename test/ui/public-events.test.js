'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const feedback=require('../../public/js/components/game-feedback');
const panels=require('../../public/js/components/game-panels');
const i18n=require('../../shared/i18n');
const {snapshot}=require('../../public/layouts/live');
const {announcementFrames}=require('../../public/layouts/views');
const ok=result=>assert(result.ok,result.error);
function match(round){
  const r=game.createGame('TEST',{id:'a',name:'Sora'});
  r.players.push({id:'b',name:'Mei'});
  r.challengeTimerEnabled=false;
  if(round)ok(game.configureShiki(r,'a',{enabled:true,seasons:true}));
  game.startGame(r,{shuffleSeats:false});
  r.roundNumber=round||1;
  for(const p of r.players)p.coins=6;
  return r;
}
function read(r){
  const room=game.publicState(r);
  // Deliberately misleading display copy must have no effect on play.
  room.log=['Mei uses Purge against Sora.','Mei receives 12 Income (now 18).'];
  return room;
}
for(const [season,amount] of [[null,1],[1,2],[4,0]]){
  const r=match(season),before=read(r);
  ok(game.performAction(r,'a','earn'));
  const after=read(r);
  delete after.log;
  const [action,turn,income]=feedback.timeline(before,after,null,null);
  assert.equal(action.room.players[1].coins,6);
  assert.equal(turn.turn.to,'b');
  assert.equal(income.room.presentationIncome,amount);
  assert.deepEqual(feedback.newEvents(before,action.room).map(e=>e.type),['coins']);
  assert.deepEqual(feedback.newEvents(turn.room,after).map(e=>e.type),['income']);
  assert.deepEqual(feedback.changes(before,after,null,null).attacks,[]);
  assert.equal(panels.newOutcome(before,after).title,'Sora gains 1 coin from Earn.');
  assert.equal(panels.newOutcome(after,after),null);
  assert.deepEqual(feedback.newEvents(before,{...after,matchNumber:2}),[]);
}
{
  const r=match();
  Object.assign(r,{treasuryMode:true,treasuryCoins:1,totalCoins:13,economyWinThreshold:10});
  const before=read(r);
  ok(game.performAction(r,'a','earn'));
  const after=read(r);
  assert.equal(after.riot,true);
  assert.equal(feedback.timeline(before,after,null,null)[2].room.presentationIncome,0);
  assert.equal(panels.newOutcome(before,after).title,'Sora gains 1 coin from Earn.');
}
for(const [role,action,counter] of [['lord','intrigue','Authority'],['assassin','assassinate','False Trail'],
  ['kingpin','extort','Intimidate'],['shrineMaiden','curse','Ward']]){
  const r=match(1);
  ok(game.performAction(r,'a',action,'b'));
  ok(game.openCounter(r,'b'));
  ok(game.chooseCounter(r,'b',role));
  const before=read(r);
  if(role==='shrineMaiden'){
    const claim=game.publicState(r).log.at(-1);
    assert.equal(claim,'Mei claims Shrine Maiden (Ward).');
    assert.equal(i18n.translate(claim,'jp'),'Meiが巫女（結界）を宣言しました。');
  }
  ok(game.passChallenge(r,'a'));
  const after=read(r);
  assert.equal(panels.newOutcome(before,after).title,'Mei uses '+counter+' to block Sora’s '+i18n.action(action,'en')+'.');
  assert.match(panels.newOutcome(before,after,'jp').title,/Mei.*Sora.*阻止/);
  if(role==='shrineMaiden'){
    assert(game.publicState(r).log.includes('Mei uses Ward to block Sora’s Curse.'));
    assert.equal(panels.newOutcome(before,after,'jp').title,'Meiが結界でSoraの呪詛を阻止しました。');
  }
  assert.deepEqual(feedback.changes(before,after,null,null).attacks,[]);
}
{
  const r=match(1);
  r.log=['Purify claims Shrine Maiden (Purify).','Mei uses Purify to block Purify’s Curse.'];
  assert.deepEqual(game.publicState(r).log,['Purify claims Shrine Maiden (Ward).','Mei uses Ward to block Purify’s Curse.']);
  assert.equal(r.log[0],'Purify claims Shrine Maiden (Purify).');
  assert.equal(i18n.translate(r.log[1],'jp'),'Meiが結界でPurifyの呪詛を阻止しました。');
}
{
  const r=match();
  r.players[0].coins=7;r.players[1].influences=['kingpin'];
  const before=read(r);
  ok(game.performAction(r,'a','purge','b'));
  const after=read(r);
  after.revealedCards[0].reason='翻訳済み';
  assert.deepEqual(feedback.changes(before,after,null,null).attacks,[{from:'a',to:'b',action:'purge'}]);
  assert.equal(announcementFrames(snapshot(before,null),snapshot(after,null))[0].message,'Mei lost 1 influence to Purge.');
}
{
  const r=match();
  r.deck=[];r.discard=['lord','assassin'];
  ok(game.performAction(r,'a','summon'));
  const claim=read(r);
  ok(game.passChallenge(r,'b'));
  const preview=read(r);
  assert(feedback.changes(claim,preview,null,null).reshuffle);
  ok(game.chooseSummon(r,'a','discard'));
  const after=read(r);
  assert(feedback.changes(preview,after,null,null).pileDiscard);
  assert.equal(panels.newOutcome(preview,after).title,'Sora discards the card drawn with Summon.');
  assert(!JSON.stringify(after.events).includes('lord'));
  assert(!JSON.stringify(after.events).includes('assassin'));
}
{
  const r=match();
  delete r.events; // A saved room from before the event stream.
  for(let i=0;i<30;i++){
    const before=read(r),actor=before.turnPlayerId;
    ok(game.performAction(r,actor,'earn'));
    const after=read(r);
    assert.deepEqual(feedback.newEvents(before,after).map(e=>e.type),['coins','income']);
    assert.deepEqual(feedback.newEvents(after,after),[]);
    r.players.forEach(p=>p.coins=1);
  }
  assert.equal(r.events.length,16);
  assert.equal(r.events.at(-1).id,60);
  assert.deepEqual(feedback.newEvents(null,read(r)),[]);
}
console.log('Public events survive translation, missing history, rollover, replays and older saves without exposing private draws.');
