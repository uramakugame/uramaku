/* Original synthesized sounds shared by multiplayer and tutorial. */
(function(){
 'use strict';
 let ctx=null,muted=false,settingsOpen=false;
 const defaults={master:.65,gameplay:1,music:.35,musicMuted:false,deadline:true};
 let settings={...defaults};
 try{
  muted=localStorage.getItem('uramakuMuted')==='1';
  const saved=JSON.parse(localStorage.getItem('uramakuSoundSettings')||'null');
  for(const key of ['master','gameplay','music'])if(Number.isFinite(saved?.[key]))settings[key]=Math.max(0,Math.min(1,saved[key]));
  for(const key of ['deadline','musicMuted'])if(typeof saved?.[key]==='boolean')settings[key]=saved[key];
 }catch{}
 const persist=()=>{try{localStorage.setItem('uramakuMuted',muted?'1':'0');localStorage.setItem('uramakuSoundSettings',JSON.stringify(settings));}catch{}};
 function context(){
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  if(!AudioContext)return null;
  if(!ctx)ctx=new AudioContext();
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  return ctx;
 }
 // Compose each track in a short-lived worker. Only a cue name crosses the
 // boundary. The audio clock keeps the loop and the Riot percussion in phase.
 function scoreMixer(c){
  const volume=c.createGain(),duck=c.createGain();
  duck.connect(volume);volume.connect(c.destination);
  volume.gain.value=0;
  // Stems share the same clock, even if their workers finish in reverse order.
  let origin=null,recoverAt=0,endingPlayed=null;
  function layer(overlay){
   let target=null,worker=null,active=null;
   function retire(seconds){
    if(!active)return;
    const {source,gain}=active;
    active=null;
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setTargetAtTime(0,c.currentTime,seconds/5);
    source.stop(c.currentTime+seconds);
   }
   return function select(name){
    if(name===target)return;
    target=name;
    worker?.terminate();
    worker=null;
    if(!name){retire(overlay ? .84 : .09);return;}
    if(active?.name===name||endingPlayed===name)return;
    const failed=()=>{worker?.terminate();worker=null;retire(.4);};
    try{
     const job=new window.Worker('/js/score.js');
     worker=job;
     job.onerror=()=>{if(worker===job)failed();};
     job.onmessage=({data})=>{
      if(worker!==job)return; // The table changed during synthesis.
      job.terminate();worker=null;
      try{
       const buffer=c.createBuffer(2,data.left.length,data.rate);
       buffer.copyToChannel(data.left,0);buffer.copyToChannel(data.right,1);
       const source=c.createBufferSource(),gain=c.createGain();
       source.buffer=buffer;source.loop=data.loop;
       source.connect(gain);gain.connect(duck);
       const start=c.currentTime+.03;
       if(data.loop&&name!=='lobby'&&origin===null)origin=start;
       const offset=data.loop&&name!=='lobby' ? (start-origin)%buffer.duration : 0;
       const fade=!data.loop ? .68 : overlay ? .88 : active ? 2.1 : 1.1;
       gain.gain.value=0;
       gain.gain.setTargetAtTime(1,start,fade/4);
       source.onended=()=>{
        source.disconnect();gain.disconnect();
        if(active?.source===source)active=null;
       };
       source.start(start,offset);
       if(!data.loop)endingPlayed=name;
       retire(fade);
       active={source,gain,name};
      }catch{failed();}
     };
     job.postMessage(name);
    }catch{failed();}
   };
  }
  const theme=layer(false),drums=layer(true);
  return {
   update(name,riot,level){
    const ending=name==='victory'||name==='defeat';
    if(name==='lobby'||ending)origin=null;
    if(!ending)endingPlayed=null;
    // The rendered bed is about 0.1 RMS. Leave room for the short turn cues.
    volume.gain.setTargetAtTime(level*.1,c.currentTime,.014);
    theme(level?name:null);
    drums(level&&riot?'riot':null);
   },
   lower(seconds){
    const now=c.currentTime;
    recoverAt=Math.max(recoverAt,now+seconds);
    duck.gain.cancelScheduledValues(now);
    duck.gain.setTargetAtTime(.38,now,.036);
    duck.gain.setTargetAtTime(1,recoverAt,.29);
   }
  };
 }
 let unlocked=false,mixer=null,track='lobby',riot=false,hidden=false;
 function syncMusic(){
  if(!unlocked||!window.Worker)return;
  const level=muted||settings.musicMuted||hidden||document.hidden?0:settings.master*settings.music;
  try{
   if(level&&(!mixer||ctx?.state==='suspended')){
    const c=context();
    if(c&&!mixer)mixer=scoreMixer(c);
   }
   mixer?.update(track,riot,level);
  }catch{} // Effects and game controls also work without a music backend.
 }
 function quietMusic(seconds){
  try{mixer?.lower(seconds);}catch{}
 }
 function setScene(room,you,announcement){
  const lobby=!room||room.status==='lobby';
  const ended=room?.status==='finished'&&!announcement;
  setSeason(lobby?null:room.season);
  const previous=track;
  if(ended){
   const seat=room.players.find(p=>p.id===you?.id);
   track=!seat||seat.name===room.winner?'victory':'defeat';
  }else track=lobby?'lobby':room.season||'classic';
  const nextRiot=!lobby&&!ended&&!!room.riot;
  if(track===previous&&nextRiot===riot)return;
  riot=nextRiot;
  syncMusic();
 }
 document.addEventListener('visibilitychange',syncMusic);
 window.addEventListener?.('pagehide',()=>{hidden=true;syncMusic();});
 window.addEventListener?.('pageshow',()=>{hidden=false;syncMusic();});
 function tone(frequency,duration,options={}){
  const level=settings.master*settings.gameplay;
  if(muted||!level)return;
  try{
   const c=context();if(!c)return;
   const start=c.currentTime+(options.delay||0),osc=c.createOscillator(),gain=c.createGain();
   osc.type=options.type||'sine';osc.frequency.setValueAtTime(frequency,start);
   if(options.endFrequency)osc.frequency.exponentialRampToValueAtTime(options.endFrequency,start+duration);
   const volume=Math.min(options.volume??.025,.055)*level;
   gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,volume),start+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
   osc.connect(gain).connect(c.destination);osc.start(start);osc.stop(start+duration+.01);
  }catch{} // Audio must never interrupt a decision.
 }
 // Short filtered noise envelopes resemble a card sliding and landing on felt.
 function paper(kind,{delay=0}={}){
  const level=settings.master*settings.gameplay;if(muted||!level)return true;
  try{
   const c=context();if(c?.state==='suspended')return true; // Never queue an old paper cue behind the browser's gesture gate.
   if(!c?.createBuffer||!c.createBufferSource||!c.createBiquadFilter)return false;
   const drawing=kind==='draw',duration=drawing?.24:.18,start=c.currentTime+delay;
   const buffer=c.createBuffer(1,Math.ceil(c.sampleRate*duration),c.sampleRate),samples=buffer.getChannelData(0);
   for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(.72+.28*Math.sin(i/(drawing?79:31)));
   const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();source.buffer=buffer;
   filter.type='bandpass';filter.Q.setValueAtTime(drawing?.65:.9,start);filter.frequency.setValueAtTime(drawing?1800:950,start);filter.frequency.exponentialRampToValueAtTime(drawing?700:450,start+duration);
   gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime((drawing?.065:.085)*level,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
   source.connect(filter);filter.connect(gain);gain.connect(c.destination);source.start(start);source.stop(start+duration+.01);
   if(!drawing)tone(145,.055,{delay:delay+.075,type:'triangle',volume:.013,endFrequency:85});
   return true;
  }catch{return false;}
 }
 function play(kind,{delay=0}={}){
  if(!kind||(kind==='deadline'&&!settings.deadline))return;
  if(kind==='deadline'||kind==='challenge'||kind==='counter'||kind==='eliminate'||kind.startsWith('attack'))quietMusic(delay+.8);
  else if(kind==='turn'||kind==='response')quietMusic(delay+.34);
  if((kind==='draw'||kind==='discard')&&paper(kind,{delay}))return;
  const note=(frequency,duration,options={})=>tone(frequency,duration,{...options,delay:delay+(options.delay||0),channel:'gameplay'});
  if(kind==='click')note(630,.045,{volume:.012,endFrequency:440});
  else if(kind==='confirm'){note(392,.11,{volume:.02});note(588,.17,{delay:.075,volume:.022});}
  else if(kind==='coin'){note(740,.09,{volume:.025});note(988,.19,{delay:.075,volume:.025});}
  else if(kind==='intrigue'){note(310,.2,{type:'triangle',volume:.017});note(465,.28,{delay:.1,type:'triangle',volume:.018});}
  else if(kind==='challenge'){note(220,.14,{type:'triangle',volume:.029});note(330,.16,{delay:.11,type:'triangle',volume:.023});}
  else if(kind==='counter'){note(460,.09,{type:'triangle',volume:.025});note(350,.19,{delay:.07,type:'triangle',volume:.024});}
  else if(kind==='eliminate'){note(210,.21,{type:'triangle',volume:.032,endFrequency:130});note(165,.34,{delay:.14,volume:.024});}
  else if(kind==='turn'){note(440,.12,{volume:.019});note(660,.18,{delay:.1,volume:.02});}
  else if(kind==='response'){note(660,.08,{type:'triangle',volume:.023});note(880,.12,{delay:.12,type:'triangle',volume:.023});}
  else if(kind==='deadline'){note(520,.075,{volume:.017});note(520,.075,{delay:.16,volume:.017});}
  else if(kind==='draw')note(620,.16,{type:'triangle',volume:.015,endFrequency:260});
  else if(kind==='replace'){note(320,.1,{type:'triangle',volume:.016,endFrequency:540});note(660,.09,{delay:.1,volume:.015});}
  else if(kind==='discard')note(400,.14,{type:'triangle',volume:.015,endFrequency:180});
  else if(kind==='victory'){[392,494,587,784].forEach((f,i)=>note(f,.27,{delay:i*.12,volume:.023}));}
  else if(kind==='defeat'){note(330,.23,{volume:.02});note(262,.3,{delay:.18,volume:.017});}
  else if(kind==='attackPurge'){note(110,.25,{type:'triangle',volume:.032,endFrequency:65});note(165,.2,{delay:.15,volume:.021,endFrequency:82});}
  else if(kind==='attackOverthrow'){[146,196,247].forEach((f,i)=>note(f,.14,{delay:i*.09,type:'triangle',volume:.025}));note(294,.18,{delay:.28,volume:.019});}
  else if(kind==='attackHireBlade'){note(960,.11,{type:'triangle',volume:.018,endFrequency:220});note(1320,.15,{delay:.07,volume:.017,endFrequency:660});}
  else if(kind==='attackAssassinate'){note(520,.22,{type:'triangle',volume:.019,endFrequency:95});note(130,.2,{delay:.16,volume:.016,endFrequency:65});}
  else if(kind==='error')note(220,.15,{type:'triangle',volume:.019,endFrequency:170});
 }
 document.addEventListener('click',e=>{
  const button=(e.composedPath?.()[0]||e.target).closest?.('button');
  if(!button||button.disabled||button.closest('.sound-controls'))return;
  // Claim/counter/loss sounds follow confirmed state, not a rejected click.
  play('click');
 },true);
 // A gesture also unlocks audio when the user joins with a keyboard.
 const unlock=()=>{unlocked=true;if(!muted)try{context();syncMusic();}catch{}};
 document.addEventListener('pointerdown',unlock,{once:true});
 document.addEventListener('keydown',unlock,{once:true});
 // Use the frame on screen. Network state can already be a season ahead.
 let displayedSeason=null;
 function setSeason(season){
  displayedSeason=season||null;
  const controls=document.getElementById('uramakuSoundControls');
  if(!controls||controls.getAttribute('data-season')===displayedSeason)return;
  if(displayedSeason)controls.setAttribute('data-season',displayedSeason);
  else controls.removeAttribute('data-season');
 }
 function renderToggle(){
  const lang=window.URAMAKU_I18N?.getLanguage()||'en';
  const text=(key)=>window.URAMAKU_I18N?.get(key,lang)||key;
  let controls=document.getElementById('uramakuSoundControls');
  if(!controls){controls=document.createElement('div');controls.id='uramakuSoundControls';controls.className='sound-controls';(document.getElementById('matchControls')||document.getElementById('matchBar')||document.body).appendChild(controls);}
  setSeason(displayedSeason);
  controls.innerHTML=`
   <button id="uramakuSoundToggle" class="sound-toggle" type="button" aria-pressed="${!muted}" aria-label="${text(muted?'soundEnable':'soundMute')}">${muted?'🔇':'🔊'} ${text(muted?'soundOff':'soundOn')}</button>
   <button id="uramakuSoundSettings" class="sound-settings-button" type="button" aria-expanded="${settingsOpen}" aria-controls="uramakuSoundPanel">${text('soundSettings')}</button>
   <section id="uramakuSoundPanel" class="sound-settings-panel panel" aria-label="${text('soundSettings')}" ${settingsOpen?'':'hidden'}>
    <div class="sound-panel-heading"><strong>${text('soundSettings')}</strong><button id="closeSoundSettings" type="button" aria-label="${text('soundClose')}">×</button></div>
    ${[['master','soundMaster'],['gameplay','soundGameplay'],['music','soundMusic']].map(([key,label])=>`<label class="sound-volume-row" for="sound-${key}"><span>${text(label)}</span><output id="sound-${key}-value">${Math.round(settings[key]*100)}%</output><input id="sound-${key}" data-sound-volume="${key}" type="range" min="0" max="100" value="${Math.round(settings[key]*100)}"></label>`).join('')}
    <label class="sound-warning-row"><input id="soundMusicMute" type="checkbox" ${settings.musicMuted?'checked':''}>${text('soundMusicMute')}</label>
    <label class="sound-warning-row"><input id="soundDeadline" type="checkbox" ${settings.deadline?'checked':''}>${text('soundWarning')}</label>
    <button type="button" id="testGameSound">${text('soundTest')}</button>
   </section>`;
  controls.querySelector('#uramakuSoundToggle').onclick=()=>{muted=!muted;persist();if(muted)syncMusic();else unlock();renderToggle();controls.querySelector('#uramakuSoundToggle').focus();if(!muted)play('confirm');};
  controls.querySelector('#uramakuSoundSettings').onclick=()=>{settingsOpen=!settingsOpen;renderToggle();controls.querySelector(settingsOpen?'#sound-master':'#uramakuSoundSettings').focus();};
  controls.querySelector('#closeSoundSettings').onclick=closeSettings;
  controls.querySelectorAll('[data-sound-volume]').forEach(input=>{
   input.oninput=()=>{settings[input.dataset.soundVolume]=Number(input.value)/100;controls.querySelector(`#sound-${input.dataset.soundVolume}-value`).textContent=input.value+'%';persist();syncMusic();};
   input.onchange=()=>{if(input.dataset.soundVolume!=='music')play('confirm');};
  });
  controls.querySelector('#soundMusicMute').onchange=e=>{settings.musicMuted=e.target.checked;persist();syncMusic();};
  controls.querySelector('#soundDeadline').onchange=e=>{settings.deadline=e.target.checked;persist();};
  controls.querySelector('#testGameSound').onclick=()=>play('turn');
 }
 function closeSettings(){settingsOpen=false;renderToggle();document.getElementById('uramakuSoundSettings')?.focus();}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&settingsOpen){e.preventDefault();closeSettings();}});
 function gameEvent(event){
  if(!event)return null;
  if(event.type==='attack'||event.type==='claim'){
   return {purge:'attackPurge',overthrow:'attackOverthrow',hireBlade:'attackHireBlade',
    assassinate:'attackAssassinate',intrigue:'intrigue',tax:'coin',extort:'coin'}[event.action]||'confirm';
  }
  return {loss:'eliminate',elimination:'eliminate',challenge:'challenge',counter:'counter',counterEffect:'counter',
   block:'counter',gossip:'intrigue',investigate:'intrigue',disclose:'intrigue',income:'coin',coins:'coin',
   summonReplace:'replace',summonDiscard:'discard',summonWinter:'discard'}[event.type]||'confirm';
 }
 window.UramakuAudio={play,unlock,renderToggle,gameEvent,setSeason,setScene,quietMusic};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',renderToggle);else renderToggle();
})();
