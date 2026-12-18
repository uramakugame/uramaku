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
  const designs={
    table:{
      name:'Table',title:'Read the room',
      text:'Choose from the full row of actions and point to a seat. Challenges appear in the middle, where everyone is looking.',
      trade:'The seats feel like a physical table. At six players the top row has less room for cards.'
    },
    gallery:{
      name:'Gallery',title:'Keep every seat in view',
      text:'Read down the action list. The same column turns into a target picker or a response, so the cards stay put.',
      trade:'The grid fits a third card cleanly. The extra column costs board width on smaller screens.'
    },
    hand:{
      name:'Hand',title:'Play from your cards',
      text:'Select either portrait for a direct claim, or open the full cast to bluff. The decision appears beside your hand.',
      trade:'Your cards and counters have room to breathe. Claiming a role you don’t hold takes one more tap.'
    }
  };
  const byAction=id=>Object.values(game.ROLES).find(r=>r.actionId===id);
  const coin=n=>`<span class="coin" aria-label="${n} coins"><i aria-hidden="true"></i>${n}</span>`;
  const cmd=(id,name,value='',cl='')=>`<button class="cmd ${cl}" data-do="${id}" data-value="${value}">${name}</button>`;
  const roleCard=(role,slot,status='')=>cards.revealed({role,slot,name:game.ROLES[role].name,status});
  const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const effect=text=>text.split('\n').at(-1).replace(/; /g,'. ');

  function masthead(v){
    const {room}=v;
    const modes=[room.shiki?'Shiki':'',room.seasons?'Seasons':'',room.revealFactions?'Factions':'',room.treasuryMode?'Riot':''].filter(Boolean);
    const pile=(id,label,count)=>`<span class="pile" data-pile="${id}" aria-label="${label}, ${count} cards remaining">
      <img src="/assets/card-backs/${id}.png" alt=""><span>${label}</span> <b>${count}</b></span>`;
    const stacks=room.factionPiles?['order','underworld'].map(f=>pile(f,i18n.get(f,'en'),room.factionPiles.draw[f])).join(''):
      pile('standard','Deck',room.drawPile.count);
    const coins=room.treasuryMode?`<div class="bank ${room.riot?'chaos':''}"><span>${room.riot?'Chaos':'Treasury'}</span>
        ${coin(room.treasuryCoins)}<small>Win at ${room.economyWinThreshold??'—'}</small></div>`:'';
    return `<header class="mast">
      <h1>Uramaku</h1>
      <div class="mode">${modes.join(' + ')||'Classic'} <span>·</span> ${v.count} players</div>
      <div class="round">${room.season?`<b class="season-name">${i18n.get(room.season,'en')}</b>`:''}
        ${room.pending?.purpose==='draft'||v.kind==='ready'?'Opening draw':`Round <b>${room.roundNumber}</b><span>Turn <b>${room.turnNumber}</b></span>`}</div>
      ${coins}<div class="decks">${stacks}<span class="spent" title="Discard pile" aria-label="Discard pile, ${room.discardPile.count} cards"><i aria-hidden="true"></i>${room.discardPile.count}</span></div>
    </header>`;
  }
  function face(v,id,i){
    const role=game.ROLES[id];
    const choice={lose:'Lose',summon:'Replace',gossip:'Show',information:'Hide',winterSummon:'Discard',renounce:'Discard'}[v.kind];
    const select=v.chooseCard;
    if(v.you.selectedSlots.includes(i))return `<div class="selected-card">${roleCard(id,i,'Selected')}</div>`;
    const caption=select?choice:v.layout==='hand'?role.action+' · '+role.counter:'';
    const art=roleCard(id,i,caption);
    if(!select&&v.kind!=='turn')return art;
    const reason=select?'':feedback.unavailableReason(v.room,v.you,role.actionId,'en');
    const label=reason||(select?choice+' '+role.name:role.name+' · '+role.action+' / '+role.counter);
    return `<button class="face ${select?'pick':''} ${v.action===role.actionId?'marked':''}" data-do="${select?'card':'action'}"
      ${reason?'disabled':''} aria-label="${escape(label)}" data-value="${select?i:role.actionId}"${v.layout==='table'?'':` title="${escape(label)}"`}>${art}</button>`;
  }
  function seat(v,p,index){
    const {room,you}=v,own=p.id===you.id,active=p.id===room.turnPlayerId&&room.status==='playing';
    const target=v.eligible.includes(p.id),chosen=v.target===p.id;
    const hand=Array.from({length:p.influenceCount},(_,i)=>own?face(v,you.influences[i],i):
      cards.hidden({slot:i,faction:p.influenceFactions?.[i]}));
    for(const card of room.revealedCards.filter(c=>c.playerId===p.id)){
      hand.push(`<div class="lost">${roleCard(card.role,hand.length,'Lost')}</div>`);
    }
    while(hand.length<room.handSize)hand.push('<span class="empty-card" aria-label="Waiting for a card"></span>');
    return `<article data-seat="${p.id}" class="seat seat-${index} ${own?'self':''} ${active?'active':''} ${target?'targetable':''} ${chosen?'chosen':''}">
      <div class="identity"><b>${p.name}</b>${coin(p.coins)}${active?'<em>Turn</em>':p.alive?'':'<em>Out</em>'}</div>
      <div class="cards">${hand.join('')}</div>
      ${target?`<button class="select-seat" data-do="target" data-value="${p.id}" aria-pressed="${chosen}" aria-label="Target ${p.name}"><span>${chosen?'Selected':'Target'}</span></button>`:''}
    </article>`;
  }
  // The Table reference uses the same seasonal effects and costs as a claim.
  // It only reads public role metadata and the viewer's own requirements.
  function reference(v,action){
    const {room,you}=v,role=byAction(action);
    const entry=(type,id,name,description)=>{
      const changed=panels.change(room,id,'en');
      const season=changed?`<small>${i18n.get(room.season,'en')}</small>`:'';
      return `<div class="reference-effect"><div>${type}${season}</div>
        <h3>${escape(name)}</h3><p>${escape(effect(description))}</p></div>`;
    };
    const main=entry('Action',action,i18n.action(action,'en'),role?panels.ability(room,role.id,'action'):panels.generalHint(room,action,'en'));
    const counter=role?entry('Counter',role.counterId,role.counter,panels.ability(room,role.id,'counter')):'';
    const heading=role?role.name+(room.revealFactions?' · '+i18n.get(role.factionId,'en'):''):'General action';
    const reason=feedback.requirementReason(room,you,action,'en');
    return `<div class="reference-head">${escape(heading)}</div><div class="reference-effects">${main}${counter}</div>
      ${reason?`<div class="reference-reason">${escape(reason)}</div>`:''}`;
  }
  function actions(v,group='all'){
    const {room,you}=v;
    const list=panels.actions({room,you,renderAction({action,role,classes,disabled,name,portrait}){
      if((group==='general'&&role)||(group==='roles'&&!role))return '';
      const cost=room.rules.costs[action];
      const who=role?room.roles[role].name:'General';
      const price=cost?coin(cost):'';
      const table=v.layout==='table',unavailable=disabled||v.kind!=='turn';
      const inspect=`data-reference="${action}"`;
      let help=unavailable?'':inspect;
      if(!table){
        const desc=effect(role?panels.ability(room,role,'action'):panels.generalHint(room,action,'en'));
        const counter=role?' · '+room.roles[role].counter+' · '+effect(panels.ability(room,role,'counter')):'';
        const change=panels.change(room,action,'en');
        const changed=change?' · '+i18n.get(room.season,'en')+' · '+change:'';
        const reason=disabled&&v.kind==='turn'?feedback.unavailableReason(room,you,action,'en'):'';
        help=`title="${escape(reason||who+' · '+desc+counter+changed)}"`;
      }
      const button=`<button class="move ${classes}" data-do="action" data-value="${action}" ${unavailable?'disabled':''}
          aria-pressed="${v.action===action}" ${help}>
        <img src="${portrait}" alt="">
        <span class="move-label"><b>${name}</b><small>${who}</small></span>${price}
      </button>`;
      // Disabled buttons do not consistently receive pointer or keyboard events.
      return table&&unavailable?`<div class="move-slot" tabindex="0" aria-label="${escape(name)}" ${inspect}>${button}</div>`:button;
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
      .map(p=>cmd('target',p.name+' '+coin(p.coins),p.id,target===p.id?'selected':'')).join('')}</div>`:'';
    const ready=!needsTarget||who;
    const play=ready?cmd('play',(role?'Claim '+role.name:'Use '+name)+(who?' on '+who.name:''),'','primary'):'';
    return `<div class="kicker">Your turn · ${caption}</div><h2>${name}</h2><p>${desc}</p>
      ${layout==='table'?'':reactive}
      ${needsTarget&&!who&&!v.coach?'<strong class="instruction">Choose an opponent</strong>':''}
      ${targets}<div class="buttons">${cmd('back','Cancel')}${play}</div>`;
  }
  function decision(v){
    const {room,you,layout,kind}=v;
    const active=room.players.find(p=>p.id===room.turnPlayerId);
    const turn=active?.id===you.id?'Your turn':active?.name+'’s turn';
    const title=(label,description='')=>`<h2>${label}</h2>${description?`<p>${description}</p>`:''}`;
    const top=`<div class="kicker">${turn}</div>`;
    if(kind==='handoff')return top+title('Turn complete',v.nextPlayer==='You'?'You play next.':v.nextPlayer+' plays next.');
    if(kind==='ready')return '<div class="kicker">Opening draw</div>'+title('Deal the cards',
      v.coach?'':room.revealFactions?'Choose Order or Veil on each pass.':'Everyone draws '+room.handSize+' cards, one per pass.')+
      '<div class="buttons">'+cmd('deal','Start deal','','primary')+'</div>';
    if(['deckChoice','payment','inspect','winterSummon','renounce','gossip'].includes(kind)){
      const part=panels.decision({room,you});
      const draft=room.pending.purpose==='draft';
      if(layout==='table'&&kind==='gossip'&&room.pending.count===1)part.message=i18n.get('gossipOne','en');
      if(v.coach&&['inspect','winterSummon','renounce','gossip','deckChoice'].includes(kind))part.message='';
      return (draft?`<div class="kicker">Pass ${you.influences.length+1} of ${room.handSize}</div>`:top)+
        title(part.title,part.message)+(part.controls?`<div class="decision-buttons">${part.controls}</div>`:'');
    }
    if(kind==='turn'){
      if(v.action)return picked(v);
      if(v.coach)return top+title(escape(v.lessonLabel));
      if(layout==='hand'&&v.drawer)return top+title('Claim a role','Choose any role, including one you don’t hold.')+actions(v,'roles')+cmd('back','Back to hand');
      const help={
        table:'Choose an action below or select one of your cards.',
        gallery:'Pick an action to see its effect and counters.',
        hand:'Select a card to use its action or claim any role.'
      };
      const eyebrow=`<div class="kicker">Round ${room.roundNumber} · Turn ${room.turnNumber}</div>`;
      const lead=eyebrow+title('Your turn',room.mandatoryPurge?'You have 10 or more coins. You must use Purge.':help[layout]);
      if(layout==='gallery')return lead+actions(v);
      if(layout==='hand')return lead+cmd('drawer','Claim any role <span aria-hidden="true">↗</span>','','primary role-open')+actions(v,'general');
      return lead;
    }
    if(kind==='claim'||kind==='counterClaim')return top+panels.challenge({room,you});
    if(kind==='counterOffer')return top+title(room.pending.claimantName+' targets you with '+i18n.action(room.pending.action,'en'))+panels.counter({room,you});
    if(kind==='lose')return top+title('Lose an influence',v.coach?'':'Select one of your cards to turn face up permanently.');
    if(kind==='summon')return top+`<div class="drawn">${roleCard(you.summonDrawnRole,2)}
      <div>${title('Summon',v.coach?'':'Select a card in your hand to replace.') }${cmd('discard','Discard draw')}</div></div>`;
    if(kind==='information'){
      const remaining=(room.pending.hideCount||1)-you.selectedSlots.length;
      const key=layout==='table'&&room.pending.hideCount===1?'hideOne':'selectHidden';
      return top+(v.chooseCard?title('Intrigue',v.coach?'':i18n.get(key,'en',{count:remaining})):
        title('Intrigue',v.coach?'':'Mei wants to see your cards. Pay 1 coin for each card you hide.')+panels.information({room,you}));
    }
    if(kind==='look'){
      const intel=you.investigated;
      return `<div class="kicker">Private look · ${intel.playerName}</div><div class="drawn">
        ${intel.roles.map((r,i)=>roleCard(r,i)).join('')}${cmd('close','Return cards')}</div>`;
    }
    if(v.lessonResult){
      const {passed,detail,last}=v.lessonResult;
      return title(passed?'Scene complete':'Try again',detail)+`<div class="buttons">
        ${cmd('reset','Replay','',passed?'':'primary')}
        ${passed||layout!=='table'?cmd('next',last?'All scenes':'Next scene','',passed?'primary':''):''}</div>`;
    }
    const label=room.winner?room.winner+' wins':you.alive?'Turn complete':'You’re out';
    const canContinue=you.alive&&room.status==='playing';
    const hint=room.winner?'Match complete.':you.alive?'Continue to your next turn or replay this decision.':'Your influences are face up.';
    return title(label,hint)+`<div class="buttons">${cmd('reset','Replay')}${canContinue?cmd('continue','Next turn','','primary'):cmd('next','Next scene','','primary')}</div>`;
  }
  function render(view,layout){
    const v={...view,layout};
    const [me,...others]=v.room.players.map((p,i)=>seat(v,p,i));
    const redundant=layout==='table'&&v.kind==='inspect'&&!v.room.revealFactions;
    const note=redundant||['done','look','lose','handoff'].includes(v.kind)||v.drawer?'':panels.seasonNote(v.room,v.action);
    const guide=v.coach?`<aside class="scene-guide" id="tableGuide"><b>${v.lessonStart?'Your goal':'Next step'}</b><span>${escape(v.coach)}</span></aside>`:'';
    const prompt=`<section class="prompt prompt-${v.kind} ${v.action?'picked':''}" tabindex="-1" aria-live="polite">${decision(v)}${guide}${note}</section>`;
    let body;
    if(layout==='table'){
      const sides=others.length>2;
      const west=sides?others.shift():'',east=sides?others.pop():'';
      body=`<div class="oval"><div class="ring"></div>
        <div class="rivals"><div class="north">${others.join('')}</div>
          <div class="west">${west}</div><div class="east">${east}</div></div>
        <div class="table-center">${prompt}<aside class="move-reference" role="tooltip" hidden></aside></div>
        <div class="south">${me}</div></div>
      <div class="dock">${actions(v)}</div>`;
    }else if(layout==='gallery'){
      body=`<div class="spread">${me}${others.join('')}</div>${prompt}`;
    }else{
      body=`<div class="opponents">${others.join('')}</div><div class="foreground">${me}${prompt}</div>`;
    }
    const weather=v.room.season?'<div class="weather" aria-hidden="true">'+'<i></i>'.repeat(12)+'</div>':'';
    return `<div class="canvas"><section class="stage ${layout} n${v.count} ${v.room.handSize===3?'fit':''} ${v.room.shiki?'expanded':''} ${v.room.seasons?'seasonal':''} ${v.chooseCard?'choose':''}"
      aria-label="${designs[layout].name}" data-season="${v.room.season||''}">${weather}${masthead(v)}${body}</section></div>`;
  }
  function compare(view){
    return `<div class="compare"><header><h1>Table or Hand</h1><p>Try the same decision in either layout.</p></header>
      <div class="samples">${Object.entries(designs).filter(([key])=>key!=='gallery').map(([key,d],i)=>`<article>
        <button data-do="open" data-value="${key}" class="open" aria-label="Open ${d.name}"><span>0${i+1} / ${d.name}</span> Open ↗</button>
        <div class="frame"><div inert>${render(view,key)}</div></div>
        <h2>${d.title}</h2><p>${d.text}</p><p>${d.trade}</p></article>`).join('')}</div></div>`;
  }
  const api={render,compare,designs,reference};
  if(node)module.exports=api;
  else root.URAMAKU_VIEWS=api;
})(typeof window==='undefined'?null:window);
