(function(){
  'use strict';
  const {scenes,create,available,seasons}=window.URAMAKU_SCENES;
  const {designs,render,compare,reference}=window.URAMAKU_VIEWS;
  const motion=window.URAMAKU_STUDY_MOTION;
  const params=new URLSearchParams(window.location.search);
  const lessons=window.URAMAKU_LESSONS;
  // Accept existing shared links and keep action IDs stable for saved rooms.
  const fromLink=id=>id==='divine'?'divinate':id;
  const toLink=id=>id==='divinate'?'divine':id;
  const validView=key=>lessons?['table','hand'].includes(key):Object.hasOwn(designs,key)||key==='compare';
  const el=id=>document.getElementById(id);
  const preview=el('preview'),scene=el('scene'),count=el('count'),season=el('season');
  const tabs=Array.from(document.querySelectorAll('[data-view]'));
  const modeButtons=Array.from(document.querySelectorAll('[data-mode]'));
  const keys=['shiki','seasons','factions','riot'];
  const modes={};
  let view=validView(params.get('layout'))?params.get('layout'):'table';
  let model,course,lesson,closeReference;
  function updateTabs(){
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.view===view));
  }
  function library(focus=true){
    motion.clear(preview);
    model=lesson=closeReference=null;
    const menu=el('lessonLibrary');
    preview.innerHTML='';
    preview.hidden=el('practiceNav').hidden=el('lessonCoach').hidden=true;
    menu.innerHTML=lessons.menu(course);
    menu.hidden=false;
    for(const button of menu.querySelectorAll('[data-lesson]'))button.onclick=()=>reset(button.dataset.lesson);
    el('note').textContent='Choose Table or Hand. You can switch at any time.';
    window.history.replaceState(null,'','?layout='+view);
    updateTabs();
    if(focus){menu.querySelector('h1').focus({preventScroll:true});window.scrollTo?.(0,0);}
  }
  function startCourse(enabled){
    course=lessons.catalog(enabled);
    scene.innerHTML=course.map(item=>`<option value="${item.id}">${item.label}</option>`).join('');
    el('allLessons').onclick=()=>library();
    const id=fromLink(params.get('lesson'));
    if(course.some(item=>item.id===id))reset(id,false);
    else library(false);
  }
  const notes={
    spring:'Spring · Income +2. Tax +3. Gossip shows two cards. Intrigue must reveal at least one.',
    summer:'Summer · Earn +2. Divine inspects two cards. Curse asks for 3 coins or 1 influence. Renounce discards privately.',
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
  // The reference uses the reserved decision space. Hovering never changes
  // a choice or moves the hand. A touch still selects the action directly.
  function bindReference(data){
    const panel=preview.querySelector('.move-reference');
    if(!panel)return;
    const center=panel.parentElement;
    panel.id='tableReference';
    let active;
    closeReference=()=>{
      if(!active)return false;
      active.removeAttribute('aria-describedby');
      active=null;
      center.classList.remove('reading-move');
      panel.hidden=true;
      panel.innerHTML='';
      return true;
    };
    for(const move of preview.querySelectorAll('[data-reference]')){
      const open=()=>{
        if(active===move||motion.busy())return;
        closeReference();
        active=move;
        panel.innerHTML=reference(data,move.dataset.reference);
        panel.hidden=false;
        center.classList.add('reading-move');
        move.setAttribute('aria-describedby',panel.id);
      };
      const close=()=>{if(active===move)closeReference();};
      // Movement, not a synthetic enter on rerender, opens a new preview.
      move.onpointermove=e=>{if(e.pointerType!=='touch'&&!e.buttons)open();};
      move.onpointerleave=move.onblur=move.onpointerdown=close;
      move.onfocus=()=>{if(move.matches?.(':focus-visible')!==false)open();};
    }
  }
  function paint(focus=false,snapshot=model.snapshot()){
    closeReference=null;
    observer?.disconnect();
    motion.clear(preview);
    let data=snapshot;
    const current=data.room.season;
    preview.setAttribute('data-season',current||'');
    const selected=keys.filter(key=>modes[key]);
    if(lessons){
      const header=el('lessonCoach');
      header.hidden=view==='table';
      if(view==='table'){
        const coach=data.lessonResult||data.kind==='handoff'?'':lessons.hint(lesson,data,view);
        data={...data,coach,lessonLabel:lesson.label,lessonStart:!data.action&&['turn','ready','claim','counterOffer'].includes(data.kind)};
      }else header.textContent=lessons.hint(lesson,data,view);
    }else{
      season.hidden=!modes.seasons;
      if(current)season.value=current;
      season.disabled=data.kind==='ready'||data.room.pending?.purpose==='draft';
    }
    updateTabs();
    for(const button of modeButtons){
      const key=button.dataset.mode;
      if(key==='seasons'){
        button.disabled=!modes.shiki;
        button.title=modes.shiki?'Change the season after each round':'Add Shiki to use Seasons';
      }
      button.setAttribute('aria-pressed',String(key==='classic'?!selected.some(id=>id!=='shiki'):!!modes[key]));
    }
    const comparing=view==='compare';
    el('note').textContent=lessons?lesson.group+' · '+(course.indexOf(lesson)+1)+' of '+course.length:notes[current]||(data.room.riot?'Chaos · Loot and Overthrow replace Earn and Purge until coins return to the treasury.':
      'Practice with scripted opponents. Combine modes or switch layouts at any step.');
    preview.innerHTML=comparing?compare(data):render(data,view);
    if(comparing){
      for(const frame of preview.querySelectorAll('.frame')){
        observer?.observe(frame);
        frame.onclick=()=>run('open',frame.parentElement.querySelector('.open').dataset.value);
      }
      scaleFrames();
    }else{
      if(view==='table')bindReference(data);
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
    const query=new URLSearchParams(lessons?{layout:view,lesson:toLink(lesson.id)}:{layout:view,scene:toLink(scene.value),seats:count.value});
    if(selected.length)query.set('modes',selected.join(','));
    if(!lessons&&current)query.set('season',current);
    window.history.replaceState(null,'','?'+query);
    if(focus&&!comparing){
      const target=preview.querySelector('.prompt');
      target.focus({preventScroll:true});
      const rect=target.getBoundingClientRect();
      if(rect.top<0||rect.bottom>window.innerHeight)target.scrollIntoView({block:'center'});
    }
  }
  function reset(wanted=scene.value,animate=true){
    const before=model?.snapshot();
    if(lessons){
      lesson=course.find(item=>item.id===wanted);
      if(!lesson)return library();
      scene.value=lesson.id;
      el('lessonLibrary').hidden=true;
      preview.hidden=el('practiceNav').hidden=el('lessonCoach').hidden=false;
      model=lessons.create(lesson,lesson===course.at(-1));
      window.scrollTo?.(0,0);
    }else{
      const list=Object.keys(scenes).filter(key=>available(key,modes));
      scene.innerHTML=list.map(key=>`<option value="${key}">${scenes[key]}</option>`).join('');
      scene.value=list.includes(wanted)?wanted:'turn';
      model=create(scene.value,count.value,{...modes,season:season.value});
      count.value=String(model.snapshot().count);
    }
    paint();
    if(lessons&&animate)(view==='table'?preview.querySelector('.prompt'):el('lessonCoach')).focus({preventScroll:true});
    if(animate&&view!=='compare')motion.show(preview,before,model.snapshot(),'reset');
  }
  function run(cmd,value){
    if(cmd==='open'&&validView(value)){view=value;paint(true);return;}
    if(view==='compare'||motion.busy())return;
    if(cmd==='next'||cmd==='reset'){
      if(lessons&&cmd==='next'){
        if(view==='table'&&!model.snapshot().lessonResult?.passed)return;
        const next=course[course.indexOf(lesson)+1];
        return next?reset(next.id):library();
      }
      const ids=Object.keys(scenes).filter(key=>available(key,modes));
      return reset(cmd==='next'?ids[(ids.indexOf(scene.value)+1)%ids.length]:scene.value);
    }
    const before=model.snapshot();
    const source=motion.capture(preview);
    const lastTurn=model.dispatch(cmd,value,view);
    const after=model.snapshot();
    if(view==='table'){
      const outgoing=cmd==='continue'&&lastTurn?lastTurn:before.room;
      const handoff=motion.handoff(outgoing,before.you,after);
      if(handoff){
        paint(true,handoff);
        motion.show(preview,before,handoff,cmd,value,source);
        motion.pause(preview,()=>{
          paint(true,after);
          motion.show(preview,handoff,after,'income');
        });
        return;
      }
    }
    paint(true,after);
    motion.show(preview,before,after,cmd,value,source);
  }
  function start(enabled){
    for(const tab of tabs)tab.onclick=()=>{
      view=tab.dataset.view;
      if(model)paint();
      else{updateTabs();window.history.replaceState(null,'','?layout='+view);}
    };
    scene.onchange=el('reset').onclick=()=>reset();
    document.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||!model)return;
      if(closeReference?.())return;
      const v=model.snapshot();
      if(v.action||v.drawer)run('back');
    });
    if(lessons)return startCourse(enabled);
    // Older links to the static fit check now open the equivalent playable table.
    const requested=params.get('fit')==='1'?['seasons','factions']:(params.get('modes')||'').split(',');
    // Earlier shared URLs used 'seasons' to request both.
    if(requested.includes('seasons'))requested.push('shiki');
    for(const key of keys)modes[key]=requested.includes(key)&&(enabled||!['shiki','seasons'].includes(key));
    season.innerHTML=seasons.map(id=>`<option value="${id}">${window.URAMAKU_I18N.get(id,'en')}</option>`).join('');
    season.value=seasons.includes(params.get('season'))?params.get('season'):'spring';
    count.value=['2','3','4','5','6'].includes(params.get('seats'))?params.get('seats'):'4';
    for(const button of modeButtons){
      const key=button.dataset.mode;
      if(['shiki','seasons'].includes(key)&&!enabled)continue;
      button.hidden=false;
      button.onclick=()=>{
        if(key==='classic'){
          for(const name of keys)if(name!=='shiki')modes[name]=false;
        }else modes[key]=!modes[key];
        if(!modes.shiki)modes.seasons=false;
        if(key==='seasons'||key==='classic')season.value='spring';
        reset();
      };
    }
    count.onchange=()=>reset();
    season.onchange=()=>reset(scene.value==='deal'?'turn':scene.value);
    reset(fromLink(params.get('scene')),false);
  }
  if(!window.fetch)start(false);
  else window.fetch('/layouts/options.json',{cache:'no-store'})
    .then(response=>response.ok?response.json():{})
    .then(config=>config.shiki===true,()=>false)
    .then(start);
})();
