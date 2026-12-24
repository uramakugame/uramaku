'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const panels=require('../../public/js/components/game-panels');
const {timeline}=require('../../public/js/components/game-feedback');
const {snapshot}=require('../../public/layouts/live');
const {announcementFrames,render}=require('../../public/layouts/views');
const browser=require('../helpers/browser-room-harness');

const ok=result=>assert(result.ok,result.error);
function table(round=0){
  const r=game.createGame('LIVE',{id:'a',name:'Ren'});
  r.players.push({id:'b',name:'Mei'},{id:'c',name:'Akira'});
  Object.assign(r,{shiki:!!round,seasons:!!round,challengeTimerEnabled:false});
  game.startGame(r,{shuffleSeats:false});
  r.roundNumber=round||1;
  for(const p of r.players)p.coins=5;
  return r;
}
const read=(r,id='c')=>snapshot(game.publicState(r),game.privateState(r,id));
function live(r,id='c'){
  const h=browser('en',false,true),timers=new Map();
  h.context.setTimeout=(fn,delay)=>{timers.set(delay,fn);return delay;};
  h.context.clearTimeout=key=>timers.delete(key);
  h.value("roomCode='LIVE'");
  const send=()=>h.handlers.state(read(r,id));
  send();
  return {id,send,fire:ms=>timers.get(ms)(),title:()=>h.app.querySelector('.prompt h2').textContent,
    turn:()=>h.app.querySelector('.prompt .kicker').textContent};
}
function enforce(r){
  ok(game.performAction(r,'a','extort','b'));
  ok(game.openCounter(r,'b'));
  ok(game.chooseCounter(r,'b','magistrate'));
  ok(game.passChallenge(r,'a'));ok(game.passChallenge(r,'c'));
  assert.equal(r.pending.kind,'payment');
}
function check(before,after,sentence){
  assert.equal(panels.newCoinOutcome(before.room,after.room).title,sentence);
  assert.equal(panels.newCoinOutcome(before.room,{...after.room,log:[]}).title,sentence);
  assert.equal(panels.latestOutcome(after.room).title,sentence);
  for(const lang of ['en','jp']){
    const result=panels.newCoinOutcome(before.room,after.room,lang);
    assert.equal(result.detail,'');
    assert.doesNotMatch(panels.outcome({room:after.room,lang}),/[−+]\d/);
  }
  assert.match(panels.newCoinOutcome(before.room,after.room,'jp').title,/コイン/);
  assert.equal(panels.newCoinOutcome(after.room,after.room),null);
  assert.equal(panels.newCoinOutcome(null,after.room),null);
  assert.equal(panels.newCoinOutcome(before.room,{...after.room,matchNumber:2}),null);
}
for(const lang of ['en','jp'])for(const round of [1,4]){
  const r=table(round);enforce(r);
  const {room,you}=read(r,'a');
  const pay=coins=>panels.decision({room,you:{...you,coins},lang}).controls;
  assert.match(pay(room.pending.amount),/class="small primary"[^>]*data-payment="yes">/);
  assert.match(pay(20),/class="small"[^>]*data-payment="no">/);
  assert.match(pay(room.pending.amount-1),/class="small"[^>]*data-payment="yes" disabled>/);
  assert.equal(panels.decision({room,you:read(r,'b').you,lang}).controls,'');
  assert.equal(r.pending.kind,'payment');
}
// A successful challenge against an Extort counter settles the actual transfer once.
for(const [round,balance,paid] of [[0,1,1],[0,4,2],[4,4,3]]){
  const r=table(round);
  r.players[1].coins=balance;r.players[1].influences=['lord'];
  ok(game.performAction(r,'a','extort','b'));ok(game.openCounter(r,'b'));
  ok(game.chooseCounter(r,'b','kingpin'));
  const before=read(r);
  ok(game.challenge(r,'a'));
  for(const lang of ['en','jp']){
    const next=read(r),frames=announcementFrames(before,next,lang);
    const coin=frames.find(f=>f.announcement==='coins');
    assert(coin);assert.equal(coin.message,'');
    assert(coin.headline.includes('Mei')&&coin.headline.includes('Ren')&&coin.headline.includes(String(paid)));
    assert.doesNotMatch(render(coin,'table'),/[−+]\d/);
  }
}
// Ren pays Mei. The incoming seat receives Income separately, even if a
// redundant snapshot arrives while the public result is being displayed.
for(const [round,count] of [[0,2],[1,2],[4,3]]){
  const r=table(round);
  enforce(r);
  const before=read(r,'b');
  const clients=['a','b','c','watcher'].map(id=>live(r,id));
  ok(game.choosePayment(r,'a',true));
  assert(!game.choosePayment(r,'a',true).ok);
  const next=read(r,'b');
  const sentence='Ren pays '+count+' coins to Mei for Enforce.';
  check(before,next,sentence);
  const [action]=timeline(before.room,next.room,before.you,next.you);
  const frames=announcementFrames(before,{...next,...action});
  assert.deepEqual(frames.map(f=>f.announcement),['payment']);
  assert.equal(frames[0].headline,sentence);
  assert.equal(frames[0].room.players[0].coins,5-count);
  assert.equal(frames[0].you.coins,5+count);
  assert.equal(next.you.coins,5+count+game.rules(r).income);
  assert.deepEqual(announcementFrames(frames[0],next),[]);
  for(const client of clients){
    client.send();client.send();assert.equal(client.title(),sentence);
    assert.equal(client.turn(),client.id==='a'?'Your turn':'Ren’s turn');
    client.fire(1500);assert.match(client.title(),/Mei is choosing|Your turn/);
  }
}
// Refusing to pay leads to a real influence reveal. A choice is not a payment.
{
  const r=table();enforce(r);
  const before=read(r);
  ok(game.choosePayment(r,'a',false));
  const pick=read(r);
  assert.deepEqual(announcementFrames(before,pick),[]);
  ok(game.loseInfluence(r,'a',0));
  assert.deepEqual(announcementFrames(pick,read(r)).map(f=>f.message),['Ren lost 1 influence to Enforce.']);
  assert.equal(r.lastCoinAction,null);
}
// A payment can be the winning move. It precedes the winner even without Income.
{
  const r=table();Object.assign(r,{treasuryMode:true,economyWinThreshold:12,totalCoins:25,treasuryCoins:5});
  r.players[1].coins=10;
  enforce(r);const h=live(r);
  ok(game.choosePayment(r,'a',true));h.send();
  assert.equal(h.title(),'Ren pays 2 coins to Mei for Enforce.');
  assert(game.treasuryInvariant(r));
  assert.equal(h.turn(),'Ren’s turn');
  h.fire(1500);assert.match(h.title(),/Mei wins/);
  assert.equal(h.turn(),'Match complete');
}
for(const [action,round,amount] of [['earn',0,1],['earn',2,2],['tax',0,2],['tax',1,3],['tax',0,1],['loot',0,1],['loot',4,2]]){
  const r=table(round);
  if(action==='loot'||action==='tax'&&amount===1){
    const coins=action==='loot'?0:1;
    Object.assign(r,{treasuryMode:true,treasuryCoins:coins,totalCoins:15+coins,economyWinThreshold:14});
  }
  const before=read(r),h=live(r);
  ok(game.performAction(r,'a',action,'b'));
  if(action==='tax'){h.send();ok(game.passChallenge(r,'b'));ok(game.passChallenge(r,'c'));}
  const coins=amount+' coin'+(amount===1?'':'s');
  const sentence=action==='loot'?'Ren loots '+coins+' from Mei.':'Ren gains '+coins+' from '+(action==='tax'?'Tax':'Earn')+'.';
  check(before,read(r),sentence);
  h.send();assert.equal(h.title(),sentence);
  assert.equal(h.turn(),'Ren’s turn');
  h.fire(850);assert.match(h.title(),/Mei is choosing/);
  assert.equal(h.turn(),'Mei’s turn');
  assert(game.treasuryInvariant(r));
}
for(const [action,round,expected] of [['curse',2,'Mei pays 3 coins to the treasury for Curse.'],['intrigue',0,'Mei pays 1 coin to Ren for Intrigue.']]){
  const r=table(round);r.players[1].influences=['lord'];
  ok(game.performAction(r,'a',action,'b'));ok(game.openCounter(r,'b'));ok(game.declineCounter(r,'b'));
  const before=read(r),h=live(r);
  if(action==='curse')ok(game.choosePayment(r,'b',true));
  else ok(game.chooseCounter(r,'b','concealAll'));
  check(before,read(r),expected);h.send();assert.equal(h.title(),expected);
  h.fire(1500);assert.match(h.title(),/Mei is choosing/);
}
// Private choices stay immediately actionable alongside the public result.
for(const [action,expected] of [['divinate','Ren gains 1 coin from Divine.'],['intrigue','Mei pays 1 coin to Ren for Intrigue.']]){
  const r=table(2);
  ok(game.performAction(r,'a',action,'b'));
  if(action==='intrigue'){ok(game.openCounter(r,'b'));ok(game.declineCounter(r,'b'));}
  const before=read(r);
  if(action==='divinate'){ok(game.passChallenge(r,'b'));ok(game.passChallenge(r,'c'));}
  else ok(game.chooseCounter(r,'b','keepOne'));
  assert.deepEqual(announcementFrames(before,read(r)),[]);
  for(const id of ['a','b','c','spectator'])assert(render(read(r,id),'table').includes(expected));
  assert(render(read(r,action==='divinate'?'a':'b'),'table').includes(action==='divinate'?'data-inspect':'data-do="card"'));
}
// Divine remains legal in Chaos even when there is no money to collect.
{
  const r=table(2);
  Object.assign(r,{treasuryMode:true,treasuryCoins:0,totalCoins:15,economyWinThreshold:14});
  ok(game.performAction(r,'a','divinate'));
  ok(game.passChallenge(r,'b'));ok(game.passChallenge(r,'c'));
  assert(render(read(r),'table').includes('Ren gains 0 coins from Divine.'));
  assert(game.treasuryInvariant(r));
}
// The live solo table holds each result for the same time as the server.
{
  const pace=require('../../shared/solo-pace');
  const r=table();
  r.players[0].bot=r.players[1].bot=true;
  r.players[1].influences=['assassin'];
  const h=live(r);
  ok(game.performAction(r,'a','earn'));h.send();
  assert.match(h.title(),/Ren gains 1 coin/);
  h.fire(pace.handoff);assert.match(h.title(),/Mei is choosing/);
  ok(game.performAction(r,'b','tax'));h.send();
  ok(game.challenge(r,'a'));h.send();
  assert.equal(h.title(),'Challenge');
  h.fire(pace.challenge);assert.match(h.title(),/Bluff caught/);
  h.fire(pace.bluff);assert.match(h.title(),/Mei is eliminated/);
  h.fire(pace.loss);assert.match(h.title(),/Your turn/);
}
console.log('Exact payouts, payments, challenge-free influence loss, seasonal costs, treasury limits, victory and duplicate snapshots passed.');

// A literal multiplayer nickname must never impersonate the viewer.
{
  const before={status:'playing',code:'NAME',matchNumber:1,events:[],players:[{id:'x',name:'You'},{id:'y',name:'Mei'}]};
  for(const [action,fromId,toId,own,other] of [
    ['tax',null,'x','You gain','“You” gains'],
    ['loot','y','x','You loot','“You” loots'],
    ['extort','x','y','from you.','from “You”.'],
    ['enforce','x','y','You pay','“You” pays'],
    ['curse','x',null,'You pay','“You” pays'],
    ['intrigue','y','x','to you for','to “You” for']
  ]){
    const event={id:1,number:1,type:'coins',action,fromId,toId,amount:2};
    const room={...before,lastCoinAction:event,events:[event]};
    for(const id of ['x','y',null]){
      const title=panels.newOutcome(before,room,'en',id).title;
      assert.equal(panels.announcement(room,event,'en',id),title);
      assert(title.includes(id==='x'?own:other),title);
      assert.equal(panels.latestOutcome(room,'en',room.events,id).title,title);
      const jp=panels.newOutcome(before,room,'jp',id).title;
      assert(jp.includes(id==='x'?'あなた':'「You」'),jp);
    }
  }
}
