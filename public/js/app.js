const exampleLobby=window.URAMAKU_ENTRANCE?.sample;
const socket = exampleLobby?io({autoConnect:false}):io();
const app = document.getElementById('app');
let challengeCountdownTimer=null, serverClockOffset=0, warnedChallengeKey=null;
let referenceLanguage=window.URAMAKU_I18N.getLanguage();
const i18n=window.URAMAKU_I18N;
const t=(key,params)=>i18n.get(key,referenceLanguage,params);
const tl=(string)=>i18n.translate(string,referenceLanguage);
const roleName=(id)=>i18n.role(id,referenceLanguage);
const roleAction=(id)=>i18n.action(id,referenceLanguage);
function languageToggleMarkup(){if(!i18n.languageToggleEnabled)return '';return `<button id="languageToggle" class="language-toggle small" type="button" aria-label="${t('languageToggleAria')}" title="${t('languageToggleAria')}"><span class="language-option ${referenceLanguage==='en'?'is-active':''}">EN</span><span class="language-switch-arrow" aria-hidden="true">⇄</span><span class="language-option ${referenceLanguage==='jp'?'is-active':''}">JP</span></button>`;}
function localizeRoom(root=document.body){i18n.apply(root,referenceLanguage);document.documentElement.lang=referenceLanguage==='jp'?'ja':'en';}
function changeLanguage(lang){referenceLanguage=lang==='jp'?'jp':'en';i18n.setLanguage(referenceLanguage);const overlay=document.getElementById('rulesReferenceOverlay');if(overlay)overlay.remove();render();window.UramakuAudio?.renderToggle();if(overlay)showRules();const stack=document.getElementById('actionAnnouncements');if(stack)for(const toast of stack.children){if(toast.dataset.originalMessage)toast.textContent=tl(toast.dataset.originalMessage);}}
function bindLanguageToggle(){document.getElementById('languageToggle')?.addEventListener('click',()=>changeLanguage(referenceLanguage==='en'?'jp':'en'));}
let roomCode=null, me=null, state=null, notice='', noticeTimer=null;
const roleTooltips=window.URAMAKU_TOOLTIPS.install({getState:()=>state,getLanguage:()=>referenceLanguage});
const reactionSession=window.URAMAKU_PLAYER_REACTIONS.install({container:app,socket,getRoom:()=>state,getYou:()=>me,getLanguage:()=>referenceLanguage,clock:()=>Date.now()+serverClockOffset,report:message=>show(message)});
function matchToolbar(){
 const kicks=state.players.filter(kickEligible).map(p=>`<button type="button" data-kick-id="${esc(p.id)}">Kick ${esc(p.name)}</button>`).join('');
 const solo=state.players.some(p=>p.bot);
 return `${solo?'<span class="solo-label">Solo · 3 bots</span>':`<button type="button" id="matchCode" aria-label="Copy room code">${esc(state.code)}</button>`}
   <div class="live-tools-end">${kicks}${rematchButtonMarkup()}<button type="button" id="matchRules">Rules</button>
   </div><button type="button" id="matchExit">${esc(t('leaveMatch'))}</button>`;
}
function bindMatchToolbar(){
 app.querySelector('#matchCode')?.addEventListener('click',event=>copyRoomCode(event.currentTarget));
 app.querySelector('#matchRules').onclick=showRules;
 app.querySelector('#matchExit').onclick=exitCurrentRoom;
 bindKickControls();bindRematchButtons();
}
let announcedWinnerRoom=null,rematchPending=false;
let targetSelectionAction=null;
let roomNameDraft=null;
let kickPendingId=null,kickRoomCode=null;
let pendingReplacementChoice=null;
// One forced-Purge explanation per turn. Targeting starts automatically; the
// explanation is dismissible without canceling the required action.
let forcedPurgeKey=null, forcedPurgeExplainerOpen=false, forcedPurgeTargetSubmitted=false;
function syncMandatoryPurgeTargeting(){
 const required=state?.status==='playing'&&state.mandatoryPurge===true&&state.turnPlayerId===me?.id&&me?.alive&&(!state.pending);
 if(!required)return;
 const key=`${state.code}:${state.turnNumber}:${me.id}`;
 if(forcedPurgeKey!==key){
   forcedPurgeKey=key;forcedPurgeExplainerOpen=true;forcedPurgeTargetSubmitted=false;
 }
 if(!forcedPurgeTargetSubmitted)targetSelectionAction='purge';
}
function mandatoryPurgeExplainer(){
 if(!state?.mandatoryPurge||state.status!=='playing'||state.turnPlayerId!==me?.id||state.pending||!forcedPurgeExplainerOpen||forcedPurgeTargetSubmitted)return '';
 return `<aside class="forced-purge-explainer" role="status" aria-label="Mandatory Purge explanation"><div class="forced-purge-heading"><strong>Mandatory Purge</strong><button type="button" id="dismissMandatoryPurge" aria-label="Dismiss explanation">×</button></div><p>Purge was selected automatically because you have <strong>10 or more coins after Income</strong>.</p><p><strong>Select an opponent</strong> to eliminate an influence. Purge costs ${state.purgeCost??7} coins and cannot be challenged.</p></aside>`;
}
const ACTION_ANNOUNCEMENT_DURATION=2500;
const ACTION_FADE_OUT_MS=540;
const ANNOUNCEMENT_GAP_MS=1000;
let previousAnnouncementRemovalAt=0;
const $ = (s)=>document.querySelector(s);
window.URAMAKU_ANNOUNCEMENTS={show:showActionAnnouncement};
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
// Role tooltips and general-action descriptions
function roleHint(role){
 return window.URAMAKU_PANELS.roleHint(state,role,referenceLanguage);
}
function generalActionHint(action){
 return window.URAMAKU_PANELS.generalHint(state,action,referenceLanguage);
}

