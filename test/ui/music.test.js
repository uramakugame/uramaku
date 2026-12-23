'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {harness}=require('../tutorial/browser-harness');
const {render,bars}=require('../../public/js/score');
const source=fs.readFileSync(require.resolve('../../public/js/audio'),'utf8');

// Exercise real waveforms, not just the calls into the audio API.
for(const [name,count] of Object.entries(bars)){
  const {left,right,rate,loop}=render(name);
  assert.equal(loop,!['victory','defeat'].includes(name));
  assert.equal(left.length,count*4*rate*60/72);
  assert.equal(right.length,left.length);
  if(loop)assert.equal(count%bars.riot,0);
  for(const channel of [left,right]){
    let energy=0,peak=0;
    for(const value of channel){energy+=value*value;peak=Math.max(peak,Math.abs(value));}
    assert(peak<.95&&Math.sqrt(energy/channel.length)>.04,name+' has finite audio and headroom');
    assert(Math.abs(channel[0]-channel.at(-1))<.035,name+' has no hard seam');
  }
}

function fixture(lang,saved){
  const h=harness(lang,()=>{},true);
  const jobs=[],sources=[],gains=[];
  class Worker{
    constructor(url){this.url=url;jobs.push(this);}
    postMessage(name){this.name=name;}
    terminate(){this.closed=true;}
    finish(){this.onmessage({data:{left:[1],right:[1],rate:1,loop:!['victory','defeat'].includes(this.name)}});}
  }
  class Context{
    constructor(){this.currentTime=0;this.destination={};this.state='running';}
    createGain(){
      const events=[];
      const gain={events,setTargetAtTime(...args){events.push(args);},cancelScheduledValues(time){this.cancel=time;}};
      gains.push(gain);return {gain,connect(){},disconnect(){}};
    }
    createBuffer(){return {copyToChannel(){},duration:80};}
    createBufferSource(){
      const node={connect(){},disconnect(){},start(t,offset){this.startAt=t;this.offset=offset;},stop(t){this.stopAt=t;}};
      sources.push(node);return node;
    }
  }
  let ctx;
  h.window.AudioContext=class extends Context{constructor(){super();ctx=this;}};
  h.window.Worker=Worker;
  const storage=h.context.localStorage;
  storage.setItem('uramakuSoundSettings',JSON.stringify(saved));
  h.value(source);
  const el=id=>h.document.getElementById(id);
  return {h,jobs,sources,gains,el,audio:h.window.UramakuAudio,clock:t=>ctx.currentTime=t,
    saved:()=>JSON.parse(storage.getItem('uramakuSoundSettings'))};
}
const playing={status:'playing',season:'spring',players:[{id:'a',name:'Mei'},{id:'b',name:'Sora'}]};
const finished={...playing,status:'finished',winner:'Mei'};
{
  const {h,jobs,sources,gains,el,audio,clock,saved}=fixture('en',{master:.5,gameplay:0,deadline:false});
  assert.equal(jobs.length,0);
  h.dispatchDocument('pointerdown',{});
  assert.equal(jobs[0].url,'/js/score.js');
  assert.equal(jobs[0].name,'lobby');
  jobs[0].finish();
  assert(sources[0].loop);
  const slider=el('sound-music');
  slider.value='60';slider.oninput();
  assert.equal(saved().music,.6);assert.equal(saved().gameplay,0);assert.equal(saved().deadline,false);
  assert.equal(gains[0].events.at(-1)[0],.03);
  clock(1);audio.setScene(playing);jobs[1].finish();
  assert(sources[0].stopAt>sources[1].startAt,'Overlap lobby and match');
  audio.setScene(playing);
  assert.equal(jobs.length,2,'Repeating a snapshot does not restart a phrase');
  clock(4);audio.setScene({...playing,riot:true});jobs[2].finish();
  assert.equal(jobs[2].name,'riot');assert.equal(sources[2].offset,3);
  assert.equal(sources[1].stopAt,undefined,'Riot layers over Spring');
  clock(6);audio.setScene({...playing,season:'summer',riot:true});
  audio.setScene({...playing,season:'fall',riot:true});
  assert(jobs[3].closed);
  jobs[3].finish();assert.equal(sources.length,3,'A slow stale worker cannot start its track');
  jobs[4].finish();assert.equal(jobs[4].name,'fall');assert.equal(sources[3].offset,5);
  audio.setScene({...playing,season:'fall'});
  assert(sources[2].stopAt>6);assert.equal(sources[3].stopAt,undefined);
  audio.quietMusic(1.7);audio.quietMusic(.35);
  assert(gains[1].events.at(-2)[0]<1);assert.deepEqual(gains[1].events.at(-1).slice(0,2),[1,7.7]);
  h.document.hidden=true;h.dispatchDocument('visibilitychange',{});
  assert(sources[3].stopAt>6);
  audio.setScene({...playing,season:'winter'});assert.equal(jobs.length,5);
  h.document.hidden=false;h.dispatchDocument('visibilitychange',{});
  assert.equal(jobs[5].name,'winter');jobs[5].finish();
  audio.setScene({...finished,season:'winter'},{id:'a'},'loss');
  assert.equal(jobs.length,6,'Hold the finale until the last loss is visible');
  audio.setScene(finished,{id:'a'});jobs[6].finish();
  assert.equal(jobs[6].name,'victory');assert(!sources.at(-1).loop);
  sources.at(-1).onended();
  audio.setScene(finished,{id:'a'});
  el('soundMusicMute').onchange({target:{checked:true}});
  assert(saved().musicMuted);
  el('soundMusicMute').onchange({target:{checked:false}});
  assert.equal(jobs.length,7,'Mute and unmute cannot replay a completed ending');
  audio.setScene(null);assert.equal(jobs.at(-1).name,'lobby');
  audio.setScene({...playing,season:null});assert.equal(jobs.at(-1).name,'classic');
  audio.setScene(finished,{id:'b'});assert.equal(jobs.at(-1).name,'defeat');
}
{
  const {h,jobs,el,saved}=fixture('jp',{musicMuted:true,music:.48});
  h.dispatchDocument('keydown',{key:'Enter'});
  assert.equal(jobs.length,0,'Remember music mute before starting a worker');
  assert.match(el('uramakuSoundPanel').textContent,/BGM音量/);
  el('soundMusicMute').onchange({target:{checked:false}});
  assert.equal(jobs.length,1);
  el('uramakuSoundToggle').click();
  assert(jobs[0].closed);assert.equal(saved().music,.48);
}
console.log('Score audio, loops, volume, phase, stale jobs, ducking, privacy, visibility and endings passed.');
