'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const {snapshot,command}=require('../../public/layouts/live');
const {announcementFrames,render}=require('../../public/layouts/views');
const {latestOutcome}=require('../../public/js/components/game-panels');
const roomHarness=require('../helpers/browser-room-harness');

function table({seats=3,shiki=false,riot=false}={}){
  const players=['Sora','Mei','Akira'].slice(0,seats).map(name=>({name,id:name.toLowerCase()}));
  const r=game.createGame('demo',players[0]);
  Object.assign(r,{players,shiki,treasuryMode:riot,challengeTimerEnabled:false});
  game.startGame(r,{shuffleSeats:false});
  players[0].coins=7;
  players[1].coins=5;
  if(riot){
    players[2].coins=3;
    r.treasuryCoins=0;
    assert(game.treasuryInvariant(r));
  }
  return r;
}
const read=(r,id='spectator')=>snapshot(game.publicState(r),game.privateState(r,id));
function passAll(r){
  const claim=r.pending;
  assert(['claim','counterClaim'].includes(claim.kind));
  for(const p of r.players){
    if(p.alive&&p.id!==claim.claimantId)assert(game.passChallenge(r,p.id).ok);
  }
}
function resolve(r,action){
  assert(game.performAction(r,'sora',action,'mei').ok);
  if(r.pending?.kind==='claim')passAll(r);
  if(r.pending?.kind==='counterOffer')assert(game.declineCounter(r,'mei').ok);
  if(r.pending?.kind==='payment')assert(game.choosePayment(r,'mei',false).ok);
}
for(const [action,label] of Object.entries({assassinate:'Assassinate',hireBlade:'Contract',purge:'Purge',overthrow:'Overthrow',curse:'Curse'})){
  for(const last of [false,true]){
    const r=table({shiki:action==='curse',riot:action==='overthrow'});
    if(last)r.players[1].influences=['lord'];
    let old=read(r),own=read(r,'mei');
    resolve(r,action);
    if(!last){
      assert.deepEqual(announcementFrames(old,read(r)),[]);
      old=read(r);own=read(r,'mei');
      assert.equal(own.kind,'lose');
      assert.match(old.message,/Mei is choosing/);
      assert(game.loseInfluence(r,'mei',0).ok);
    }
    const next=read(r),frames=announcementFrames(old,next);
    assert.equal(frames.length,1,action);
    assert.equal(frames[0].duration,1500);
    assert.equal(frames[0].headline,last?'Mei is eliminated':'Influence lost');
    assert.equal(frames[0].message,'Mei lost 1 influence to '+label+'.');
    const [self]=announcementFrames(own,read(r,'mei'));
    assert.equal(self.headline,last?'You are eliminated':'Influence lost');
    assert.equal(self.message,'You lost 1 influence to '+label+'.');
    assert.equal(self.chooseCard,false);
    assert(!render(self,'table').includes('data-choose-card'));
    assert.match(announcementFrames(old,next,'jp')[0].message,/影響力/);
    assert.deepEqual(announcementFrames(next,next),[]);
    assert.deepEqual(announcementFrames(null,next),[]);
    assert.deepEqual(announcementFrames(old,{...next,room:{...next.room,matchNumber:2}}),[]);
    assert(!game.challenge(r,'mei').ok);
    assert(!game.loseInfluence(r,'mei',0).ok);
    assert(game.treasuryInvariant(r));
  }
}
// A private two-card choice stays reversible until the second distinct pick.
// Check every ordering, including the index shift when slot zero goes first.
for(const first of [0,1,2])for(const second of [0,1,2]){
  if(first===second)continue;
  const r=table({shiki:true});
  const hand=['lord','magistrate','kingpin'];
  r.players[0].influences=['assassin','lord','abbot'];
  r.players[1].influences=hand.slice();
  assert(game.performAction(r,'sora','assassinate','mei').ok);
  assert(game.challenge(r,'mei').ok);
  const before=read(r);
  const pick=(i,undo=false)=>{
    const [event,data]=command(read(r,'mei'),'card',i);
    assert.equal(event,'loseInfluence');
    assert.equal(!!data.deselect,undo);
    assert(game.commands[event](r,'mei',data).ok);
  };
  assert.match(render(read(r,'mei'),'table'),/Choose 2 influences to lose/);
  pick(first);
  assert.match(render(read(r,'mei'),'table'),/Choose 1 more influence to lose/);
  assert.deepEqual(announcementFrames(before,read(r)),[]);
  pick(first,true);
  assert.deepEqual(r.players[1].influences,hand);
  assert.deepEqual(announcementFrames(before,read(r)),[]);
  pick(first);pick(second);
  assert.deepEqual(r.players[1].influences,[hand[3-first-second]]);
  assert.deepEqual(r.revealedCards.map(c=>c.role),[hand[first],hand[second]]);
  const log=r.log.find(s=>s.includes('loses two influences'));
  assert.match(require('../../shared/i18n').translate(log,'jp'),/影響力を2枚/);
  const frames=announcementFrames(before,read(r));
  assert.equal(frames.length,1);
  assert.match(frames[0].message,/1 influence.*1 to Assassinate/);
  assert(!game.loseInfluence(r,'mei',first,true).ok);
}
// An unchallenged counter can remove the active player's last influence.
for(const [role,action,reason,coins] of [['swordsman','assassinate','Retaliate',5],
  ['magistrate','extort','Enforce',1],['magistrate','extort','Enforce',5]]){
  const r=table();
  r.players[0].influences=['lord'];r.players[0].coins=coins;
  assert(game.performAction(r,'sora',action,'mei').ok);
  passAll(r);
  assert(game.chooseCounter(r,'mei',role).ok);
  const old=read(r);
  passAll(r);
  if(r.pending?.kind==='payment')assert(game.choosePayment(r,'sora',false).ok);
  const frames=announcementFrames(old,read(r));
  assert.equal(frames.length,1);
  assert.equal(frames[0].headline,'Sora is eliminated');
  assert.equal(frames[0].message,'Sora lost 1 influence to '+reason+'.');
}
// Both truthful counters and a failed defensive bluff can cost two influences.
for(const [role,action,coins,held,details] of [
  ['swordsman','assassinate',5,true,'a failed challenge and 1 to Retaliate'],
  ['magistrate','extort',1,true,'a failed challenge and 1 to Enforce'],
  ['assassin','assassinate',5,false,'bluffing and 1 to Assassinate']
]){
  const r=table();
  r.players[0].coins=coins;
  r.players[1].influences=[held?role:'lord','courtesan'];
  assert(game.performAction(r,'sora',action,'mei').ok);
  passAll(r);
  assert(game.chooseCounter(r,'mei',role).ok);
  const before=read(r);
  assert(game.challenge(r,'sora').ok);
  const frames=announcementFrames(before,read(r));
  assert.equal(frames[0].message,'Sora challenges Mei.');
  assert.equal(frames[1].headline,held?'Claim proved':'Bluff caught');
  assert.equal(frames[2].headline,(held?'Sora':'Mei')+' is eliminated');
  assert(frames[2].message.endsWith(details+'.'),frames[2].message);
  assert.equal(frames[2].duration,2000);
  assert.equal(frames.length,3);
}
// A single Contract can eliminate both a third-party challenger and the target.
{
  const r=table();
  r.players[0].influences=['swordsman','lord'];
  r.players[1].influences=['assassin'];r.players[2].influences=['magistrate'];
  assert(game.performAction(r,'sora','hireBlade','mei').ok);
  const old=read(r,'mei');
  assert(game.challenge(r,'akira').ok);
  const next=read(r,'mei');
  assert.equal(next.kind,'finished');
  const frames=announcementFrames(old,next);
  assert.deepEqual(frames.map(f=>f.headline),['Challenge','Claim proved','Akira is eliminated','You are eliminated']);
  assert.deepEqual(frames.map(f=>f.room.revealedCards.length),[0,0,1,2]);
  assert.deepEqual(frames[2].you.influences,['assassin']);
  assert.equal(frames[2].room.players[1].alive,true);
  assert.equal(frames[3].message,'You lost 1 influence to Contract.');
}
// The two losses stay private until both picks are final. Announce each cause once.
{
  const r=table({shiki:true});
  r.players[0].influences=['assassin','lord','magistrate'];
  assert(game.performAction(r,'sora','assassinate','mei').ok);
  const start=read(r);
  assert(game.challenge(r,'mei').ok);
  const first=read(r);
  assert.deepEqual(announcementFrames(start,first).map(f=>f.announcement),['challenge','proof']);
  assert(game.loseInfluence(r,'mei',0).ok);
  const second=read(r);
  assert.equal(second.headline,'Lose 2 influences');
  assert.deepEqual(announcementFrames(first,second),[]);
  assert(game.loseInfluence(r,'mei',1).ok);
  const frames=announcementFrames(second,read(r));
  assert.deepEqual(frames.map(f=>f.message),['Mei lost 1 influence for a failed challenge and 1 to Assassinate.']);
  assert.equal(frames[0].headline,'Influence lost');
}
{
  const r=table();
  const before=read(r);
  assert(game.forfeitPlayer(r,'mei').ok);
  const frames=announcementFrames(before,read(r));
  assert.deepEqual(frames.map(f=>f.headline),['Mei is eliminated']);
  assert.equal(frames[0].message,'Mei forfeited the match.');
}
// A previous challenge in the same match must never label a later loss.
{
  const r=table();
  r.players[0].influences=['assassin','lord'];
  assert(game.performAction(r,'sora','tax').ok);
  assert(game.challenge(r,'akira').ok);
  assert(game.loseInfluence(r,'akira',0).ok);
  r.players[1].coins=7;
  const old=read(r);
  assert(game.performAction(r,'mei','purge','akira').ok);
  const frames=announcementFrames(old,read(r));
  assert.deepEqual(frames.map(f=>f.message),['Akira lost 1 influence to Purge.']);
}
function live(r){
  const h=roomHarness('en',false,true);
  const timers=new Map();
  h.context.setTimeout=(fn,delay)=>{timers.set(delay,fn);return delay;};
  h.context.clearTimeout=id=>timers.delete(id);
  h.value("roomCode='demo'");
  const send=()=>h.handlers.state({room:game.publicState(r),you:game.privateState(r,'sora')});
  send();
  return {send,fire:delay=>timers.get(delay)(),text:()=>h.app.querySelector('.prompt').textContent};
}
// Exercise the real state handler, including the reduced-motion path and a
// redundant packet during the loss. Never skip ahead to Income or victory.
for(const seats of [2,3]){
  const r=table({seats});
  r.players[1].influences=['lord'];
  const h=live(r);
  assert(game.performAction(r,'sora','assassinate','mei').ok);h.send();
  passAll(r);h.send();
  assert(game.declineCounter(r,'mei').ok);h.send();h.send();
  assert.match(h.text(),/Mei is eliminatedMei lost 1 influence to Assassinate/);
  assert(!/win|Akira|Challenge/.test(h.text()));
  h.fire(1500);
  assert.match(h.text(),seats===2?/You win/:/Akira is choosing/);
}
for(const amount of [1,2,3]){
  const r=table({shiki:amount===3});
  if(amount===3)Object.assign(r,{seasons:true,roundNumber:4});
  r.players[1].coins=amount;
  const h=live(r);
  assert(game.performAction(r,'sora','extort','mei').ok);h.send();
  passAll(r);h.send();
  assert(game.declineCounter(r,'mei').ok);h.send();
  const expected='Sora extorted '+amount+' coin'+(amount===1?'':'s')+' from Mei.';
  assert(h.text().includes(expected),h.text());
  assert.equal(latestOutcome(r).title,expected);
  assert.match(latestOutcome(r,'jp').title,/Sora.*恐喝.*Mei/);
  h.fire(850);
  assert.match(h.text(),/Mei is choosing/);
}
console.log('Loss and elimination announcements, counters, simultaneous losses, Shiki, handoff, victory and Extort passed.');