// A private reconnect token restores this browser tab's seat on refresh or a
// temporary socket disconnect. Never use a nickname alone to authenticate.
const SEAT_STORAGE_KEY='uramaku-seat';
function savedSeat(){try{return JSON.parse(sessionStorage.getItem(SEAT_STORAGE_KEY)||'null');}catch{return null;}}
function rememberSeat(result){
 if(!result?.code||!result.resumeToken)return;
 try{sessionStorage.setItem(SEAT_STORAGE_KEY,JSON.stringify({code:result.code,token:result.resumeToken,...(result.intentId?{intentId:result.intentId}:{})}));return true;}catch{return false;}
}
window.URAMAKU_COMMAND_SESSION=window.URAMAKU_COMMAND_SENDER.create({socket,getView:()=>({room:state,you:me}),report:message=>show(message)});
window.URAMAKU_ROOM_BROWSER_SESSION=window.URAMAKU_PUBLIC_ROOMS.install({socket,document,getLanguage:()=>referenceLanguage,onJoin:room=>openEntryDialog('join',room)});
function renderExample(){
 const example=exampleLobby.snapshot();
 state=example.room;me=example.you;render();
}
function send(event,data={}){
 const sample=window.URAMAKU_ENTRANCE?.sample;
 if(sample){
   const result=sample.update(event,data);
   if(result.ok)renderExample();
   else if(result.error)show(result.error);
   return result.ok;
 }
 if(window.URAMAKU_PRESENTATION?.busy(app)&&['action','chooseDeck','chooseCard','choosePayment','returnInspection','challenge','passChallenge','counter','declineCounter','loseInfluence','summonChoice','intrigueReveal','intrigueSharing','sharePrivateIntel','endTurn'].includes(event))return false;
 if(event==='summonChoice'&&data.choice==='replace'&&Number.isInteger(data.cardIndex)&&state?.pending?.kind==='summon'&&state.pending.stage==='preview'&&state.pending.claimantId===me?.id){pendingReplacementChoice={code:state.code,playerId:me.id,turnNumber:state.turnNumber,slot:data.cardIndex};}
 return window.URAMAKU_COMMAND_SESSION.send(event,data);
}
let quickBotRoom=null;
const liveMatch=window.URAMAKU_LIVE?.create({app,send,toolbar:matchToolbar,bindToolbar:bindMatchToolbar,syncReactions:reactionSession.sync,clock:()=>Date.now()+serverClockOffset});
// Live room snapshots, reconnects and notices
socket.on('state',d=>{
 if(!roomCode||d?.room?.code!==roomCode)return;
 if(state?.code===d.room.code&&(d.room.matchNumber||1)<(state.matchNumber||1))return;
 if(state?.code===d.room.code&&(d.room.matchNumber||1)!==(state.matchNumber||1)){
  window.URAMAKU_PRESENTATION.cancel(app);window.URAMAKU_COMMAND_SESSION.reset();reactionSession.reset();window.URAMAKU_INTEL.cancel(app);
  document.querySelectorAll('.action-announcements,.rules-reference-overlay,#victoryDialog').forEach(el=>el.remove());
  announcedWinnerRoom=null;rematchPending=false;previousAnnouncementRemovalAt=0;kickPendingId=null;kickRoomCode=null;targetSelectionAction=null;pendingReplacementChoice=null;
  forcedPurgeKey=null;forcedPurgeExplainerOpen=false;forcedPurgeTargetSubmitted=false;roomNameDraft=null;
 }

 if(Number.isFinite(d.serverNow))serverClockOffset=d.serverNow-Date.now();
 window.URAMAKU_PRESENTATION.enqueue(app,{code:d.room.code,run:(complete,current)=>presentRoomSnapshot(d,complete,current)});
});
function presentRoomSnapshot(d,complete,current){
 if(!current()||roomCode!==d.room.code){complete();return;}
 const sameMatch=state?.code===d.room.code&&(state.matchNumber||1)===(d.room.matchNumber||1);
 const previous=sameMatch?state:null,previousYou=sameMatch?me:null,next=d.room,nextYou=d.you,choice=pendingReplacementChoice;
 window.URAMAKU_ROOM_BROWSER_SESSION?.close();window.URAMAKU_COMMAND_SESSION?.resume();
 if(liveMatch&&referenceLanguage==='en'&&next.status!=='lobby'){
   state=next;me=nextYou;roomCode=next.code;pendingReplacementChoice=null;kickPendingId=null;
   roleTooltips.hide();clearTimeout(challengeCountdownTimer);
   liveMatch.present({room:next,you:nextYou,previous,previousYou,current,complete:()=>{
     if(!current())return;
     reactionSession.sync();
     if(next.status==='finished'&&announcedWinnerRoom!==next.code){
       announcedWinnerRoom=next.code;showVictory(next.winner||'A player',next.winType==='economy',next.economyWinThreshold);
     }
     complete();
   }});
   return;
 }
 if(previous&&previous.code===next.code)for(const entry of window.URAMAKU_FEEDBACK.newLogEntries(previous,next)){
  const announcement=announcementForLog(entry);if(announcement)showActionAnnouncement(announcement);
 }
 function paint(room,you){
  state=room;me=you;roomCode=room.code;
  if(room.status!=='finished'){rematchPending=false;document.getElementById('victoryDialog')?.remove();}
  if(!room.presentationPhase)syncMandatoryPurgeTargeting();else targetSelectionAction=null;
  render();
 }
 window.URAMAKU_FEEDBACK.present({container:app,before:previous,after:next,oldYou:previousYou,you:nextYou,replacementChoice:choice,lang:referenceLanguage,render:paint,current,complete:()=>{
  if(!current())return;
  if(next.pending?.kind!=='summon'||pendingReplacementChoice?.code!==next.code)pendingReplacementChoice=null;
  paint(next,nextYou);
  if(next.status==='lobby'&&quickBotRoom===next.code){quickBotRoom=null;send('startGame',{bots:3});}
  if(next.status==='finished'&&announcedWinnerRoom!==next.code){announcedWinnerRoom=next.code;showVictory(next.winner||'A player',next.winType==='economy',next.economyWinThreshold);}
  if(next.status!=='finished'&&announcedWinnerRoom===next.code)announcedWinnerRoom=null;
  complete();
 }});
}
socket.on('notice' ,d=>{
 kickPendingId=null;
  pendingReplacementChoice=null;
  // Restore compulsory targeting if the action was rejected by the server
  // (for example, because a target became ineligible before the request arrived).
  if(forcedPurgeTargetSubmitted&&state?.mandatoryPurge&&state.status==='playing'&&state.turnPlayerId===me?.id&&!state.pending){
    forcedPurgeTargetSubmitted=false;forcedPurgeExplainerOpen=true;targetSelectionAction='purge';render();
  }
  show(d.message);
});
socket.on('connect_error',error=>show(error?.message==='The server is full. Please try again later.'?error.message:t('connectionFailed')));
socket.on('disconnect',()=>window.URAMAKU_COMMAND_SESSION.disconnect());
socket.on('connect',()=>{
 const seat=savedSeat();if(!seat?.code||!seat?.token)return;
 socket.emit('resumeSession',seat,result=>{
   if(result?.error){
     if(result.error==='Room no longer exists.'||result.error==='This seat could not be recovered.'||result.error==='This entry has expired. Please try again.'){
       try{sessionStorage.removeItem(SEAT_STORAGE_KEY);}catch{}
       state=null;me=null;roomCode=null;render();
     }else show(result.error);
   }else{roomCode=result.code;notice='';window.URAMAKU_COMMAND_SESSION.resume();}
 });
});
socket.on('kicked',({message}={})=>{
 window.URAMAKU_COMMAND_SESSION.reset();
 try{sessionStorage.removeItem(SEAT_STORAGE_KEY);}catch{}
 state=null;me=null;roomCode=null;targetSelectionAction=null;forcedPurgeKey=null;forcedPurgeExplainerOpen=false;forcedPurgeTargetSubmitted=false;
 notice=message||'The host removed you from the room.';render();
});
function exitCurrentRoom(){
 if(exampleLobby){window.location.href='/';return;}
 if(!state)return;
 if(state.status!=='playing'||!me?.alive)return leaveCurrentSeat();
 if(document.getElementById('leaveDialog'))return;
 const savedMatch=state.matchNumber,code=state.code;
 const dialog=document.createElement('dialog');
 dialog.id='leaveDialog';dialog.className='victory-backdrop';
 dialog.setAttribute('aria-labelledby','leaveHeading');
 const warning=t(state.players.some(p=>p.bot)?'leaveSoloWarning':'leaveWarning');
 dialog.innerHTML=`<section class="victory-panel"><div class="result-label">Uramaku</div>
   <h2 id="leaveHeading">${esc(t('leaveQuestion'))}</h2><p>${esc(warning)}</p>
   <div class="victory-actions"><button class="primary" id="stayMatch" autofocus>${esc(t('stayMatch'))}</button>
   <button id="confirmExit">${esc(t('leaveMatch'))}</button></div></section>`;
 document.body.appendChild(dialog);
 dialog.querySelector('#stayMatch').onclick=()=>dialog.remove();
 dialog.querySelector('#confirmExit').onclick=()=>{
   dialog.remove();
   if(state?.code===code&&state.matchNumber===savedMatch)leaveCurrentSeat();
 };
 dialog.addEventListener('cancel',()=>dialog.remove());
 dialog.showModal();
}
function leaveCurrentSeat(){
 socket.emit('leaveRoom',{},result=>{
   if(result?.error){show(result.error);return;}
   try{sessionStorage.removeItem(SEAT_STORAGE_KEY);}catch{}
   window.URAMAKU_COMMAND_SESSION.reset();
   state=null;me=null;roomCode=null;targetSelectionAction=null;forcedPurgeKey=null;forcedPurgeExplainerOpen=false;forcedPurgeTargetSubmitted=false;announcedWinnerRoom=null;
   notice='';render();
 });
}
function shell(content){const lobby=!state||state.status==='lobby';return `<div class="shell ${lobby?'lobby-shell jade':'game-shell'} ${state?.revealFactions?'factions-on':'factions-off'}">${lobby?window.URAMAKU_PROJECT.header({lang:referenceLanguage}):'<header class="mast"><div class="jp">裏 幕</div><div class="sub">URAMAKU · A GAME OF INFLUENCE</div></header>'}${notice?`<div class="notice">${esc(notice)}</div>`:''}${content}${lobby?window.URAMAKU_PROJECT.footer({lang:referenceLanguage}):''}</div>`;}

