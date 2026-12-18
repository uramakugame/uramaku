/* Local, repeatable positions. Only the engine handles outcomes. Scripted seats
   pass on claims, offer no counters, show cards and lose the first influence. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const scenes={
    turn:'Your turn', target:'Choose a target', challenge:'Challenge a claim', counter:'Counter an attack',
    loss:'Lose an influence', summon:'Summon', gossip:'Gossip', intrigue:'Hide a card'
  };
  const seats=[
    ['You',7,'lord','courtesan'],['Mei',5,'assassin','courtesan'],['Akira',4,'magistrate','kingpin'],
    ['Sora',6,'swordsman','lord'],['Ren',3,'magistrate','assassin'],['Yui',4,'kingpin','swordsman']
  ];
  const check=result=>{
    if(!result?.ok)throw Error(result?.error||'Could not resolve the example.');
  };
  function advanceOthers(room){
    for(let step=0;step<32;step++){
      const q=room.pending;
      const loser=room.players.find(p=>p.id!=='you'&&game.lossDecision(room,p.id));
      if(loser){check(game.loseInfluence(room,loser.id,0));continue;}
      if(!q||game.lossDecision(room,'you'))return;
      if(['claim','counterClaim'].includes(q.kind)){
        const voter=room.players.find(p=>p.alive&&p.id!=='you'&&p.id!==q.claimantId&&!q.passedBy?.includes(p.id));
        if(!voter)return;
        check(game.passChallenge(room,voter.id));
      }else if(q.kind==='counterOffer'&&q.targetId!=='you'){
        check(game.declineCounter(room,q.targetId));
      }else if(q.kind==='information'&&q.targetId!=='you'){
        check(game.chooseCounter(room,q.targetId,'revealAll'));
      }else if(q.kind==='gossip'&&q.choosers.some(id=>id!=='you')){
        check(game.chooseCard(room,q.choosers.find(id=>id!=='you'),0));
      }else return;
    }
    throw Error('The example did not reach a decision.');
  }
  function create(scene='turn',count=4){
    if(!Object.hasOwn(scenes,scene))scene='turn';
    count=Number(count);
    if(!Number.isInteger(count)||count<2||count>seats.length)count=4;
    const players=seats.slice(0,count).map(([name,coins,...influences])=>({
      id:name.toLowerCase(),name,coins,influences,intrigueVisibility:[0,0],privateInvestigations:{},
      alive:true,connected:true,ready:true
    }));
    const room=game.createGame('DEMO',players[0]);
    const deck=game.BASE_ROLES.flatMap(id=>[id,id,id]);
    for(const p of players)for(const role of p.influences)deck.splice(deck.indexOf(role),1);
    const turn=['turn','target','summon'].includes(scene)?0:1;
    Object.assign(room,{players,deck,turn,status:'playing',lastTurnSeat:turn,roundNumber:4,
      turnNumber:3*count+1+turn,challengeTimerEnabled:false});
    if(scene==='summon')check(game.performAction(room,'you','summon'));
    if(turn===1){
      const action={gossip:'intrigue',intrigue:'intrigue',loss:'purge'}[scene]||'assassinate';
      if(action==='purge')players[1].coins=7;
      check(game.performAction(room,'mei',action,'you'));
      if(scene!=='challenge'&&scene!=='loss')check(game.passChallenge(room,'you'));
      advanceOthers(room);
      if(scene==='gossip')check(game.chooseCounter(room,'you','courtesan'));
      if(scene==='intrigue')check(game.declineCounter(room,'you'));
    }
    advanceOthers(room);
    const state={scene,count,action:scene==='target'?'extort':null,target:null,drawer:false,ended:false};
    function snapshot(){
      const pub=game.publicState(room),you=game.privateState(room,'you');
      const loss=game.lossDecision(pub,'you');
      const kind=you.investigated?'look':loss?'lose':pub.pending?.kind||(state.ended?'done':'turn');
      const chooseCard=['lose','gossip','summon'].includes(kind)||(kind==='information'&&you.informationChoice.stage==='selectHidden');
      return {...state,room:pub,you,kind,chooseCard,needsTarget:game.requiresTarget(state.action)};
    }
    function dispatch(cmd,value){
      const view=snapshot();
      const action=state.action;
      if(cmd==='back'){Object.assign(state,{action:null,target:null,drawer:false});return;}
      if(cmd==='drawer'&&view.kind==='turn'){state.drawer=!state.drawer;return;}
      if(cmd==='action'&&view.kind==='turn'){
        if(!['earn','purge',...game.BASE_ROLES.map(id=>game.ROLES[id].actionId)].includes(value))return;
        Object.assign(state,{action:value,target:null,drawer:false});return;
      }
      if(cmd==='target'&&view.needsTarget&&view.room.players.some(p=>p.alive&&p.id===value&&p.id!=='you')){
        state.target=value;return;
      }
      let result;
      if(cmd==='play'&&action&&(!view.needsTarget||state.target))result=game.performAction(room,'you',action,state.target);
      else if(cmd==='challenge')result=game.challenge(room,'you');
      else if(cmd==='pass')result=game.passChallenge(room,'you');
      else if(cmd==='counter')result=game.chooseCounter(room,'you',value);
      else if(cmd==='decline')result=game.declineCounter(room,'you');
      else if(cmd==='discard')result=game.chooseSummon(room,'you','discard');
      else if(cmd==='close')result=game.closeLook(room,'you',view.you.lookId);
      else if(cmd==='card'&&view.chooseCard){
        const slot=Number(value);
        if(view.kind==='lose')result=game.loseInfluence(room,'you',slot);
        if(view.kind==='summon')result=game.chooseSummon(room,'you','replace',slot);
        if(view.kind==='gossip')result=game.chooseCard(room,'you',slot);
        if(view.kind==='information')result=game.revealIntrigue(room,'you',slot);
      }else return;
      check(result);
      advanceOthers(room);
      Object.assign(state,{action:null,target:null,drawer:false,ended:!room.pending&&!room.challengeLosses.length});
    }
    return {snapshot,dispatch};
  }
  const api={create,scenes};
  if(node)module.exports=api;
  else root.URAMAKU_SCENES=api;
})(typeof window==='undefined'?null:window);
