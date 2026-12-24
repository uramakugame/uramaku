/* Adapt the same decision board used in practice to the server's public and
   private snapshots. Selection stays local until a player confirms a move. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const feedback=node?require('../js/components/game-feedback'):root.URAMAKU_FEEDBACK;
  const i18n=node?require('../../shared/i18n'):root.URAMAKU_I18N;
  const board=node?require('./board'):root.URAMAKU_BOARD;
  const views=node?require('./views'):root.URAMAKU_VIEWS;

  function waiting(room,you){
    const q=room.pending,loss=room.challengeLosses?.[0];
    const name=id=>room.players.find(p=>p.id===id)?.name||'A player';
    const player=name(room.turnPlayerId);
    if(room.status==='finished')return {headline:room.players.some(p=>p.id===you.id&&p.name===room.winner)?'You win':room.winner+' wins',message:room.winType==='economy'?'Wealth victory':'Last player standing'};
    const decision=loss||(q?.kind==='lose'?q:null);
    if(decision){
      const lang=i18n.getLanguage();
      const {cause,action}=views.lossCause(decision,decision.lossCount,lang);
      const headline=decision.lossCount>1?i18n.get('takeMultipleLoss',lang,{count:decision.lossCount}):
        !cause&&action||i18n.get('takeLoss',lang);
      return {headline,
        message:i18n.get(cause?'challengeChooseLoss':'lossChoosing',lang,{player:name(decision.loserId),cause})};
    }
    if(!q)return {headline:player+' is choosing an action',message:!you.id?'You’re watching this match.':!you.alive?'You’re out. You can keep watching the match.':''};
    if(q.kind==='look')return {headline:q.action==='gossip'?'Gossip':'Intrigue',
      message:'Waiting for the private influences to be returned.'};
    if(['claim','counterClaim'].includes(q.kind)){
      const copy=feedback.challengeCopy(room,you);
      return {headline:copy.title,message:copy.summary+' Waiting for challenges.'};
    }
    if(q.kind==='deckChoice'&&q.purpose==='proof'){
      const player=name(q.claimantId);
      return {headline:q.provedRole?i18n.get('provedRole','en',{player,role:i18n.role(q.provedRole,'en')}):i18n.get('proof','en'),
        message:i18n.get('proofDraw','en',{challenger:name(q.challengerId),player})};
    }
    const headline=q.purpose==='draft'?'Opening draw':q.action?i18n.action(q.action,'en'):'Choose an influence';
    const deciding=['counterOffer','payment','information'].includes(q.kind)?q.targetId:q.claimantId;
    const verb={counterOffer:'is considering a counter',information:'is deciding what to reveal',payment:'is deciding whether to pay',
      deckChoice:'is choosing a deck',inspect:'is inspecting the deck',summon:'is inspecting a draw',renounce:'is choosing an influence to discard'};
    return {headline,message:q.kind==='gossip'?'Waiting for the players to show their influences.':name(deciding)+' '+(verb[q.kind]||'is choosing influences')+'.'};
  }

  function snapshot(room,me,selection={}){
    const you=me||{id:null,alive:false,coins:0,influences:[],selectedSlots:[],intrigueEligibleTargets:[]};
    let kind='waiting';
    if(room.status==='finished')kind='finished';
    else if(you.alive){
      if(game.lossDecision(room,you.id))kind='lose';
      else if(!room.challengeLosses?.length&&feedback.decisionKey(room,you))kind=room.pending.kind;
      else if(you.investigated)kind='look';
      else if(!room.pending&&!room.challengeLosses?.length&&room.turnPlayerId===you.id)kind='turn';
    }
    const action=kind==='turn'?(selection.action||null):null;
    const choice=board.selection(room,you,action);
    return {room,you,kind,live:true,count:room.players.length,chooseCard:board.choosing(kind,you),action,
      drawer:kind==='turn'&&!!selection.drawer,target:choice.eligible.includes(selection.target)?selection.target:null,
      ...choice,...(['waiting','finished'].includes(kind)?waiting(room,you):{})};
  }

  function command(v,cmd,value){
    const {kind,you,target,action}=v;
    if(cmd==='play'&&kind==='turn'&&action&&!v.reason&&(!v.needsTarget||v.eligible.includes(target)))
      return ['action',{action,...(v.needsTarget?{targetId:target}:{})}];
    if(['claim','counterClaim'].includes(kind)&&['pass','challenge'].includes(cmd))return [cmd==='pass'?'passChallenge':'challenge',{}];
    if(cmd==='open-counter'&&kind==='claim'&&game.earlyCounterOptions(v.room,you).length)return ['openCounter',{}];
    if(cmd==='counter'&&['counterOffer','information'].includes(kind))return ['counter',{counter:value}];
    if(cmd==='decline'&&kind==='counterOffer')return ['declineCounter',{}];
    if(cmd==='discard'&&kind==='summon')return ['summonChoice',{choice:'discard'}];
    if(cmd==='close'&&kind==='look')return ['closeLook',{lookId:you.lookId}];
    if(cmd==='deck'&&kind==='deckChoice')return ['chooseDeck',{faction:value}];
    if(cmd==='inspect'&&kind==='inspect')return ['returnInspection',{reverse:value==='reverse'}];
    if(cmd==='payment'&&kind==='payment')return ['choosePayment',{pay:value==='yes'}];
    if(cmd==='card')return board.cardCommand(v,Number(value));
    return null;
  }

  // The same controls and permissions serve both widths. Only the disclosure
  // lives outside the refreshed toolbar, so a presence update preserves it.
  function bindMenu(app){
    const doc=app.ownerDocument,header=app.querySelector('#matchBar');
    const button=app.querySelector('#matchMenuToggle');
    const wide=root.matchMedia?.('(min-width: 861px)');
    const open=()=>button.getAttribute('aria-expanded')==='true';
    function close(restore=false){
      if(!open())return;
      button.setAttribute('aria-expanded','false');
      const sound=header.querySelector('#uramakuSoundSettings');
      if(sound?.getAttribute('aria-expanded')==='true')sound.click();
      if(restore)button.focus();
    }
    button.onclick=()=>open()?close(true):button.setAttribute('aria-expanded','true');
    function outside(event){if(open()&&!header.contains(event.target))close();}
    function escape(event){
      if(open()&&event.key==='Escape'&&!event.defaultPrevented){
        event.preventDefault();close(true);
      }
    }
    // A queued resize notification may arrive after the first tap in the
    // new viewport. Collapse only if we are still entering desktop layout.
    function resize(event){if(event.matches&&wide.matches)close();}
    // Close before the existing action handler opens a dialog or leaves.
    header.addEventListener('click',event=>{
      if(event.target.closest?.('#liveTools button')&&event.target.id!=='matchCode')close(true);
    },true);
    doc.addEventListener('pointerdown',outside);
    doc.addEventListener('focusin',outside);
    doc.addEventListener('keydown',escape);
    wide?.addEventListener?.('change',resize);
    return ()=>{
      doc.removeEventListener('pointerdown',outside);
      doc.removeEventListener('focusin',outside);
      doc.removeEventListener('keydown',escape);
      wide?.removeEventListener?.('change',resize);
    };
  }

  function create({app,send,toolbar,bindToolbar,syncReactions,clock}){
    const motion=root.URAMAKU_STUDY_MOTION;
    let preview,stylesReady,bar,releaseMenu,view,request,timer,warned,choice={},readOnly=false;
    function clear(){
      if(!preview)return;
      clearTimeout(timer);
      motion.clear(preview);
      releaseMenu();
      preview=stylesReady=bar=view=request=warned=null;choice={};
      const sound=app.querySelector('#uramakuSoundControls');
      if(sound)app.ownerDocument.body.appendChild(sound);
      root.UramakuAudio?.setScene?.(null);
      app.classList.remove('live-match');
    }
    function mount(){
      if(preview)return;
      app.classList.add('live-match');
      app.innerHTML='<header id="matchBar"><button id="matchMenuToggle" type="button" aria-label="Match menu" aria-expanded="false" aria-controls="matchControls"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button><div id="matchControls"><div id="liveTools"></div></div></header><div id="liveNotice" role="status" hidden></div><div id="liveBoard"></div>';
      bar=app.querySelector('#liveTools');
      const sound=app.ownerDocument.getElementById('uramakuSoundControls');
      if(sound)app.querySelector('#matchControls').appendChild(sound);
      releaseMenu=bindMenu(app);
      // Keep the legacy lobby and reference styles outside the shared board.
      const host=app.querySelector('#liveBoard');
      const scope=host.attachShadow?.({mode:'open'})||host;
      scope.innerHTML='<link rel="stylesheet" href="/css/source/10-turn-feedback.css">'+
        '<link rel="stylesheet" href="/layouts/layouts.css"><link rel="stylesheet" href="/css/season-table.css"><div id="preview"></div>';
      preview=scope.querySelector('#preview');
      // Shadow stylesheets don't block paint. Keep the board empty until the
      // deck and every card slot can be measured at their actual sizes.
      const pending=[...scope.querySelectorAll('link[rel="stylesheet"]')].filter(link=>link.sheet===null);
      if(pending.length)stylesReady=Promise.all(pending.map(link=>new Promise(resolve=>{
        // A failed stylesheet must not hold the match's presentation queue.
        link.onload=link.onerror=resolve;
      })));
      preview.addEventListener('keydown',event=>{
        if(!event.defaultPrevented&&event.key==='Escape'&&(view?.drawer||view?.action)){event.preventDefault();run('back');}
      });
    }
    function notice(text){
      const label=app.querySelector('#liveNotice');
      if(label){label.textContent=text;label.hidden=!text;}
      if(text&&request){request=null;preview.inert=false;}
    }
    function countdown(){
      clearTimeout(timer);
      const label=preview.querySelector('[data-time-left]');
      if(!label)return;
      const seconds=Math.max(0,Math.ceil((view.room.pending.challengeDeadline-clock())/1000));
      const text=seconds?seconds+'s':'Time’s up';
      if(label.textContent!==text)label.textContent=text;
      if(seconds<=2&&seconds){
        const key=feedback.decisionKey(view.room,view.you);
        if(key&&key!==warned){warned=key;root.UramakuAudio?.play('deadline');}
      }
      if(seconds)timer=setTimeout(countdown,200);
      else for(const b of preview.querySelectorAll('[data-pass],[data-open-counter],[data-challenge]'))b.disabled=true;
    }
    function paint(next){
      motion.clear(preview);
      view=next;
      preview.setAttribute('data-season',next.room.season||'');
      root.UramakuAudio?.setScene?.(next.room,next.you,next.announcement);
      preview.setAttribute('data-chaos',String(!!next.room.riot));
      preview.innerHTML=views.render(next,'table');
      preview.inert=readOnly||!!request;
      board.bind(preview,run);
      const controls=toolbar();
      if(bar.dataset.markup!==controls){
        bar.innerHTML=controls;bar.dataset.markup=controls;
        bindToolbar();
      }
      syncReactions?.();
      countdown();
    }
    function run(cmd,value){
      if(readOnly||!view||request||motion.busy())return;
      if(board.select(view,choice,cmd,value)){
        const old=view;
        paint(snapshot(view.room,view.you,choice));
        motion.show(preview,old,view,cmd,value);
        if(cmd==='action'||cmd==='target'||cmd==='drawer')preview.querySelector('.prompt')?.focus({preventScroll:true});
        return;
      }
      const packet=command(view,cmd,value);
      if(!packet)return;
      request={cmd,value,source:motion.capture(preview),sequence:view.you.commandSequence};
      preview.inert=true;
      if(!send(...packet)){request=null;preview.inert=false;}
    }
    function present(frame){
      mount();
      if(!stylesReady)return showFrame(frame);
      const target=preview;
      stylesReady.then(()=>{
        if(preview!==target)return;
        stylesReady=null;
        if(frame.current())showFrame(frame);
      });
    }
    function showFrame({room,you,previous,previousYou,current,complete,review}){
      readOnly=!!review?.readOnly;
      if(review?.rewind){choice={};request=null;}
      const opening=previous?.status==='lobby';
      let old=view;
      if(!old||old.room.turnNumber!==room.turnNumber||room.pending||room.status!=='playing'||room.turnPlayerId!==you?.id)choice={};
      if(room.mandatoryPurge&&(!old||old.room.turnNumber!==room.turnNumber))choice.action='purge';
      const next=snapshot(room,you,choice);
      // A review records the handoff as a separate, seekable step.
      if(review&&room.presentationPhase==='action'){
        const id=room.nextTurnPlayerId;
        Object.assign(next,{kind:'handoff',action:null,eligible:[],target:null,chooseCard:false,
          headline:review.outcome,nextPlayer:id===you.id?'You':room.players.find(p=>p.id===id)?.name});
      }
      if(review?.rewind){paint(next);complete();return;}
      const confirmed=request&&you?.commandSequence>request.sequence?request:null;
      if(confirmed||!old||old.room.turnNumber!==room.turnNumber||old.kind!==next.kind)request=null;
      let {cmd='sync',value,source}=confirmed||{};
      const q=room.pending;
      // Local bot matches do not issue server decision IDs. A new claim or
      // counter still needs its announcement, once, even as players pass.
      const newDecision=q&&(q.kind!==previous?.pending?.kind||q.decisionId!==previous?.pending?.decisionId);
      // Other seats passing do not change this player's controls. Keep keyboard
      // focus and the current animation while the challenge clock runs.
      if(!review&&old&&old.kind===next.kind&&!confirmed&&q?.stage==='challenge'&&
          q.decisionId===previous?.pending?.decisionId&&q.passedBy?.length>(previous?.pending?.passedBy?.length||0)){
        view=next;complete();return;
      }
      const panels=root.URAMAKU_PANELS;
      const outcome=previous&&!opening?panels.newOutcome(previous,room,'en',next.you?.id):null;
      if(opening){
        // The lobby's deck is empty and its seats may still be in join order.
        const before={...room,players:room.players.map(p=>({...p,influenceCount:0})),
          drawPile:{count:room.cast.length*game.ROLE_COPIES},revealedCards:[],cardMoves:[],cardMoveNumber:0,pending:null};
        old={room:before,you:previousYou||next.you,kind:'ready'};
        cmd='deal';
      }else if(!old)cmd='reset';
      else if(previous?.pending?.purpose==='draft')cmd='deck';
      else if(q?.kind==='claim'&&newDecision){
        old={...old,action:q.action,target:q.targetId,actorId:q.claimantId};cmd='play';
      }else if(q?.kind==='counterClaim'&&newDecision)cmd='counter';
      if(cmd==='sync'&&old&&!old.room.pending&&old.room.turnPlayerId!==you?.id){
        // General actions have no claim window, so an observer sees the cost
        // and the result in a single snapshot.
        const attack=feedback.newEvents(previous,room).find(e=>e.type==='attack');
        const action=attack?.action||outcome?.action;
        if(['earn','loot','purge','overthrow'].includes(action)){
          const target=attack?.targetId||room.lastCoinAction?.fromId;
          old={...old,action,target,actorId:old.room.turnPlayerId};cmd='play';
        }
      }
      const response=old&&old.kind!==next.kind&&feedback.decisionKey(room,next.you);
      if(review&&previous?.presentationPhase==='action')cmd='income';
      const pace=!review&&room.players.some(p=>p.bot)?root.URAMAKU_SOLO_PACE:null;
      const interim=!review&&old&&!opening&&motion.handoff(old.room,old.you,next,outcome);
      if(motion.playAnnouncements(preview,old,interim||next,cmd,paint,prior=>{
        if(!current()||!preview)return;
        if(response)root.UramakuAudio?.play('response');
        paint(next);
        motion.show(preview,prior,next,interim?'income':'sync');
        complete();
      },pace))return;
      if(response)root.UramakuAudio?.play('response');
      if(interim){
        if(outcome?.title)interim.headline=outcome.title;
        paint(interim);motion.show(preview,old,interim,cmd,value,source);
        motion.pause(preview,()=>{
          if(!current()||!preview)return;
          paint(next);motion.show(preview,interim,next,'income');complete();
        },pace?.handoff);
      }else{
        paint(next);motion.show(preview,old,next,cmd,value,source,complete);
        if(!motion.busy())complete();
      }
    }
    return {clear,present,notice};
  }
  const api={snapshot,command,create};
  if(node)module.exports=api;
  else root.URAMAKU_LIVE=api;
})(typeof window==='undefined'?null:window);