function updateChallengeCountdown(){
 clearTimeout(challengeCountdownTimer);
 const q=state?.pending;
 if(state?.status!=='playing'||!['claim','counterClaim'].includes(q?.kind)||q.stage!=='challenge'||!Number.isFinite(q.challengeDeadline))return;
 const remaining=Math.max(0,q.challengeDeadline-Date.now()-serverClockOffset);
 const seconds=Math.ceil(remaining/1000);
 const label=document.querySelector('[data-challenge-countdown]');
 if(label)label.textContent=seconds?t('challengeContinues',{seconds}):t('challengeTimeOver');
 const bar=document.querySelector('[data-challenge-progress]');
 if(bar)bar.style.width=Math.min(100,remaining/(q.challengeDurationMs||state.challengeDurationSeconds*1000||15000)*100)+'%';
 document.querySelector('[data-challenge-clock]')?.classList.toggle('deadline-near',seconds<=2);
 const key=window.URAMAKU_FEEDBACK.decisionKey(state,me);
 if(seconds>0&&seconds<=2&&key&&warnedChallengeKey!==key){warnedChallengeKey=key;UramakuAudio.play('deadline');}
 if(seconds===0){document.querySelectorAll('[data-challenge],[data-pass]').forEach(button=>button.disabled=true);return;}
 challengeCountdownTimer=setTimeout(updateChallengeCountdown,100);
}
// Current Turn status and private decision summaries
function renderActionFlow(){
 const seasonNote=state.season&&!state.presentationPhase?window.URAMAKU_PANELS.seasonNote(state,targetSelectionAction,referenceLanguage):'';
 const flow=(stage,headline,subline='',attention=false)=>`<section class="action-flow ${attention?'flow-attention':''}" aria-label="Current action status" aria-live="polite"><div class="flow-status"><div class="flow-kicker">${esc(stage)}</div><div class="flow-chain"><strong>${esc(headline)}</strong></div>${subline?`<p class="flow-summary">${esc(subline)}</p>`:''}${seasonNote}${state.status==='playing'&&['claim','counterClaim'].includes(state.pending?.kind)&&state.pending.stage==='challenge'&&Number.isFinite(state.pending.challengeDeadline)?'<div class="challenge-clock" data-challenge-clock><p class="flow-summary" data-challenge-countdown></p><div class="challenge-progress" aria-hidden="true"><span data-challenge-progress></span></div></div>':''}</div></section>`;
 if(state.presentationPhase==='action')return flow(t('resolvingStage'),t('resolvingAction'));
 if(state.presentationPhase==='turn')return flow(t('nextTurnStage'),t('playerTurnBegins',{player:state.players.find(p=>p.id===state.turnPlayerId)?.name||''}));
 if(state.presentationPhase==='income')return flow(t('incomeStage'),t(state.presentationIncome===0?(state.season==='winter'?'winterNoIncome':'playerReceivesNoIncome'):'playerReceivesIncome',{player:state.players.find(p=>p.id===state.turnPlayerId)?.name||''}));
 if(state.status==='finished')return flow('MATCH COMPLETE',state.winType==='economy'?`${state.winner||'A player'} wins by reaching ${state.economyWinThreshold} coins!`:`${state.winner||'A player'} wins the game!`);
 if(state.status!=='playing')return '';
 const q=state.pending||(state.challengeLosses||[])[0];
 const nameFor=id=>state.players.find(p=>p.id===id)?.name||'A player';
 if(!q)return flow(state.mandatoryPurge?'MANDATORY PURGE':'CURRENT TURN',state.mandatoryPurge?`${nameFor(state.turnPlayerId)} must Purge this turn (10+ coins).`:`${nameFor(state.turnPlayerId)} is choosing an action.`,state.mandatoryPurge?'Purge is the only permitted action.':state.turnPlayerId===me?.id?'Choose an action below.':'');
 const extra=window.URAMAKU_PANELS.decision({room:state,you:me,lang:referenceLanguage});
 if(extra)return flow(extra.title,extra.message,'',extra.mine);
 if(q.kind==='information'&&q.stage==='selectHidden'&&me?.id===q.targetId)
   return flow(roleAction('intrigue'),window.URAMAKU_PANELS.influenceChoice('hide',q.hideCount||1,me.selectedSlots?.length||0,referenceLanguage),'',true);
 const labels=Object.fromEntries(['earn','tax','intrigue','extort','assassinate','summon','purge','overthrow','hireBlade','curse','divinate'].map(id=>[id,i18n.action(id,referenceLanguage)]));
 const action=labels[q.action]||(q.kind==='information'?'Intrigue':labels[String(q.reason||'').toLowerCase()]||'the current action');
 // A counterclaim is made by the target, not the player who initiated the action.
 const actor=nameFor(q.claimantId);
 const target=nameFor(q.targetId);
 const actionSentence=q.targetId?`${actor} targets ${target} with ${action}.`:`${actor} uses ${action}.`;
 const respondingToClaim=(q.kind==='claim'||q.kind==='counterClaim')&&me?.alive&&me.id!==q.claimantId&&!(q.passedBy||[]).includes(me.id);
 const ownDecision=(q.kind==='lose'&&q.loserId===me?.id)||(q.kind==='counterOffer'&&q.targetId===me?.id)||(q.kind==='information'&&q.targetId===me?.id)||respondingToClaim;
 if(q.kind==='claim'){
   const roleName=state.roles?.[q.role]?(referenceLanguage==='jp'?state.roles[q.role].jp:state.roles[q.role].name):q.role||'a role';
   const eligible=state.players.filter(p=>p.alive&&p.id!==q.claimantId).length;
   const passed=(q.passedBy||[]).length;
   return flow('CHALLENGE',actionSentence,`${nameFor(q.claimantId)} claims ${roleName}. ${passed}/${eligible} passed.`,ownDecision);
 }
 if(q.kind==='counterOffer')return flow('COUNTER',actionSentence,ownDecision?'':`Waiting for ${nameFor(q.targetId)} to counter or allow the action.`,ownDecision);
 if(q.kind==='counterClaim'){
   const counter=state.roles?.[q.role]?(referenceLanguage==='jp'?state.roles[q.role].counterJp:state.roles[q.role].counter):'a counter';
   const roleName=state.roles?.[q.role]?(referenceLanguage==='jp'?state.roles[q.role].jp:state.roles[q.role].name):q.role||'a role';
   const eligible=state.players.filter(p=>p.alive&&p.id!==q.claimantId).length;
   const passed=(q.passedBy||[]).length;
   return flow('COUNTER CHALLENGE',window.URAMAKU_FEEDBACK.challengeCopy(state,me,referenceLanguage).summary,`${nameFor(q.claimantId)} claims ${roleName} (${counter}). ${passed}/${eligible} passed.`,ownDecision);
 }
 if(q.kind==='lose')return flow('INFLUENCE LOSS',`${nameFor(q.loserId)} must lose ${q.lossCount>1?'two influences':'an influence'}.`,q.reason||'',ownDecision);
 if(q.kind==='summon'){
   const ownSummon=q.claimantId===me?.id;
   return flow(roleAction('summon'),actionSentence,ownSummon?'':t('summonWait',{player:nameFor(q.claimantId)}),ownSummon);
 }
 if(q.kind==='information')return flow('INTRIGUE',actionSentence,ownDecision?'':`Waiting for ${nameFor(q.targetId)} to conceal influences.`,ownDecision);
 
 return flow('CURRENT TURN',actionSentence,'Resolving the action.',ownDecision);
}
// Lobby settings remain separate from the shared in-board match information.
function treasurySettingsMarkup(owner){
 if(!state.treasuryMode)return '';
 const choices=window.URAMAKU_GAME.treasurySupplies(state.shiki);
 const supply=state.treasuryCoinsPerPlayer??choices[0];
 return `<label class="lobby-setting-value" for="treasuryCoinsPerPlayer"><span>${esc(t('treasurySupplyLabel'))}</span><select id="treasuryCoinsPerPlayer" ${owner?'':'disabled'}>${choices.map(count=>`<option value="${count}" ${supply===count?'selected':''}>${count}</option>`).join('')}</select><small>${esc(t(state.shiki?'shikiSupply':'treasurySupplyHelp'))}</small></label>`;
}
function setupOptions(owner){
 const hasExpansion=!!(state.shikiAvailable||state.shiki);
 const edition=(id,label,details,roles,selected)=>{
   const images=roles.map(role=>`<img class="portrait-${role}" alt="" src="${esc(window.URAMAKU_ROLE_CARDS.portrait(role))}">`).join('');
   const caption=t(id==='shiki'?'addedRoles':'baseRoles');
   return `<label class="deck-tile ${selected?'chosen':''}">
     <span class="deck-sample" aria-hidden="true">${images}</span>
     <span><strong>${esc(t(label))}</strong><b>${esc(details)}</b><small>${esc(caption)}</small></span>
     ${hasExpansion?`<input type="radio" id="${id}" name="edition" ${selected?'checked':''} ${owner?'':'disabled'}>`:''}
   </label>`;
 };
 const mode=(id,key,details,checked,locked=false)=>`<label class="mode-choice ${checked?'chosen':''} ${locked?'locked':''}">
   <input id="${id}" type="checkbox" ${checked?'checked':''} ${owner&&!locked?'':'disabled'}>
   <span><strong>${esc(t(key))}</strong><small>${esc(t(details))}</small></span>
   <i aria-hidden="true"></i>
 </label>`;
 return `<section class="edition-picker">
   <h2>${esc(t(owner?'deckSetup':'deckView'))}</h2>
   <div class="deck-tiles">
     ${edition('baseDeck','modeClassic',t('baseDeal'),['lord','courtesan'],!state.shiki)}
     ${hasExpansion?edition('shiki','shiki',t('expandedDeal',{count:3}),['shrineMaiden','abbot'],state.shiki):''}
   </div>
 </section>
 <section class="mode-picker">
   <h2>${esc(t('addModes'))}</h2>
   <p class="lobby-detail">${esc(t(owner?'optionalModes':'hostSettings'))}</p>
   <div class="mode-choices">
     ${hasExpansion?mode('seasons','seasons',state.shiki?'seasonsDetails':'requiresShiki',state.seasons,!state.shiki):''}
     ${mode('revealFactions','modeFaction','draftDetails',state.revealFactions)}
     ${mode('treasuryMode','treasuryMode','riotSetup',state.treasuryMode)}
   </div>
   ${treasurySettingsMarkup(owner)}
 </section>`;
}
function castOptions(owner){
 if(!state.shiki)return '';
 const size=state.handSize,cast=state.cast;
 const buttons=[2,3].map(n=>`<button type="button" data-hand-size="${n}" aria-pressed="${size===n}" ${owner?'':'disabled'}>
   ${esc(t('handOption',{count:n}))}</button>`).join('');
 const hand=`<div class="hand-settings"><strong id="startingHandLabel">${esc(t('startingHand'))}</strong>
   <div role="group" aria-labelledby="startingHandLabel">${buttons}</div></div>`;
 if(size===3)return hand;
 const roles=window.URAMAKU_GAME.SHIKI_PAIRS.map(pair=>{
   const selected=pair.every(id=>cast.includes(id));
   return `<button type="button" data-cast="${pair[0]}" aria-pressed="${selected}" ${owner?'':'disabled'}>
     <span aria-hidden="true">${selected?'✓':'+'}</span>${pair.map(id=>esc(roleName(id))).join(' + ')}</button>`;
 });
 return hand+`<div class="cast-options"><strong id="castLabel">${esc(t('customCast'))} · ${cast.length}</strong>
   <div role="group" aria-labelledby="castLabel">${roles.join('')}</div>
   <small>${esc(t('pairHelp'))}</small></div>`;
}
function kickEligible(p){return state?.hostId===me?.id&&p.id!==me.id&&(state.status==='lobby'||state.status==='playing'&&p.connected===false&&p.alive&&(p.influenceCount>0||state.pending?.purpose==='draft'));}
function roomTitle(owner){
 if(owner&&roomNameDraft)return `<form id="roomDetails" class="room-name-editor">
   <input id="roomName" type="text" maxlength="40" required aria-label="${esc(t('roomNameLabel'))}">
   <button type="submit" class="primary">${esc(t('roomDetailsSave'))}</button>
   <button type="button" id="cancelRoomName">${esc(t('cancel'))}</button>
 </form>`;
 const pencil=`<button type="button" id="editRoomName" aria-label="${esc(t('editRoomName'))}">
   <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 16 16.4 3.6a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L8 20l-5 1 1-5Z M14.5 5.5l4 4 M4 16l4 4"/>
   </svg></button>`;
 return `<div class="room-name-line"><h1>${esc(state.name||t('allSet'))}</h1>${owner?pencil:''}</div>`;
}
function rosterSettings(owner){
 const visibility=state.visibility==='public'?'public':'private';
 const options=['private','public'].map(value=>`<button type="button" data-visibility="${value}"
   aria-pressed="${value===visibility}" ${owner?'':'disabled'}>${esc(t(value==='public'?'roomPublic':'roomPrivate'))}</button>`);
 const limits=[2,3,4,5,6].map(n=>`<option value="${n}" ${n===(state.maxPlayers??6)?'selected':''} ${n<state.players.length||state.shiki&&n*state.handSize+2>3*state.cast.length?'disabled':''}>${n}</option>`);
 return `<div class="roster-settings">
   <div id="roomVisibility" role="group" aria-label="${esc(t('roomVisibilityLabel'))}" aria-describedby="visibilityHelp">${options.join('')}</div>
   <label for="maxPlayers">${esc(t('maxPlayersLabel'))}<select id="maxPlayers" ${owner?'':'disabled'}>${limits.join('')}</select></label>
   <small id="visibilityHelp">${esc(t('roomVisibilityHelp'))}</small>
 </div>`;
}
function bindRoomName(){
 const edit=document.getElementById('editRoomName');
 if(edit)edit.onclick=()=>{
   roomNameDraft={code:state.code,value:state.name||''};
   render();
   const input=document.getElementById('roomName');
   input.focus();input.select?.();
 };
 const input=document.getElementById('roomName');
 if(!input)return;
 input.value=roomNameDraft.value;
 const cancel=()=>{
   roomNameDraft=null;render();document.getElementById('editRoomName')?.focus();
 };
 document.getElementById('cancelRoomName').onclick=cancel;
 input.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();cancel();}};
 input.oninput=()=>{roomNameDraft.value=input.value;input.setCustomValidity?.('');};
 document.getElementById('roomDetails').onsubmit=event=>{
   event.preventDefault();
   const name=input.value.trim();
   if(!name){
     input.setCustomValidity?.(t('roomNameRequired'));input.reportValidity?.();input.focus();return;
   }
   if(name===state.name){cancel();return;}
   roomNameDraft.submitted=name;
   send('setRoomDetails',{name});
 };
}
// Room entry and lobby controls
function openEntryDialog(mode){
 const options=arguments[1]||{};
 // Keep the welcome screen uncluttered; only request details after choosing a path.
 document.getElementById('roomEntryDialog')?.remove();
 const creating=mode==='create';
 const backdrop=document.createElement('div');backdrop.className='modal-backdrop room-entry-backdrop';backdrop.id='roomEntryDialog';
 backdrop.innerHTML=`<form class="panel room-entry-dialog" role="dialog" aria-modal="true" aria-labelledby="roomEntryTitle"><div class="room-entry-dialog-head"><span class="lobby-entry-number">${creating?'HOST A MATCH':'ENTER A MATCH'}</span><button type="button" class="room-entry-close" aria-label="Close dialog">×</button></div><h2 id="roomEntryTitle">${creating?'Create room':'Join room'}</h2><p>${creating?'Choose the name other players will see.':'Enter the nickname you want to use and your invitation code.'}</p><label for="entryNickname">Nickname</label><input id="entryNickname" name="nickname" maxlength="18" autocomplete="nickname" placeholder="Your name" required>${creating?'':`<label for="entryCode">Room code</label><input id="entryCode" name="code" maxlength="4" minlength="4" autocomplete="off" placeholder="ABCD" required autocapitalize="characters" spellcheck="false">`}<p class="room-entry-error" id="entryError" role="alert" hidden></p><div class="room-entry-buttons">${creating?'<button type="submit" class="primary" data-entry-action="create">Create room</button>':'<button type="submit" class="primary" data-entry-action="player">Join as player</button><button type="button" data-entry-action="spectator">Spectate</button>'}</div></form>`;
 document.body.appendChild(backdrop);
 localizeRoom(backdrop);
 const form=backdrop.querySelector('form');const nick=form.querySelector('#entryNickname'),code=form.querySelector('#entryCode');
 const error=form.querySelector('#entryError');const close=()=>backdrop.remove();
 form.querySelector('.room-entry-close').addEventListener('click',close);
 backdrop.addEventListener('click',e=>{if(e.target===backdrop)close();});
 backdrop.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}});
 code?.addEventListener('input',()=>{code.value=code.value.toUpperCase().replace(/[^A-Z0-9]/g,'');});
 if(code&&options.code)code.value=options.code;
 let submitting=false;
 const submit=action=>{
  if(submitting)return;
  const nickname=nick.value.trim(),room=code?.value.trim().toUpperCase();
  if(!nickname){error.textContent='Enter a nickname.';error.hidden=false;nick.focus();return;}
  if(!creating&&(!room||room.length!==4)){error.textContent='Enter the four-character room code.';error.hidden=false;code.focus();return;}
  error.hidden=true;submitting=true;
  form.querySelectorAll('[data-entry-action]').forEach(b=>b.disabled=true);
  const fail=message=>{backdrop.classList.remove('solo-starting');submitting=false;form.querySelectorAll('[data-entry-action]').forEach(b=>b.disabled=false);error.textContent=window.URAMAKU_I18N?.translate(message,referenceLanguage)||message;error.hidden=false;};
  socket.emit('prepareEntry',{kind:creating?'create':action==='spectator'?'spectator':'join',nickname,...(creating?{}:{code:room})},prepared=>{
   if(!backdrop.isConnected)return;
   if(prepared?.error)return fail(prepared.error);
   if(rememberSeat(prepared)===false)return fail('Your browser could not save the reconnect token. Enable session storage and try again.');
   let attempts=0;
   const confirm=()=>{
    let settled=false;
    const timer=setTimeout(()=>{if(settled)return;settled=true;if(++attempts<3&&socket.connected)confirm();else fail('Your connection was interrupted. Refresh to restore the latest room state.');},5000);
    socket.emit('confirmEntry',{code:prepared.code,token:prepared.resumeToken,intentId:prepared.intentId},res=>{
     if(settled)return;settled=true;clearTimeout(timer);submitting=false;
     if(res?.error){try{sessionStorage.removeItem(SEAT_STORAGE_KEY);}catch{}return fail(res.error);}
     if(creating&&options.bots)quickBotRoom=res.code;
     roomCode=res.code;window.URAMAKU_COMMAND_SESSION?.resume();close();
    });
   };confirm();
  });
 };
 if(creating&&options.bots){
   backdrop.classList.add('solo-starting');
   nick.value='You';
   form.querySelector('#roomEntryTitle').textContent=t('playBots')+'…';
   form.querySelector('[data-entry-action="create"]').textContent=t('playBots');
   submit('create');
 }
 form.addEventListener('submit',e=>{e.preventDefault();submit(creating?'create':'player');});
 form.querySelector('[data-entry-action="spectator"]')?.addEventListener('click',()=>submit('spectator'));
 if(!options.bots)nick.focus();
}
function copyRoomCode(button){
 if(!state?.code||!navigator.clipboard?.writeText)return;
 navigator.clipboard.writeText(state.code).then(()=>{
  if(!button.isConnected)return;
  const original=button.dataset.originalCopyText||button.textContent;
  button.dataset.originalCopyText=original;
  button.textContent=t('copied');button.classList.add('copy-success');
  clearTimeout(button.copyResetTimer);
  button.copyResetTimer=setTimeout(()=>{if(button.isConnected){button.textContent=original;button.classList.remove('copy-success');}},1400);
 }).catch(()=>show('Unable to copy automatically. Please select the code and copy it.'));
}
// Room and player-board rendering
function render(){
 if(state?.status!=='playing')document.getElementById('leaveDialog')?.remove();
 if(liveMatch&&referenceLanguage==='en'&&state&&state.status!=='lobby'){
   liveMatch.notice(notice);bindRematchButtons();return;
 }
 liveMatch?.clear();
 if(state?.status!=='lobby')roomNameDraft=null;
 const currentSeason=state?.status==='playing'?state.season:null;
 if(currentSeason)document.body.setAttribute('data-season',currentSeason);
 else document.body.removeAttribute('data-season');
 window.URAMAKU_PROJECT.bind(app);reactionSession.sync();window.URAMAKU_RIOT_STATE?.sync(app,{room:state,lang:referenceLanguage});window.URAMAKU_INTEL?.sync(app,{code:state?.code??null,lang:referenceLanguage});
 window.URAMAKU_PRESENTATION?.sync(app,{code:state?.code??null,lang:referenceLanguage});
 const movingCards=window.URAMAKU_CARD_MOTION?.capture(app)||[];
 roleTooltips.hide();
 clearTimeout(challengeCountdownTimer);
 if(!state?.presentationPhase)syncMandatoryPurgeTargeting();else targetSelectionAction=null; if(!state){
 app.innerHTML=shell(`<div class="lobby-welcome">
   <div class="front-art" aria-hidden="true">
     ${['swordsman','courtesan','lord'].map(id=>`<div class="fan-influence"><img class="portrait-${id}" src="${esc(window.URAMAKU_ROLE_CARDS.portrait(id))}" alt=""></div>`).join('')}
   </div>
   <div class="lobby-welcome-intro">
     <span class="lobby-eyebrow">${esc(t('homeFacts'))}</span>
     <h1>Uramaku</h1>
     <p>${esc(t('homeBluff'))}</p>
   </div><div class="lobby-entry-actions"><div class="lobby-entry-buttons"><button id="create" class="primary">Create room</button><button id="join">Join room</button><button id="browseRooms">${esc(t('browseRooms'))}</button><button type="button" id="playBots">${esc(t('playBots'))}</button></div><div class="lobby-entry-language">${languageToggleMarkup()}</div></div><a class="lobby-tutorial-link" href="/tutorial.html"><strong>New to URAMAKU?</strong> Choose a practice scene <span aria-hidden="true">→</span></a>${window.URAMAKU_PROJECT.disclosure({lang:referenceLanguage})}
   ${window.URAMAKU_PROJECT.campaign({lang:referenceLanguage})}</div>`);
 $('#create').onclick=()=>openEntryDialog('create');
 $('#playBots').onclick=()=>openEntryDialog('create',{bots:true});
 $('#join').onclick=()=>openEntryDialog('join');
 $('#browseRooms').onclick=event=>window.URAMAKU_ROOM_BROWSER_SESSION.open(event.currentTarget);
 localizeRoom();bindLanguageToggle();
 return;
 }
 const meId=me?.id, current=state.turnPlayerId, isTurn=current===meId;
 if(kickRoomCode!==state.code){kickPendingId=null;kickRoomCode=state.code;}
 if(kickPendingId&&!state.players.some(p=>p.id===kickPendingId&&p.alive&&(state.status==='lobby'||p.influenceCount>0||state.pending?.purpose==='draft')))kickPendingId=null;
 if(targetSelectionAction&&!canChooseAction(targetSelectionAction))targetSelectionAction=null;
 const players=state.players.map(p=>{
  const isMe=p.id===meId, held=isMe?(me?.influences||[]):[];
  const choosingInfluence=isMe&&!targetSelectionAction;
  const loss=state.pending?.kind==='lose'&&state.pending.loserId===meId?state.pending:(state.challengeLosses||[]).find(q=>q.loserId===meId);
  const selectingLoss=choosingInfluence&&!!loss&&held.length>(loss.lossCount||1);
  const selectingConceal=choosingInfluence&&state.pending?.kind==='information'&&state.pending.targetId===meId&&me?.informationChoice?.stage==='selectHidden';
  const selectingReplacement=choosingInfluence&&state.pending?.kind==='summon'&&state.pending.claimantId===meId&&state.pending.stage==='preview';
  const q=state.pending;
  const gossip=choosingInfluence&&q?.kind==='gossip'&&q.choosers.includes(meId);
  const discard=choosingInfluence&&['winterSummon','renounce'].includes(q?.kind)&&q.claimantId===meId;
  const concealOptions=me?.informationChoice?.unknownIndices||[];
  const privateIntel=me?.privateInvestigations?.[p.id]||{};
  const privateIntelSlots=Object.keys(privateIntel).map(Number).sort((a,b)=>a-b);
  const shared=state.sharedInvestigations?.find(x=>x.playerId===p.id);
  const sharedRoles=shared?.roles||[];
  const seen=new Set();
  const cards=[];
  if(isMe){
    held.forEach((r,i)=>{
      const visibility=me?.intrigueVisibility?.[i]||0;
      const status=(visibility&2)?'Publicly revealed':(visibility&1)?'Privately revealed':'Hidden';
      const chosen=me?.selectedSlots?.includes(i);
      const canConceal=selectingConceal&&concealOptions.includes(i)&&!chosen;
      const selectionType=selectingLoss?'lose':canConceal?'conceal':selectingReplacement?'replace':!chosen&&(gossip||discard)?'choose':null;
      const selectionLabel=selectingLoss?t('loseInfluence'):canConceal?t('hideInfluence'):gossip?t('showCard'):discard?t('pickDiscard'):t('replaceInfluence');
      cards.push(window.URAMAKU_ROLE_CARDS.revealed({
        role:r,name:roleName(r),status,slot:i,
        classes:[chosen?'card-chosen':'',(visibility&2)?'shared-role-card':(visibility&1)?'private-revealed-role-card':'',selectingConceal&&!canConceal?'conceal-not-eligible':''],
        select:selectionType?{type:selectionType,index:i,label:selectionLabel}:null,
        tooltip:selectionType?null:roleHint(r)
      }));
    });
  }else{
    privateIntelSlots.forEach(slot=>{
      const r=privateIntel[slot];
      seen.add(slot);
      cards[slot]=window.URAMAKU_ROLE_CARDS.revealed({
        role:r,name:roleName(r),slot,status:shared?.indices?.includes(slot)?'Public intel':'Private intel',
        classes:['private-revealed-role-card'],tooltip:roleHint(r),
        extraHtml:state.status==='playing'?`<button type="button" class="private-intel-share-control" data-close-look>${esc(t('closeLook'))}</button>`:''
      });
    });
    sharedRoles.forEach((r,i)=>{
      const slot=shared?.indices?.[i]??i;
      if(seen.has(slot))return;
      seen.add(slot);
      cards[slot]=window.URAMAKU_ROLE_CARDS.revealed({role:r,name:roleName(r),slot,status:'Public intel',classes:['shared-role-card'],tooltip:roleHint(r)});
    });
  }
  const liveCards=isMe?cards.join(''):Array.from({length:p.influenceCount},(_,slot)=>cards[slot]||window.URAMAKU_ROLE_CARDS.hidden({faction:state.revealFactions?p.influenceFactions?.[slot]:null,slot})).join('');
  const roleSlots=liveCards+
   (state.revealedCards||[]).filter(c=>c.playerId===p.id||(!c.playerId&&c.playerName===p.name)).map((c,revealIndex)=>window.URAMAKU_ROLE_CARDS.revealed({role:c.role,name:roleName(c.role),revealIndex,status:'Eliminated',classes:['eliminated-role-card'],tooltip:roleHint(c.role)})).join('');
  const indicator=state.status==='lobby'&&p.id===state.hostId?'<span class="turn-badge owner-badge">OWNER</span>':'';
  const kick=!kickPendingId&&kickEligible(p)?`<button class="lobby-kick small" type="button" data-kick-id="${esc(p.id)}" data-kick-name="${esc(p.name)}">${esc(t('kick'))}</button>`:'';
  const offline=p.connected===false?`<span class="player-offline">${esc(t('offline'))}</span>`:'';
  return `<div class="player ${state.status==='playing'&&p.id===current?'active-player':''}" data-player-id="${esc(p.id)}"><div class="player-meta"><div class="player-name-row"><div class="name">${esc(p.name)} ${isMe?t('you'):''}</div>${indicator}${state.status==='lobby'?`<span class="lobby-ready ${p.ready?'is-ready':'is-not-ready'}">${p.ready?'Ready':'Not ready'}</span>`:''}</div><div class="player-coin-row"><div class="player-coins">Coins: ${p.coins}</div>${offline||kick?`<div class="player-presence">${offline}${kick}</div>`:''}</div></div><div class="player-roles">${roleSlots}</div></div>`;
 }).join('');
 if(state.status==='lobby'){
  const owner=state.hostId===meId;
  const solo=!exampleLobby&&owner&&state.players.length===1&&state.visibility==='private'&&!state.spectators?.length&&(state.maxPlayers??6)>=4;
  const waiting=state.players.filter(p=>!p.ready).length;
  const readyCount=state.players.length-waiting;
  // Room updates can arrive while the host is typing, including joins and readiness.
  const focused=document.activeElement;
  const editing=focused?.id==='roomName';
  const saved=roomNameDraft?.code===state.code&&roomNameDraft?.submitted===state.name;
  if(!owner||roomNameDraft?.code!==state.code||saved)roomNameDraft=null;

  const lobbyRoster=state.players.map(p=>`<div class="lobby-seat ${p.ready?'is-ready':'is-waiting'}"><div class="lobby-seat-monogram">${esc(p.name.slice(0,1).toUpperCase())}</div><div class="lobby-seat-detail"><strong>${esc(p.name)}${p.id===meId?' <span class="lobby-you">(you)</span>':''}</strong><small>${p.id===state.hostId?'Host · ':''}${p.connected?'Connected':'Offline'}</small></div><span class="lobby-seat-status">${p.ready?'Ready':'Not ready'}</span>${!kickPendingId&&kickEligible(p)?`<button class="lobby-kick" type="button" data-kick-id="${esc(p.id)}" data-kick-name="${esc(p.name)}" aria-label="Kick ${esc(p.name)}">Kick</button>`:''}</div>`).join('');
  const keepOpen=id=>{
    const node=app.querySelector('#'+id);
    return node?.open&&node.dataset.room===state.code?'open':'';
  };
  const activeModes=[state.seasons&&t('seasons'),state.revealFactions&&t('modeFaction'),state.treasuryMode&&t('treasuryMode')].filter(Boolean);
  const excluded=state.shiki&&state.handSize===2&&window.URAMAKU_GAME.SHIKI_PAIRS.find(pair=>pair.every(id=>!state.cast.includes(id)));
  const deal=excluded?t('excludedHand',{count:state.handSize,pair:excluded.map(roleName).join(' + ')}):
    state.shiki?t('expandedDeal',{count:state.handSize}):t('baseDeal');
  const summary=[t(state.shiki?'shiki':'modeClassic'),activeModes.join(' + '),deal].filter(Boolean);
  app.innerHTML=shell(`<div class="lobby-dashboard">
    <div class="lobby-intro">
      <div class="room-title"><span class="lobby-eyebrow">${esc(t(exampleLobby?'sampleLobby':state.visibility==='public'?'publicMatch':'privateMatch'))}</span>
        ${roomTitle(owner)}
        <p aria-live="polite" class="setup-summary">${summary.map(esc).join(' · ')}</p>
      </div>
      <div class="lobby-intro-tools">${languageToggleMarkup()}<div class="lobby-code-box"><span class="lobby-code" aria-label="Room code">${esc(state.code)}</span><button id="copy" type="button" ${exampleLobby?'disabled':''}>Copy code</button></div><button id="exitRoom" type="button" class="lobby-exit">Leave room</button></div>
    </div>
    <div class="lobby-panels">
      <section class="panel lobby-room-panel">
        ${setupOptions(owner)}
        ${castOptions(owner)}
        <details id="advancedSetup" class="lobby-options" data-room="${esc(state.code)}" ${keepOpen('advancedSetup')}>
          <summary>${esc(t('advancedSetup'))}</summary>
          <label class="lobby-option"><input id="challengeTimerEnabled" type="checkbox" ${state.challengeTimerEnabled!==false?'checked':''} ${!owner?'disabled':''}><span><strong>${esc(t('challengeTimerSetting'))}</strong><small>${esc(t('challengeTimerHelp'))}</small></span></label><label class="lobby-setting-value lobby-timer-duration" for="challengeDurationSeconds"><span>${esc(t('challengeDurationLabel'))}</span><input id="challengeDurationSeconds" type="number" inputmode="numeric" min="10" max="60" step="1" value="${state.challengeDurationSeconds??15}" ${!owner||state.challengeTimerEnabled===false?'disabled':''}><small>${esc(t('challengeDurationHint'))}</small></label>
        </details>
        <div class="lobby-reference-actions">
          <button id="lobbyRulesButton" type="button" class="small">${esc(t('gameGuide'))}</button>
          <button id="guidedTutorialButton" type="button" class="small">${esc(t('practiceScenes'))}</button>
        </div>
      </section>
      <section class="panel lobby-roster-panel">${rosterSettings(owner)}<div class="lobby-roster-head"><div><div class="section-title">Players</div><h2>${state.players.length} / ${state.maxPlayers??6} joined</h2></div><div class="lobby-roster-tools"><span class="lobby-ready-count">${readyCount} ready</span></div></div><div class="lobby-roster">${lobbyRoster}</div>${state.spectators?.length?`<p class="lobby-spectators">Spectators: ${state.spectators.map(p=>esc(p.name)).join(', ')}</p>`:''}<div class="lobby-ready-footer">${me?`<button id="ready" type="button" class="${state.players.find(p=>p.id===meId)?.ready?'':'primary'}">${state.players.find(p=>p.id===meId)?.ready?'✓ Ready · click to change':'Mark ready'}</button>`:'<span>Watching as spectator</span>'}${solo?`<button id="botStart" type="button" class="primary">${esc(t('playBots'))}</button>`:''}${owner?`<button id="start" type="button" class="primary" ${solo?'hidden':''} ${exampleLobby||state.players.length<2||waiting?'disabled':''}>Start match</button>`:''}</div><p class="lobby-detail">${exampleLobby?esc(t('sampleHelp')):solo?esc(t('soloHelp')):state.players.length<2?'Invite at least one more player to begin.':waiting?`${waiting} player${waiting!==1?'s':''} still preparing.`:'Everyone is ready. The host can start the match.'}</p></section>
    </div>
  </div>`);
  localizeRoom();bindLanguageToggle();
  bindRoomName();
  if(editing&&roomNameDraft){
    const input=document.getElementById('roomName');
    input.focus({preventScroll:true});
    input.setSelectionRange?.(focused.selectionStart,focused.selectionEnd);
  }else if(saved&&editing)document.getElementById('editRoomName')?.focus();
  document.getElementById('maxPlayers')?.addEventListener('change',event=>send('setMaxPlayers',{maxPlayers:Number(event.target.value)}));
  for(const button of app.querySelectorAll('[data-visibility]'))button.onclick=()=>{
    const visibility=button.dataset.visibility;
    if(owner&&visibility!==state.visibility)send('setRoomDetails',{visibility});
  };
  document.getElementById('copy')?.addEventListener('click',e=>copyRoomCode(e.currentTarget));
  document.getElementById('revealFactions')?.addEventListener('change',e=>send('setRevealFactions',{enabled:e.target.checked}));
  document.getElementById('shiki')?.addEventListener('change',()=>send('setShiki',{enabled:true,seasons:false}));
  document.getElementById('baseDeck')?.addEventListener('change',()=>send('setShiki',{enabled:false}));
  const updateSetup=fields=>send('setShiki',{enabled:true,seasons:state.seasons,cast:state.cast,handSize:state.handSize,...fields});
  document.getElementById('seasons')?.addEventListener('change',e=>updateSetup({seasons:e.target.checked}));
  for(const button of app.querySelectorAll('[data-hand-size]'))button.onclick=()=>{
    const handSize=Number(button.dataset.handSize);
    if(!owner||handSize===state.handSize)return;
    // Switching to three influences restores all eight Shiki roles.
    send('setShiki',{enabled:true,seasons:state.seasons,handSize});
  };
  for(const button of app.querySelectorAll('[data-cast]'))button.onclick=()=>{
    if(!owner||state.handSize!==2)return;
    const pairs=window.URAMAKU_GAME.SHIKI_PAIRS;
    const omit=state.cast.includes(button.dataset.cast)?button.dataset.cast:null;
    updateSetup({cast:pairs.filter(pair=>pair[0]!==omit).flat()});
  };
  document.getElementById('challengeTimerEnabled')?.addEventListener('change',e=>send('setChallengeTimer',{enabled:e.target.checked}));
  document.getElementById('challengeDurationSeconds')?.addEventListener('change',e=>{if(!e.target.checkValidity()){show(t('challengeDurationInvalid'));return;}send('setChallengeTimer',{seconds:Number(e.target.value)});});
  document.getElementById('treasuryMode')?.addEventListener('change',e=>send('setTreasuryMode',{enabled:e.target.checked}));
  document.getElementById('treasuryCoinsPerPlayer')?.addEventListener('change',e=>send('setTreasuryMode',{coinsPerPlayer:Number(e.target.value)}));
  document.getElementById('ready')?.addEventListener('click',()=>send('ready',{ready:!state.players.find(p=>p.id===meId)?.ready}));
  document.getElementById('botStart')?.addEventListener('click',()=>send('startGame',{bots:3}));
  document.getElementById('start')?.addEventListener('click',()=>send('startGame'));
  document.getElementById('lobbyRulesButton')?.addEventListener('click',showRules);
  document.getElementById('guidedTutorialButton')?.addEventListener('click',()=>{window.location.href='/tutorial.html';});
  document.getElementById('exitRoom')?.addEventListener('click',exitCurrentRoom);
  bindKickControls();
  return;
 }
 // Live rooms use the entire remaining width for Current Turn and the table.
 // Keep the event stream in the snapshots for announcements and animations.
 const roomControls=`<div class="game-room-code panel"><div class="room-code-heading"><span class="section-title">ROOM CODE</span><strong class="room-code-value" aria-label="Room code">${esc(state.code)}</strong></div><div class="room-code-controls"><button id="copy" class="small" type="button">Copy code</button><button id="exitRoom" class="small" type="button">Leave room</button></div></div>`;
 const actions=`<section class="panel game-actions-panel"><div class="row" style="justify-content:space-between"><div class="section-title">Actions</div></div><div class="actions">${window.URAMAKU_PANELS.actions({room:state,you:me,lang:referenceLanguage})}</div><button id="rulesButton" class="small actions-rules-bottom">Actions | How to play</button></section>`;
 const board=`<section class="panel game-players-panel"><div class="game-board-header${state.treasuryMode?' has-treasury':''}"><div class="section-title">Players & Influences</div>${window.URAMAKU_PANELS.boardTreasury({room:state,lang:referenceLanguage})}<div class="row game-board-controls">${rematchButtonMarkup()}${languageToggleMarkup()}${window.URAMAKU_PLAYER_REACTIONS.controls({room:state,you:me,lang:referenceLanguage})}</div></div>${mandatoryPurgeExplainer()}${window.URAMAKU_PANELS.board({room:state,you:me,lang:referenceLanguage,players})}${state.spectators?.length?`<div class="spectator-list"><b>Spectators:</b> ${state.spectators.map(s=>`${esc(s.name)}${s.connected?'':' (disconnected)'}`).join(' · ')}</div>`:''}</section>`;
 app.innerHTML=shell(`<div class="game-layout live-layout">
   <aside class="game-actions-sidebar">${roomControls}${actions}</aside>
   <div class="game-main">${renderActionFlow()}${board}</div>
 </div>`);
 if(state.status==='playing'&&!targetSelectionAction){
   const flow=app.querySelector('.game-layout .action-flow');
   const penaltyMarkup=window.URAMAKU_PANELS.challengeLoss({room:state,you:me,lang:referenceLanguage});
   if(penaltyMarkup)flow.querySelector('.flow-status')?.insertAdjacentHTML('beforeend',penaltyMarkup);
   const decisionMarkup=renderPending(isTurn);
   if(decisionMarkup){
     flow.classList.add('has-decision');
     flow.insertAdjacentHTML('beforeend',decisionMarkup);
   }
 }
 bindKickControls();
 if(targetSelectionAction){
   const candidates=state.players.filter(p=>p.alive&&p.id!==me?.id&&(targetSelectionAction!=='intrigue'||me?.intrigueEligibleTargets?.includes(p.id))&&(!['extort','loot'].includes(targetSelectionAction)||p.coins>0)&&(targetSelectionAction!=='curse'||p.coins>=5));
   const panel=document.querySelector('.game-players-panel');
   panel?.classList.add('target-selecting');
   const compulsory=state.mandatoryPurge&&targetSelectionAction==='purge';
   // Target selection is a current-turn decision, just like challenges and counters.
   // Keep the player board fully visible and clickable while choosing a target.
   const flow=document.querySelector('.game-layout .action-flow');
   if(flow){
     flow.classList.add('has-decision','has-target-selection','flow-attention');
     if(!compulsory){
       const headline=flow.querySelector('.flow-chain strong');
       if(headline)headline.textContent=`${me?.name||'You'} is choosing a target for ${actionLabel(targetSelectionAction)}.`;
       const summary=flow.querySelector('.flow-summary');
       if(summary)summary.textContent='Click a highlighted opponent on the board.';
     }
     flow.insertAdjacentHTML('beforeend',`<div class="player-decision-overlay target-selection-decision"><section class="panel stack game-decision-panel" aria-label="Select action target"><p class="decision-question">${compulsory?'Mandatory Purge: select an opponent to eliminate an influence.':`Select a player for ${esc(actionLabel(targetSelectionAction))}.`}</p>${compulsory?'':'<div class="row decision-buttons"><button type="button" class="small" id="cancelTargetSelection">Cancel</button></div>'}</section></div>`);
   }
   document.getElementById('cancelTargetSelection')?.addEventListener('click',()=>{targetSelectionAction=null;render();});
   for(const candidate of candidates){
     const card=[...document.querySelectorAll('.game-players-panel .player[data-player-id]')].find(el=>el.dataset.playerId===candidate.id);
     if(card){card.classList.add('selectable-target');card.setAttribute('role','button');card.setAttribute('tabindex','0');card.setAttribute('aria-label',`Target ${candidate.name} with ${actionLabel(targetSelectionAction)}`);
       const choose=()=>{const action=targetSelectionAction;if(state.mandatoryPurge&&action==='purge'){forcedPurgeTargetSubmitted=true;forcedPurgeExplainerOpen=false;}targetSelectionAction=null;send('action',{action,targetId:candidate.id});render();};
       card.addEventListener('click',choose);card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});
     }
   }
 }
 const summonTray=document.getElementById('summonTray');
 window.URAMAKU_PRESENTATION?.presentSummon(app,summonTray,{key:`${state.code}:${state.turnNumber}:${me?.summonDrawnRole}`});
 document.getElementById('dismissMandatoryPurge')?.addEventListener('click',()=>{forcedPurgeExplainerOpen=false;render();});
 window.URAMAKU_FEEDBACK.decorateActions(app,{room:state,you:me,lang:referenceLanguage});
 updateChallengeCountdown();
 positionActionAnnouncements();
 bindRematchButtons();localizeRoom();bindLanguageToggle();
 if($('#copy'))$('#copy').onclick=e=>copyRoomCode(e.currentTarget);
 if($('#exitRoom'))$('#exitRoom').onclick=exitCurrentRoom;
 if($('#revealFactions'))$('#revealFactions').onchange=e=>send('setRevealFactions',{enabled:e.target.checked});
 if($('#ready'))$('#ready').onclick=()=>send('ready',{ready:!state.players.find(p=>p.id===meId)?.ready});
 if($('#start'))$('#start').onclick=()=>send('startGame');
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>chooseAction(b.dataset.action));
 bindCardDecision('[data-lose]',card=>send('loseInfluence',{cardIndex:Number(card.dataset.lose)}));
 bindCardDecision('[data-summon-replace]',card=>{if(!document.getElementById('summonTray')?.hidden)send('summonChoice',{choice:'replace',cardIndex:Number(card.dataset.summonReplace)});});
 document.querySelectorAll('[data-summon-choice]').forEach(button=>button.onclick=()=>{if(!document.getElementById('summonTray')?.hidden)send('summonChoice',{choice:button.dataset.summonChoice});});
 if($('#rulesButton'))$('#rulesButton').onclick=showRules;
 if($('#lobbyRulesButton'))$('#lobbyRulesButton').onclick=showRules;

 if($('#guidedTutorialButton'))$('#guidedTutorialButton').onclick=()=>{window.location.href='/tutorial.html';};
 document.querySelectorAll('[data-target]').forEach(b=>b.onclick=()=>send('action',{action:window.targetAction,targetId:b.dataset.target}));
 document.querySelectorAll('[data-close-look]').forEach(button=>button.onclick=e=>{e.stopPropagation();send('closeLook',{lookId:me.lookId});});
 bindCardDecision('[data-choose-card]',card=>send('chooseCard',{cardIndex:Number(card.dataset.chooseCard)}));
 document.querySelectorAll('[data-deck]').forEach(b=>b.onclick=()=>send('chooseDeck',{faction:b.dataset.deck}));
 document.querySelectorAll('[data-payment]').forEach(b=>b.onclick=()=>send('choosePayment',{pay:b.dataset.payment==='yes'}));
 document.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>send('returnInspection',{reverse:b.dataset.inspect==='reverse'}));
 bindCardDecision('[data-intrigue-reveal]',card=>send('intrigueReveal',{cardIndex:Number(card.dataset.intrigueReveal)}));
 document.querySelectorAll('[data-challenge]').forEach(b=>b.onclick=()=>send('challenge'));
 document.querySelectorAll('[data-pass]').forEach(b=>b.onclick=()=>send('passChallenge'));
 document.querySelectorAll('[data-counter]').forEach(b=>b.onclick=()=>send('counter',{counter:b.dataset.counter}));
 document.querySelectorAll('[data-decline]').forEach(b=>b.onclick=()=>send('declineCounter'));
 window.URAMAKU_PRESENTATION?.presentDecision(app,document.querySelector('[data-response-controls]'),{key:state?.pending?.decisionId});
 window.URAMAKU_CARD_MOTION?.restore(app,movingCards);
 window.URAMAKU_INTEL?.sync(app,{code:state?.code,lang:referenceLanguage});reactionSession.sync();window.URAMAKU_RIOT_STATE?.sync(app,{room:state,lang:referenceLanguage});
 window.URAMAKU_PRESENTATION?.sync(app,{lang:referenceLanguage});
 // Turns advance only when the game engine completes the current action.
}

