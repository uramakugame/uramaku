/* Home and lobby design review. The style stays local to this browser.
   An optional four-seat example uses shared lobby rules and no connection. */
(function(root){
 'use strict';
 const params=new URLSearchParams(root.location.search);
 const styles=['jade','ink','festival'];
 let style=params.get('style');
 if(!styles.includes(style))return;
 const game=root.URAMAKU_GAME;
 const sample=params.get('preview')==='lobby';
 const url=example=>'/?style='+style+(example?'&preview=lobby':'');
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function bar(t,inLobby){
   const select=styles.map(id=>`<button type="button" data-front="${id}" aria-pressed="${style===id}">${esc(t('style_'+id))}</button>`).join('');
   const link=sample||!inLobby?`<a data-front-link href="${url(!sample)}">${esc(t(sample?'designHome':'sampleLobby'))} <span aria-hidden="true">↗</span></a>`:'';
   return `<nav class="design-switch" aria-label="${esc(t('designPreview'))}">
     <strong>${esc(t(sample?'sampleLobby':'designPreview'))}</strong><div>${select}</div>${link}
   </nav>`;
 }
 function art(lang){
   const portrait=root.URAMAKU_ROLE_CARDS.portrait;
   if(style==='festival')return '<img class="ensemble" width="1774" height="887" src="/assets/images/lobby-banner.png" alt="">';
   if(style==='ink')return `<img class="ink-portrait" width="620" height="670" src="${esc(portrait('courtesan'))}" alt="">`;
   return ['swordsman','courtesan','lord'].map(id=>`<div class="fan-influence">
     <img class="portrait-${id}" src="${esc(portrait(id))}" alt="">
     <span>${esc(root.URAMAKU_I18N.role(id,lang))}</span></div>`).join('');
 }
 function bind(app,lang){
   const shell=app.querySelector('.lobby-shell');
   if(!shell)return;
   const items=shell.querySelectorAll('[data-front]');
   const refresh=()=>{
     shell.setAttribute('data-style',style);
     for(const x of items)x.setAttribute('aria-pressed',String(x.dataset.front===style));
     const link=shell.querySelector('[data-front-link]');
     if(link)link.setAttribute('href',url(!sample));
     const plate=shell.querySelector('.front-art');
     if(plate)plate.innerHTML=art(lang);
   };
   refresh();
   for(const button of items)button.onclick=()=>{
     if(!styles.includes(button.dataset.front)||button.dataset.front===style)return;
     style=button.dataset.front;
     params.set('style',style);
     root.history.replaceState(root.history.state,'','?'+params.toString()+root.location.hash);
     // Keep focus, the open sections, pending settings, and a typed room name.
     refresh();
   };
 }
 function example(){
   const seats=['You','Mei','Akira','Sora'].map((name,i)=>({
     id:'sample'+i,name,connected:true,alive:true,ready:i===1||i===2,influences:[],coins:0
   }));
   const room=game.createGame('DEMO',seats[0]);
   room.players=seats;room.name='The Moon Pavilion';
   const id=room.hostId;
   function snapshot(){
     return {room:{...game.publicState(room),shikiAvailable:room.shikiAvailable===true},you:game.privateState(room,id)};
   }
   function update(event,data){
     switch(event){
       case 'setRoomDetails':
         if(data.name)room.name=data.name;
         if(data.visibility)room.visibility=data.visibility;
         break;
       case 'setMaxPlayers':return game.configureMaxPlayers(room,id,data.maxPlayers);
       case 'setChallengeTimer':return game.configureChallengeTimer(room,id,data);
       case 'setRevealFactions':room.revealFactions=data.enabled;break;
       case 'setTreasuryMode':return game.configureTreasuryMode(room,id,data);
       case 'setShiki':if(!room.shikiAvailable)return {ok:false};return game.configureShiki(room,id,data);
       case 'kickPlayer':return game.removeLobbyPlayer(room,id,data.targetId);
       case 'ready':room.players[0].ready=data.ready;break;
       default:return {ok:false};
     }
     return {ok:true};
   }
   function options(redraw){
     root.fetch('/layouts/options.json',{cache:'no-store'}).then(r=>r.json()).then(options=>{
       if(options.shiki===true){room.shikiAvailable=true;redraw();}
     }).catch(()=>{}); // Stay on the base game if the flag is unavailable.
   }
   return {snapshot,update,options};
 }
 root.URAMAKU_ENTRANCE={bar,bind,sample:sample?example():null,home:()=>url(false)};
})(window);
