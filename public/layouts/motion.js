/* Effects observe confirmed snapshots. They never change a hand or resolve a turn. */
(function(root){
  'use strict';
  const flip=root.URAMAKU_CARD_FLIP;
  const cards=root.URAMAKU_CARD_MOTION;
  const sound=key=>root.UramakuAudio?.play(key);
  const actionSounds={earn:'coin',loot:'coin',extort:'coin',tax:'coin',summon:'confirm',intrigue:'intrigue',
    hireBlade:'attackHireBlade',assassinate:'attackAssassinate',purge:'attackPurge',overthrow:'attackOverthrow',
    divinate:'intrigue',curse:'challenge'};
  let locked=false,afterExchange=null;
  const exchanges=new Set();
  const jobs=[],moving=[];
  function later(delay,fn){jobs.push(setTimeout(fn,delay));}
  function clear(preview){
    afterExchange=null;
    exchanges.clear();
    while(jobs.length)clearTimeout(jobs.pop());
    for(const item of moving.splice(0)){cards.cancel(item);flip.cancel(item);}
    locked=false;
    preview.removeAttribute('aria-busy');
  }
  // Split only completed turns. This preserves gross changes when the
  // incoming seat just paid coins or was the target of Extort.
  function handoff(outgoing,oldYou,after,outcome){
    if(!outgoing.turnNumber||outgoing.turnNumber+1!==after.room.turnNumber)return null;
    // Reduced motion skips decorative pauses, not public results or losses.
    if(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&!outcome?.title&&
       after.room.revealedCards.length===outgoing.revealedCards.length&&
       after.room.lastChallenge?.number===outgoing.lastChallenge?.number)return null;
    const frames=root.URAMAKU_FEEDBACK.timeline(outgoing,after.room,oldYou,after.you);
    if(!frames[1]?.turn)return null;
    const next=after.room.players.find(p=>p.id===after.room.turnPlayerId);
    return {...after,...frames[0],kind:'handoff',action:null,eligible:[],target:null,chooseCard:false,
      lessonResult:null,nextPlayer:next.id===after.you.id?'You':next.name};
  }
  function pause(preview,finish,duration=850){
    locked=true;
    preview.setAttribute('aria-busy','true');
    preview.querySelector('.stage').inert=true;
    // clear() cancels this alongside the other effects on reset or layout change.
    // A public discard needs time to flip before its face-down replacement.
    // Let it finish alongside the pause rather than cutting off the draw.
    later(duration,()=>{if(exchanges.size)afterExchange=finish;else finish();});
  }
  function playAnnouncements(preview,old,next,cmd,paint,finish,pace){
    const frames=root.URAMAKU_VIEWS.announcementFrames(old,next);
    if(!frames.length)return false;
    function advance(prior){
      const frame=frames.shift();
      if(!frame)return finish(prior);
      paint(frame);
      root.UramakuAudio?.quietMusic?.(frame.duration/1000);
      // Purge and Overthrow can resolve on declaration. Keep the original
      // action flight and sound alongside the loss, without replaying a claim.
      const direct=prior===old&&frame.announcement==='loss'&&['play','counter'].includes(cmd);
      show(preview,prior,frame,direct?cmd:frame.announcement);
      pause(preview,()=>advance(frame),Math.max(frame.duration,pace?.[frame.announcement]||pace?.handoff||0));
    }
    advance(old);
    return true;
  }
  function capture(preview){
    return preview.querySelector('.drawn .room-role-card,.private-draw .room-role-card')?.getBoundingClientRect();
  }
  function show(preview,old,v,cmd,value,source,onDealt){
    const stage=preview.querySelector('.stage');
    if(!stage)return;
    const enabled=!!stage.animate&&!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const animate=(el,frames,duration,delay=0)=>{
      if(enabled&&el?.animate)el.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.72,.28,1)',fill:'backwards'});
    };
    const pulse=el=>animate(el,[{scale:1},{scale:1.07,offset:.34,filter:'brightness(1.3)'},{scale:1}],380);
    const seat=id=>preview.querySelector(`[data-seat="${id}"]`);
    const room=v.room;
    const faction=(p,i)=>p.influenceFactions?.[i]||'standard';
    const stack=f=>preview.querySelector(`[data-pile="${f}"]`);
    const reveal=(el,f,delay=0)=>{
      if(!enabled||!el)return;
      moving.push(el);
      flip.animate(el,{faction:f,delay,duration:385});
    };
    if(v.revealRole){
      reveal(preview.querySelector('[data-reveal] .room-role-card'),room.revealFactions?room.roles[v.revealRole]?.factionId:null);
    }
    if(old&&old.room.season!==room.season&&room.season){
      animate(stage,[{filter:'brightness(.82)'},{filter:'brightness(1.12)',offset:.58},{filter:'brightness(1)'}],780);
      sound('turn');
    }
    const opening=cmd==='deal'||(cmd==='deck'&&old.room.pending?.purpose==='draft');
    if(opening){
      // Pass order matters. The stack count falls as each card departs.
      const deal=[];
      for(let i=0;i<room.handSize;i++)for(const [j,p] of room.players.entries()){
        if(old.room.players[j].influenceCount<=i&&i<p.influenceCount)deal.push({p,i});
      }
      if(!deal.length)return;
      if(!enabled){sound('draw');return;}
      const remaining=old.room.factionPiles?{...old.room.factionPiles.draw}:{standard:old.room.drawPile.count};
      for(const [id,n] of Object.entries(remaining))stack(id).querySelector('b').textContent=n;
      const interval=deal.length>10?95:130;
      locked=true;
      preview.setAttribute('aria-busy','true');
      stage.inert=true;
      for(const [index,{p,i}] of deal.entries()){
        const el=seat(p.id).querySelector(`[data-influence-slot="${i}"]`);
        const id=faction(p,i),pile=stack(id),delay=interval*index;
        const from=pile.querySelector('img').getBoundingClientRect(),to=el.getBoundingClientRect();
        const x=from.left+from.width/2-to.left-to.width/2;
        const y=from.top+from.height/2-to.top-to.height/2;
        if(p.id===v.you.id)reveal(el,id,delay+390);
        animate(el,[{transform:`translate(${x}px,${y}px) rotate(-14deg) scale(.23)`,opacity:0},
          {opacity:1,offset:.15},{transform:'translate(0,0) rotate(0deg) scale(1)',opacity:1}],390,delay);
        later(delay,()=>{
          pile.querySelector('b').textContent=--remaining[id];
          pulse(pile.querySelector('img'));
          sound('draw');
        });
      }
      const duration=(deal.length-1)*interval+810;
      later(duration,()=>{
        locked=false;
        stage.inert=false;
        preview.removeAttribute('aria-busy');
        sound(v.kind==='turn'?'turn':'response');
        preview.querySelector('.prompt')?.focus({preventScroll:true});
        onDealt?.();
      });
      return;
    }
    if(cmd==='reset'){
      if(v.kind==='claim'||v.kind==='counterOffer')sound('response');
      if(v.kind==='ready')sound('confirm');
    }
    if(cmd==='action'||cmd==='drawer'||cmd==='pass'||cmd==='target'){
      animate(preview.querySelector('.prompt'),[{opacity:.48,transform:'translateY(5px)'},{opacity:1,transform:'none'}],180);
    }
    if(cmd==='target')pulse(seat(value));
    if(cmd==='play'){
      sound(actionSounds[old.action]||'confirm');
      const target=old.target&&seat(old.target);
      const actor=seat(old.actorId||old.you.id);
      if(enabled&&target){
        const a=actor.getBoundingClientRect(),b=target.getBoundingClientRect();
        const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2;
        const token=document.createElement('img');
        token.src=root.URAMAKU_ACTION_ART[old.action];
        token.alt='';
        token.className='action-flight';
        const box=stage.getBoundingClientRect();
        token.style.left=(b.left+b.width/2-box.left-23)+'px';
        token.style.top=(b.top+b.height/2-box.top-23)+'px';
        stage.appendChild(token);
        animate(token,[{transform:`translate(${dx}px,${dy}px) scale(.7)`,opacity:0},{opacity:1,offset:.16},
          {transform:'translate(0,0) scale(1.08)',opacity:1,offset:.82},{opacity:0}],540);
        later(525,()=>token.remove());
        later(340,()=>pulse(target));
      }else pulse(actor);
    }
    if(cmd==='challenge')sound('challenge');
    if(cmd==='counter')sound(old.kind==='information'?'intrigue':'counter');
    if(cmd==='inspect'||cmd==='close')sound('discard');
    if((cmd==='income'||cmd==='continue'&&v.kind!=='handoff')&&old.room.season===room.season)sound('turn');
    if(cmd==='card'&&['information','gossip'].includes(old.kind))sound('intrigue');
    if(cmd==='deck'&&v.kind==='deckChoice')sound('draw');
    if(['inspect','summon','winterSummon','look'].includes(v.kind)&&(cmd==='reset'||old?.kind!==v.kind)){
      const items=preview.querySelectorAll('.drawn .room-role-card,.private-draw .room-role-card');
      items.forEach((el,i)=>{
        const id=v.you.privateDraw?.[i]||v.you.summonDrawnRole||v.you.investigated?.roles[i];
        reveal(el,room.revealFactions?room.roles[id]?.factionId:null,110*i);
      });
      sound(v.kind==='look'?'intrigue':'draw');
    }
    if(!old||cmd==='reset')return;
    const discarded=room.discardPile.count>old.room.discardPile.count;
    const moves=room.cardMoves.filter(move=>move.number>old.room.cardMoveNumber);
    if(discarded){
      pulse(preview.querySelector('.spent'));
      if(!moves.length||!enabled)sound('discard');
      if(source&&enabled&&cmd==='discard'){
        const pile=preview.querySelector('.spent').getBoundingClientRect(),bounds=stage.getBoundingClientRect();
        const ghost=document.createElement('div');
        ghost.className='spent-flight';
        ghost.innerHTML=root.URAMAKU_ROLE_CARDS.hidden({faction:room.revealFactions?room.roles[old.you.summonDrawnRole].factionId:null});
        ghost.style.left=source.left-bounds.left+'px';ghost.style.top=source.top-bounds.top+'px';
        ghost.style.setProperty('--card',source.width+'px');
        stage.appendChild(ghost);
        animate(ghost,[{opacity:.92},{transform:`translate(${pile.left-source.left-source.width/2}px,${pile.top-source.top-source.height/2}px) scale(.2)`,opacity:0}],455);
        later(440,()=>ghost.remove());
      }
    }
    for(const move of moves){
      const el=seat(move.playerId)?.querySelector(`[data-influence-slot="${move.slot}"]`);
      const p=room.players.find(p=>p.id===move.playerId);
      if(!el||!enabled)continue;
      moving.push(el);
      const own=p.id===v.you.id;
      if(!own)exchanges.add(el);
      const complete=()=>{
        if(!exchanges.delete(el)||exchanges.size)return;
        const finish=afterExchange;
        afterExchange=null;
        finish?.();
      };
      const started=cards.animate(el,{kind:'replace',fromRole:own?old.you.influences[move.slot]:move.shownRole,
        fromArt:own?old.you.influenceArt?.[move.slot]:move.shownArt,
        oldFaction:faction(old.room.players.find(x=>x.id===p.id),move.slot),faction:faction(p,move.slot),
        reveal:own,revealDiscard:!own&&!!move.shownRole,onComplete:complete});
      if(!started)complete();
    }
    const losses=room.revealedCards.slice(old.room.revealedCards.length);
    if(losses.length){
      sound('discard');
      for(const id of new Set(losses.map(c=>c.playerId))){
        const p=old.room.players.find(x=>x.id===id);
        if(v.announcement==='loss'&&!room.players.find(x=>x.id===id)?.alive)animate(seat(id),[{opacity:1},{opacity:.62}],300,(cmd==='play'?300:0)+400+(losses.length-1)*350);
        const items=Array.from(seat(id).querySelectorAll('.lost .room-role-card'));
        for(const [index,item] of items.slice(-losses.filter(c=>c.playerId===id).length).entries()){
          const card=losses.find(c=>c.playerId===p.id&&item.classList.contains('portrait-'+c.role));
          reveal(item,room.revealFactions?room.roles[card?.role]?.factionId:null,(cmd==='play'?300:0)+index*350);
        }
      }
    }
    function coinChange(anchor,delta){
      if(!delta||!anchor)return;
      pulse(anchor);
      if(!enabled)return;
      const badge=document.createElement('span');
      badge.textContent=(delta>0?'+':'')+delta;
      badge.className='change '+(delta>0?'gain':'cost');
      anchor.appendChild(badge);
      animate(badge,[{opacity:0,transform:'translateY(5px)'},{opacity:1,offset:.18},{opacity:1,offset:.72},{opacity:0,transform:'translateY(-18px)'}],1050);
      later(1040,()=>badge.remove());
    }
    for(const [i,p] of room.players.entries()){
      coinChange(seat(p.id).querySelector('.coin'),p.coins-old.room.players[i].coins);
    }
    if(room.treasuryMode)coinChange(preview.querySelector('.bank .coin'),room.treasuryCoins-old.room.treasuryCoins);
    if(room.status==='finished'&&!v.announcement)sound(room.players.find(p=>p.id===v.you.id)?.name===room.winner?'victory':'defeat');
  }
  root.URAMAKU_STUDY_MOTION={show,playAnnouncements,clear,capture,handoff,pause,busy:()=>locked};
})(window);
