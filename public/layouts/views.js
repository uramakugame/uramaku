/* Compose each study from the live card renderer, action catalog and decisions.
   Every study sees the same public snapshot and a single player's private view. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const panels=node?require('../js/components/game-panels'):root.URAMAKU_PANELS;
  const cards=node?require('../js/components/role-cards'):root.URAMAKU_ROLE_CARDS;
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
      text:'Select either portrait for a direct claim, or open all six roles to bluff. The decision appears beside your hand.',
      trade:'Your cards and counters have room to breathe. Claiming a role you don’t hold takes one more tap.'
    }
  };
  const byAction=id=>game.BASE_ROLES.map(key=>game.ROLES[key]).find(r=>r.actionId===id);
  const coin=n=>`<span class="coin" aria-label="${n} coins"><i aria-hidden="true"></i>${n}</span>`;
  const cmd=(id,name,value='',cl='')=>`<button class="cmd ${cl}" data-do="${id}" data-value="${value}">${name}</button>`;
  const roleCard=(role,slot,status='')=>cards.revealed({role,slot,name:game.ROLES[role].name,status});
  const effect=text=>text.split('\n').at(-1).replace(/; /g,'. ');

  function masthead(v){
    const {room,fit}=v;
    const deck=(back,label)=>`<span class="pile"><img src="/assets/card-backs/${back}.png" alt="">${label}</span>`;
    return `<header class="mast">
      <h1>Uramaku</h1>
      <div class="mode">${fit?'Space check':'Classic'} <span>·</span> ${v.count} players</div>
      <div class="round">Round <b>${room.roundNumber}</b><span>Turn <b>${room.turnNumber}</b></span></div>
      <div class="decks">${fit?deck('order','Order')+deck('underworld','Veil'):deck('standard','Deck · '+room.drawPile.count)}</div>
    </header>`;
  }
  function face(v,id,i){
    const role=game.ROLES[id];
    const choice={lose:'Lose',summon:'Replace',gossip:'Show',information:'Hide'}[v.kind];
    const select=v.chooseCard;
    const caption=select?choice:v.layout==='hand'?role.action+' · '+role.counter:'';
    const art=roleCard(id,i,caption);
    if(!select&&v.kind!=='turn')return art;
    const label=(select?choice+' '+role.name:role.name+' · '+role.action+' / '+role.counter);
    return `<button class="face ${select?'pick':''} ${v.action===role.actionId?'marked':''}" data-do="${select?'card':'action'}"
      aria-label="${label}" data-value="${select?i:role.actionId}" title="${label}">${art}</button>`;
  }
  function seat(v,p,index){
    const {room,you,fit}=v,own=p.id===you.id,active=p.id===room.turnPlayerId&&room.status==='playing';
    const target=v.needsTarget&&p.alive&&!own,chosen=v.target===p.id;
    const hand=Array.from({length:p.influenceCount},(_,i)=>own?face(v,you.influences[i],i):
      cards.hidden({slot:i,faction:fit?['order','underworld'][i]:null}));
    for(const card of room.revealedCards.filter(c=>c.playerId===p.id)){
      hand.push(`<div class="lost">${roleCard(card.role,hand.length,'Lost')}</div>`);
    }
    // A sizing mock only. It never adds an influence to the engine state.
    if(fit)hand.push(own?roleCard('magistrate',2,'Fit only'):cards.hidden({slot:2,faction:index%2?'underworld':'order'}));
    return `<article class="seat seat-${index} ${own?'self':''} ${active?'active':''} ${target?'targetable':''} ${chosen?'chosen':''}">
      <div class="identity"><b>${p.name}</b>${coin(p.coins)}${active?'<em>Turn</em>':p.alive?'':'<em>Out</em>'}</div>
      <div class="cards">${hand.join('')}</div>
      ${target?`<button class="select-seat" data-do="target" data-value="${p.id}" aria-pressed="${chosen}" aria-label="Target ${p.name}"><span>${chosen?'Selected':'Target'}</span></button>`:''}
    </article>`;
  }
  function actions(v,group='all'){
    const {room,you}=v;
    const list=panels.actions({room,you,renderAction({action,role,classes,disabled,name,portrait}){
      if((group==='general'&&role)||(group==='roles'&&!role))return '';
      const cost=room.rules.costs[action];
      const who=role?room.roles[role].name:'General';
      const desc=effect(role?panels.ability(room,role,'action'):panels.generalHint(room,action,'en'));
      const counter=role?' · '+room.roles[role].counter+' · '+effect(panels.ability(room,role,'counter')):'';
      const price=cost?coin(cost):'';
      return `<button class="move ${classes}" data-do="action" data-value="${action}" ${disabled||v.kind!=='turn'?'disabled':''}
          aria-pressed="${v.action===action}" title="${who} · ${desc}${counter}">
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
    const targets=needsTarget&&layout!=='table'?`<div class="targets">${room.players.filter(p=>p.id!==you.id&&p.alive)
      .map(p=>cmd('target',p.name+' '+coin(p.coins),p.id,target===p.id?'selected':'')).join('')}</div>`:'';
    const ready=!needsTarget||who;
    const play=ready?cmd('play',(role?'Claim ':'Use ')+name+(who?' on '+who.name:''),'','primary'):'';
    return `<div class="kicker">Your turn · ${caption}</div><h2>${name}</h2><p>${desc}</p>
      ${layout==='table'?'':reactive}
      ${needsTarget&&!who?'<strong class="instruction">Choose an opponent</strong>':''}
      ${targets}<div class="buttons">${cmd('back','Cancel')}${play}</div>`;
  }
  function decision(v){
    const {room,you,layout,kind}=v;
    const active=room.players.find(p=>p.id===room.turnPlayerId);
    const turn=active?.id===you.id?'Your turn':active?.name+'’s turn';
    const title=(label,description='')=>`<h2>${label}</h2>${description?`<p>${description}</p>`:''}`;
    let top=`<div class="kicker">${turn}</div>`;
    if(kind==='turn'){
      if(v.action)return picked(v);
      if(layout==='hand'&&v.drawer)return top+title('Claim a role','Choose any role, including one you don’t hold.')+actions(v,'roles')+cmd('back','Back to hand');
      const help={
        table:'Choose an action below or select one of your cards.',
        gallery:'Pick an action to see its effect and counters.',
        hand:'Select a card to use its action or claim any role.'
      };
      const eyebrow=`<div class="kicker">Round ${room.roundNumber} · Turn ${room.turnNumber}</div>`;
      const lead=eyebrow+title('Your turn',help[layout]);
      if(layout==='gallery')return lead+actions(v);
      if(layout==='hand')return lead+cmd('drawer','Claim any role <span aria-hidden="true">↗</span>','','primary role-open')+actions(v,'general');
      return lead;
    }
    if(kind==='claim')return top+panels.challenge({room,you});
    if(kind==='counterOffer')return top+title('Mei targets you with Assassinate')+panels.counter({room,you});
    if(kind==='lose')return top+title('Lose an influence','Select one of your cards to turn face up permanently.');
    if(kind==='summon')return top+`<div class="drawn">${roleCard(you.summonDrawnRole,2)}
      <div>${title('Summon','Select a card in your hand to replace.') }${cmd('discard','Discard draw')}</div></div>`;
    if(kind==='gossip')return top+title('Gossip','Select one card to show Mei privately. She’ll show you one of hers.');
    if(kind==='information')return top+(v.chooseCard?title('Hide one card','Choose the card you want to keep hidden from Mei.'):
      title('Intrigue','Mei wants to see your cards. Pay 1 coin for each card you hide.')+panels.information({you}));
    if(kind==='look'){
      const intel=you.investigated;
      return `<div class="kicker">Private look · ${intel.playerName}</div><div class="drawn">
        ${intel.roles.map((r,i)=>roleCard(r,i)).join('')}${cmd('close','Return cards')}</div>`;
    }
    const label=room.winner?room.winner+' wins':you.alive?'Turn complete':'You’re out';
    const hint=you.alive?'Try another decision or replay this one.':'Both of your influences are face up.';
    return title(label,hint)+`<div class="buttons">${cmd('reset','Replay')}${cmd('next','Next scene','','primary')}</div>`;
  }
  function render(view,layout,fit=false){
    const v={...view,layout,fit};
    const [me,...others]=v.room.players.map((p,i)=>seat(v,p,i));
    const prompt=`<section class="prompt prompt-${v.kind} ${v.action?'picked':''}" tabindex="-1" aria-live="polite">${decision(v)}</section>`;
    let body;
    if(layout==='table'){
      const sides=others.length>2;
      const west=sides?others.shift():'',east=sides?others.pop():'';
      body=`<div class="oval"><div class="ring"></div>
        <div class="north">${others.join('')}</div>
        <div class="west">${west}</div>${prompt}<div class="east">${east}</div>
        <div class="south">${me}</div></div>
      <div class="dock">${actions(v)}</div>`;
    }else if(layout==='gallery'){
      body=`<div class="spread">${me}${others.join('')}</div>${prompt}`;
    }else{
      body=`<div class="opponents">${others.join('')}</div><div class="foreground">${me}${prompt}</div>`;
    }
    return `<div class="canvas"><section class="stage ${layout} n${v.count} ${fit?'fit':''} ${v.chooseCard?'choose':''}"
      aria-label="${designs[layout].name}" ${fit?'inert':''}>${masthead(v)}${body}</section></div>`;
  }
  function compare(view,fit){
    return `<div class="compare"><header><h1>Three ways to play Classic</h1><p>Open any table to continue the same decision.</p></header>
      <div class="samples">${Object.entries(designs).map(([key,d],i)=>`<article>
        <button data-do="open" data-value="${key}" class="open" aria-label="Open ${d.name}"><span>0${i+1} / ${d.name}</span> Open ↗</button>
        <div class="frame"><div inert>${render(view,key,fit)}</div></div>
        <h2>${d.title}</h2><p>${d.text}</p><p>${d.trade}</p></article>`).join('')}</div></div>`;
  }
  const api={render,compare,designs};
  if(node)module.exports=api;
  else root.URAMAKU_VIEWS=api;
})(typeof window==='undefined'?null:window);
