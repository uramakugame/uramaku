'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const g=require('../../server/game'),{RoomStore}=require('../../server/room-store'),{RoomTransitions}=require('../../server/room-transitions'),{newSeatToken}=require('../../server/session'),{launch,until}=require('../helpers/live-server');
const ok=result=>assert.equal(result.ok,true,result.error);
async function main(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'uramaku-losses-')),file=path.join(dir,'rooms.sqlite');let store,server;
 try{
  store=new RoomStore(file);const tx=new RoomTransitions(store,new Map()),tokens={};
  for(const code of ['DUAL','PAID','INTL']){
   const players=['a','b','c'].map((id,index)=>({id:code+id,name:id,coins:6,influences:index===0?['swordsman','kingpin']:index===1?['courtesan','magistrate']:['assassin','lord'],alive:true,ready:true,connected:true,privateInvestigations:{},intrigueVisibility:[0,0]}));
   const r=g.createGame(code,players[0]);Object.assign(r,{status:'playing',players,challengeTimerEnabled:false,deck:['kingpin','assassin','lord']});tokens[code]={};for(const p of players)tokens[code][p.name]=newSeatToken(r,p.id);
   if(code==='DUAL'){ok(g.performAction(r,code+'a','hireBlade',code+'b'));ok(g.challenge(r,code+'c'));assert.equal(r.pending.loserId,code+'b');assert.equal(r.challengeLosses[0].loserId,code+'c');}
   if(code==='PAID'){ok(g.performAction(r,code+'a','extort',code+'b'));for(const id of ['b','c'])ok(g.passChallenge(r,code+id));ok(g.chooseCounter(r,code+'b','magistrate'));ok(g.challenge(r,code+'a'));ok(g.loseInfluence(r,code+'a',1));assert.equal(r.pending.kind,'payment');}
   if(code==='INTL'){players[0].influences=['courtesan','lord'];ok(g.performAction(r,code+'a','intrigue',code+'b'));for(const id of ['b','c'])ok(g.passChallenge(r,code+id));ok(g.chooseCounter(r,code+'b','courtesan'));ok(g.challenge(r,code+'a'));ok(g.loseInfluence(r,code+'a',1));assert.equal(r.pending.kind,'gossip');}
   tx.create(r);
  }
  store.close();store=null;server=await launch(file);const clients={};
  for(const code of Object.keys(tokens)){clients[code]={};for(const id of ['a','b','c']){const c=await server.connect();ok(await c.timeout(3000).emitWithAck('resumeSession',{code,token:tokens[code][id]}));await until(()=>c.state?.room.code===code,'resume '+code+id);clients[code][id]=c;}}
  const {a,b,c}=clients.DUAL,primary=b.state.room.pending.decisionId,debt=c.state.room.challengeLosses[0].decisionId;
  assert((await c.timeout(3000).emitWithAck('loseInfluence',{cardIndex:0,expectedDecision:primary})).error,'Independent losses cannot reuse each other’s ID');
  ok(await b.timeout(3000).emitWithAck('loseInfluence',{cardIndex:0,expectedDecision:primary}));await until(()=>a.state.room.pending===null,'first loss');assert.equal(a.state.room.turnNumber,0);assert.equal(a.state.room.challengeLosses.length,1);
  ok(await c.timeout(3000).emitWithAck('loseInfluence',{cardIndex:0,expectedDecision:debt}));await until(()=>a.state.room.turnNumber===1,'both losses');assert.equal(a.state.room.challengeLosses.length,0);
  assert.equal(clients.PAID.a.state.you.coins,6);
  ok(await clients.PAID.a.timeout(3000).emitWithAck('choosePayment',{pay:true}));
  await until(()=>clients.PAID.b.state.you.coins===9,'Enforce and income');
  assert.equal(clients.PAID.a.state.you.coins,4);
  ok(await clients.INTL.b.timeout(3000).emitWithAck('chooseCard',{cardIndex:1}));
  const gossip=clients.INTL;
  await until(()=>gossip.a.state.you.investigated&&gossip.b.state.you.investigated,'Gossip reveals');
  assert.equal(gossip.a.state.room.pending.kind,'look');
  assert.equal(gossip.c.state.you.investigated,null);
  assert.deepEqual(clients.INTL.a.state.you.privateInvestigations.INTLb,{1:'magistrate'});assert(!JSON.stringify(clients.INTL.c.state.room).includes('privateInvestigations'));
  const turn=gossip.a.state.room.turnNumber;
  for(const viewer of [gossip.a,gossip.b]){
   ok(await viewer.timeout(3000).emitWithAck('closeLook',{lookId:viewer.state.you.lookId}));
   await until(()=>!viewer.state.you.investigated,'private return');
   assert.deepEqual(viewer.state.you.privateInvestigations,{});
   if(viewer===gossip.a){
    assert.equal(viewer.state.room.pending.kind,'look');
    assert.equal(viewer.state.room.turnNumber,turn);
   }
  }
  await until(()=>gossip.a.state.room.pending===null,'Gossip complete');
  assert.equal(gossip.a.state.room.turnNumber,turn+1);
  console.log('Current-rule restart recovery preserves two mandatory loss decisions and their independent IDs, Enforce payment choice, private Gossip and one next-turn Income.');
 }finally{if(server)await server.stop();if(store&&!store.closed)store.close();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