// Shared card selection and pending decisions
function bindCardDecision(selector,onSelect){
 document.querySelectorAll(selector).forEach(card=>{
   card.onclick=()=>onSelect(card);
   card.onkeydown=event=>{
     if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(card);}
   };
 });
}
function hasRole(role){return (me?.influences||[]).includes(role);}
function renderPending(isTurn){const q=state.pending;if(!q)return'';if(q.kind==='summon'&&q.claimantId!==me?.id)return'';if((q.kind==='claim'||q.kind==='counterClaim')&&(!me?.alive||q.claimantId===me?.id||(q.passedBy||[]).includes(me?.id)))return'';if(q.kind==='information'&&!['choice','selectHidden'].includes(me?.informationChoice?.stage))return'';if(q.kind==='lose'&&q.loserId!==me?.id)return'';if(q.kind==='counterOffer'&&q.targetId!==me?.id)return'';if(q.kind==='information'&&q.targetId!==me?.id)return'';if(q.kind==='information'&&me?.informationChoice?.stage==='selectHidden')return'';const extra=window.URAMAKU_PANELS.decision({room:state,you:me,lang:referenceLanguage});
 if(extra&&!extra.controls)return '';
 const gated=['counterOffer','information','payment','inspect','winterSummon'].includes(q.kind);let html='<div class="player-decision-overlay"'+(gated?' data-response-controls hidden inert':'')+'><section class="panel stack game-decision-panel" role="region" aria-label="Your response required">'+(['claim','counterClaim','counterOffer'].includes(q.kind)?'':'<div class="section-title">Your decision</div>');
 if(extra)html+=`<div class="row decision-buttons">${extra.controls}</div>`;
 if(q.kind==='claim'||q.kind==='counterClaim'){
   const eligible=state.players.filter(p=>p.alive&&p.id!==q.claimantId).length;
   const passed=(q.passedBy||[]).length;
   const alreadyPassed=(q.passedBy||[]).includes(me?.id);
   html+=alreadyPassed
     ? `<p class="muted waiting-status">You passed. Waiting for other players… (${passed}/${eligible})</p>`
     : window.URAMAKU_PANELS.challenge({room:state,you:me,lang:referenceLanguage});
 }



 if(q.kind==='lose'){html+=`<p class="loss-instruction">${esc(t('selectLoss'))} <small>${esc(q.reason||'')}</small></p>`;}
 if(q.kind==='summon')html+=window.URAMAKU_PANELS.summon({room:state,you:me,lang:referenceLanguage});
 if(q.kind==='counterOffer')html+=window.URAMAKU_PANELS.counter({room:state,you:me,lang:referenceLanguage});
 if(q.kind==='information'&&me?.informationChoice?.stage==='choice')html+=window.URAMAKU_PANELS.information({room:state,you:me,lang:referenceLanguage});

 // A card choice happens on the real player board, with no modal or duplicate portraits.
 html+='</section></div>';return html;}
