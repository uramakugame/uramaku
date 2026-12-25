/* The guide reads only the public snapshot. It never inspects a player's hand. */
(function(root){
 'use strict';
 const node=typeof module==='object'&&module.exports;
 const i18n=node?require('../../../shared/i18n'):root.URAMAKU_I18N;
 const game=node?require('../../../shared/game'):root.URAMAKU_GAME;
 const panels=node?require('./game-panels'):root.URAMAKU_PANELS;
 const cards=node?require('./role-cards'):root.URAMAKU_ROLE_CARDS;
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const modeLabels={actions:'actions',howto:'howTo',seasons:'seasons',factions:'modeFaction',riot:'modeTreasury'};
 function tabs(room){
   const list=['actions','howto'];
   if(room.seasons)list.push('seasons');
   if(room.revealFactions)list.push('factions');
   if(room.treasuryMode)list.push('riot');
   return list;
 }
 function content(room,lang='en',tab='howto'){
   // The lobby has no active season, even though the first round will be Spring.
   if(tab==='actions'&&room.status!=='playing'&&room.seasons){
     room={...room,season:null,rules:game.rules({seasons:false})};
   }
   const t=(key,data)=>esc(i18n.get(key,lang,data));
   const action=id=>esc(i18n.action(id,lang));
   const coins=count=>t(count===1?'guideOneCoin':'guideCoins',{count});
   const keys=game.rolesInPlay(room).filter(id=>room.roles[id]);
   const row=(title,body)=>`<li><h3>${title}</h3><p>${body}</p></li>`;
   const lead=copy=>`<p class="guide-lead">${copy}</p>`;
   const portrait=id=>`<img class="portrait-${id}" src="${esc(cards.portrait(id))}" alt="">`;
   const seasonTag=move=>panels.change(room,move,lang)?` <em>${t(room.season)}</em>`:'';
   const tile=(move,copy,tag='')=>`<div><h3>${move==='income'?t('incomeBase'):action(move)}${seasonTag(move)}</h3>${tag?`<small>${tag}</small>`:''}<p>${copy}</p></div>`;
   const rule=room.rules;
   const startingCoins=coins(room.startingCoins??game.startingEconomy(room).coins);
   const goal=room.economyWinThreshold,shortfall=game.wealthShortfall(room);
   if(!tabs(room).includes(tab))tab='howto';

   if(tab==='howto'){
     const objective=!room.treasuryMode||shortfall?t('guideGoal'):goal?t('guideGoalRiot',{goal}):t('guideGoalLobby');
     const counter=`${t('guideCounterStart')} <strong>${t('counter')}</strong> ${t('guideCounterText')}`;
     return lead(objective)+`<ol class="guide-steps">
       ${row(t('guideHand'),t('guideHandText',{count:room.handSize,coins:startingCoins}))}
       ${row(t('guideTurn'),t('guideTurnText')+(room.treasuryMode?'':' '+t('guideForced')))}
       ${row(t('guideClaim'),t('guideClaimText'))}
       ${row(t('guideChallenge'),t('guideChallengeText'))}
       ${row(t('guideCounter'),counter)}
     </ol>`;
   }
   if(tab==='actions'){
     const income=room.riot?t('playerReceivesNoIncome'):rule.income===0?t('winterNoIncome'):t('guideIncome',{coins:coins(rule.income)});
     const general=`<div class="guide-basics">
       ${tile('income',income)}
       ${tile('earn',t('guideEarn',{coins:coins(rule.earn)}))}
       ${tile('purge',t('guidePurge',{coins:coins(rule.costs.purge)}))}
     </div><p class="guide-note">${t('guideGeneral')}${room.riot?' '+t('guideUnavailable'):''}</p>`;
     const ability=(id,type)=>{
       const move=game.ROLES[id][type+'Id'];
       const effect=panels.ability(room,id,type,lang);
       return `<div class="guide-ability"><small>${t(type)}</small>
         <h4>${action(move)}${seasonTag(move)}</h4><p>${esc(effect)}</p></div>`;
     };
     return general+keys.map(id=>`<section class="guide-character" data-guide-role="${id}">
       <h3>${portrait(id)}<span>${esc(i18n.role(id,lang))}${room.revealFactions?`<small>${t(room.roles[id].factionId)}</small>`:''}</span></h3>
       ${ability(id,'action')}${ability(id,'counter')}
     </section>`).join('');
   }
   if(tab==='factions'){
     const groups=['order','underworld'].map(faction=>{
       const members=keys.filter(id=>room.roles[id].factionId===faction);
       return `<section class="guide-faction ${faction}"><h3>${t(faction)}</h3><ul>${members.map(id=>
         `<li>${portrait(id)}${esc(i18n.role(id,lang))}</li>`).join('')}</ul></section>`;
     });
     return lead(t('guideFactions'))+`<div class="guide-pairs">${groups.join('')}</div><ol class="guide-steps">
       ${row(t('guideDeal'),t('guideDraft',{count:room.handSize}))}
       ${row(t('guideReplace'),t('guideReplaceText'))}
       ${row(t('guideRefill'),t('guideRefillText'))}
     </ol>`;
   }
   if(tab==='seasons'){
     // Each round shows its seasonal effects independently of the treasury balance.
     const moves=['income','earn','purge',...(room.treasuryMode?['loot','overthrow']:[])];
     for(const id of keys)moves.push(game.ROLES[id].actionId,game.ROLES[id].counterId);
     return lead(t('guideCycle'))+`<div class="guide-pairs">`+['spring','summer','fall','winter'].map((season,i)=>{
       const snapshot={season,rules:game.rules({seasons:true,roundNumber:i+1}),revealFactions:room.revealFactions};
       const notes=moves.map(move=>{
         const effect=panels.change(snapshot,move,lang);
         if(!effect)return '';
         return `<li>${move==='divinate'?action(move)+' · ':''}${esc(effect)}</li>`;
       });
       const current=room.season===season&&room.status==='playing';
       return `<section class="guide-season" data-season="${season}" aria-current="${current}"><h3>${t(season)}
         ${current?`<em>${t('guideCurrent')}</em>`:''}</h3><ul>${notes.join('')}</ul></section>`;
     }).join('')+'</div>';
   }
   const [two,three,more]=game.startingEconomy(room).goals;
   const target=shortfall?t('wealthShortfall',shortfall):goal?t('guideWealth',{goal}):t('guideWealthTable',{two,three,more});
   const replaces=id=>t('guideReplaces',{action:i18n.action(id,lang)});
   const effects=[t('guideRiot')];
   if(keys.includes('lord'))effects.push(t('guideTax'));
   if(keys.includes('shrineMaiden'))effects.push(t('guideDivine',{action:i18n.action('divinate',lang)}));
   return `<h3 class="guide-lead">${t(shortfall?'guideGoal':'guideRiotGoal')}</h3>
     <p>${target}</p>
     <p>${t('guideRiotSupply',{count:room.treasuryCoinsPerPlayer,coins:startingCoins})}</p>
     <h3 class="guide-subhead">${t('riot')}</h3><p>${effects.join(lang==='jp'?'':' ')}</p>
     <div class="guide-basics">
       ${tile('loot',t(rule.loot>1?'guideWinterLoot':'guideLoot',{loot:rule.loot}),replaces('earn'))}
       ${tile('overthrow',t('guidePurge',{coins:coins(rule.costs.overthrow)}),replaces('purge'))}
     </div>
     <p class="guide-note">${t('guideGeneral')}</p>
     <h3 class="guide-subhead">${t('guideOrder')}</h3><p>${t('guideOrderText')}</p>`;
 }

 // Keep the selected tab through live updates, closing and reloading the same match.
 function create({document,getRoom,getLanguage,changeLanguage}){
   let dialog=null,selected='howto',scope='',lastRender='';
   const keyFor=room=>room?JSON.stringify([room.code,room.matchNumber,room.status==='lobby']):'';
   function remember(){
     try{root.sessionStorage?.setItem('uramaku-guide',JSON.stringify({scope,selected}));}catch{}
   }
   function close(restore=true){
     if(!dialog)return;
     dialog.close?.();dialog.remove();dialog=null;
     if(restore)document.querySelector('#matchRules, #lobbyRulesButton, #rulesButton')?.focus();
   }
   function sync(){
     if(!dialog)return;
     const room=getRoom(),lang=getLanguage();
     if(!room||keyFor(room)!==scope||room.status==='finished'&&dialog.dataset.status==='playing'){close(false);return;}
     // A round can change the palette even when the current tab's text stays the same.
     if(room.status==='playing'&&room.seasons&&room.season)dialog.setAttribute('data-season',room.season);
     else dialog.removeAttribute('data-season');
     const list=tabs(room);
     if(!list.includes(selected)){selected='howto';remember();}
     const markup=content(room,lang,selected);
     const signature=JSON.stringify([list,selected,lang,markup]);
     if(lastRender===signature)return;
     const old=dialog.querySelector('.rules-reference-body');
     const scroll=old?.dataset.page===selected?old.scrollTop:0;
     const focused=document.activeElement?.id;
     const t=key=>esc(i18n.get(key,lang));
     dialog.innerHTML=`<header><h2 id="referenceTitle">${t('gameGuide')}</h2>
       ${i18n.languageToggleEnabled?'<button id="guideLanguage" type="button" aria-label="'+t('languageToggleAria')+'">EN ⇄ JP</button>':''}
       <button id="closeRules" type="button" aria-label="${t('guideClose')}">×</button></header>
       <div class="guide-tabs" role="tablist" aria-labelledby="referenceTitle">
       ${list.map(id=>`<button id="guide-${id}" role="tab" type="button" data-tab="${id}" aria-controls="guide-page" aria-selected="${id===selected}" tabindex="${id===selected?0:-1}">${t(modeLabels[id])}</button>`).join('')}
       </div><div class="rules-reference-body" id="guide-page" data-page="${selected}" tabindex="0" role="tabpanel" aria-labelledby="guide-${selected}">${markup}</div>`;
     lastRender=signature;
     const body=dialog.querySelector('#guide-page');
     body.scrollTop=scroll||0;
     const button=id=>dialog.querySelector('#guide-'+id);
     const select=id=>{selected=id;remember();sync();button(id).focus();};
     list.forEach((id,i)=>{
       button(id).onclick=()=>select(id);
       button(id).onkeydown=event=>{
         const to={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:list.length-1}[event.key];
         if(to===undefined)return;
         event.preventDefault();select(list[(to+list.length)%list.length]);
       };
     });
     dialog.querySelector('#closeRules').onclick=()=>close();
     const language=dialog.querySelector('#guideLanguage');
     if(language)language.onclick=()=>changeLanguage(lang==='jp'?'en':'jp');
     if(old)([...dialog.querySelectorAll('[id]')].find(el=>el.id===focused)||button(selected)).focus({preventScroll:true});
   }
   function toggle(){
     if(dialog){close();return;}
     const room=getRoom();if(!room)return;
     const next=keyFor(room);
     if(next!==scope){
       scope=next;selected='howto';
       try{
         const previous=JSON.parse(root.sessionStorage?.getItem('uramaku-guide')||'null');
         if(previous?.scope===scope&&tabs(room).includes(previous.selected))selected=previous.selected;
       }catch{}
     }
     dialog=document.createElement('dialog');dialog.id='rulesReferenceOverlay';
     dialog.className='rules-reference-modal';dialog.setAttribute('aria-labelledby','referenceTitle');
     dialog.dataset.status=room.status;
     dialog.oncancel=event=>{event.preventDefault();close();};
     dialog.onclick=event=>{
       if(event.target!==dialog)return;
       const r=dialog.getBoundingClientRect();
       if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();
     };
     lastRender='';document.body.appendChild(dialog);sync();
     dialog.showModal();
     dialog.querySelector('[aria-selected="true"]').focus();
   }
   return {toggle,sync,close};
 }
 const api={create,content,tabs};
 if(node)module.exports=api;
 if(root)root.URAMAKU_GUIDE=api;
})(typeof window!=='undefined'?window:null);
