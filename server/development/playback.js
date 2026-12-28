/* A private, in-memory bot table. Only the newest position runs commands.
   Review steps contain the same information as the seated player's client. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const bots=node?require('../../shared/bots'):root.URAMAKU_BOTS;
  const live=node?require('../../public/layouts/live'):root.URAMAKU_LIVE;
  const feedback=node?require('../../public/js/components/game-feedback'):root.URAMAKU_FEEDBACK;
  const panels=node?require('../../public/js/components/game-panels'):root.URAMAKU_PANELS;

  // Start from a reproducible position, then let the engine handle the
  // challenge, replacement, losses and all subsequent turns as usual.
  function position(room,example){
    const last=example==='enforce';
    const hands=last?[['magistrate','assassin'],[],[],['kingpin']]:
      [['courtesan','swordsman'],['lord','magistrate'],['kingpin','assassin'],['lord','courtesan']];
    const deck=room.deck.concat(room.players.flatMap(p=>p.influences));
    room.players.forEach((p,i)=>{
      p.influences=hands[i];
      p.alive=!!p.influences.length;
      p.intrigueVisibility=p.influences.map(()=>0);
      p.coins=p.alive?3:0;
      for(const role of p.influences)deck.splice(deck.indexOf(role),1);
      if(last)for(let n=p.influences.length;n<2;n++){
        room.revealedCards.push({role:deck.pop(),playerId:p.id,playerName:p.name,reason:'Influence lost'});
      }
    });
    Object.assign(room,{turn:1,lastTurnSeat:last?3:1,turnNumber:last?16:2,roundNumber:last?4:1,
      revealFactions:true,deck,log:[],events:[]});
  }

  function create({example,shiki=false,seasons=false,factions=false,riot=false}={}){
    const preset=['proof','enforce'].includes(example);
    const host={id:'you',name:'Ren',connected:true,alive:true,commandSequence:0,coins:0,influences:[]};
    const room=game.createGame('REVIEW',host);
    bots.add(room,host.id);
    game.configureShiki(room,host.id,{enabled:!preset&&shiki,seasons:!preset&&shiki&&seasons});
    room.revealFactions=!preset&&factions;
    room.treasuryMode=!preset&&riot;
    room.challengeTimerEnabled=false;
    const [,mei,akira,sora]=room.players;
    const history=[],table=bots.createTable();
    let cursor=0;
    const frame=()=>history[cursor];
    const atEnd=()=>cursor===history.length-1;
    const read=()=>structuredClone({room:game.publicState(room),you:game.privateState(room,host.id)});
    function record(label){
      const before=history.at(-1),next=read();
      for(const p of room.players)table.observe(next.room,game.privateState(room,p.id));
      if(before&&before.room.turnNumber){
        const frames=feedback.timeline(before.room,next.room,before.you,next.you);
        if(frames[1]?.turn){
          const interim=frames[0];
          const log=feedback.newLogEntries(before.room,interim.room);
          const outcome=panels.newOutcome(before.room,interim.room,'en',interim.you?.id);
          history.push({...interim,outcome:outcome?.title,label:outcome?.detail||log.at(-1)||'Turn complete'});
          label=feedback.newLogEntries(interim.room,next.room)[0]||'Next turn';
        }
      }
      const prior=history.at(-1)?.room;
      const challenge=feedback.newEvents(prior,next.room).find(e=>e.type==='challenge');
      if(!label&&challenge)label=panels.announcement(next.room,challenge);
      history.push({...next,label:label||feedback.newLogEntries(prior,next.room).at(-1)||'Decision confirmed'});
    }
    game.startGame(room,{shuffleSeats:false,illustrated:!preset});
    if(preset){
      position(room,example);
      if(example==='proof'){
        game.performAction(room,mei.id,'tax');
        record('Mei claims Lord to use Tax.');
        game.challenge(room,akira.id);
        record();
        cursor=1;
      }else{
        game.performAction(room,sora.id,'extort',host.id);
        record('Choose Counter, then claim Magistrate (Enforce). Sora will challenge you.');
      }
    }else record(factions?'You’re Ren. Choose your first deck.':'You’re Ren. Play a move or choose Watch bots.');

    function needsInput(){
      const {room,you}=frame();
      return atEnd()&&room.status==='playing'&&live.snapshot(room,you).kind!=='waiting';
    }
    function commit(result,label){
      if(result.ok){record(label);cursor++;}
      return result;
    }
    function send(event,data){
      if(!needsInput()||!Object.hasOwn(game.commands,event))return {ok:false,error:'Return to the current decision.'};
      const result=game.commands[event](room,host.id,data,Date.now());
      if(result.ok)host.commandSequence++;
      return commit(result,event==='passChallenge'&&room.pending?.stage==='challenge'?'You passed.':null);
    }
    function back(){if(cursor)cursor--;}
    function next(watch=false){
      if(!atEnd()){cursor++;return {ok:true};}
      if(room.status!=='playing')return {ok:false,error:'Match complete.'};
      const mine=needsInput();
      if(mine&&!watch)return {ok:false,error:'Choose a move at the table.'};
      const actor=mine?host.id:bots.actor(room);
      const seat=room.players.find(p=>p.id===actor);
      if(!seat)return {ok:false,error:'No player can act.'};
      const q=room.pending;
      const scripted=example==='enforce'&&actor===sora.id&&q?.counterRole==='magistrate'&&q.kind==='counterClaim';
      const [method,...args]=scripted?['challenge']:table.decide(game.publicState(room),game.privateState(room,actor));
      const result=game[method](room,actor,...args);
      const label=method==='passChallenge'&&room.pending===q&&q.stage==='challenge'?seat.name+' passed.':
        method==='chooseDeck'&&q.purpose==='draft'?seat.name+' drew from '+(args[0]==='order'?'Order':'Veil')+'.':null;
      return commit(result,label);
    }
    return {frame,atEnd,needsInput,send,next,back,get index(){return cursor;},get length(){return history.length;}};
  }
  if(node)module.exports={create};
  else root.URAMAKU_PLAYBACK={create};
})(typeof window!=='undefined'?window:null);
