/* Compose each study from the live card renderer, action catalog and decisions.
   Every study sees the same public snapshot and a single player's private view. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const panels=node?require('../js/components/game-panels'):root.URAMAKU_PANELS;
  const cards=node?require('../js/components/role-cards'):root.URAMAKU_ROLE_CARDS;
  const feedback=node?require('../js/components/game-feedback'):root.URAMAKU_FEEDBACK;
  const i18n=node?require('../../shared/i18n'):root.URAMAKU_I18N;
  const board=node?require('./board'):root.URAMAKU_BOARD;
  const designs={
    table:{
      name:'Table',title:'Read the room',
      text:'Choose from the full row of actions and point to a seat. Challenges appear in the middle, where everyone is looking.',
      trade:'The seats feel like a physical table. At six players the top row has less room for each hand.'
    },
    gallery:{
      name:'Gallery',title:'Keep every seat in view',
      text:'Read down the action list. The same column turns into a target picker or a response, so each hand stays put.',
      trade:'The grid fits a third influence cleanly. The extra column costs board width on smaller screens.'
    },
    hand:{
      name:'Hand',title:'Play from your hand',
      text:'Select either portrait for a direct claim, or open the full cast to bluff. The decision appears beside your hand.',
      trade:'Your influences and counters have room to breathe. Claiming a role you don’t hold takes one more tap.'
    }
  };
  const byAction=id=>Object.values(game.ROLES).find(r=>r.actionId===id);
  const coin=n=>`<span class="coin" aria-label="${n} coins"><i aria-hidden="true"></i>${n}</span>`;
  const cmd=(id,name,value='',cl='')=>`<button class="cmd ${cl}" data-do="${id}" data-value="${value}">${name}</button>`;
  const roleCard=(role,slot,art,status='')=>cards.revealed({role,slot,art,name:game.ROLES[role].name,status});
  const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const effect=text=>text.split('\n').at(-1).replace(/; /g,'. ');

  function masthead(v){
    const {room}=v;
    const modes=[room.shiki?'Shiki':'',room.seasons?'Seasons':'',room.revealFactions?'Factions':'',room.treasuryMode?'Riot':''].filter(Boolean);
    const pile=(id,label,count)=>`<span class="pile" data-pile="${id}" aria-label="${label}, ${count} card${count===1?'':'s'} remaining">
      <img src="${cards.backPath(id)}" width="21" height="28" alt=""><span>${label}</span> <b>${count}</b></span>`;
    const stacks=room.factionPiles?['order','underworld'].map(f=>pile(f,i18n.get(f,'en'),room.factionPiles.draw[f])).join(''):
      pile('standard','Deck',room.drawPile.count);
    const coins=room.treasuryMode?`<div class="bank ${room.riot?'chaos':''}"><span>${i18n.get(room.riot?'riot':'treasury','en')}</span>
        ${coin(room.treasuryCoins)}<small>${game.wealthShortfall(room)?i18n.get('eliminationOnly','en'):'Win at '+(room.economyWinThreshold??'—')}</small></div>`:'';
    return `<header class="mast">
      <h1>Uramaku</h1>
      <div class="match-details">
        <div class="round">${room.season?`<b class="season-name">${i18n.get(room.season,'en')}</b>`:''}
          ${room.pending?.purpose==='draft'||v.kind==='ready'?'Opening draw':`Round <b>${room.roundNumber}</b><span>Turn <b>${room.turnNumber}</b></span>`}</div>
        ${coins}<div class="decks">${stacks}<span class="spent" title="Discard pile" aria-label="Discard pile, ${room.discardPile.count} card${room.discardPile.count===1?'':'s'}"><i aria-hidden="true"></i>${room.discardPile.count}</span></div>
      </div>
      <div class="mode">${modes.join(' + ')||'Classic'} <span>· ${v.count} players</span></div>
    </header>`;
  }
  function face(v,id,i){
    const role=game.ROLES[id];
    const select=v.chooseCard,chosen=select&&v.you.selectedSlots.includes(i);
    const choice=chosen?i18n.get('deselectInfluence',i18n.getLanguage()):
      {lose:'Lose',summon:'Replace',gossip:'Show',information:'Hide',winterSummon:'Discard',renounce:'Discard'}[v.kind];
    const caption=select?choice:v.layout==='hand'?role.action+' · '+role.counter:'';
    const art=roleCard(id,i,v.you.influenceArt?.[i],caption);
    if(select&&!board.canPick(v,i))return art;
    if(!select&&v.kind!=='turn')return art;
    const reason=select?'':feedback.unavailableReason(v.room,v.you,role.actionId,'en');
    const label=reason?role.name+' · '+reason:(select?choice+' '+role.name:role.name+' · '+role.action+' / '+role.counter);
    return `<button class="face ${chosen?'selected-card':select?'pick':''} ${v.action===role.actionId?'marked':''}" data-do="${select?'card':'action'}"${chosen?' aria-pressed="true"':''}
      aria-label="${escape(label)}" data-value="${select?i:role.actionId}">${art}</button>`;
  }
  function seat(v,p,index){
    const {room,you}=v,own=p.id===you.id,active=p.alive&&p.id===room.turnPlayerId&&room.status==='playing';
    const target=v.eligible.includes(p.id),chosen=v.target===p.id;
    const hand=Array.from({length:p.influenceCount},(_,i)=>own?face(v,you.influences[i],i):
      cards.hidden({slot:i,faction:p.influenceFactions?.[i]}));
    for(const card of room.revealedCards.filter(c=>c.playerId===p.id)){
      hand.push(`<div class="lost">${roleCard(card.role,hand.length,card.art,'Lost')}</div>`);
    }
    while(hand.length<room.handSize)hand.push('<span class="empty-card" aria-label="Waiting for an influence"></span>');
    const reactions=own&&v.live&&root?.URAMAKU_PLAYER_REACTIONS?.controls({room,you,compact:true});
    const stack=`<div class="cards">${hand.join('')}</div>`;
    return `<article data-seat="${escape(p.id)}" ${!p.alive&&p.influenceCount===0&&room.revealedCards.some(c=>c.playerId===p.id)?'style="opacity:.62"':''} class="seat seat-${index} ${own?'self':''} ${active?'active':''} ${target?'targetable':''} ${chosen?'chosen':''}">
      <div class="identity"><b>${escape(p.name)}</b>${coin(p.coins)}${p.connected===false?'<em>Offline</em>':''}${active?'<em>Turn</em>':p.alive?'':'<em>Out</em>'}</div>
      ${reactions?`<div class="own-hand">${stack}${reactions}</div>`:stack}
      ${target?`<button class="select-seat" data-do="target" data-value="${escape(p.id)}" aria-pressed="${chosen}" aria-label="Target ${escape(p.name)}"><span>${chosen?'Selected':'Target'}</span></button>`:''}
    </article>`;
  }
  function actions(v,group='all'){
    const {room,you}=v;
    const list=panels.actions({room,you,renderAction({action,role,classes,disabled,name,portrait}){
      if((group==='general'&&role)||(group==='roles'&&!role))return '';
      const cost=room.rules.costs[action];
      const who=role?room.roles[role].name:'General';
      const price=cost?coin(cost):'';
      const table=v.layout==='table',unavailable=disabled||v.kind!=='turn';
      let help='';
      if(!table){
        const desc=effect(role?panels.ability(room,role,'action'):panels.generalHint(room,action,'en'));
        const counter=role?' · '+room.roles[role].counter+' · '+effect(panels.ability(room,role,'counter')):'';
        const change=panels.change(room,action,'en');
        const changed=change?' · '+i18n.get(room.season,'en')+' · '+change:'';
        const reason=disabled&&v.kind==='turn'?feedback.unavailableReason(room,you,action,'en'):'';
        help=`title="${escape(reason||who+' · '+desc+counter+changed)}"`;
      }
      return `<button class="move ${classes}" data-do="action" data-value="${action}" ${unavailable?'disabled':''}
          aria-pressed="${v.action===action}" ${help}>
        <img src="${portrait}" alt="">
        <span class="move-label"><b>${name}</b><small>${who}</small></span>${price}
      </button>`;
    }});
    return `<div class="moves ${group}" aria-label="Actions">${list}</div>`;
  }
  function picked(v){
    const {room,action,you,target,layout,needsTarget}=v;
    const role=byAction(action),name=i18n.action(action,'en');
    const who=room.players.find(p=>p.id===target);
    const desc=effect(role?panels.ability(room,role.id,'action'):panels.generalHint(room,action,'en'));
    const caption=role?(you.influences.includes(role.id)?'In hand':'Bluff')+' · '+role.name:'General action';
    const reactive=role?`<p class="reaction"><b>${role.counter}</b> · ${effect(panels.ability(room,role.id,'counter'))}</p>`:'';
    const targets=needsTarget&&layout!=='table'?`<div class="targets">${room.players.filter(p=>v.eligible.includes(p.id))
      .map(p=>cmd('target',escape(p.name)+' '+coin(p.coins),p.id,target===p.id?'selected':'')).join('')}</div>`:'';
    const reason=v.reason||feedback.unavailableReason(room,you,action,'en');
    const emptyTax=action==='tax'&&room.riot;
    const ready=!reason&&(!needsTarget||who);
    const play=ready?cmd('play',(role?'Claim '+role.name:'Use '+name)+(who?' on '+escape(who.name):''),'','primary'):'';
    const instruction=reason?`<strong role="status" class="requirement">${emptyTax?desc:escape(reason)}</strong>`:
      v.hint?`<p class="step-hint">${escape(v.hint)}</p>`:needsTarget&&!who?'<strong class="instruction">Choose an opponent</strong>':'';
    return `<div class="kicker">Your turn · ${caption}</div><h2>${name}</h2>${v.hint?instruction:''}${emptyTax||(reason&&action==='curse')?'':`<p>${desc}</p>`}
      ${layout==='table'?'':reactive}
      ${v.hint?'':instruction}
      ${reason?'':targets}<div class="buttons">${cmd('back','Cancel')}${play}</div>`;
  }
  function decision(v){
    const {room,you,layout,kind}=v;
    const active=room.players.find(p=>p.id===room.turnPlayerId);
    const turn=escape(panels.turnLabel(active,you.id,v.announcementLanguage));
    const title=(label,description='')=>`<h2>${label}</h2>${v.hint?`<p class="step-hint">${escape(v.hint)}</p>`:description?`<p>${description}</p>`:''}`;
    const timer=v.live&&v.room.pending?.stage==='challenge'&&Number.isFinite(v.room.pending.challengeDeadline)?' <span class="time-left" aria-live="off" data-time-left></span>':'';
    const top=`<div class="kicker">${turn}${timer}</div>`;
    if(v.announcement){
      const text='<div role="status"><h2>'+escape(v.headline)+'</h2>'+(v.message?'<p>'+escape(v.message)+'</p>':'')+'</div>';
      if(!v.revealRole)return top+text;
      const card=cards.revealed({role:v.revealRole,art:v.revealArt,name:i18n.role(v.revealRole,v.announcementLanguage)});
      return top+`<div class="drawn" data-reveal="${v.announcement}">${card}${text}</div>`;
    }
    if(kind==='finished')return '<div class="kicker">Match complete</div>'+title(escape(v.headline),escape(v.message||''));
    // When the same action still needs a private choice, show the payout
    // alongside it. Keep the controls usable without another timed pause.
    const coins=room.lastCoinAction;
    const result=coins&&coins.turnNumber===room.turnNumber&&coins.action===room.pending?.action
      ?escape(panels.lastCoinOutcome(room,'en',coins,you?.id)?.title):'';
    if(kind==='waiting')return top+title(result||escape(v.headline),escape(v.message||''));
    if(kind==='handoff')return top+title(escape(v.headline||'Turn complete'),v.nextPlayer==='You'?'You play next.':escape(v.nextPlayer)+' plays next.');
    if(kind==='ready')return '<div class="kicker">Opening draw</div>'+title('Deal influences',
      room.revealFactions?'Choose Order or Veil on each pass.':'Everyone draws '+room.handSize+' influences, one per pass.')+
      '<div class="buttons">'+cmd('deal','Start deal','','primary')+'</div>';
    if(['deckChoice','payment','inspect','winterSummon','renounce','gossip'].includes(kind)){
      const part=panels.decision({room,you,lang:i18n.getLanguage()});
      const draft=room.pending.purpose==='draft';
      return (draft?`<div class="kicker">Pass ${you.influences.length+1} of ${room.handSize}</div>`:top)+
        title(result||part.title,part.message)+(part.controls?`<div class="decision-buttons">${part.controls}</div>`:'');
    }
    if(kind==='turn'){
      if(v.action)return picked(v);
      if(layout==='hand'&&v.drawer)return top+title('Claim a role','Choose any role, including one you don’t hold.')+actions(v,'roles')+cmd('back','Back to hand');
      const help={
        table:'Choose an action below or select one of your influences.',
        gallery:'Pick an action to see its effect and counters.',
        hand:'Select an influence to use its action or claim any role.'
      };
      const eyebrow=`<div class="kicker">Round ${room.roundNumber} · Turn ${room.turnNumber}</div>`;
      const lead=eyebrow+title(escape(v.lessonLabel||'Your turn'),room.mandatoryPurge?'You have 10 or more coins. You must use Purge.':help[layout]);
      if(layout==='gallery')return lead+actions(v);
      if(layout==='hand')return lead+cmd('drawer','Claim any role <span aria-hidden="true">↗</span>','','primary role-open')+actions(v,'general');
      return lead;
    }
    if(kind==='claim'||kind==='counterClaim'){
      const lessonTitle={bluff:'Challenge Tax',defense:'Counter Assassinate'}[v.lessonId];
      return top+panels.challenge({room,you,lessonTitle,instruction:v.hint});
    }
    if(kind==='counterOffer'){
      const action=escape(room.pending.claimantName)+' targets you with '+i18n.action(room.pending.action,'en');
      const heading=v.lessonId==='springIntrigue'?title('Gossip or hide 2 influences',action):title(action);
      return top+heading+panels.counter({room,you});
    }
    if(kind==='purgeIntro')return top+title('Mei uses Purge on you')+
      '<div class="buttons">'+cmd('continue','Continue','','primary')+'</div>';
    if(kind==='lose'){
      const loss=game.lossDecision(room,you.id);
      if(loss?.lossCount>1)return top+title(panels.influenceChoice('lose',loss.lossCount,you.selectedSlots.length,i18n.getLanguage()),escape(loss.reason||''));
      const reason=loss?.lossCount===1?lossCause(loss,loss.lossCount).action||loss.reason:loss?.reason;
      return top+title('Lose an influence',(reason?escape(reason)+' · ':'')+'Select one of your influences to turn face up permanently.');
    }
    if(kind==='summon')return top+`<div class="drawn">${roleCard(you.summonDrawnRole,2,you.summonDrawnArt)}
      <div>${title('Summon','Select an influence in your hand to replace.') }${cmd('discard','Discard draw')}</div></div>`;
    if(kind==='information'){
      if(v.chooseCard)return top+title(result||'Intrigue',panels.influenceChoice('hide',room.pending.hideCount||1,you.selectedSlots.length,i18n.getLanguage()));
      const task=v.lessonId==='springIntrigue'?'Hide 2 influences':'Intrigue';
      return top+title(task,escape(room.pending.claimantName)+' wants to see your influences. Pay 1 coin for each influence you hide.')+panels.information({room,you});
    }
    if(kind==='look'){
      const intel=you.investigated;
      const hint=v.hint||(room.pending?.kind==='look'?(room.pending.action==='gossip'?
        'The next turn starts when both of you return the influences.':'Return the influences to end your turn.'):'');
      return `<div class="kicker">${turn} · Private look · ${escape(intel.playerName)}</div>${hint?`<p class="step-hint">${escape(hint)}</p>`:''}<div class="drawn">
        ${intel.roles.map((r,i)=>roleCard(r,i,intel.art?.[i])).join('')}${cmd('close','Return influences')}</div>`;
    }
    if(v.lessonResult){
      const {passed,detail,last}=v.lessonResult;
      return title(passed?'Tutorial complete':'Try again',detail)+`<div class="buttons">
        ${cmd('reset','Replay','',passed?'':'primary')}
        ${passed?cmd('next',last?'All tutorials':'Next tutorial','',passed?'primary':''):''}</div>`;
    }
    // Only the public exchange log may identify a discarded influence.
    const observed=v.observing?room.cardMoves.filter(m=>m.playerId!==you.id&&m.reason!=='proof'):[];
    const last=observed.at(-1);
    let heading=room.winner?escape(room.winner)+' wins':you.alive?'Turn complete':'You’re out';
    const canContinue=you.alive&&room.status==='playing';
    let hint=room.winner?'Match complete.':you.alive?'Continue to your next turn or replay this decision.':'Your influences are face up.';
    if(last&&!room.winner&&you.alive){
      const name=escape(room.players.find(p=>p.id===last.playerId).name);
      heading=i18n.action(last.reason,'en');
      const count=observed.length;
      hint=last.shownRole?`${name} publicly discarded ${game.ROLES[last.shownRole].name} and drew a replacement face down.`:
        `${name} discarded ${count} influence${count===1?'':'s'} face down and drew ${count===1?'a replacement':'2 replacements'}.`;
    }
    return title(heading,hint)+`<div class="buttons">${cmd('reset','Replay')}${canContinue?cmd('continue','Next turn','','primary'):cmd('next','Next tutorial','','primary')}</div>`;
  }
  function render(view,layout){
    const v={...view,layout};
    const players=v.room.players;
    // Hand size controls the cards. The roles still in play determine the action layout.
    const expanded=game.rolesInPlay(v.room).length>game.BASE_ROLES.length;
    const offset=Math.max(0,players.findIndex(p=>p.id===v.you.id));
    const [me,...others]=[...players.slice(offset),...players.slice(0,offset)].map((p,i)=>seat(v,p,i));
    const redundant=layout==='table'&&v.kind==='inspect'&&!v.room.revealFactions;
    const note=v.announcement||redundant||['done','look','lose','handoff'].includes(v.kind)||v.drawer?'':panels.seasonNote(v.room,v.action);
    const prompt=`<section class="prompt prompt-${v.kind} ${v.action?'picked':''}" tabindex="-1" aria-live="polite">${decision(v)}${note}</section>`;
    let body;
    if(layout==='table'){
      const sides=others.length>2;
      const west=sides?others.shift():'',east=sides?others.pop():'';
      body=`<div class="oval"><div class="ring"></div>
        <div class="rivals"><div class="north">${others.join('')}</div>
          <div class="west">${west}</div><div class="east">${east}</div></div>
        <div class="table-center">${prompt}</div>
        <div class="south">${me}</div></div>
      <div class="dock">${actions(v)}</div>`;
    }else if(layout==='gallery'){
      body=`<div class="spread">${me}${others.join('')}</div>${prompt}`;
    }else{
      body=`<div class="opponents">${others.join('')}</div><div class="foreground">${me}${prompt}</div>`;
    }
    const weather=v.room.season?'<div class="weather" aria-hidden="true">'+'<i></i>'.repeat(12)+'</div>':'';
    return `<div class="canvas"><section class="stage ${layout} n${v.count} ${v.room.handSize===3?'fit':''} ${expanded?'expanded':''} ${v.room.seasons?'seasonal':''} ${v.chooseCard?'choose':''}"
      aria-label="${designs[layout].name}" data-season="${v.room.season||''}">${weather}${masthead(v)}${body}</section></div>`;
  }
  function compare(view){
    return `<div class="compare"><header><h1>Table or Hand</h1><p>Try the same decision in either layout.</p></header>
      <div class="samples">${Object.entries(designs).filter(([key])=>key!=='gallery').map(([key,d],i)=>`<article>
        <button data-do="open" data-value="${key}" class="open" aria-label="Open ${d.name}"><span>0${i+1} / ${d.name}</span> Open ↗</button>
        <div class="frame"><div inert>${render(view,key)}</div></div>
        <h2>${d.title}</h2><p>${d.text}</p><p>${d.trade}</p></article>`).join('')}</div></div>`;
  }
  // The public reveal list is append-only within a match. Group by seat so a
  // double loss gets one explanation, while two affected players each get one.
  function newLosses(before,after){
    const groups=new Map();
    for(const card of after.revealedCards.slice(before.revealedCards.length)){
      if(!groups.has(card.playerId))groups.set(card.playerId,[]);
      groups.get(card.playerId).push(card);
    }
    // A player can also forfeit during the draft with no cards to reveal.
    for(const p of after.players){
      if(!p.alive&&!groups.has(p.id)&&before.players.some(old=>old.id===p.id&&old.alive))groups.set(p.id,[]);
    }
    return groups;
  }

  // For a combined penalty, the second choice belongs to the action.
  function lossCause(loss,remaining,lang=i18n.getLanguage()){
    const action=loss?.lossAction&&i18n.action(loss.lossAction,lang);
    if(!loss?.lossCause||action&&remaining===1)return {action};
    const cause=i18n.get(loss.lossCause==='challenge'?'challengeFailedCause':'challengeBluffCause',lang);
    return {cause,action};
  }
  function lossMessage(cards,player,own,out,decision,lang){
    const t=(key,params={})=>i18n.get(key,lang,{player,...params});
    if(cards[0]?.lossCause==='forfeit')return t('lossForfeit');
    const {cause,action}=lossCause(cards[0],decision?.lossCount,lang);
    if(cause)return t(cards.length>1&&action?'challengeDouble':'challengeSingle',{cause,action});
    if(action)return t('lossToAction',{action});
    return t(out?(own?'lossLastYou':'lossLast'):'lossUnknown');
  }

  // Challenges, verdicts, losses and payments are independent public events.
  // A proof deck choice or a manual loss can span several snapshots.
  function announcementFrames(old,next,lang=i18n.getLanguage()){
    const {room,you}=next,event=room.lastChallenge,before=old?.room;
    if(before?.status!=='playing'||before.code!==room.code||before.matchNumber!==room.matchNumber||
       room.status==='lobby'||room.turnNumber<before.turnNumber)return [];
    const fresh=event&&event.number>(before.lastChallenge?.number||0);
    const losses=newLosses(before,room);
    // Ordinary gains use the turn handoff. Keep a result visible when a
    // verdict, loss or victory takes its place. Never cover a private choice.
    const coins=panels.newCoinOutcome(before,room,lang,you?.id);
    const result=coins&&!room.pending&&(coins.payment||room.status==='finished'||losses.size||room.challengeLosses?.length);
    // A Faction deck choice can separate declaring Renounce from the
    // exchange. Only the completed public move identifies a discard, even
    // if the next turn has already advanced the season.
    const discard=room.cardMoveNumber>before.cardMoveNumber&&room.cardMoves.findLast(move=>
      move.number>before.cardMoveNumber&&move.reason==='renounce'&&move.shownRole);
    if(!fresh&&!losses.size&&!result&&!discard)return [];
    const finalProof=fresh&&event.proved&&room.status==='finished'&&room.winType==='elimination'&&losses.has(event.challengerId);
    // A final transfer (e.g. Extort) settles with the loss, before victory.
    const showWithLoss=finalProof&&result;
    const t=(key,params)=>i18n.get(key,lang,params);
    const name=id=>id===you.id?(lang==='jp'?'あなた':'You'):room.players.find(p=>p.id===id)?.name;
    const frames=[];
    function add(base,announcement,headline,message,duration,revealRole,revealArt){
      // A payment or loss may already contain the next turn or the winner.
      // Keep the acting seat until every announcement for this turn has played.
      frames.push({...base,room:{...base.room,turnPlayerId:before.turnPlayerId,pending:null,challengeLosses:[]},
        kind:'waiting',action:null,drawer:false,eligible:[],target:null,chooseCard:false,
        announcement,announcementLanguage:lang,headline,message,duration,revealRole,revealArt});
    }
    if(fresh){
      const own=event.claimantId===you.id;
      add(old,'challenge',t('challengeIntro'),t(event.challengerId===you.id?'challengeByYou':'challengeBy',
        {player:name(event.challengerId),target:own&&lang==='en'?'you':name(event.claimantId)}),1200);
      // Apply only the proved player's replacement. Losses, coins, victory
      // and the incoming player's private hand must wait for their own step.
      let proof=old;
      if(event.proved&&room.cardMoveNumber>before.cardMoveNumber){
        const moves=room.cardMoves.filter(m=>m.number>before.cardMoveNumber&&m.reason==='proof'&&m.playerId===event.claimantId);
        if(moves.length){
          const players=before.players.map((p,i)=>p.id!==event.claimantId?p:
            {...p,influenceFactions:room.players[i].influenceFactions});
          proof={...old,room:{...before,players,cardMoves:moves,cardMoveNumber:moves.at(-1).number,
            discardPile:room.discardPile,drawPile:room.drawPile,factionPiles:room.factionPiles},
            you:own?{...old.you,influences:you.influences,influenceArt:you.influenceArt}:old.you};
        }
      }
      // The final opponent owes their last influence. There is no exchange
      // animation, so show the public role without exposing a hand position.
      const revealRole=finalProof&&proof===old?event.role:null;
      add(proof,event.proved?'proof':'bluff',t(event.proved?'challengeTrue':'challengeFalse'),
        t(event.proved?(own?'challengeRevealYou':'challengeReveal'):'challengeBluff',
          {player:name(event.claimantId),role:i18n.role(event.role,lang)}),1500,revealRole,revealRole?event.art:undefined);
    }
    const pending=new Set(losses.keys());
    let revealed=before.revealedCards.length;
    for(const [id,cards] of losses){
      const seat=room.players.find(p=>p.id===id);
      const own=you.id===id,out=!seat.alive,player=name(id);
      pending.delete(id);
      revealed+=cards.length;
      let base=next;
      if(pending.size){
        // A third party can lose a challenge and the target can be eliminated
        // in the same update. Keep the later hands face down until their turn.
        const players=room.players.map(p=>pending.has(p.id)?before.players.find(old=>old.id===p.id):p);
        const revealedCards=room.revealedCards.slice(0,revealed);
        base={...next,room:{...room,players,revealedCards},you:pending.has(you.id)?old.you:you};
      }
      const headline=t(out?(own?'youEliminated':'playerEliminated'):'influenceLost',{player});
      const message=!cards.length&&before.pending?.purpose==='draft'?t('lossForfeit',{player}):
        lossMessage(cards,player,own,out,game.lossDecision(before,id),lang);
      if(showWithLoss&&id===event.challengerId)add(base,'loss',headline,message+' '+coins.title,2500);
      else add(base,'loss',headline,message,cards.length>1?2000:1500);
    }
    if(discard){
      const message=t(discard.playerId===you.id?'discardRevealYou':'discardReveal',
        {player:name(discard.playerId),role:i18n.role(discard.shownRole,lang)});
      add(next,'renounce',i18n.action('renounce',lang),message,1500,discard.shownRole,discard.shownArt);
    }
    if(result&&!showWithLoss)add(next,coins.payment?'payment':'coins',coins.title,coins.detail,1500);
    return frames;
  }

  const api={render,compare,designs,announcementFrames,lossCause};
  if(node)module.exports=api;
  else root.URAMAKU_VIEWS=api;
})(typeof window==='undefined'?null:window);
