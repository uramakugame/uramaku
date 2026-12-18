(function(){
  'use strict';
  const {scenes,create,available,seasons}=window.URAMAKU_SCENES;
  const {designs,render,compare}=window.URAMAKU_VIEWS;
  const motion=window.URAMAKU_STUDY_MOTION;
  const params=new URLSearchParams(window.location.search);
  const validView=key=>Object.hasOwn(designs,key)||key==='compare';
  const el=id=>document.getElementById(id);
  const preview=el('preview'),scene=el('scene'),count=el('count'),season=el('season');
  const tabs=Array.from(document.querySelectorAll('[data-view]'));
  const modeButtons=Array.from(document.querySelectorAll('[data-mode]'));
  const keys=['seasons','factions','riot'];
  const modes={};
  let view=validView(params.get('layout'))?params.get('layout'):'table';
  let model;
  const notes={
    spring:'Spring · Income +2. Tax +3. Gossip shows two cards. Intrigue must reveal at least one.',
    summer:'Summer · Earn +2. Divinate inspects two cards. Renounce discards privately.',
    fall:'Fall · Purge, Overthrow, Contract, Assassinate and Retaliate cost 1 less.',
    winter:'Winter · No income. Loot 2. Extort and Enforce 3. Summon draws two and discards two.'
  };
  // Frames scale the real board. Both views read the same private decision.
  function scaleFrames(){
    for(const frame of preview.querySelectorAll('.frame')){
      frame.firstElementChild.style.transform='scale('+frame.clientWidth/1280+')';
    }
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(scaleFrames):null;
  if(!observer)window.addEventListener('resize',scaleFrames);
  function paint(focus=false){
    observer?.disconnect();
    motion.clear(preview);
    const data=model.snapshot(),current=data.room.season;
    preview.setAttribute('data-season',current||'');
    const selected=keys.filter(key=>modes[key]);
    season.hidden=!modes.seasons;
    if(current)season.value=current;
    season.disabled=data.kind==='ready'||data.room.pending?.purpose==='draft';
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.view===view));
    for(const button of modeButtons){
      const key=button.dataset.mode;
      button.setAttribute('aria-pressed',String(key==='classic'?!selected.length:!!modes[key]));
    }
    const comparing=view==='compare';
    el('note').textContent=notes[current]||(data.room.riot?'Chaos · Loot and Overthrow replace Earn and Purge until coins return to the treasury.':
      'Practice with scripted opponents. Combine modes or switch layouts at any step.');
    preview.innerHTML=comparing?compare(data):render(data,view);
    if(comparing){
      for(const frame of preview.querySelectorAll('.frame')){
        observer?.observe(frame);
        frame.onclick=()=>run('open',frame.parentElement.querySelector('.open').dataset.value);
      }
      scaleFrames();
    }else{
      for(const name of ['pass','challenge','decline','counter','deck','inspect','payment','choose-card']){
        const attr='data-'+name;
        for(const button of preview.querySelectorAll('['+attr+']')){
          button.onclick=()=>run(name==='choose-card'?'card':name,button.getAttribute(attr));
          if(name==='choose-card')button.onkeydown=e=>{
            if(e.key==='Enter'||e.key===' '){e.preventDefault();button.click();}
          };
        }
      }
    }
    for(const button of preview.querySelectorAll('[data-do]')){
      if(comparing&&button.dataset.do!=='open')continue;
      button.onclick=()=>run(button.dataset.do,button.dataset.value);
    }
    const query=new URLSearchParams({layout:view,scene:scene.value,seats:count.value});
    if(selected.length)query.set('modes',selected.join(','));
    if(current)query.set('season',current);
    window.history.replaceState(null,'','?'+query);
    if(focus&&!comparing){
      const target=preview.querySelector('.prompt');
      target.focus({preventScroll:true});
      const rect=target.getBoundingClientRect();
      if(rect.top<0||rect.bottom>window.innerHeight)target.scrollIntoView({block:'center'});
    }
  }
  function reset(wanted=scene.value,animate=true){
    const list=Object.keys(scenes).filter(key=>available(key,modes));
    scene.innerHTML=list.map(key=>`<option value="${key}">${scenes[key]}</option>`).join('');
    scene.value=list.includes(wanted)?wanted:'turn';
    const before=model?.snapshot();
    model=create(scene.value,count.value,{...modes,season:season.value});
    count.value=String(model.snapshot().count);
    paint();
    if(animate&&view!=='compare')motion.show(preview,before,model.snapshot(),'reset');
  }
  function run(cmd,value){
    if(cmd==='open'&&validView(value)){view=value;paint(true);return;}
    if(view==='compare'||motion.busy())return;
    if(cmd==='next'||cmd==='reset'){
      const ids=Object.keys(scenes).filter(key=>available(key,modes));
      return reset(cmd==='next'?ids[(ids.indexOf(scene.value)+1)%ids.length]:scene.value);
    }
    const before=model.snapshot();
    const source=motion.capture(preview);
    model.dispatch(cmd,value);
    paint(true);
    motion.show(preview,before,model.snapshot(),cmd,value,source);
  }
  function start(enabled){
    // Older links to the static fit check now open the equivalent playable table.
    const requested=params.get('fit')==='1'?['seasons','factions']:(params.get('modes')||'').split(',');
    for(const key of keys)modes[key]=requested.includes(key)&&(key!=='seasons'||enabled);
    season.innerHTML=seasons.map(id=>`<option value="${id}">${window.URAMAKU_I18N.get(id,'en')}</option>`).join('');
    season.value=seasons.includes(params.get('season'))?params.get('season'):'spring';
    count.value=['2','3','4','5','6'].includes(params.get('seats'))?params.get('seats'):'4';
    for(const button of modeButtons){
      const key=button.dataset.mode;
      if(key==='seasons'&&!enabled)continue;
      button.hidden=false;
      button.onclick=()=>{
        if(key==='classic')for(const name of keys)modes[name]=false;
        else modes[key]=!modes[key];
        if(key==='seasons'||key==='classic')season.value='spring';
        reset();
      };
    }
    for(const tab of tabs)tab.onclick=()=>{view=tab.dataset.view;paint();};
    count.onchange=scene.onchange=el('reset').onclick=()=>reset();
    season.onchange=()=>reset(scene.value==='deal'?'turn':scene.value);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&(model.snapshot().action||model.snapshot().drawer))run('back');
    });
    reset(params.get('scene'),false);
  }
  if(!window.fetch)start(false);
  else window.fetch('/layouts/options.json',{cache:'no-store'})
    .then(response=>response.ok?response.json():{})
    .then(config=>config.seasons===true,()=>false)
    .then(start);
})();
