'use strict';
const assert=require('node:assert/strict');
const bots=require('../../server/bots');
const pace=require('../../shared/solo-pace');
const harness=require('../helpers/server-harness');

// The real solo server schedules against the committed revision. A disconnect
// or an earlier human response must make the original callback harmless.
for(const action of ['earn','tax']){
  const jobs=[];
  const h=harness({},{
    setTimeout(fn,ms){const job={fn,ms,unref(){}};jobs.push(job);return job;},
    clearTimeout(job){job.cancelled=true;}
  });
  try{
    const host=h.client('solo'),{code}=host.send('createRoom',{nickname:'You'});
    assert(host.send('startGame',{bots:3}).ok);
    const room=h.rooms.get(code),[you,mei]=room.players;
    if(action==='tax'){
      you.influences=['kingpin'];
      mei.influences=['lord','lord'];
      room.revealedCards.push({role:'lord',playerId:you.id});
    }
    assert(host.send('action',{action}).ok);
    const job=jobs.at(-1);
    if(action==='earn'){
      assert.equal(job.ms,pace.handoff+1800);
      host.disconnect();
    }else{
      assert.equal(job.ms,1400);
      job.fn();
      assert.equal(room.lastChallenge.challengerId,mei.id);
      assert.equal(you.id,room.lastChallenge.claimantId);
      assert(!room.players[0].alive);
      assert.equal(jobs.at(-1).ms,pace.challenge+pace.bluff+pace.loss+1800);
    }
    const revision=room.revision;
    job.fn();
    assert.equal(room.revision,revision);
  }finally{h.close();}
}
{
  const room={matchNumber:1,turnNumber:3,players:[{id:'h',alive:true}],events:[],
    pending:{kind:'claim',stage:'challenge',claimantId:'b',targetId:'h'}};
  assert.equal(bots.delay(room,0),3000);
  room.pending.targetId='c';
  assert.equal(bots.delay(room,0),2400);
  room.players.push({id:'friend',alive:true});
  room.pending.targetId='friend';
  assert.equal(bots.delay(room,0),3000,'Give any targeted human the same time to respond');
  room.pending.passedBy=['c'];
  assert.equal(bots.delay(room,0),700);
  room.pending={kind:'deckChoice',purpose:'proof'};
  room.events.push({id:1,type:'challenge',proved:true});
  const wait=pace.challenge+pace.proof+1400;
  assert.equal(bots.delay(room,0),wait);
  assert.equal(bots.delay(room,500),wait-500);
  room.pending=null;
  room.events.push({id:2,type:'loss',count:2},{id:3,type:'loss',count:1},
    {id:4,type:'coins',action:'enforce'},{id:5,type:'income'});
  assert.equal(bots.delay(room,wait),2*pace.loss+pace.payment+1800);
  room.matchNumber++;
  room.events=[];
  assert.equal(bots.delay(room,wait),1800);
}
console.log('Solo response windows, grouped results, proof, rematch and stale bot callbacks passed.');
