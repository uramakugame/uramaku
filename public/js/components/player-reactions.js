/* One preset-reaction menu/bubble renderer for live rooms and tutorial preview. */
(function(root){
 'use strict';
 const presets=root.URAMAKU_REACTIONS,i18n=root.URAMAKU_I18N,instances=new WeakMap();
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const word=(key,lang)=>i18n.get(key,lang);
 const eligible=(room,you,preview=false)=>(['playing','finished'].includes(room?.status)||preview&&room?.status==='lobby')&&room.players.some(p=>p.id===you?.id);
 function controls({room,you,lang='en',preview=false,compact=false}){
  if(!eligible(room,you,preview))return '';
  const label=esc(word('react',lang));
  const icon='<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 11.3c0 4.5-3.9 8-8.8 8a10 10 0 0 1-3-.45L4 21l.95-5A7.6 7.6 0 0 1 3.2 11.3c0-4.5 3.9-8 8.8-8s8.8 3.5 8.8 8Z"/><path d="M9 9.3v.4m6-.4v.4M8.8 13a4.1 4.1 0 0 0 6.4 0"/></svg>';
  return `<div class="reaction-tools"><button type="button" class="small" data-reaction-toggle aria-label="${label}" aria-expanded="false" aria-controls="reactionChoices">${compact?icon:label}</button><div id="reactionChoices" class="reaction-menu" role="group" aria-label="${esc(word('reactionMenu',lang))}" hidden>${presets.ids.map(id=>`<button type="button" class="small" data-reaction="${id}">${esc(word(presets.keys[id],lang))}</button>`).join('')}</div></div>`;
 }
 function install({container,document=container.ownerDocument,window=root,socket=null,getRoom,getYou,getLanguage,report=()=>{},clock=()=>Date.now(),preview=false}){
  if(instances.has(container))return instances.get(container);
  const bubbles=new Map();let code=null,match=null,open=false,nextAt=0,inFlight=false,cooldownTimer,generation=0;
  const find=id=>{
   const board=container.querySelector('#liveBoard');
   if(board)return Array.from((board.shadowRoot||board).querySelectorAll('[data-seat]')).find(el=>el.dataset.seat===id);
   return Array.from(container.querySelectorAll('.player[data-player-id]')).find(el=>el.dataset.playerId===id);
  };
  function remove(entry){clearTimeout(entry.timer);entry.animation?.cancel?.();entry.element.remove();if(bubbles.get(entry.id)===entry)bubbles.delete(entry.id);}
  function reset(){generation++;open=false;nextAt=0;inFlight=false;clearTimeout(cooldownTimer);for(const entry of [...bubbles.values()])remove(entry);}
  function place(entry){
   const target=find(entry.id);if(!target)return remove(entry);
   const box=target.getBoundingClientRect(),vw=window.innerWidth||1024,vh=window.innerHeight||768;
   entry.element.hidden=box.bottom<0||box.top>vh;if(entry.element.hidden)return;
   const bubble=entry.element,room=getRoom();
   // The live table may still be presenting the previous turn's result.
   // Tutorials and the legacy board already expose the displayed room.
   const season=target.closest('.stage')?.getAttribute('data-season')??(room?.seasons?room.season:null);
   if(season)bubble.setAttribute('data-season',season);
   else bubble.removeAttribute('data-season');
   // The seat can span the full mobile board. Anchor to the physical hand,
   // including lost cards, rather than the seat or the number of live cards.
   const cards=entry.id===getYou()?.id&&target.querySelector('.own-hand .cards');
   if(cards){
    const hand=cards.getBoundingClientRect();
    const edge=Math.min(hand.left,cards.children[0]?.getBoundingClientRect().left??hand.left);
    const beside=edge>=94,compact=edge<130;
    bubble.classList.toggle('bubble-left',beside);
    bubble.classList.toggle('bubble-compact',compact);
    bubble.classList.remove('bubble-below');
    const width=beside?Math.min(142,edge-(compact?20:28)):Math.min(108,vw-24);
    bubble.style.width=width+'px';
    const height=bubble.offsetHeight||36;
    let left=beside?edge-width-(compact?10:16):Math.max(12,edge);
    let top=beside?hand.top+(hand.height-height)/2:hand.top-height-14;
    if(!beside){
     // On narrow screens use the free space beside the name if the prompt
     // extends all the way down to the hand.
     const prompt=target.closest('.stage')?.querySelector('.prompt')?.getBoundingClientRect();
     const name=target.querySelector('.identity')?.getBoundingClientRect();
     if(prompt&&name&&top<prompt.bottom+4&&name.left>=70){
      bubble.style.width=Math.min(width,name.left-16)+'px';
      left=8;top=Math.max(hand.bottom+4,name.top+(name.height-(bubble.offsetHeight||height))/2);
     }
    }
    Object.assign(bubble.style,{left:left+'px',top:top+'px'});
    return;
   }
   const width=Math.min(210,Math.max(100,box.width),vw-24),height=entry.element.offsetHeight||44;
   const below=box.top<height+20;
   entry.element.classList.toggle('bubble-below',below);
   Object.assign(entry.element.style,{width:width+'px',left:Math.max(12,Math.min(vw-width-12,box.left+box.width/2-width/2))+'px',top:Math.max(10,Math.min(vh-height-10,below?box.bottom+8:box.top-height-8))+'px'});
  }
  function sync(){
   const room=getRoom(),roomCode=room?.code??null,matchNumber=room?.matchNumber||1;
   if(code!==roomCode||match!==matchNumber){reset();code=roomCode;match=matchNumber;}
   const scope=container.querySelector('#liveBoard')?.shadowRoot||container;
   const toggle=scope.querySelector('[data-reaction-toggle]'),menu=scope.querySelector('.reaction-menu');
   const cooling=nextAt>Date.now(),disabled=inFlight||cooling||(socket&&!socket.connected);
   if(toggle){toggle.disabled=!!disabled;toggle.title=cooling?word('reactionCooldown',getLanguage()):'';toggle.setAttribute('aria-expanded',String(open));toggle.onclick=()=>{if(!eligible(getRoom(),getYou(),preview&&!socket)||disabled)return;open=!open;sync();};}
   if(menu){
     menu.hidden=!open;
     menu.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault?.();open=false;sync();toggle?.focus();}};
     if(toggle)toggle.onkeydown=event=>{
       if(open&&event.key==='Escape')menu.onkeydown(event);
       if(event.key==='ArrowDown'&&!disabled){event.preventDefault();open=true;sync();menu.querySelector('button')?.focus();}
     };
   }
   for(const button of scope.querySelectorAll('[data-reaction]')){button.disabled=!!disabled;button.onclick=()=>choose(button.dataset.reaction);}
   for(const entry of [...bubbles.values()]){
    if(entry.until<=Date.now()||!room?.players.some(p=>p.id===entry.id)){remove(entry);continue;}
    const label=word(presets.keys[entry.reaction],getLanguage());entry.element.textContent=label;entry.element.setAttribute('aria-label',(room.players.find(p=>p.id===entry.id)?.name||'')+': '+label);place(entry);
   }
  }
  function receive(event){
   const room=getRoom(),remaining=Math.min(presets.duration,event?.expiresAt-clock());
   if(event?.roomCode!==room?.code||(event.matchNumber||1)!==(room.matchNumber||1)||!presets.valid(event?.reaction)||!Number.isFinite(remaining)||remaining<=0||!room.players.some(p=>p.id===event.playerId)||!find(event.playerId))return;
   sync();const previous=bubbles.get(event.playerId);if(previous?.expiresAt===event.expiresAt&&previous.reaction===event.reaction)return;
   if(previous)remove(previous);
   const element=document.createElement('div');element.className='player-reaction-bubble';element.setAttribute('role','status');element.setAttribute('aria-live','polite');element.setAttribute('data-player-reaction',event.playerId);document.body.appendChild(element);
   const entry={id:event.playerId,reaction:event.reaction,expiresAt:event.expiresAt,until:Date.now()+remaining,element};bubbles.set(entry.id,entry);sync();
   entry.timer=setTimeout(()=>remove(entry),remaining);
   if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){try{entry.animation=element.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)',offset:.08},{opacity:1,offset:.9},{opacity:0}],{duration:remaining,easing:'ease-out',fill:'forwards'});entry.animation.finished?.then(()=>remove(entry),()=>{});}catch{}}
  }
  function choose(reaction){
   const room=getRoom(),you=getYou();
   if(!presets.valid(reaction)||!eligible(room,you,preview&&!socket)||inFlight||nextAt>Date.now()||socket&&!socket.connected)return;
   const roomCode=room.code,matchNumber=room.matchNumber||1,version=generation;open=false;inFlight=true;nextAt=Date.now()+presets.cooldown;
   clearTimeout(cooldownTimer);cooldownTimer=setTimeout(sync,presets.cooldown);sync();
   if(!socket){inFlight=false;receive({roomCode,matchNumber,playerId:you.id,reaction,expiresAt:clock()+presets.duration});sync();return;}
   socket.timeout(3000).emit('reaction',{reaction,expectedMatch:matchNumber},(error,result)=>{
    if(generation!==version||getRoom()?.code!==roomCode)return;
    inFlight=false;
    if(error||result?.error){nextAt=0;report(error?word('reactionFailed',getLanguage()):i18n.translate(result.error,getLanguage()));}
    else{nextAt=Date.now()+presets.cooldown;clearTimeout(cooldownTimer);cooldownTimer=setTimeout(sync,presets.cooldown);}
    sync();
   });
  }
  document.addEventListener('pointerdown',event=>{if(open&&!(event.composedPath?.()[0]||event.target).closest?.('.reaction-tools')){open=false;sync();}});
  window.addEventListener('resize',sync);window.addEventListener('scroll',()=>{for(const entry of [...bubbles.values()])place(entry);},true);
  socket?.on('reaction',receive);socket?.on('disconnect',sync);
  const api={sync,reset,receive};instances.set(container,api);return api;
 }
 root.URAMAKU_PLAYER_REACTIONS={controls,install};
})(typeof window!=='undefined'?window:null);