function canChooseAction(action){
 return state?.status==='playing'&&me?.alive&&!state.pending&&!state.challengeLosses?.length&&state.turnPlayerId===me.id&&(action!=='loot'||state.riot);
}
function actionLabel(action){return roleAction(action);}
function bindKickControls(){
 document.querySelectorAll('[data-kick-id]').forEach(button=>{
  button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')event.stopPropagation();});
  button.addEventListener('click',event=>{
   event.stopPropagation();
   const id=button.dataset.kickId,target=state.players.find(p=>p.id===id);
   if(kickPendingId||!target||!kickEligible(target))return;
   const key=state.status==='lobby'?'kickLobbyConfirm':'kickMatchConfirm';
   if(!window.confirm(t(key,{name:target.name})))return;
   kickPendingId=id;render();
   if(!send('kickPlayer',{targetId:id})){kickPendingId=null;render();}
  });
 });
}
function chooseAction(action){
 if(state.mandatoryPurge&&action!=='purge'){show('Mandatory Purge: you must Purge this turn.');return;}
 if(!canChooseAction(action))return;
 if(action==='curse'&&!state.players.some(p=>p.alive&&p.id!==me?.id&&p.coins>=5)){show(t('noCurseTarget'));return;}
 if(action==='loot'&&!state.players.some(p=>p.alive&&p.id!==me?.id&&p.coins>0)){show('Loot unavailable: no opponents have coins.');return;}
 if(action==='intrigue' && !(me?.intrigueEligibleTargets||[]).length){show('Intrigue unavailable: no opponents have influences left for you to discover.');return;}
 if(action==='extort' && !state.players.some(p=>p.alive&&p.id!==me?.id&&p.coins>0)){show('Extort unavailable: no opponents have coins.');return;}
 if(['intrigue','extort','assassinate','hireBlade','purge','overthrow','loot','curse'].includes(action)){
   targetSelectionAction=action;render();
   document.querySelector('.game-players-panel')?.scrollIntoView({behavior:'smooth',block:'nearest'});
   return;
 }
 targetSelectionAction=null;send('action',{action});
}
// Translate public game-log sentences, never private influence data, into
// short notifications. Keep the existing log as the canonical match history.
// Action announcements and game-log presentation
function announcementForLog(entry){
 let m;
 if((m=entry.match(/^(.+?) loots (\d+) coins? from (.+?) during Chaos\.$/)))return `${m[1]} loots ${m[2]} coin${m[2]==='1'?'':'s'} from ${m[3]}`;
 // Order/Chaos changes use the small shared state cue, not a board overlay.
 if((m=entry.match(/^(.+?) wins by accumulating (\d+) coins!$/)))return `${m[1]} wins by wealth with ${m[2]} coins!`;
 if((m=entry.match(/^(.+?) takes Earn \(/)))return `${m[1]} earns ${entry.match(/gains (\d+ coins?)/)?.[1]||'1 coin'}`;
 if((m=entry.match(/^(.+?) uses (Purge|Overthrow) against (.+?)(?: during Chaos \([45] coins\))?\.$/)))return `${m[1]} uses ${m[2]} against ${m[3]}`;
 if((m=entry.match(new RegExp('^(.+?) claims (.+?) and declares ('+['tax','intrigue','extort','assassinate','hireBlade','summon','divinate','curse'].map(id=>i18n.action(id,'en').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')(?: against (.+?))?\\.$'))))
   return m[4]?`${m[1]} claims ${m[2]} (${m[3]}) and targets ${m[4]}.`:`${m[1]} uses ${m[3]}`;
 if((m=entry.match(/^(.+?) claims (.+?) \((Authority|Gossip|Retaliate|False Trail|Intimidate|Enforce|Purify|Renounce)\)\.$/)))return `${m[1]} claims ${m[2]} (${m[3]})`;
 if((m=entry.match(/^(.+?) successfully challenges (.+?)\./)))return `${m[1]}'s challenge succeeds! ${m[2]} must lose an Influence`;
 if((m=entry.match(/^(.+?)'s challenge fails\./)))return `${m[1]}'s challenge fails`;
 if((m=entry.match(/^(.+?) uses Gossip with (.+?)\. Both players privately show/)))return `${m[1]} and ${m[2]} privately show their chosen influences`;
 if((m=entry.match(/^(.+?) uses Intimidate to block (.+?)’s Extort\./)))return `${m[1]}'s Intimidate succeeds.`;
 if((m=entry.match(/^(.+?) uses (Authority|False Trail|Retaliate|Intimidate|Enforce|Purify|Renounce) (?:to block|against) (.+?)’s (Intrigue|Assassinate|Extort|Curse)\./)))
   return `${m[1]} resolves ${m[2]} against ${m[3]}`;
 if((m=entry.match(/^(.+?) collects (\d+) coins? through Tax\./)))return `${m[1]} gains ${m[2]} coin${m[2]==='1'?'':'s'} from Tax`;
 if((m=entry.match(/^(.+?) takes (\d+) coins? from (.+?) through Extort\./)))return `${m[1]} takes ${m[2]} coin${m[2]==='1'?'':'s'} from ${m[3]}`;
 if((m=entry.match(/^(.+?) investigates (.+?)\./)))return `${m[1]} investigates ${m[2]}`;
 if((m=entry.match(/^(.+?) pays (\d+) coins? to (.+?) (?:to keep|to conceal|and chooses)/)))return `${m[1]} pays ${m[2]} coin${Number(m[2])===1?'':'s'} to conceal information`;
 if((m=entry.match(/^(.+?) declines to pay\./)))return `${m[1]} shows the remaining influences privately`;
 if((m=entry.match(/^(.+?) has no coins; Intrigue reveals/)))return `${m[1]} cannot conceal their influences`;
 if((m=entry.match(/^(.+?) shares Intrigue information about (.+?):/)))return `${m[1]} reveals Intrigue results about ${m[2]}`;
 if((m=entry.match(/^(.+?) keeps Intrigue information about (.+?) private\./)))return `${m[1]} keeps Intrigue results private`;
 if((m=entry.match(/^(.+?) loses (?:an influence|both influences) \(([^)]+)\)/)))return `${m[1]} loses ${m[2]}`;
 if((m=entry.match(/^(.+?) loses (an influence|both influences)/)))return `${m[1]} loses ${m[2]}`;
 if((m=entry.match(/^(.+?) has been eliminated\./)))return `${m[1]} is eliminated`;
 if((m=entry.match(/^(.+?) wins the game\./)))return `${m[1]} wins the game!`;
 return null;
}
function showActionAnnouncement(message,{state=null}={}){
 // New messages appear immediately. Ordinary notices last at least 2.5 seconds;
 // their fade-outs are spaced one second apart. State notices use a fixed lifetime.
 let stack=document.getElementById('actionAnnouncements');
 if(!stack){stack=document.createElement('div');stack.id='actionAnnouncements';stack.className='action-announcements';stack.setAttribute('aria-live','polite');stack.setAttribute('aria-relevant','additions');document.body.appendChild(stack);}
 if(state)for(const previous of stack.querySelectorAll('.state-transition-notice'))previous.remove();
 const toast=document.createElement('div');toast.className='action-announcement announce-active'+(state?' state-transition-notice state-'+state:'');if(toast.dataset)toast.dataset.originalMessage=message;toast.textContent=typeof tl==='function'?tl(message):message;
 stack.appendChild(toast);
 positionActionAnnouncements();
 const now=performance.now();
 const fadeStart=state?now+ACTION_ANNOUNCEMENT_DURATION-ACTION_FADE_OUT_MS:Math.max(now+ACTION_ANNOUNCEMENT_DURATION-ACTION_FADE_OUT_MS,previousAnnouncementRemovalAt+ANNOUNCEMENT_GAP_MS);
 const removal=fadeStart+ACTION_FADE_OUT_MS;if(!state)previousAnnouncementRemovalAt=removal;
 setTimeout(()=>toast.classList.add('announce-exit'),Math.max(0,fadeStart-now));
 setTimeout(()=>{toast.remove();if(stack.isConnected&&!stack.childElementCount)stack.remove();},Math.max(0,removal-now));
}


function positionActionAnnouncements(){
 const stack=document.getElementById('actionAnnouncements');
 if(!stack)return;
 const board=typeof document.querySelector==='function'?document.querySelector('.game-layout .game-players-panel'):null;
 if(!board){if(stack.style){stack.style.left='50%';stack.style.top='50%';}return;}
 const bounds=board.getBoundingClientRect();
 // Stay visible on small screens and during page scroll while visually
 // following the center of the player board, not the browser window.
 const width=Math.min(stack.offsetWidth||560,window.innerWidth-20);
 const halfWidth=width/2;
 const x=Math.max(halfWidth+10,Math.min(window.innerWidth-halfWidth-10,bounds.left+bounds.width/2));
 const y=Math.max(48,Math.min(window.innerHeight-48,bounds.top+bounds.height/2));
 stack.style.left=`${x}px`;
 stack.style.top=`${y}px`;
}
function rematchButtonMarkup(){
 return state?.status==='finished'&&state.hostId===me?.id?`<button class="small primary" type="button" data-rematch ${rematchPending?'disabled':''}>${esc(t('playAgain'))}</button>`:'';
}
function requestRematch(){
 if(rematchPending||state?.status!=='finished'||state.hostId!==me?.id)return;
 rematchPending=true;bindRematchButtons();
 if(!send('rematch')){rematchPending=false;bindRematchButtons();}
}
function bindRematchButtons(){
 document.querySelectorAll('[data-rematch]').forEach(button=>{button.disabled=rematchPending;button.onclick=requestRematch;});
}
function showVictory(winner,byWealth=false,goal=null){
 document.getElementById('leaveDialog')?.remove();
 document.getElementById('victoryDialog')?.remove();
 const backdrop=document.createElement('dialog');backdrop.id='victoryDialog';backdrop.className='victory-backdrop';
 backdrop.setAttribute('aria-labelledby','victoryHeading');
 const victor=state.players.find(p=>p.name===winner);
 const title=victor&&victor.id===me?.id?t('wonMatch'):t('namedWinner',{name:winner});
 const detail=byWealth?t('victoryByWealth',{count:victor?.coins??goal}):t('lastInfluenceWin');
 backdrop.innerHTML=`<section class="victory-panel">
   <div class="result-label">${esc(t('matchComplete'))}</div>
   <h2 id="victoryHeading">${esc(title)}</h2><p class="win-condition">${esc(detail)}</p>
   ${state.turnNumber?`<p class="win-round">${esc(t('victoryRound',{round:state.roundNumber,turn:state.turnNumber}))}</p>`:''}
   ${state.hostId!==me?.id?`<p>${esc(t('rematchWait'))}</p>`:''}
   <div class="victory-actions">${rematchButtonMarkup()}<button id="dismissVictory">${esc(t('viewTable'))}</button><button id="victoryLeaveRoom">${esc(t('leaveRoom'))}</button></div>
 </section>`;
 document.body.appendChild(backdrop);
 backdrop.addEventListener('cancel',()=>backdrop.remove());
 backdrop.querySelector('#dismissVictory').onclick=()=>backdrop.remove();
 backdrop.querySelector('#victoryLeaveRoom').onclick=()=>{backdrop.remove();exitCurrentRoom();};
 bindRematchButtons();backdrop.showModal();
}
function show(s){kickPendingId=null;rematchPending=false;notice=s;clearTimeout(noticeTimer);render();noticeTimer=setTimeout(()=>{if(notice===s){notice='';render();}},5000);}
window.addEventListener('resize',positionActionAnnouncements);
window.addEventListener('scroll',positionActionAnnouncements,{passive:true});
if(exampleLobby){
 renderExample();
 exampleLobby.options(renderExample);
}else render();

// How to Play and the action reference share one accessible modal.
let referenceTab='rules';

// Localized Actions and How to Play reference
function showRules(){
 const old=document.getElementById('rulesReferenceOverlay');
 if(old){old.remove();return;}
 const showShiki=!!(state.shikiAvailable||state.shiki);
 if(!showShiki&&referenceTab==='shiki')referenceTab='rules';
 const overlay=document.createElement('div');
 overlay.id='rulesReferenceOverlay';overlay.className='rules-reference-overlay';
 overlay.innerHTML=`<section class="rules-reference-modal panel" role="dialog" aria-modal="true" aria-label="Game guide"><header class="rules-reference-header"><h2 id="referenceTitle">Game guide</h2><div class="reference-header-controls">${i18n.languageToggleEnabled?`<div class="reference-language" role="group" aria-label="Reference language"><button type="button" data-lang="en">EN</button><button type="button" data-lang="jp">JP</button></div>`:''}<button id="closeRules" type="button" aria-label="Close reference">✕</button></div></header><nav class="reference-tabs" aria-label="Guide sections"><button type="button" data-tab="rules">Actions</button><button type="button" data-tab="howto">How to Play</button><button type="button" data-tab="treasury">Riot Mode</button>${showShiki?`<button type="button" data-tab="shiki">${esc(t("shiki"))}</button>`:''}</nav><div class="rules-reference-body"></div></section>`;
 document.body.appendChild(overlay);
 const body=overlay.querySelector('.rules-reference-body');
 const renderReference=()=>{
   const jp=referenceLanguage==='jp';
   overlay.querySelector('#referenceTitle').textContent=t('gameGuide');
   overlay.querySelector('[data-tab="rules"]').textContent=t('actions');
   overlay.querySelector('[data-tab="howto"]').textContent=t('howTo');
   overlay.querySelector('[data-tab="treasury"]').textContent=t('treasuryGuide');
   if(showShiki)overlay.querySelector('[data-tab="shiki"]').textContent=t('shiki');
   if(showShiki&&referenceTab==='shiki'){
     body.innerHTML=t('shikiHtml');
   }else if(referenceTab==='treasury'){
     body.innerHTML=i18n.get('treasuryModeHtml',referenceLanguage,{shiki:showShiki});
   }else if(referenceTab==='howto'){
     body.innerHTML=i18n.get('howToHtml',referenceLanguage);
   }else{
     const rows=['lord','courtesan','swordsman','assassin','magistrate','kingpin','shrineMaiden','abbot'].map(key=>[key,state.roles[key]]).filter(([,r])=>r).map(([key,r])=>`<tr><td><div class="reference-role"><img class="portrait-${esc(key)}" src="${esc(window.URAMAKU_ROLE_CARDS.portrait(key))}" alt=""><div><strong>${esc(jp?r.jp:r.name)}</strong></div></div></td><td>${esc(jp?(r.faction.startsWith('秩序')?'秩序':'帳'):(r.faction.includes('Order')?'Order':'Veil'))}</td><td>${esc((jp?r.actionJp:r.action)||'—')}</td><td>${esc(window.URAMAKU_PANELS.ability(state,key,'action',referenceLanguage))}</td><td>${esc((jp?r.counterJp:r.counter)||'—')}</td><td>${esc(window.URAMAKU_PANELS.ability(state,key,'counter',referenceLanguage))}</td></tr>`).join('');
     body.innerHTML=`<div class="table-wrap"><table class="rules-table"><thead><tr>${['role','faction','action','effect','counter','effect'].map(key=>`<th>${t(key)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div><h3>${t('basic')}</h3><div class="basic-rules"><div><b>${t('incomeBase')}</b><span>${state.season==='winter'?t('winterNoIncome'):state.riot?t('playerReceivesNoIncome'):t(state.rules?.income===2?'springIncome':'incomeRule')}</span></div><div><b>${roleAction(state.riot?'loot':'earn')}</b><span>${esc(generalActionHint(state.riot?'loot':'earn').split('\n').pop())}</span></div><div><b>${roleAction(state.riot?'overthrow':'purge')}</b><span>${esc(generalActionHint(state.riot?'overthrow':'purge').split('\n').pop())}</span></div></div><div class="basic-action-notes"><p class="howto-note">${t('basicNoChallenge')}</p><p class="howto-note">${t('basicNote')}</p></div>`;
   }
   localizeRoom(overlay);
   overlay.querySelectorAll('[data-lang]').forEach(b=>{const active=b.dataset.lang===referenceLanguage;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});
   overlay.querySelectorAll('[data-tab]').forEach(b=>{const active=b.dataset.tab===referenceTab;b.classList.toggle('selected',active);b.setAttribute('aria-current',active?'page':'false');});
 };
 renderReference();
 const close=()=>{overlay.remove();document.removeEventListener('keydown',onKey);};
 const onKey=e=>{if(e.key==='Escape')close();};
 document.addEventListener('keydown',onKey);
 overlay.querySelector('#closeRules').onclick=close;
 overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 overlay.querySelectorAll('[data-lang]').forEach(b=>b.onclick=()=>{referenceLanguage=b.dataset.lang;i18n.setLanguage(referenceLanguage);render();renderReference();});
 overlay.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{referenceTab=b.dataset.tab;renderReference();});
 overlay.querySelector('#closeRules').focus();
}

// On returning from the full-page tutorial, do not restore transient fixed overlays
// from a browser's back/forward cache or retain the tutorial scroll offset.
window.addEventListener?.('pageshow',()=>{
 window.URAMAKU_ROOM_BROWSER_SESSION?.close();
  document.querySelectorAll('.role-quick-tooltip,.action-announcements,.rules-reference-overlay,.room-entry-backdrop').forEach(el=>{
    if(el.classList.contains('role-quick-tooltip')){el.hidden=true;return;}
    el.remove();
  });
  if(window.location?.search?.includes('fromTutorial=1')){
    window.scrollTo?.(0,0);
    window.history?.replaceState?.(window.history.state,'',window.location.pathname);
  }
});
