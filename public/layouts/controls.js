(function(){
  'use strict';
  const {scenes,create}=window.URAMAKU_SCENES;
  const {designs,render,compare}=window.URAMAKU_VIEWS;
  const params=new URLSearchParams(window.location.search);
  const validView=key=>Object.hasOwn(designs,key)||key==='compare';
  const el=id=>document.getElementById(id);
  const preview=el('preview'),scene=el('scene'),count=el('count');
  const tabs=Array.from(document.querySelectorAll('[data-view]'));
  let view=validView(params.get('layout'))?params.get('layout'):'table';
  let fit=params.get('fit')==='1';
  let model=create(params.get('scene'),params.get('seats')||4);
  scene.innerHTML=Object.entries(scenes).map(([id,label])=>`<option value="${id}">${label}</option>`).join('');
  scene.value=model.snapshot().scene;
  count.value=String(model.snapshot().count);

  // Compare scales the real desktop board; all three use the current decision.
  function scaleFrames(){
    for(const frame of preview.querySelectorAll('.frame')){
      frame.firstElementChild.style.transform='scale('+frame.clientWidth/1280+')';
    }
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(scaleFrames):null;
  if(!observer)window.addEventListener('resize',scaleFrames);
  function paint(focus=false){
    observer?.disconnect();
    scene.disabled=fit;
    el('reset').disabled=fit;
    el('fit').setAttribute('aria-pressed',String(fit));
    el('fit').textContent=fit?'Return to Classic':'Fit check';
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.view===view));
    const data=fit?create('turn',count.value).snapshot():model.snapshot();
    const comparing=view==='compare';
    el('note').textContent=fit?'Size preview only · Three cards per player and two decks. Return to Classic to play.':
      'One turn with scripted opponents. Switch layouts at any step. No live room.';
    preview.className=fit?'sizing':'';
    preview.innerHTML=(fit?'<div class="ribbon">Size preview only · 3 cards per player · 2 decks</div>':'')+
      (comparing?compare(data,fit):render(data,view,fit));
    if(comparing){
      for(const frame of preview.querySelectorAll('.frame')){
        observer?.observe(frame);
        frame.onclick=()=>run('open',frame.parentElement.querySelector('.open').dataset.value);
      }
      scaleFrames();
    }else if(!fit){
      for(const button of preview.querySelectorAll('[data-counter]'))button.onclick=()=>run('counter',button.dataset.counter);
      for(const name of ['pass','challenge','decline']){
        const button=preview.querySelector('[data-'+name+']');
        if(button)button.onclick=()=>run(name);
      }
    }
    for(const button of preview.querySelectorAll('[data-do]')){
      if((fit||comparing)&&button.dataset.do!=='open')continue;
      button.onclick=()=>run(button.dataset.do,button.dataset.value);
    }
    const query=new URLSearchParams({layout:view,scene:scene.value,seats:count.value});
    if(fit)query.set('fit','1');
    window.history.replaceState(null,'','?'+query);
    if(focus&&!comparing&&!fit){
      const target=preview.querySelector('.prompt');
      target.focus({preventScroll:true});
      const rect=target.getBoundingClientRect();
      if(rect.top<0||rect.bottom>window.innerHeight)target.scrollIntoView({block:'center'});
    }
  }
  function reset(){
    model=create(scene.value,count.value);
    paint();
  }
  function run(cmd,value){
    if(cmd==='open'&&validView(value))view=value;
    else if(fit||view==='compare')return;
    else if(cmd==='next'||cmd==='reset'){
      const ids=Object.keys(scenes);
      if(cmd==='next')scene.value=ids[(ids.indexOf(scene.value)+1)%ids.length];
      model=create(scene.value,count.value);
    }else model.dispatch(cmd,value);
    paint(true);
  }
  for(const tab of tabs)tab.onclick=()=>{view=tab.dataset.view;paint();};
  count.onchange=scene.onchange=el('reset').onclick=reset;
  el('fit').onclick=()=>{fit=!fit;paint();};
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(fit){fit=false;paint();}
    else if(model.snapshot().action||model.snapshot().drawer)run('back');
  });
  paint();
})();
