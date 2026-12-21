/* Local examples run on the shared game engine. Only the scripted seats know
   which cards they hold. Views receive one private snapshot and a public room. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const game=node?require('../../shared/game'):root.URAMAKU_GAME;
  const board=node?require('./board'):root.URAMAKU_BOARD;
  const seasons=['spring','summer','fall','winter'];
  const riotScenes={
    chaos:'Empty treasury',enforce:'Enforce · One coin short',enforcePay:'Enforce · Exact payment',
    enforceLast:'Enforce · Last influence',enforceCounter:'Enforce · Counter Mei'
  };
  const scenes={
    turn:'Your turn',deal:'Opening draw',target:'Choose a target',challenge:'Challenge a claim',counter:'Counter an attack',
    bluff:'Question a Tax',protect:'Defend against Extort',privacy:'Defend against Intrigue',
    loss:'Lose an influence',summon:'Summon',gossip:'Gossip',intrigue:'Hide an influence',
    opponentSummon:'Opponent · Summon',renounce:'Opponent · Renounce',
    divinate:'Divine',curse:'Counter a Curse',...riotScenes
  };
  const seats=[
    ['You',7,'lord','courtesan','shrineMaiden'],['Mei',5,'assassin','courtesan','abbot'],
    ['Akira',4,'magistrate','kingpin','lord'],['Sora',6,'swordsman','lord','kingpin'],
    ['Ren',3,'magistrate','assassin','shrineMaiden'],['Yui',4,'kingpin','swordsman','abbot']
  ];
  const check=result=>{
    if(!result?.ok)throw Error(result?.error||'Could not resolve the example.');
  };
  function available(scene,modes){
    return Object.hasOwn(scenes,scene)&&(!['divinate','curse','renounce'].includes(scene)||modes.shiki||modes.seasons)&&
      (!Object.hasOwn(riotScenes,scene)||modes.riot);
  }
  function advanceOthers(room){
    for(let step=0;step<56;step++){
      const q=room.pending;
      const loser=room.players.find(p=>p.id!=='you'&&game.lossDecision(room,p.id));
      if(loser){
        const used=game.privateState(room,loser.id).selectedSlots;
        check(game.loseInfluence(room,loser.id,loser.influences.findIndex((_,i)=>!used.includes(i))));
        continue;
      }
      if(!q||game.lossDecision(room,'you'))return;
      if(q.kind==='deckChoice'&&q.claimantId!=='you'){
        const pos=room.players.findIndex(p=>p.id===q.claimantId);
        check(game.chooseDeck(room,q.claimantId,q.options[(pos+room.players[pos].influences.length)%q.options.length]));
      }else if(['claim','counterClaim'].includes(q.kind)){
        const voter=room.players.find(p=>p.alive&&p.id!=='you'&&p.id!==q.claimantId&&!q.passedBy?.includes(p.id));
        if(!voter)return;
        check(game.passChallenge(room,voter.id));
      }else if(q.kind==='counterOffer'&&q.targetId!=='you'){
        check(game.declineCounter(room,q.targetId));
      }else if(q.kind==='renounce'&&q.claimantId!=='you'){
        check(game.chooseCard(room,q.claimantId,0));
      }else if(q.kind==='summon'&&q.claimantId!=='you'){
        check(game.chooseSummon(room,q.claimantId,'replace',0));
      }else if(q.kind==='winterSummon'&&q.claimantId!=='you'){
        check(game.chooseCard(room,q.claimantId,q.chosen.length));
      }else if(q.kind==='information'&&q.targetId!=='you'){
        check(game.chooseCounter(room,q.targetId,'revealAll'));
      }else if(q.kind==='look'&&q.viewers.some(id=>id!=='you')){
        const id=q.viewers.find(id=>id!=='you');
        check(game.closeLook(room,id,game.privateState(room,id).lookId));
      }else if(q.kind==='gossip'&&q.choosers.some(id=>id!=='you')){
        const id=q.choosers.find(id=>id!=='you');
        check(game.chooseCard(room,id,q.chosen[id].length));
      }else if(q.kind==='payment'&&q.targetId!=='you'){
        check(game.choosePayment(room,q.targetId,true));
      }else return;
    }
    throw Error('The example did not reach a decision.');
  }
  // Skip the quiet turns only after the player requests it. beginTurn handles
  // each round boundary, its income, the treasury and the actual season.
  function nextTurn(room){
    // Keep the public position before the last skipped turn. Table uses it
    // to separate that action from the returning player's start-of-turn income.
    let previous;
    for(let i=0;i<room.players.length;i++){
      const pub=game.publicState(room);
      const id=pub.turnPlayerId;
      if(pub.status!=='playing'||id==='you'||pub.pending||!room.players[0].alive)break;
      previous=pub;
      const opponents=pub.players.filter(p=>p.alive&&p.id!==id);
      const target=opponents.find(p=>p.coins>0)||opponents[0];
      const action=pub.mandatoryPurge?'purge':pub.riot&&target.coins?'loot':pub.riot?'overthrow':'earn';
      check(game.performAction(room,id,action,target.id));
      advanceOthers(room);
    }
    return previous;
  }
  // Start with an empty treasury. Keep the full supply in play, even
  // in a duel, and leave the attacker one short of the seasonal price.
  function setupEnforce(room,scene){
    const attacker=room.players[room.turn],others=room.players.filter(p=>p!==attacker);
    const price=game.rules(room).enforce;
    attacker.coins=scene==='enforcePay'?price:price-1;
    const rest=room.totalCoins-attacker.coins;
    others.forEach((p,i)=>{p.coins=Math.floor(rest/others.length)+Number(i<rest%others.length);});
    room.treasuryCoins=0;
    if(scene==='enforceLast'){
      for(const role of attacker.influences.splice(1)){
        room.revealedCards.push({playerId:attacker.id,playerName:attacker.name,role});
      }
      attacker.intrigueVisibility.length=1;
    }
    const target=attacker.id==='you'?'mei':'you';
    check(game.performAction(room,attacker.id,'extort',target));
    check(game.openCounter(room,target));
    if(target!=='you')check(game.chooseCounter(room,target,'magistrate'));
  }
  function create(scene='turn',count=4,options={}){
    const modes={shiki:!!(options.shiki||options.seasons),seasons:!!options.seasons,factions:!!options.factions,riot:!!options.riot};
    if(!available(scene,modes))scene='turn';
    count=Number(count);
    if(!Number.isInteger(count)||count<2||count>seats.length)count=4;
    const players=seats.slice(0,count).map(([name])=>({
      id:name.toLowerCase(),name,coins:0,influences:[],intrigueVisibility:[],privateInvestigations:{},
      alive:true,connected:true,ready:true
    }));
    const room=game.createGame('DEMO',players[0]);
    Object.assign(room,{players,revealFactions:modes.factions,challengeTimerEnabled:false});
    check(game.configureShiki(room,'you',{enabled:modes.shiki,seasons:modes.seasons}));
    check(game.configureTreasuryMode(room,'you',{enabled:modes.riot}));
    const deal=()=>game.startGame(room,{shuffleSeats:false});
    let opening;
    if(scene==='deal'){
      // No hand exists until the player starts the deal with a gesture.
      room.deck=room.cast.flatMap(id=>[id,id,id]);
      if(modes.riot)room.totalCoins=room.treasuryCoins=count*room.treasuryCoinsPerPlayer;
    }else{
      // Use the engine's deck size, supply and victory threshold for this setup,
      // then arrange a repeatable midgame position for the comparison.
      deal();
      const deck=room.cast.flatMap(id=>[id,id,id]);
      const enforce=scene!=='chaos'&&Object.hasOwn(riotScenes,scene);
      const turn=['enforceCounter','challenge','counter','loss','gossip','intrigue','curse','bluff','protect','privacy','opponentSummon'].includes(scene)?1:0;
      const roundNumber=modes.seasons?Math.max(0,seasons.indexOf(options.season))+1:4;
      const hands=seats.map(seat=>seat.slice(2,2+room.handSize));
      if(enforce){
        // Swap the real pair from Akira so even a full table uses only three copies.
        [hands[turn][0],hands[2][1]]=[hands[2][1],hands[turn][0]];
        [hands[1-turn][0],hands[2][0]]=[hands[2][0],hands[1-turn][0]];
      }
      for(const [i,p] of players.entries()){
        p.influences=hands[i];
        if(i===0&&options.hand)p.influences=options.hand.slice();
        if(scene==='opponentSummon'&&p.id==='mei')p.influences[1]='magistrate';
        p.intrigueVisibility=p.influences.map(()=>0);
        for(const role of p.influences){
          const idx=deck.indexOf(role);
          if(idx<0)throw Error('Too many copies of '+role);
          deck.splice(idx,1);
        }
        p.coins=options.coins?.[i]??(scene==='chaos'?room.treasuryCoinsPerPlayer:seats[i][1]);
      }
      // A repeatable example should make the two draw positions easy to tell apart.
      // Move existing copies only. In live games and opening deals duplicates remain possible.
      if(modes.seasons&&options.season==='summer'){
        for(const pile of modes.factions?['order','underworld']:[null]){
          const indices=deck.map((_,i)=>i).filter(i=>!pile||game.ROLES[deck[i]].factionId===pile);
          const second=indices.at(-2),first=deck[indices.at(-1)];
          const other=indices.find(i=>deck[i]!==first);
          if(second!=null&&other!=null&&deck[second]===first)[deck[other],deck[second]]=[deck[second],deck[other]];
        }
      }
      if(scene==='loss')players[1].coins=7;
      if(modes.riot&&!enforce){
        const balance=()=>room.totalCoins-players.reduce((sum,p)=>sum+p.coins,0);
        // Keep one coin available in normal Riot examples, even at two seats.
        if(count===2&&!modes.shiki&&['challenge','counter'].includes(scene))players[0].coins=5;
        // In two-seat examples Mei needs her coins to play Purge or be
        // eligible for Curse. Leave those balances intact when reserving Income.
        const spare=count>2?players.at(-1):players[['loss','renounce'].includes(scene)?0:1];
        if(!options.coins&&scene!=='chaos'&&balance()<1)spare.coins+=balance()-1;
        room.treasuryCoins=balance();
      }
      Object.assign(room,{deck,turn,pending:null,log:[],events:[],roundNumber,lastTurnSeat:turn,
        turnNumber:(roundNumber-1)*count+1+turn,mandatoryPurge:false});
      if(scene==='summon'||scene==='divinate')check(game.performAction(room,'you',scene));
      if(scene==='renounce'){
        // Start at Mei's counterclaim. Leave the challenge decision to the viewer.
        check(game.performAction(room,'you','curse','mei'));
        for(const p of players.slice(1))check(game.passChallenge(room,p.id));
        check(game.chooseCounter(room,'mei','abbot'));
      }
      if(enforce)setupEnforce(room,scene);
      else if(turn===1){
        const action={opponentSummon:'summon',bluff:'tax',protect:'extort',privacy:'intrigue',gossip:'intrigue',intrigue:'intrigue',loss:'purge',curse:'curse'}[scene]||'assassinate';
        if(scene==='loss'&&options.introducePurge){
          opening={room:game.publicState(room),you:game.privateState(room,'you'),actorId:'mei',action,target:'you'};
        }
        check(game.performAction(room,'mei',action,game.requiresTarget(action)?'you':undefined));
        if(!['challenge','bluff','loss','opponentSummon'].includes(scene))check(game.passChallenge(room,'you'));
        advanceOthers(room);
        if(scene==='gossip')check(game.chooseCounter(room,'you','courtesan'));
        if(scene==='intrigue')check(game.declineCounter(room,'you'));
      }
      advanceOthers(room);
    }
    const state={scene,count,modes,observing:scene==='renounce'||scene==='opponentSummon',action:scene==='target'?'extort':null,target:null,drawer:false,ended:false};
    function snapshot(){
      const pub=game.publicState(room),you=game.privateState(room,'you');
      const loss=game.lossDecision(pub,'you');
      const kind=pub.status==='lobby'?'ready':you.investigated?'look':loss?'lose':pub.pending?.kind||
        (state.ended||pub.status==='finished'?'done':'turn');
      return {...state,room:pub,you,kind,chooseCard:board.choosing(kind,you),...board.selection(pub,you,state.action)};
    }
    const clear=()=>Object.assign(state,{action:null,target:null,drawer:false});
    function dispatch(cmd,value){
      const view=snapshot(),action=state.action;
      if(board.select(view,state,cmd,value))return;
      if(cmd==='deal'&&view.kind==='ready'){
        deal();advanceOthers(room);return;
      }
      if(cmd==='continue'&&view.kind==='done'&&view.you.alive&&view.room.status==='playing'){
        const previous=nextTurn(room);
        state.observing=false;
        state.ended=false;
        return previous;
      }
      let result;
      if(cmd==='play'&&view.kind==='turn'&&action&&!view.reason&&(!view.needsTarget||view.eligible.includes(state.target)))result=game.performAction(room,'you',action,state.target);
      else if(cmd==='challenge')result=game.challenge(room,'you');
      else if(cmd==='open-counter')result=game.openCounter(room,'you');
      else if(cmd==='pass')result=game.passChallenge(room,'you');
      else if(cmd==='counter')result=game.chooseCounter(room,'you',value);
      else if(cmd==='decline')result=game.declineCounter(room,'you');
      else if(cmd==='discard')result=game.chooseSummon(room,'you','discard');
      else if(cmd==='close')result=game.closeLook(room,'you',view.you.lookId);
      else if(cmd==='deck')result=game.chooseDeck(room,'you',value);
      else if(cmd==='inspect')result=game.returnInspection(room,'you',value==='reverse');
      else if(cmd==='payment')result=game.choosePayment(room,'you',value==='yes');
      else if(cmd==='card'&&view.chooseCard){
        const command=board.cardCommand(view,Number(value));
        if(!command)return;
        const [event,data]=command;
        result=game.commands[event](room,'you',data);
      }else return;
      check(result);
      if(cmd==='play'&&options.challenge===action&&room.pending?.kind==='claim'){
        check(game.challenge(room,'mei'));
      }
      advanceOthers(room);
      clear();
      const drafting=view.room.pending?.purpose==='draft';
      state.ended=!drafting&&!room.pending&&!room.challengeLosses.length;
    }
    return {snapshot,dispatch,opening};
  }
  const api={create,scenes,seasons,available};
  if(node)module.exports=api;
  else root.URAMAKU_SCENES=api;
})(typeof window==='undefined'?null:window);
