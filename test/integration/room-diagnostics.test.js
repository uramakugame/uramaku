'use strict';
const assert=require('node:assert/strict');
const harness=require('../helpers/server-harness');
const {roomReport}=require('../../server/metrics-runtime');
const {shouldRemove}=require('../../server/room-lifecycle');
const game=require('../../server/game');
const bots=require('../../server/bots');

{
 const h=harness();
 try{
  const a=h.client('a'),b=h.client('b'),viewer=h.client('observer');
  const {code,resumeToken}=a.send('createRoom',{nickname:'Private name'});
  b.send('joinRoom',{code,nickname:'Guest'});
  viewer.send('joinSpectator',{code,nickname:'Watching'});
  b.send('ready',{ready:true});assert(a.send('startGame').ok);
  a.disconnect();b.disconnect();
  assert.equal(roomReport(h.rooms,500).emptyHumanMatches,0);
  viewer.disconnect();
  const [saved]=h.store.loadAll(),now=saved.emptyMatchSince+299999;
  assert.equal(shouldRemove(saved,now,1),false,'A custom lobby timeout does not shorten match recovery');
  assert.equal(shouldRemove(saved,now+1,86400000),true,'A custom lobby timeout does not extend match recovery');
  assert.equal(game.publicState(saved).emptyMatchSince,undefined);
  const result=roomReport(h.rooms,500,now);
  assert.deepEqual(result,{used:1,capacity:500,emptyHumanMatches:1,oldestEmptyMs:299999,
    longestLogLines:saved.log.length,largestLogBytes:Buffer.byteLength(JSON.stringify(saved.log))});
  assert(h.client('back').send('resumeSession',{code,token:resumeToken}).ok);
  assert.equal(roomReport(h.rooms,500).oldestEmptyMs,null);
 }finally{h.close();}
}

for(const mode of ['recovery','storage','rejected','exception']){
 const jobs=[],step=bots.step;
 const h=harness({},{
  setTimeout(fn,ms){const job={fn,ms,unref(){}};jobs.push(job);return job;},
  clearTimeout(job){job.cancelled=true;}
 });
 try{
  const host=h.client('solo'),{code}=host.send('createRoom',{nickname:'You'});
  assert(host.send('startGame',{bots:3}).ok);
  assert(host.send('action',{action:'earn'}).ok);
  const room=h.rooms.get(code),before=room.revision;
  let calls=0;
  bots.step=(...args)=>{
   calls++;
   if(mode==='rejected')return {ok:false,error:'private reason'};
   if(mode==='exception')throw Error('private exception');
   return step(...args);
  };
  h.store.beforeCommit=()=>{throw Error('private storage details');};
  jobs.at(-1).fn();
  assert.equal(room.revision,before);
  if(mode==='recovery')h.store.beforeCommit=null;
  jobs.at(-1).fn();
  if(mode==='recovery'){
   assert.equal(room.revision,before+1);
   assert.equal(h.metrics.botReport().recovered,1);
   assert.equal(h.metrics.botReport().exhausted,0);
  }else{
   const last=jobs.at(-1);
   last.fn();
   assert.equal(jobs.at(-1),last);
   assert.equal(room.revision,before);
   assert.equal(calls,3);
   const stats=h.metrics.botReport();
   assert.equal(stats.exhausted,1);
   assert.equal(stats[mode],1);
   assert(!JSON.stringify(stats).includes('private'));
  }
 }finally{h.store.beforeCommit=null;bots.step=step;h.close();}
}
console.log('Aggregate room ages and log sizes, bounded bot failures and same-revision storage recovery passed.');
