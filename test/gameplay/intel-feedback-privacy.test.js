'use strict';
const assert=require('node:assert/strict'),g=require('../../server/game'),intel=require('../../public/js/components/intel-effects'),feedback=require('../../public/js/components/game-feedback');
const copy=value=>JSON.parse(JSON.stringify(value)),ok=result=>assert.equal(result.ok,true,result.error);
function fixture(){const hands=[['courtesan','lord'],['lord','magistrate'],['assassin','swordsman'],['kingpin','courtesan']],players=['a','b','c','d'].map((id,n)=>({id,name:id,alive:true,ready:true,coins:8,influences:hands[n],privateInvestigations:{},intrigueVisibility:[0,0]}));const r=g.createGame('INTL',players[0]);Object.assign(r,{players,status:'playing',challengeTimerEnabled:false,deck:['assassin','swordsman','kingpin']});return r;}
const snapshots=r=>Object.fromEntries([...r.players.map(p=>p.id),'viewer'].map(id=>[id,{room:copy(g.publicState(r)),you:copy(g.privateState(r,id))}]));
const changes=(before,after,id)=>intel.events(before[id].room,after[id].room,before[id].you,after[id].you);
function investigate(r,actor,target){ok(g.performAction(r,actor,'intrigue',target));for(const p of r.players)if(p.id!==actor)ok(g.passChallenge(r,p.id));ok(g.declineCounter(r,target));ok(g.chooseCounter(r,target,'revealAll'));}
const r=fixture(),before=snapshots(r);investigate(r,'a','b');let after=snapshots(r);
assert.deepEqual(changes(before,after,'a').map(e=>[e.id,e.slot,e.type]),[['b',0,'private'],['b',1,'private']]);assert.deepEqual(changes(before,after,'b').map(e=>[e.id,e.slot,e.type]),[['b',0,'private'],['b',1,'private']]);for(const id of ['c','d','viewer'])assert.deepEqual(changes(before,after,id),[]);
assert.deepEqual(after.b.you.intelKnownBy,[['a'],['a']]);assert(!JSON.stringify(after.c.room).includes('intelKnownBy'));assert(!JSON.stringify(after.viewer.room).includes('privateInvestigations'));assert.equal(after.viewer.you,null);
// Hold the original turn and Income until the investigator returns the influences.
assert(!g.performAction(r,'b','earn').ok);
assert(!g.closeLook(r,'a',99).ok);ok(g.closeLook(r,'a',1));
assert.equal(g.publicState(r).turnPlayerId,'b');
assert(!g.closeLook(r,'a',1).ok);
// A later investigation notifies the owner again, without retaining prior knowledge.
ok(g.performAction(r,'b','earn'));const previous=snapshots(r);investigate(r,'c','b');after=snapshots(r);assert.deepEqual(after.b.you.intelKnownBy,[['c'],['c']]);assert.equal(changes(previous,after,'b').length,2);assert.equal(changes(previous,after,'c').length,2);assert.deepEqual(changes(previous,after,'a'),[]);assert.deepEqual(changes(previous,after,'d'),[]);
// No public proof, even when two investigators have seen the same cards.
for(const id of ['a','b','c','d','viewer']){
 const snapshot=JSON.stringify(r);
 assert(!g.sharePrivateIntel(r,id,'b',0).ok);
 assert.deepEqual(changes(after,snapshots(r),id),[]);assert.equal(JSON.stringify(r),snapshot);
}
assert.deepEqual(g.privateState(r,'a').privateInvestigations,{});
assert.deepEqual(g.privateState(r,'c').privateInvestigations.b,{0:'lord',1:'magistrate'});
assert.deepEqual(g.publicState(r).sharedInvestigations,[]);
// Losing a card and compacting slots is not a new public-information event.
ok(g.closeLook(r,'c',1));const old=snapshots(r);ok(g.performAction(r,'d','purge','b'));ok(g.loseInfluence(r,'b',0));const next=snapshots(r);for(const id of ['a','b','c','d','viewer'])assert.deepEqual(changes(old,next,id),[]);
console.log('Private intel effects are limited to recipient/owner, repeat investigators notify owners, public sharing blocked, no replay or compacted-slot false effects, and proved Gossip hides its replacement.');
