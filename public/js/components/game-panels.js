/* Shared action and decision markup for multiplayer and the guided match. */
(function(root){
 'use strict';
 const node=typeof module==='object'&&module.exports;
 const i18n=node?require('../../../shared/i18n'):root.URAMAKU_I18N;
 const engine=()=>node?require('../../../shared/game'):root.URAMAKU_GAME;
 const roles=node?require('../../../shared/roles'):root.URAMAKU_ROLES;
 const cards=node?require('./role-cards'):root.URAMAKU_ROLE_CARDS;
 const feedback=node?require('./game-feedback'):root.URAMAKU_FEEDBACK;
 const art=node?require('../config/action-assets'):root.URAMAKU_ACTION_ART;
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const word=(key,lang,params)=>i18n.get(key,lang,params);
 const roleMap=Object.fromEntries(Object.values(roles).map(role=>[role.actionId,role.id]));
 // Name only changes that affect this decision. Amounts come from the same
 // rules snapshot as the legal moves, including costs for counters.
 function change(room,id,lang){
  const r=room.rules;
  if(!room.season||!r)return '';
  const changes={
   spring:{income:'SpringIncome',tax:'Gain',intrigue:'Intrigue',gossip:'Gossip'},
   summer:{earn:'Gain',divinate:room.revealFactions?'DivineFactions':'Divine',curse:'Payment',renounce:'Renounce'},
   fall:{purge:'Cost',overthrow:'Cost',hireBlade:'Cost',assassinate:'Cost',hireGuard:'Cost'},
   winter:{income:'WinterIncome',loot:'Take',extort:'Take',enforce:'Payment',summon:'Summon'}
  };
  const key=changes[room.season]?.[id];
  if(!key||room.riot&&['tax','income'].includes(id))return '';
  const count=id==='intrigue'?r.minimumShown:r.costs?.[id]??r[id];
  return word('note'+key,lang,{action:i18n.action(id,lang),count});
 }
 function seasonNote(room,selected,lang='en'){
  if(!room.season||room.status!=='playing')return '';
  const q=room.pending;
  const counter=id=>roles[id]?.counterId;
  let ids;
  if(selected)ids=[selected];
  else if(q?.kind==='counterClaim')ids=[counter(q.role)];
  else if(q?.kind==='counterOffer')ids=[q.action,...q.options.map(counter)];
  else if(q)ids=[q.action];
  else ids=[room.mandatoryPurge?'purge':'income'];
  const text=ids.map(id=>change(room,id,lang)).filter(Boolean).join(' ');
  return text?`<div class="season-note"><b>${esc(word(room.season,lang))}</b> ${esc(text)}</div>`:'';
 }
 function annotated(room,id,copy,lang){
  const note=change(room,id,lang);
  if(!note)return copy;
  const prefix=word(room.season,lang)+' · ';
  return copy.includes('\n')?copy.replace('\n','\n'+prefix):prefix+copy;
 }
 function ability(room,id,type,lang='en'){
  const key=id+(type==='counter'?'Counter':'Action');
  const special={
   spring:{courtesanAction:'springIntrigue',courtesanCounter:'springGossip'},
   summer:{shrineMaidenAction:room.revealFactions?'summerDivineFactions':'summerDivine',abbotCounter:'summerBlock'},
   winter:{magistrateAction:'winterDraw'}
  }[room.season]?.[key];
  if(id==='lord'&&type==='action'&&room.riot)return word('zeroTax',lang);
  const copy=special?word(special,lang):i18n.roleEffect(id,type,lang);
  if(key==='shrineMaidenAction'&&room.treasuryMode)return copy.replace(lang==='jp'?'1コインを得て':'Collect 1 coin.',word('divineRiotCoin',lang));
  if(special)return copy;
  const values=room.rules;
  if(!values)return copy;
  const amount={lordAction:values.tax,swordsmanAction:values.costs.hireBlade,swordsmanCounter:values.costs.hireGuard,
    assassinAction:values.costs.assassinate,magistrateCounter:values.enforce,kingpinAction:values.extort,abbotAction:values.curse}[key];
  return amount?copy.replace(/\d+(?= coins|コイン(?:支払|を|以上の相手を選ぶ。相手は宝庫に))/g,(n,index)=>key==='abbotAction'&&n==='5'?n:amount):copy;
 }
 function generalHint(room,action,lang){
   if(action==='loot'&&room.season==='winter')return word('winterLoot',lang);
   const key={earn:'hintEarn',loot:'hintLoot',purge:'hintPurge',overthrow:'hintOverthrow'}[action];
   const copy=word(key,lang);
   if(action==='earn'&&room.season==='summer')return copy.replace(/1 coin(?!s)|1コイン/g,lang==='jp'?'2コイン':'2 coins');
   return room.rules?.costs[action]?copy.replace(/\d+(?= coins|コイン)/g,room.rules.costs[action]):copy;
 }
 function roleHint(room,id,lang='en'){
  const role=room.roles?.[id]||{},title=i18n.role(id,lang);
  const lines=[room.revealFactions?title+' · '+word(role.factionId,lang):title];
  if(role.action&&role.action!=='—')lines.push(`${word('action',lang)} — ${lang==='jp'?role.actionJp:role.action}: ${annotated(room,roles[id]?.actionId,ability(room,id,'action',lang),lang)}`);
  if(role.counter&&role.counter!=='—')lines.push(`${word('counter',lang)} — ${lang==='jp'?role.counterJp:role.counter}: ${annotated(room,roles[id]?.counterId,ability(room,id,'counter',lang),lang)}`);
  return lines.join('\n');
 }
 // The compact header repeats the shared treasury balance for quick reference.
 function boardTreasury({room,lang='en'}){
  if(!room.treasuryMode||room.status==='lobby')return '';
  return `<div class="game-board-treasury header-treasury ${room.riot?'is-riot':'is-order'}" role="status" aria-live="polite" aria-atomic="true"><strong class="board-treasury-balance">${esc(word('treasuryBalance',lang,{count:room.treasuryCoins,total:room.totalCoins}))}</strong></div>`;
 }
 function matchInfo({room,lang='en'}){
  const mode=room.treasuryMode?(room.revealFactions?'modeTreasuryFaction':'modeTreasury'):(room.revealFactions?'modeFaction':'modeClassic');
  return `<section class="table-match-info" aria-label="${esc(word('matchInformation',lang))}"><div class="section-title">${esc(word('matchInformation',lang))}</div><strong class="table-mode">${[room.shiki?word('shiki',lang):'',room.seasons?word('seasons',lang):'',room.shiki&&mode==='modeClassic'?'':word(mode,lang)].filter(Boolean).map(esc).join(' + ')}</strong>${room.season?`<strong class="table-season">${esc(word(room.season,lang))}</strong>`:''}<span class="table-round">${esc(word('currentRound',lang,{round:room.roundNumber||1}))}</span><span class="table-remaining">${esc(word('playersRemaining',lang,{count:room.players?.filter(p=>p.alive).length||0}))}</span>${room.treasuryMode?`<div class="game-board-treasury ${room.riot?'is-riot':'is-order'}" role="status"><strong class="mode-state" data-mode-state>${esc(word(room.riot?'modeStateChaos':'modeStateOrder',lang))}</strong><span class="board-treasury-balance">${esc(word('treasuryBalance',lang,{count:room.treasuryCoins,total:room.totalCoins}))}</span><span class="board-wealth-goal">${esc(word(engine().wealthShortfall(room)?'eliminationOnly':'wealthGoal',lang,{count:room.economyWinThreshold}))}</span><small class="mode-state-notice" data-mode-state-notice aria-live="polite"></small></div>`:''}</section>`;
 }
 function board({room,you,lang='en',players=''}){
  return `<div class="players table-board${room.handSize===3?' three-influences':''}"><div class="table-seats">${players}</div>${matchInfo({room,lang})}${deck({room,you,lang})}</div>`;
 }
 function deck({room,you,lang='en'}){
  const pile=room.drawPile||{},count=Number.isInteger(pile.count)&&pile.count>=0?pile.count:0,discard=room.discardPile?.count||0;
  const quantity=(key,value,className)=>word(key,lang,{count:'@@count@@'}).split('@@count@@').map(text=>text?`<span>${esc(text)}</span>`:'').join(`<strong class="${className}">${value}</strong>`);
  if(room.factionPiles){
    const previewFaction=room.roles?.[you?.summonDrawnRole]?.factionId;
    const columns=['order','underworld'].map(f=>{
      const draw=room.factionPiles.draw[f],lost=room.factionPiles.discard[f];
      return `<div class="pile-column"><strong>${esc(word(f,lang))}</strong><div class="deck-stack" data-card-pile="draw" data-faction-pile="${f}">${draw?cards.hidden({faction:f}):'<div class="deck-empty-slot"></div>'}${previewFaction===f?summonCard({room,you,lang}):''}</div><small>${esc(word('deckCount',lang,{draw,discard:lost}))}</small></div>`;
    }).join('');
    return `<section class="panel game-deck-panel table-piles faction-piles"><div class="player-roles pile-roles">${columns}</div></section>`;
  }
  const faction=room.revealFactions&&['order','underworld'].includes(pile.topFaction)?pile.topFaction:null;
  const discardFaction=room.revealFactions&&['order','underworld'].includes(room.discardPile?.topFaction)?room.discardPile.topFaction:null;
  const empty=count===0?word(pile.reshufflePending?'deckReshuffle':'deckEmpty',lang):'';
  return `<section class="panel game-deck-panel table-piles" aria-label="${esc(word('deckTitle',lang))}"><div class="player-roles pile-roles"><div class="pile-column draw-pile"><div class="deck-stack${count>1?' is-stacked':''}${count===0?' is-empty':''}" data-card-pile="draw">${count>0?cards.hidden({faction}):'<div class="deck-empty-slot"></div>'}${summonCard({room,you,lang})}</div><div class="deck-details" role="status" aria-live="polite" aria-atomic="true">${quantity('deckRemainingCount',count,'deck-count')}</div></div><div class="pile-column discard-pile"><div class="discard-stack${discard>1?' is-stacked':''}${discard===0?' is-empty':''}" data-card-pile="discard" aria-label="${esc(word('discardPileTitle',lang))}">${discard>0?cards.hidden({faction:discardFaction}):`<div class="deck-empty-slot"></div>`}</div><div class="deck-details">${quantity('discardPileCount',discard,'discard-count')}</div></div></div>${empty?`<small class="deck-empty-note">${esc(empty)}</small>`:''}</section>`;
 }
 // One formatter for live snapshots, replays and the saved public history.
 function lastCoinOutcome(room,lang='en',event=room.lastCoinAction,viewerId){
  if(!event)return null;
  const {action,amount:count,fromId,toId}=event;
  const seat=id=>id==null?null:room.players.find(p=>p.id===id);
  const from=seat(fromId),to=seat(toId);
  if((fromId&&!from)||(toId&&!to))return null;
  // Preserve named multiplayer narration. Only the viewer's own "You"
  // seat uses second person. Spectators always see a literal nickname.
  const own=p=>p?.id!=null&&p.id===viewerId&&p.name==='You';
  function label(p,object=false){
   if(p?.name!=='You')return p?.name;
   if(!own(p))return lang==='jp'?'「You」':'“You”';
   return lang==='jp'?'あなた':object?'you':'You';
  }
  const coins=word(count===1?'oneCoin':'actionCoinCost',lang,{count});
  const values={from:label(from),to:label(to,true)||word('treasuryRecipient',lang),count,coins,
   player:label(to),target:label(from,true),action:i18n.action(action,lang)};
  const payment=['enforce','curse','intrigue'].includes(action);
  let key;
  if(payment)key=own(from)?'payOwnResult':'payCoinsResult';
  else if(action==='extort')key=count===1?'outcomeExtortOne':'outcomeExtort';
  else if(action==='loot')key=own(to)?'lootOwnCoins':'lootCoins';
  else key=own(to)?'gainOwnCoins':'gainCoins';
  return {action,title:word(key,lang,values),detail:'',payment};
 }
 function newCoinOutcome(before,room,lang='en',viewerId){
  if(before?.status!=='playing'||before.code!==room.code||before.matchNumber!==room.matchNumber||
     !(room.lastCoinAction?.number>(before.lastCoinAction?.number||0)))return null;
  return lastCoinOutcome(room,lang,room.lastCoinAction,viewerId);
 }
 // Event IDs and public fields determine the result. Text is formatted only
 // after the choice of effect, so translations cannot change game playback.
 const resultKeys={
  block:'eventBlock',gossip:'eventGossip',investigate:'eventInvestigate',returnInspection:'eventReturnInspection',
  summonWinter:'eventSummonWinter',summonDiscard:'eventSummonDiscard',summonReplace:'eventSummonReplace',
  elimination:'playerEliminated'
 };
 function eventOutcome(room,event,lang,viewerId){
  if(event.type==='coins')return lastCoinOutcome(room,lang,event,viewerId);
  const name=id=>room.players.find(p=>p.id===id)?.name;
  const {type,playerId,targetId,action,role,count}=event;
  const player=name(playerId),target=name(targetId);
  let key=resultKeys[type];
  if(type==='renounce')key=role?'eventRenounce':'eventRenouncePrivate';
  if(type==='loss')key=count>1?'outcomeLoss':action?'lossToAction':'outcomeLossOne';
  if(!key)return null;
  const title=word(key,lang,{player,target,count,role:i18n.role(role,lang),
   counter:i18n.action(roles[role]?.counterId,lang),action:i18n.action(action,lang)});
  return {action,title,detail:''};
 }
 function latestOutcome(room,lang='en',events=room.events||[],viewerId){
  for(let i=events.length-1;i>=0;i--){
   const result=eventOutcome(room,events[i],lang,viewerId);
   if(result)return result;
  }
  return null;
 }
 function newOutcome(before,room,lang='en',viewerId){
  return newCoinOutcome(before,room,lang,viewerId)||latestOutcome(room,lang,feedback.newEvents(before,room),viewerId);
 }
 function turnLabel(player,viewerId,lang='en'){
  if(!player)return word('openingDraw',lang);
  return player.id===viewerId?word('yourTurn',lang):word('playerTurn',lang,{player:player.name});
 }
 function announcement(room,event,lang='en',viewerId){
  const name=id=>room.players.find(p=>p.id===id)?.name;
  const {type,role,action,playerId,targetId}=event;
  const values={player:name(playerId),target:name(targetId),role:i18n.role(role,lang),action:i18n.action(action,lang)};
  if(type==='challenge'){
   const player=name(event.claimantId);
   return word('challengeBy',lang,{player:name(event.challengerId),target:player})+' '+
    word(event.proved?'challengeReveal':'challengeBluff',lang,{player,role:values.role});
  }
  if(type==='loss'){
   const lost=room.revealedCards.slice(event.first,event.first+event.count);
   if(lost.length)return word('eventLoss',lang,{player:values.player,roles:lost.map(c=>i18n.role(c.role,lang)).join(lang==='jp'?'、':', ')});
  }
  const key={claim:targetId?'eventClaim':'eventUse',attack:'eventAttack',counter:'eventCounter',
   counterEffect:'eventCounterEffect',disclose:'eventDisclose'}[type];
  return key?word(key,lang,values):eventOutcome(room,event,lang,viewerId)?.title||null;
 }
 function outcome({room,you,lang='en'}){
  const item=latestOutcome(room,lang,room.events,you?.id);
  return `<section class="panel game-outcome-panel" aria-label="${esc(word('lastOutcome',lang))}"><div class="section-title">${esc(word('lastOutcome',lang))}</div>${item?`<div class="outcome-body">${item.action?`<img class="outcome-icon" src="${esc(art[item.action]||(item.action==='enforce'?art.summon:art.hireBlade))}" alt="">`:''}<div><strong>${esc(item.title)}</strong>${item.detail?`<p>${esc(item.detail)}</p>`:''}</div></div>`:`<p class="muted">${esc(word('noOutcome',lang))}</p>`}</section>`;
 }
 function actions({room,you,lang='en',allowedAction=null,renderAction=null}){
  const actions=engine().rolesInPlay(room).map(id=>roles[id].actionId);
  return [room.riot?'loot':'earn',...actions,room.riot?'overthrow':'purge'].map(action=>{
   const role=roleMap[action],hint=role?roleHint(room,role,lang):annotated(room,action,generalHint(room,action,lang),lang);
   const classes=role?(you?.influences||[]).includes(role)?'held':'bluff':'neutral';
   const disabled=allowedAction===null?!!feedback.unavailableReason(room,you,action,lang):action!==allowedAction;
   if(renderAction)return renderAction({action,role,hint,classes,disabled,name:i18n.action(action,lang),portrait:art[action]});
   return `<button type="button" class="action ${classes}${action==='loot'?' riot-loot':action==='overthrow'?' riot-overthrow':''}${action==='purge'&&room.mandatoryPurge?' forced-purge':''}" data-action="${action}" data-tooltip="${esc(hint)}" ${disabled?'disabled':''}><img src="${art[action]}" alt="" class="action-portrait ${role?'portrait-'+role:'action-general-art'}"><b>${esc(i18n.action(action,lang))}</b></button>`;
  }).join('');
 }
 function counterButton(you,lang,options,role,label){
  // Only this viewer's private hand determines emphasis. Duplicate roles
  // still get one button, and an unheld role remains selectable as a bluff.
  const held=options.some(id=>you?.influences?.includes(id));
  const hint=role?'':word('openCounterHint',lang);
  const description=[hint,held?word(role?'heldRoleHint':'heldCounterHint',lang):''].filter(Boolean).join(' ');
  const attr=role?`data-counter="${role}"`:'data-open-counter';
  return `<button type="button" class="small counter-choice${held?' held':''}"${description?` aria-description="${esc(description)}"`:''}${hint?` title="${esc(hint)}"`:''} ${attr}>${esc(label)}</button>`;
 }
 function counterButtons(room,you,lang){
  // Presentation order is independent of the server's legal option list.
  const rank=id=>roles[id].factionId==='order'?0:1;
  return [...(room.pending?.options||[])].sort((a,b)=>rank(a)-rank(b)).map(id=>{
   const role=room.roles[id];
   const label=word('claimCounter',lang,{role:i18n.role(id,lang),counter:lang==='jp'?role.counterJp:role.counter});
   const cost=id==='swordsman'?' · '+word('actionCoinCost',lang,{count:room.rules?.costs.hireGuard??5}):'';
   return counterButton(you,lang,[id],id,label+cost);
  }).join('');
 }
 function challenge({room,you,lang='en',lessonTitle,instruction}){
  const copy=feedback.challengeCopy(room,you,lang);
  const options=engine().earlyCounterOptions(room,you);
  const shortcut=options.length?counterButton(you,lang,options,null,word('counter',lang)):'';
  return `<p class="decision-question">${esc(lessonTitle||copy.title)}</p><p class="challenge-claim-summary">${esc(instruction||copy.summary)}</p><div class="row decision-buttons"><button type="button" class="small" data-challenge>${esc(word('challengeChoice',lang))}</button>${shortcut}<button type="button" class="small" data-pass>${esc(word('passChoice',lang))}</button></div>`;
 }
 function counter({room,you,lang='en'}){
  return `<p class="decision-question">${esc(word('counterQuestion',lang))}</p><div class="row decision-buttons">${counterButtons(room,you,lang)}<button type="button" class="small" data-decline>${esc(word('allowAction',lang))}</button></div>`;
 }
 function information({room,you,lang='en'}){
  const count=you.informationChoice?.unknownIndices?.length||0;
  // Prices above the available coins stay disabled. A forbidden number of
  // hidden cards is never offered. Preserve the actual hand size for keepTwo.
  const legal=Math.max(0,count-(room?.rules?.minimumShown??0));
  const choices=Array.from({length:legal},(_,i)=>{
    const n=i+1,command=n===1?'keepOne':n===count?'concealAll':'keepTwo';
    return `<button type="button" class="small" data-counter="${command}" ${n>(you.informationChoice.maxHide??you.coins)?'disabled':''}>${esc(word('payHideCount',lang,{count:n}))}</button>`;
  });
  return `<div class="row decision-buttons"><button type="button" class="small" data-counter="revealAll">${esc(word('revealAll',lang))}</button>${choices.join('')}</div>`;
 }
 // Say “more” only after a selection. These decisions ask for one or two influences.
 function influenceChoice(kind,total,selected=0,lang='en'){
   const remaining=total-selected;
   let key={lose:'loseChoice',gossip:'gossipChoice',hide:'selectHidden',discard:'winterSummon'}[kind];
   if(remaining===1)key=kind==='lose'&&!selected?'selectLoss':kind+(selected?'More':'One');
   return word(key,lang,{count:remaining});
 }
 function decision({room,you,lang='en'}){
   const q=room.pending;
   if(!q||!['deckChoice','payment','gossip','renounce','inspect','winterSummon'].includes(q.kind))return null;
   const actors=q.kind==='gossip'?q.choosers:[q.kind==='payment'?q.targetId:q.claimantId];
   const mine=!!you?.alive&&actors.includes(you.id);
   const name=id=>room.players.find(p=>p.id===id)?.name||'';
   const t=(k,params)=>word(k,lang,params);
   const title=q.kind==='deckChoice'&&['draft','proof'].includes(q.purpose)?t(q.purpose):i18n.action(q.action,lang);
   if(!mine)return {title,message:t('waitingForChoice',{player:actors.map(name).join(', ')}),mine,controls:''};
   const selected=you.selectedSlots?.length||0;
   let message='',controls='';
   const button=(key,value,label,{primary=false,disabled=false}={})=>
     `<button class="small${primary&&!disabled?' primary':''}" type="button" data-${key}="${value}"${disabled?' disabled':''}>${esc(label)}</button>`;
   if(q.kind==='deckChoice'){
     message=t('chooseDeck')+(q.count>1?` · ${q.pick}/${q.count}`:'');
     controls=q.options.map(f=>button('deck',f,t(f)+' · '+room.factionPiles.draw[f])).join('');
   }
   if(q.kind==='payment'){
     message=t('payment',{count:q.amount});
     const pay=q.action==='curse'?t('payBank'):t('payOpponent',{player:name(q.claimantId)});
     controls=button('payment','yes',pay,{primary:true,disabled:!(you.coins>=q.amount)})+button('payment','no',t('takeLoss'));
   }
   if(q.kind==='gossip')message=influenceChoice('gossip',q.count,selected,lang);
   if(q.kind==='renounce')message=t(room.rules.privateRenounce?'summerRenounce':'renounceChoice');
   if(q.kind==='inspect'||q.kind==='winterSummon'){
     const inspect=q.kind==='inspect';
     const pair=inspect&&you.privateDraw?.length===2;
     message=inspect?t(pair?(q.canReorder?'inspectPair':'inspectSplit'):'inspect'):influenceChoice('discard',2,selected,lang);
     controls=`<div class="private-draw">${(you.privateDraw||[]).map((role,i)=>{
        const index=i+you.influences.length,chosen=you.selectedSlots?.includes(index);
        const card=cards.revealed({role,name:i18n.role(role,lang),classes:chosen?['card-chosen']:[],
          status:chosen?t('deselectInfluence'):'',
          select:inspect?null:{type:'choose',index,label:t(chosen?'deselectInfluence':'pickDiscard')},tooltip:roleHint(room,role,lang)});
        if(!pair)return card;
        const deck=room.revealFactions?room.roles[role].factionId:null;
        return `<div class="inspection-card" data-draw-order="${i+1}"><span class="draw-number">${esc(t(i?'drawnSecond':'drawnFirst'))}</span>${card}${deck?`<small>${esc(t(deck))}</small>`:''}</div>`;
     }).join('')}</div>`;
     if(inspect)controls+=button('inspect','keep',t(pair?(q.canReorder?'firstOnTop':'returnDecks'):'returnTop'))+(q.canReorder?button('inspect','reverse',t('secondOnTop')):'');
   }
   return {title,message,mine,controls};
 }
 function ownsSummon(room,you){return room.pending?.kind==='summon'&&room.pending.claimantId===you?.id&&!!you.summonDrawnRole;}
 function summonCard({room,you,lang='en'}){
  if(!ownsSummon(room,you))return '';
  return `<div id="summonTray" class="player-roles deck-draw" hidden inert>${cards.revealed({role:you.summonDrawnRole,name:i18n.role(you.summonDrawnRole,lang),classes:['summon-drawn-card'],tooltip:roleHint(room,you.summonDrawnRole,lang)})}</div>`;
 }
 function summon({room,you,lang='en',allowDiscard=true}){
  if(!ownsSummon(room,you))return '';
  return `<section class="summon-choice stack" data-summon-controls hidden inert aria-label="${esc(i18n.action('summon',lang))}"><p class="decision-question">${esc(word('summonBoard',lang,{role:i18n.role(you.summonDrawnRole,lang)}))}</p><div class="row decision-buttons"><button type="button" class="small" data-summon-choice="discard" ${allowDiscard?'':'disabled'}>${esc(word('summonDiscardDraw',lang))}</button></div></section>`;
 }
 function challengeLoss({room,you,lang='en'}){
  const debts=room.challengeLosses||[];if(!debts.length)return '';
  const own=debts.some(q=>q.loserId===you?.id);
  return `<p class="challenge-penalty-note" role="status">${esc(word(own?'challengeLossChoose':'challengeLossWaiting',lang,{players:debts.map(q=>room.players.find(p=>p.id===q.loserId)?.name||'').join(', ')}))}</p>`;
 }
 const api={actions,turnLabel,seasonNote,change,ability,generalHint,decision,roleHint,challenge,counter,information,influenceChoice,summon,deck,board,boardTreasury,matchInfo,outcome,latestOutcome,newOutcome,lastCoinOutcome,newCoinOutcome,announcement,challengeLoss};
 if(node)module.exports=api;if(root)root.URAMAKU_PANELS=api;
})(typeof window!=='undefined'?window:null);
