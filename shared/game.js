/* Shared authoritative game rules, used by the server and guided tutorial. */
(function(root){
'use strict';
// Gameplay and tutorial use a single authoritative role reference.
const ROLES = typeof module==='object'&&module.exports?require('./roles'):root.URAMAKU_ROLES;
// Stable wire IDs preserve reconnects and the existing animation and asset mappings.
const ROLE_COPIES=3, CURSE_MIN_COINS=5, PUBLIC_LOG_LINES=30;
const BASE_ROLES = ['lord','courtesan','swordsman','assassin','magistrate','kingpin'];
// Use the same Spring, Summer, Fall, Winter order in every role picker.
const SHIKI_PAIRS = Object.freeze([
  BASE_ROLES.slice(0,2),['shrineMaiden','abbot'],BASE_ROLES.slice(2,4),BASE_ROLES.slice(4)
].map(Object.freeze));
const ROLE_KEYS = SHIKI_PAIRS.flat();
function rolesInPlay(room){
  const included=room.cast||(room.shiki?ROLE_KEYS:BASE_ROLES);
  return ROLE_KEYS.filter(id=>included.includes(id));
}
// A Shiki swap always removes a whole action/counter pair.
const COUNTER_ROLES = {intrigue:['lord','courtesan'],assassinate:['swordsman','assassin'],extort:['kingpin','magistrate'],curse:['shrineMaiden','abbot']};
function validShikiCast(roles,size){
  if(!Array.isArray(roles)||new Set(roles).size!==roles.length||!roles.every(k=>ROLE_KEYS.includes(k)))return false;
  if(roles.length===ROLE_KEYS.length)return size===2||size===3;
  return size===2&&roles.length===ROLE_KEYS.length-2&&SHIKI_PAIRS.some(pair=>pair.every(id=>!roles.includes(id)));
}
// A match keeps its opening economy through losses and season changes.
// The first supply is the default. Wealth goals use 2, 3 and 4+ starting seats.
const handSize = room => room.handSize ?? (room.shiki ? 3 : 2);
const ECONOMIES=Object.freeze({
  2:Object.freeze({coins:1,supplies:Object.freeze([5,6,7]),goals:Object.freeze([10,12,14])}),
  3:Object.freeze({coins:2,supplies:Object.freeze([6,7,8]),goals:Object.freeze([12,14,16])})
});
const startingEconomy=room=>ECONOMIES[handSize(room)];
function lobbySupply(room){
  const {supplies}=startingEconomy(room);
  return supplies.includes(room.treasuryCoinsPerPlayer)?room.treasuryCoinsPerPlayer:supplies[0];
}
// Only matches dealt under earlier rules can fall short of the wealth goal.
function wealthShortfall(room){
  const {totalCoins:total,economyWinThreshold:goal}=room;
  return room.treasuryMode&&total!=null&&total<goal?{total,goal}:null;
}
const FACTIONS = ['order','underworld'];
const SEASONS = ['spring','summer','fall','winter'];
const cast = room => room.cast || (room.shiki ? ROLE_KEYS : BASE_ROLES);
const season = room => room.seasons ? SEASONS[(Math.max(1,room.roundNumber||1)-1)%4] : null;
function rules(room) {
  const current=season(room), spring=current==='spring', summer=current==='summer', winter=current==='winter';
  const discount=current==='fall'?1:0;
  return {
    income:winter?0:spring?2:1, tax:spring?3:2, earn:summer?2:1,
    gossip:spring?2:1, minimumShown:spring?1:0, divinate:summer?2:1,
    curse:summer?3:2, privateRenounce:summer, summon:winter?2:1,
    loot:winter?2:1, extort:winter?3:2, enforce:winter?3:2,
    costs:{purge:7-discount,overthrow:5-discount,hireBlade:5-discount,assassinate:3-discount,hireGuard:5-discount}
  };
}
function configureShiki(room,id,settings={}) {
  if(room.status!=='lobby'||room.hostId!==id)return {ok:false,error:'Only the owner can change the setup in the lobby.'};
  const {enabled,seasons,handSize:size,cast:selection}=settings;
  const invalid={ok:false,error:'Invalid Shiki setup.'};
  if(typeof enabled!=='boolean'||(seasons!==undefined&&typeof seasons!=='boolean'))return invalid;
  const previousSize=handSize(room);
  const stayingInShiki=enabled&&room.shiki;
  const cards=size??(stayingInShiki?previousSize:enabled?3:2);
  const keepCast=stayingInShiki&&cards===previousSize&&validShikiCast(room.cast,cards);
  const roles=selection??(keepCast?room.cast:enabled?ROLE_KEYS:BASE_ROLES);
  if(enabled){
    if(!validShikiCast(roles,cards))return invalid;
  }else if(cards!==2||seasons||!Array.isArray(roles)||roles.length!==BASE_ROLES.length||!BASE_ROLES.every(k=>roles.includes(k)))return invalid;
  // Entering Shiki opts into Seasons. Later edits respect the host's choice.
  room.seasons=enabled&&(seasons??(stayingInShiki?!!room.seasons:true));
  room.shiki=enabled;
  room.handSize=cards;
  room.treasuryCoinsPerPlayer=cards===previousSize?lobbySupply(room):startingEconomy(room).supplies[0];
  room.cast=ROLE_KEYS.filter(k=>roles.includes(k));
  return {ok:true};
}
const ROLE_ACTIONS = Object.fromEntries(Object.values(ROLES).map(role => [role.actionId, role.id]));
const TARGETED_ACTIONS = new Set(['intrigue','assassinate','hireBlade','extort','purge','overthrow','loot','curse']);
function requiresTarget(action){return TARGETED_ACTIONS.has(action);}

const MAX_PLAYERS = 6;
const CHALLENGE_WINDOW_MS = 15000;
function challengeTiming(room){
  const seconds=Number.isInteger(room.challengeDurationSeconds)?Math.min(60,Math.max(10,room.challengeDurationSeconds)):CHALLENGE_WINDOW_MS/1000;
  const duration=room.challengeTimerEnabled===false?null:seconds*1000;
  return {challengeDurationMs:duration,challengeDeadline:duration===null?null:Date.now()+duration};
}
function configureChallengeTimer(room,id,settings={}){
  if(!room||!room.players.some(p=>p.id===id))return{ok:false,error:'Only players can change room settings.'};
  if(room.status!=='lobby')return{ok:false,error:'Game settings are locked once the match starts.'};
  if(room.hostId!==id)return{ok:false,error:'Only the room owner can change game settings.'};
  if(!settings||typeof settings!=='object'||Array.isArray(settings))return{ok:false,error:'Invalid challenge timer settings.'};
  const {enabled,seconds}=settings;
  if(enabled!==undefined&&typeof enabled!=='boolean')return{ok:false,error:'Invalid challenge timer settings.'};
  if(seconds!==undefined&&(!Number.isInteger(seconds)||seconds<10||seconds>60))return{ok:false,error:'Challenge duration must be a whole number from 10 to 60 seconds.'};
  if(enabled!==undefined)room.challengeTimerEnabled=enabled;
  if(seconds!==undefined)room.challengeDurationSeconds=seconds;
  return{ok:true};
}
function configureTreasuryMode(room,id,settings={}){
  if(!room||!room.players.some(p=>p.id===id))return{ok:false,error:'Only players can change room settings.'};
  if(room.status!=='lobby')return{ok:false,error:'Game settings are locked once the match starts.'};
  if(room.hostId!==id)return{ok:false,error:'Only the room owner can change game settings.'};
  if(!settings||typeof settings!=='object'||Array.isArray(settings))return{ok:false,error:'Invalid Riot Mode settings.'};
  const {enabled,coinsPerPlayer}=settings;
  if((enabled===undefined&&coinsPerPlayer===undefined)||(enabled!==undefined&&typeof enabled!=='boolean'))return{ok:false,error:'Invalid Riot Mode settings.'};
  if(coinsPerPlayer!==undefined&&!startingEconomy(room).supplies.includes(coinsPerPlayer)){
    return {ok:false,error:handSize(room)===3?'Treasury coin supply must be 6, 7 or 8 coins per player.':'Treasury coin supply must be 5, 6 or 7 coins per player.'};
  }
  if(enabled!==undefined)room.treasuryMode=enabled;
  if(coinsPerPlayer!==undefined)room.treasuryCoinsPerPlayer=coinsPerPlayer;
  return{ok:true};
}
function configureMaxPlayers(room,id,maxPlayers){
  if(!room||!room.players.some(p=>p.id===id))return{ok:false,error:'Only players can change room settings.'};
  if(room.status!=='lobby')return{ok:false,error:'Game settings are locked once the match starts.'};
  if(room.hostId!==id)return{ok:false,error:'Only the room owner can change game settings.'};
  if(!Number.isInteger(maxPlayers)||maxPlayers<2||maxPlayers>MAX_PLAYERS)return{ok:false,error:'Room capacity must be a whole number from 2 to 6.'};
  if(maxPlayers<room.players.length)return{ok:false,error:'Room capacity cannot be lower than the number of joined players.'};
  if(cast(room).length*ROLE_COPIES<handSize(room)*maxPlayers+2)return{ok:false,error:'Invalid Shiki setup.'};
  room.maxPlayers=maxPlayers;return{ok:true};
}
const clone = x => JSON.parse(JSON.stringify(x));
function shuffle(a) { for (let i=a.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
// Room setup and the reusable card deck
// Bot seats count toward capacity. A second human makes this a multiplayer match,
// even while one of the players is reconnecting or has lost their last card.
function isSolo(room){
  return room.players.some(p=>p.bot)&&room.players.filter(p=>!p.bot).length===1;
}
function defaultRoomName(name){return name==='You'?'Your room':`${name}'s room`;}
function createGame(code, host) { return { code, name:defaultRoomName(host.name),visibility:'private',matchNumber:1,maxPlayers:MAX_PLAYERS,hostId: host.id, status:'lobby', challengeTimerEnabled:true,challengeDurationSeconds:15,revealFactions:false,shiki:false,seasons:false, treasuryMode:false, treasuryCoinsPerPlayer:ECONOMIES[2].supplies[0],treasuryCoins:null, totalCoins:null, economyWinThreshold:null, mandatoryPurge:false, turnNumber:0, roundNumber:0, lastTurnSeat:null, events:[],stateTransitionNumber:0,stateTransitions:[], cardMoveNumber:0, cardMoves:[], players:[host], spectators:[], deck:[], discard:[], revealedCards:[], sharedInvestigations:[], turn:0, pending:null, challengeLosses:[], log:[`${host.name} created the room.`], winner:null }; }
// Each faction has its own LIFO order in the persisted arrays. No draw or
// inspection can cross factions. Both must run out before either is recycled.
function faction(role){return ROLES[role].factionId;}
function counts(cards){return Object.fromEntries(FACTIONS.map(f=>[f,cards.filter(k=>faction(k)===f).length]));}
// Keep the three printings separate from role IDs and game decisions. A print
// travels with its copy. Only a visible face may include it in a snapshot.
// This also labels existing development matches without redealing their cards.
function assignCardArt(room){
  if(room.art||room.status==='lobby')return;
  const q=room.pending;
  const drawn=q?.drawnRoles||(q?.drawnRole?[q.drawnRole]:[]);
  // Older saves can contain a partial deck. Leave those snapshots untouched
  // rather than assign a missing or duplicate print to a seat.
  const cards=[...room.deck,...room.discard,...drawn,...room.players.flatMap(p=>p.influences),
    ...room.revealedCards.map(card=>card.role)];
  const roles=cast(room);
  if(cards.length!==roles.length*ROLE_COPIES||roles.some(r=>cards.filter(id=>id===r).length!==ROLE_COPIES))return;
  const copies=new Map();
  function take(role){
    if(!copies.has(role))copies.set(role,shuffle(['a','b','c']));
    return copies.get(role).pop();
  }
  room.art={
    deck:room.deck.map(take),discard:room.discard.map(take),
    hands:Object.fromEntries(room.players.map(p=>[p.id,p.influences.map(take)])),
    drawn:drawn.map(take)
  };
  for(const card of room.revealedCards)card.art=take(card.role);
}
function refill(room){
  if(room.deck.length||!room.discard.length)return;
  const recycled=room.discard.splice(0);
  // Shuffle positions so the role and its illustration always move together.
  const positions=recycled.map((_,i)=>i);
  const order=room.revealFactions?FACTIONS.flatMap(f=>shuffle(positions.filter(i=>faction(recycled[i])===f))):shuffle(positions);
  room.deck=order.map(i=>recycled[i]);
  if(room.art){
    room.art.deck=order.map(i=>room.art.discard[i]);
    room.art.discard=[];
  }
  noteEvent(room,'shuffle');
  room.log.push('The discard pile was shuffled to form a new deck.');
}
function draw(room,from,artTarget){
  refill(room);
  const i=room.revealFactions?room.deck.findLastIndex(role=>faction(role)===from):room.deck.length-1;
  if(i<0)return null;
  if(room.art)artTarget.push(room.art.deck.splice(i,1)[0]);
  return room.deck.splice(i,1)[0];
}
function startGame(room,{shuffleSeats=true,illustrated=false}={}) {
  const n=room.players.length, size=handSize(room);
  if(n<2||n>Math.min(MAX_PLAYERS,room.maxPlayers??MAX_PLAYERS))throw new Error('Room capacity exceeded.');
  if(cast(room).length*ROLE_COPIES<n*size+2)throw new Error('Invalid Shiki setup.');
  // Local layout studies hold the seat order fixed while using the actual shuffled deal.
  if(shuffleSeats)room.players=shuffle(room.players.slice());
  const all=cast(room).flatMap(k=>Array(ROLE_COPIES).fill(k));
  room.deck=room.revealFactions?FACTIONS.flatMap(f=>shuffle(all.filter(r=>faction(r)===f))):shuffle(all);
  room.discard=[];room.revealedCards=[];room.sharedInvestigations=[];
  const {coins,goals}=startingEconomy(room);
  room.startingCoins=coins;
  room.treasuryCoinsPerPlayer=lobbySupply(room);
  room.totalCoins=room.treasuryMode?room.treasuryCoinsPerPlayer*n:null;
  room.treasuryCoins=room.treasuryMode?room.totalCoins-coins*n:null;
  room.economyWinThreshold=room.treasuryMode?goals[Math.min(n,4)-2]:null;
  Object.assign(room,{lastChallenge:null,lastCoinAction:null,mandatoryPurge:false,turnNumber:0,roundNumber:0,lastTurnSeat:null,events:[],stateTransitionNumber:0,stateTransitions:[],cardMoveNumber:0,cardMoves:[],status:'playing',turn:0,pending:null,challengeLosses:[],finishAfterChallengesId:null,pendingWealthWinnerId:null});
  for(const p of room.players)Object.assign(p,{influences:[],coins,alive:true,ready:true,connected:true,intrigueVisibility:[],lastInvestigation:null,privateInvestigations:{}});
  room.log.push(`The game has begun. Everyone starts with ${coins} coin${coins===1?'':'s'}.`);
  delete room.art;
  if(illustrated)assignCardArt(room);
  if(room.revealFactions)return continueDraft(room);
  for(let pass=0;pass<size;pass++)for(const p of room.players){
    p.influences.push(draw(room,null,room.art?.hands[p.id]));p.intrigueVisibility.push(0);
  }
  beginTurn(room);
}
// The first seat starts each pass, including the third pass in Shiki.
function continueDraft(room){
  const seats=alive(room);
  const next=seats.find(p=>p.influences.length===Math.min(...seats.map(s=>s.influences.length)));
  if(next.influences.length===handSize(room)){
    room.turn=0;room.pending=null;return beginTurn(room);
  }
  room.turn=seats.indexOf(next);
  return startDraw(room,next,'draft',1);
}
function alive(room) { return room.players.filter(p=>p.alive); }
function current(room) { const a=alive(room); return a.length ? a[room.turn % a.length] : null; }
// A turn belongs to a fixed seat. The index into the living players is
// derived again after elimination and when loading a pre-fix snapshot.
// Draft picks and outstanding penalties after the actor left have their own cursor.
function alignTurn(room){
  if(room.status!=='playing'||!room.turnNumber||room.pending?.purpose==='draft')return;
  const actor=room.players[room.lastTurnSeat];
  if(actor?.alive)room.turn=alive(room).indexOf(actor);
}
// Riot Mode is a closed economy; the other mode continues to mint coins.
// Coin transfers, Riot Mode and passive Income
function isTreasury(room) { return room.treasuryMode===true; }
function isRiot(room) { return isTreasury(room) && room.treasuryCoins===0; }
function purgeCost(room) { return rules(room).costs[isRiot(room)?'overthrow':'purge']; }
// Bounded public history for clients that receive several effects at once.
// Emit only public values, never a pending decision, private draw or hand.
function noteEvent(room,type,fields={}){
  const events=room.events||=[];
  const id=(events.at(-1)?.id||0)+1;
  events.push({id,type,...fields});
  if(events.length>16)events.shift();
}
// Payment changes the treasury before the action is logged. Put the cause
// first in the history without depending on the wording of either line.
function logTransaction(room,message){
  if(room.treasuryLine===room.log.length-1)room.log.splice(room.treasuryLine,0,message);
  else room.log.push(message);
  delete room.treasuryLine;
}
function changeTreasury(room,delta){
  if(!isTreasury(room))return;
  const before=room.treasuryCoins;
  if(!Number.isInteger(delta)||before+delta<0)throw new Error('Invalid treasury transfer');
  room.treasuryCoins+=delta;
  if((before===0)!==(room.treasuryCoins===0)){
    const state=room.treasuryCoins===0?'chaos':'order';
    room.stateTransitionNumber=(room.stateTransitionNumber||0)+1;
    (room.stateTransitions||=[]).push({id:room.stateTransitionNumber,state,treasuryCoins:room.treasuryCoins});
    room.stateTransitions=room.stateTransitions.slice(-20);
    room.treasuryLine=room.log.length;
    room.log.push(state==='chaos'?'The treasury is empty. Order has collapsed.':'Order has been restored.');
  }
}
function wealthVictory(room,p){
  if(!isTreasury(room)||room.status!=='playing'||!p?.alive||p.coins<room.economyWinThreshold)return false;
  // Owed penalties remain actionable even when an independent transfer wins.
  if(room.challengeLosses?.length||room.settlingChallenge){room.pendingWealthWinnerId ||= p.id;return true;}
  discardSummonDraw(room);
  room.status='finished';room.winner=p.name;room.winType='economy';room.pending=null;
  room.mandatoryPurge=false;
  room.wealthVictoryEntry=`${p.name} wins by accumulating ${p.coins} coins!`;
  return true;
}
function finishWealthAnnouncement(room){
  if(room.wealthVictoryEntry){room.log.push(room.wealthVictoryEntry);room.wealthVictoryEntry=null;}
}
function treasuryWithdrawal(room,p,requested){
  const paid=isTreasury(room)?Math.min(requested,room.treasuryCoins):requested;
  if(isTreasury(room))changeTreasury(room,-paid);
  p.coins+=paid;
  wealthVictory(room,p);
  return paid;
}
function payToTreasury(room,p,amount){
  if(p.coins<amount)throw new Error('Insufficient coins for treasury payment');
  p.coins-=amount;changeTreasury(room,amount);
}
function transferCoins(room,from,to,amount){
  if(from.coins<amount)throw new Error('Insufficient coins for transfer');
  from.coins-=amount;to.coins+=amount;
  wealthVictory(room,to);
}
// Record the public result once, before Income, refunds or a change of season
// can obscure the exact amount. Declaration costs and Income stay separate.
function settleCoins(room,action,from,to,amount){
  if(!from)amount=treasuryWithdrawal(room,to,amount);
  else if(to)transferCoins(room,from,to,amount);
  else payToTreasury(room,from,amount);
  room.lastCoinAction={number:(room.lastCoinAction?.number||0)+1,turnNumber:room.turnNumber,action,fromId:from?.id??null,toId:to?.id??null,amount};
  noteEvent(room,'coins',room.lastCoinAction);
  return amount;
}
function beginTurn(room) {
  if(room.status!=='playing')return;
  const p=current(room);if(!p)return;
  // Monotonic turn identifier lets the client prompt once per compulsory turn,
  // including when reconnecting in the middle of a match.
  // Original seats stay fixed after elimination. A round advances only when
  // turn order wraps, even if the first seat no longer holds an influence.
  const seat=room.players.findIndex(other=>other.id===p.id);
  if(!room.roundNumber)room.roundNumber=1;
  else if(Number.isInteger(room.lastTurnSeat)&&seat<=room.lastTurnSeat)room.roundNumber++;
  room.lastTurnSeat=seat;
  room.turnNumber=(room.turnNumber||0)+1;
  const income=rules(room).income,historyStart=room.log.length;
  const amount=treasuryWithdrawal(room,p,income);
  logTransaction(room,!income?`${p.name} receives no Income in Winter.`:amount?`${p.name} receives ${amount} Income (now ${p.coins}).`:`${p.name} receives no Income because the treasury is empty.`);
  if(room.status!=='playing')finishWealthAnnouncement(room);
  else{
    room.mandatoryPurge=!isTreasury(room)&&p.coins>=10;
    if(room.mandatoryPurge)room.log.push(`${p.name} has 10 or more coins and must Purge this turn.`);
  }
  noteEvent(room,'income',{playerId:p.id,turnNumber:room.turnNumber,amount,lines:room.log.length-historyStart});
}
function treasuryInvariant(room){
  return !isTreasury(room)||room.treasuryCoins+room.players.reduce((sum,p)=>sum+(p.coins||0),0)===room.totalCoins;
}
function player(room,id) { return room.players.find(p=>p.id===id); }
function nextTurn(room) { const a=alive(room); if(a.length<2)return null; const idx=a.findIndex(p=>p.id===current(room)?.id); return a[(idx+1)%a.length]||null; }
// Public snapshots and player-private information
function publicLog(room){
  // Display-only compatibility for old saved games.
  return room.log.slice(-PUBLIC_LOG_LINES).map(line=>line
    .replace(/(claims Shrine Maiden and declares |collects \d+ coins? through )Divinate\.$/,'$1Divine.')
    .replace(/ claims Shrine Maiden \(Purify\)\.$/,` claims Shrine Maiden (${ROLES.shrineMaiden.counter}).`)
    .replace(/ uses Purify to block (?=.+’s Curse\.$)/,` uses ${ROLES.shrineMaiden.counter} to block `));
}
// A decision is shared by every seat and spectator. Only explicitly public
// scalar values and lists of identifiers may cross this boundary.
const decisionFields=['kind','decisionId','claimantId','targetId','action'];
const challengeFields=['stage','role','challengeDurationMs','challengeDeadline','passedBy','responseDecisionId'];
const publicFields={
  claim:[...challengeFields,'targetResponse','targetChallenged'],
  counterClaim:[...challengeFields,'counterRole'],
  counterOffer:['options','responseDecisionId'],
  lose:[...challengeFields,'challengerId','counterRole','wasCounter','targetChallenged','targetResponse',
    'loserId','lossAction','lossCause','lossCount','reason','after','finishTurnId','finishAfterLossId'],
  payment:['amount','finishTurnId'],
  deckChoice:['purpose','count','pick','options'],
  look:[],inspect:['canReorder'],summon:['stage'],winterSummon:[],renounce:[],
  gossip:['count','choosers'],information:['stage','hideCount'],informationShare:['stage']
};
function knownDecision(kind){return Object.hasOwn(publicFields,kind);}
function publicDecision(room){
  const q=room.pending;
  if(!q||!knownDecision(q.kind))return null;
  const out={};
  for(const key of [...decisionFields,...publicFields[q.kind]]){
    const value=q[key];
    if(value===null||['string','boolean','number'].includes(typeof value))out[key]=value;
    else if(['options','passedBy','choosers'].includes(key)&&Array.isArray(value))
      out[key]=value.filter(id=>typeof id==='string');
  }
  if(q.kind==='deckChoice'&&q.purpose==='proof'&&q.continuation){
    // The proved role is public. The slot and replacement remain private.
    const {role,challengerId}=q.continuation;
    if(typeof role==='string')out.provedRole=role;
    if(typeof challengerId==='string')out.challengerId=challengerId;
  }
  out.claimantName=player(room,out.claimantId)?.name;
  out.targetName=player(room,out.targetId)?.name;
  return out;
}
function visibleObservation(room,observation){
  const result=clone(observation);
  if(room.art&&observation.indices){
    result.art=observation.indices.map(slot=>room.art.hands[observation.playerId]?.[slot]);
  }
  return result;
}
function publicState(room) {
  return { code:room.code,shiki:!!room.shiki,seasons:!!room.seasons,season:season(room),rules:rules(room),cast:cast(room).slice(),handSize:handSize(room),
    ...(room.revealFactions?{factionPiles:{draw:counts(room.deck),discard:counts(room.discard)}}:{}),name:room.name||defaultRoomName(player(room,room.hostId)?.name||room.code),visibility:room.visibility==='public'?'public':'private',revision:room.revision||0,matchNumber:room.matchNumber||1,status:room.status,maxPlayers:room.maxPlayers??MAX_PLAYERS,revealFactions:room.revealFactions===true,treasuryMode:isTreasury(room),treasuryCoins:room.treasuryCoins,totalCoins:room.totalCoins,economyWinThreshold:room.economyWinThreshold,riot:isRiot(room),purgeCost:purgeCost(room),mandatoryPurge:room.mandatoryPurge===true,turnNumber:room.turnNumber||0,roundNumber:room.roundNumber||1,winType:room.winType||null,hostId:room.hostId,turnPlayerId:current(room)?.id||null,nextTurnPlayerId:nextTurn(room)?.id||null,
    challengeTimerEnabled:room.challengeTimerEnabled!==false,challengeDurationSeconds:room.challengeDurationSeconds??15,
    // Older Shiki matches were dealt 2 coins even with a custom two-influence hand.
    startingCoins:room.startingCoins??(room.status!=='lobby'&&room.shiki?2:startingEconomy(room).coins),
    treasuryCoinsPerPlayer:room.treasuryCoinsPerPlayer??startingEconomy(room).supplies[0],
    players:room.players.map(p=>({id:p.id,name:p.name,...(p.bot?{bot:true}:{}),coins:p.coins,alive:p.alive,ready:p.ready,connected:p.connected!==false,influenceCount:p.influences.length,...(room.status!=='lobby'&&room.revealFactions===true?{influenceFactions:p.influences.map(r=>faction(r))}: {})})),
    spectators:(room.spectators||[]).map(p=>({id:p.id,name:p.name,connected:p.connected!==false})),
    events:clone(room.events||[]),
    lastChallenge:room.lastChallenge?{...room.lastChallenge}:null,
    lastCoinAction:room.lastCoinAction?{...room.lastCoinAction}:null,
    challengeLosses:(room.challengeLosses||[]).map(q=>({kind:'lose',loserId:q.loserId,reason:q.reason,lossCause:q.lossCause,lossAction:q.lossAction,lossCount:q.lossCount||1,decisionId:q.decisionId})),
    pending:publicDecision(room),
    cardMoveNumber:room.cardMoveNumber||0,cardMoves:clone(room.cardMoves||[]),
    stateTransitionNumber:room.stateTransitionNumber||0,stateTransitions:clone(room.stateTransitions||[]),
    discardPile:{count:room.discard.length,topFaction:room.revealFactions===true&&room.discard.length?ROLES[room.discard.at(-1)]?.factionId||null:null},
    drawPile:{count:room.deck.length,topFaction:null,reshufflePending:room.deck.length===0&&room.discard.length>0},
    log:publicLog(room),revealedCards:clone(room.revealedCards||[]),sharedInvestigations:(room.sharedInvestigations||[]).map(o=>visibleObservation(room,o)),winner:room.winner,roles:Object.fromEntries(cast(room).map(k=>[k,ROLES[k]]).map(([k,v])=>[k,{factionId:v.factionId,name:v.name,jp:v.jp,faction:v.faction,action:v.action,actionJp:v.actionJp,effect:v.effect,effectJp:v.effectJp,counter:v.counter,counterJp:v.counterJp,counterEffect:v.counterEffect,counterEffectJp:v.counterEffectJp}])) };
}
function privateState(room,id) {
  const p=player(room,id);
  if(!p)return null;
  const pending=room.pending,loss=lossDecision(room,id);
  return {
    id:p.id,commandSequence:p.commandSequence||0,influences:clone(p.influences),intrigueVisibility:clone(p.intrigueVisibility||p.influences.map(()=>0)),
    coins:p.coins,alive:p.alive,investigated:p.lastInvestigation?visibleObservation(room,p.lastInvestigation):null,
    ...(room.art?{
      influenceArt:room.art.hands[id].slice(),
      privateInvestigationArt:Object.fromEntries(Object.entries(p.privateInvestigations||{}).map(([target,known])=>
        [target,Object.fromEntries(Object.keys(known).map(slot=>[slot,room.art.hands[target]?.[slot]]))])),
      ...(pending?.claimantId===id&&['inspect','winterSummon'].includes(pending.kind)?{privateDrawArt:room.art.drawn.slice()}:{}),
      ...(pending?.claimantId===id&&pending.kind==='summon'?{summonDrawnArt:room.art.drawn[0]}:{})
    }:{}),
    intelKnownBy:p.influences.map((role,slot)=>room.players.filter(other=>other.id!==id&&other.privateInvestigations?.[id]?.[slot]===role).map(other=>other.id)),
    lookId:p.lookId||0,privateInvestigations:clone(p.privateInvestigations||{}),intrigueEligibleTargets:intrigueEligibleTargets(room,id),
    privateDraw:pending?.claimantId===id&&['inspect','winterSummon'].includes(pending.kind)?clone(pending.drawnRoles):null,
    selectedSlots:loss?clone(loss.chosen||[]):pending?.kind==='winterSummon'&&pending.claimantId===id?clone(pending.chosen):
      pending?.kind==='gossip'&&pending.choosers.includes(id)?clone(pending.chosen[id]||[]):
      pending?.kind==='information'&&pending.targetId===id?clone(pending.hidden||[]):[],
    informationChoice:pending?.kind==='information'&&pending.targetId===id?{claimantName:player(room,pending.claimantId)?.name,stage:pending.stage,availableCoins:p.coins,influenceCount:p.influences.length,unknownIndices:clone(pending.unknownIndices||[]),maxHide:Math.min(p.coins,p.influences.length-rules(room).minimumShown)}:null,
    investigationShare:pending?.kind==='informationShare'&&pending.claimantId===id?{targetName:pending.targetName,roles:clone(pending.roles)}:null,
    summonDrawnRole:pending?.kind==='summon'&&pending.claimantId===id?pending.drawnRole||null:null,
  };
}
// Per-influence knowledge and Intrigue eligibility
function markInfluenceVisibility(target,indices,visibility) {
  target.intrigueVisibility ||= target.influences.map(()=>0);
  for(const i of indices) if(i>=0&&i<target.influences.length) target.intrigueVisibility[i]|=visibility;
}
// Only the replaced card becomes unknown. Other influence slots remain the same,
// including knowledge held by different investigators and public disclosures.
function invalidateInfluenceKnowledge(room,targetId,changedSlot) {
  const target=player(room,targetId);
  if(!target || !Number.isInteger(changedSlot)) return;
  target.intrigueVisibility ||= target.influences.map(()=>0);
  target.intrigueVisibility[changedSlot]=0;
  room.sharedInvestigations=(room.sharedInvestigations||[]).flatMap(observation=>{
    if(observation.playerId!==targetId)return[observation];
    const indices=[],roles=[];
    (observation.indices||[]).forEach((slot,i)=>{
      if(slot!==changedSlot){indices.push(slot);roles.push(observation.roles[i]);}
    });
    return indices.length?[{...observation,indices,roles}]:[];
  });
  for(const investigator of room.players){
    const known=investigator.privateInvestigations?.[targetId];
    if(known){delete known[changedSlot];if(!Object.keys(known).length)delete investigator.privateInvestigations[targetId];}
    if(investigator.lastInvestigation?.playerId===targetId){
      const remaining=investigator.privateInvestigations?.[targetId]||{};
      const indices=Object.keys(remaining).map(Number).sort((a,b)=>a-b);
      investigator.lastInvestigation=indices.length?{playerId:targetId,playerName:target.name,indices,roles:indices.map(i=>remaining[i])}:null;
    }
  }
}

// Looking at a card does not turn it face up. Every hidden card participates
// in the next Intrigue, including a card shown on an earlier turn.
function intrigueEligibleTargets(room,id) {
  return room.players.filter(t=>t.alive&&t.id!==id&&t.influences.length).map(t=>t.id);
}
function recordInvestigation(room,investigator,target,indices){
  // A new look supersedes the previous reveal. Closing a look is private,
  // even when a player reconnects or another command is in flight.
  investigator.lookId=(investigator.lookId||0)+1;
  investigator.privateInvestigations={};
  const known=investigator.privateInvestigations[target.id] ||= {};
  for(const i of indices) known[i]=target.influences[i];
  const knownIndices=Object.keys(known).map(Number).sort((a,b)=>a-b);
  investigator.lastInvestigation={playerId:target.id,playerName:target.name,indices:knownIndices,roles:knownIndices.map(i=>known[i])};
  markInfluenceVisibility(target,indices,1);
}
// Presentation metadata exposes only which physical slot was exchanged. Proof
// roles are already public; Summon exchanges never include either card identity.
function noteCardExchange(room,playerId,slot,reason,shownRole,shownArt){
  const move={number:(room.cardMoveNumber||0)+1,playerId,slot,reason};
  if(reason==='proof'||(reason==='renounce'&&!rules(room).privateRenounce))move.shownRole=shownRole;
  if(move.shownRole&&shownArt)move.shownArt=shownArt;
  room.cardMoveNumber=move.number;(room.cardMoves||=[]).push(move);
  if(room.cardMoves.length>24)room.cardMoves.splice(0,room.cardMoves.length-24);
}
function activeTurn(room,id) { return room.status==='playing' && current(room)?.id===id && !room.pending && !room.challengeLosses?.length; }
function performLoot(room,p,target) {
  if(!isRiot(room))return{ok:false,error:'Loot is only available during Riot.'};
  if(target.coins<1)return{ok:false,error:'Loot requires a target with at least 1 coin.'};
  const amount=Math.min(rules(room).loot,target.coins);
  settleCoins(room,'loot',target,p,amount);
  room.log.push(`${p.name} loots ${amount} coin${amount===1?'':'s'} from ${target.name} during Riot.`);
  if(room.status==='finished')finishWealthAnnouncement(room);
  else finishTurn(room,p.id);
  return{ok:true};
}
// Action declarations and challenge windows
function performAction(room,id,action,targetId) {
  const p=player(room,id);
  if(!p?.alive||room.status!=='playing'||!activeTurn(room,id))return{ok:false,error:'It is not your turn or another decision is pending.'};
  const needsTarget=requiresTarget(action);
  const target=needsTarget?player(room,targetId):null;
  if(needsTarget&&(!target?.alive||target.id===id))return{ok:false,error:'Choose an opponent who has not been eliminated.'};
  if(action==='loot')return performLoot(room,p,target);
  if(room.mandatoryPurge&&action!=='purge')return{ok:false,error:'You have 10 or more coins and must use Purge this turn.'};
  if(action==='tax'&&isRiot(room))return{ok:false,error:'Tax is unavailable while the treasury is empty.'};
  if(action==='extort' && target.coins<1)return{ok:false,error:'Extort requires a target with at least 1 coin.'};
  if(action==='curse'&&target.coins<CURSE_MIN_COINS)return{ok:false,error:'Curse requires a target with at least 5 coins.'};
  if (action==='earn') {
    if(isRiot(room))return{ok:false,error:'Earn becomes Loot during Riot.'};
    const amount=settleCoins(room,'earn',null,p,rules(room).earn);
    logTransaction(room,`${p.name} takes Earn (稼ぎ) and gains ${amount} coin${amount===1?'':'s'}.`);
    finishTurn(room,id);return{ok:true};
  }
  // Riot actions are distinct choices, not discounted versions of standard ones.
  // Keep their server IDs separate so stale/malicious clients cannot submit
  // Purge during Riot or Overthrow while the treasury has coins.
  if (action==='purge' || action==='overthrow') {
    const riot=isRiot(room), name=riot?'Overthrow':'Purge';
    if(riot && action!=='overthrow')return{ok:false,error:'Purge is replaced by Overthrow during Riot.'};
    if(!riot && action!=='purge')return{ok:false,error:'Overthrow is only available during Riot.'};
    const cost=purgeCost(room);
    if(p.coins<cost)return{ok:false,error:`${name} costs ${cost} coins.`};
    payToTreasury(room,p,cost);
    noteEvent(room,'attack',{playerId:id,targetId,action});
    logTransaction(room,`${p.name} uses ${name} against ${target.name}${riot?' during Riot ('+cost+' coins)':''}.`);
    requestLoss(room,{kind:'lose',claimantId:id,targetId,loserId:targetId,reason:name,lossAction:action,after:'finish'});return{ok:true};
  }
  if(!Object.hasOwn(ROLE_ACTIONS,action))return{ok:false,error:'Unknown action.'};
  const role=ROLE_ACTIONS[action];
  if(!cast(room).includes(role))return {ok:false,error:'This role is not in the match.'};
  const cost=rules(room).costs[action]||0;
  if(p.coins<cost)return {ok:false,error:`${ROLES[role].action} costs ${cost} coins.`};
  if(cost)payToTreasury(room,p,cost);
  room.pending={kind:'claim',claimantId:id,targetId:target?.id||null,action,role,targetResponse:'undecided',stage:'challenge',...challengeTiming(room)};
  noteEvent(room,'claim',{playerId:id,targetId:room.pending.targetId,action,role});
  logTransaction(room,`${p.name} claims ${ROLES[role].name} and declares ${ROLES[role].action}${target?' against '+target.name:''}.`);
  return {ok:true};
}
function challenge(room,id,now=Date.now()) {
  if(expireChallenge(room,now))return{ok:false,error:'The challenge window has expired.'};
  const q=room.pending; if(!q||!['claim','counterClaim'].includes(q.kind)||q.stage!=='challenge')return{ok:false,error:'There is no claim to challenge.'};
  const challenger=player(room,id); if(!challenger?.alive||id===q.claimantId)return{ok:false,error:'You cannot challenge your own claim.'};
  if((q.passedBy||[]).includes(id))return{ok:false,error:'You have already passed on this claim.'};
  if(room.challengeLosses?.length)return{ok:false,error:'An influence loss must be revealed first.'};
  if(q.kind==='claim'&&q.targetId===id)q.targetChallenged=true;
  const claimant=player(room,q.claimantId); const idx=claimant.influences.indexOf(q.role);
  q.wasCounter = q.kind==='counterClaim';
  // One decision can resolve the proof, losses and turn in a single snapshot.
  // Only the claim and its verdict are public, never the proof slot or draw.
  room.lastChallenge={number:(room.lastChallenge?.number||0)+1,challengerId:id,
    claimantId:q.claimantId,role:q.role,proved:idx!==-1,counter:q.wasCounter};
  if(room.art&&idx!==-1)room.lastChallenge.art=room.art.hands[claimant.id][idx];
  noteEvent(room,'challenge',room.lastChallenge);
  if(idx===-1) {
    // A failed Retaliate or False Trail bluff costs one influence
    // for the failed counter and one for the original Assassinate.
    // A third influence lets the player choose which two to lose.
    const failedAssassinateCounter=q.wasCounter && q.action==='assassinate';
    const failedCounterReason=`Failed ${ROLES[q.role].name} claim and Assassinate`;
    room.log.push(`${challenger.name} successfully challenges ${claimant.name}. ${claimant.name} ${failedAssassinateCounter&&claimant.influences.length===2?`loses both influences (${failedCounterReason}).`:'must lose an influence.'}`);
    q.kind='lose'; q.loserId=claimant.id;
    q.lossCause='bluff';
    if(failedAssassinateCounter)q.lossAction='assassinate';
    q.reason=failedAssassinateCounter?failedCounterReason:'Failed claim';
    q.after=failedAssassinateCounter?'finish':'cancel';
    if(failedAssassinateCounter){q.lossCount=2;q.finishTurnId=q.targetId;}
    q.challengerId=id;
    return requestLoss(room,q);
  }
  room.log.push(`${challenger.name}'s challenge fails. ${claimant.name} proves ${ROLES[q.role].name}.`);
  q.challengerId=id;
  // The last opponent's only influence is already owed. Settle the loss
  // normally (including Extort and Riot refunds) without drawing for the winner.
  if(challenger.influences.length===1&&alive(room).length===2)return afterProof(room,q);
  return startDraw(room,claimant,'proof',1,{slot:idx,continuation:q});
}
function afterProof(room,q){
    const challenger=player(room,q.challengerId),id=challenger.id;
    if(!challenger.alive){
      if(q.wasCounter)resolveCounter(room,q);else offerCounterOrResolve(room,q);
      return {ok:true};
    }
    q.kind='lose';q.loserId=challenger.id;q.lossCause='challenge';q.reason='Failed challenge';q.after='continue';q.challengerId=id;
    // An elimination target who unsuccessfully challenges a genuine claim
    // loses one influence for the failed challenge AND one to the attack.
    // With a third card, choose both losses before revealing either one.
    // A third-party challenger only pays the normal one-influence penalty.
    if(!q.wasCounter && ['assassinate','hireBlade'].includes(q.action) && q.targetId===id) {
      q.lossCount=2;
      q.after='finish';
      q.lossAction=q.action;
      q.reason=`Failed challenge and ${ROLES[q.role].action}`;
      if(challenger.influences.length===2)room.log.push(`${challenger.name} loses both influences: failed challenge and ${ROLES[q.role].action}.`);
    }
    // A failed challenge against a genuine Swordsman Retaliate costs the
    // attacking Assassin one influence for the challenge and another for
    // Retaliate. If both influences remain, resolve together automatically.
    if(q.wasCounter && q.counterRole==='swordsman' && q.action==='assassinate' && q.targetId===id) {
      q.lossCount=2;
      q.after='finish';
      q.finishTurnId=id;
      q.lossAction='hireGuard';
      q.reason='Failed challenge and Retaliate';
      if(challenger.influences.length===2)room.log.push(`${challenger.name} loses both influences: failed challenge and Swordsman Retaliate.`);
    }
    if(q.wasCounter && q.counterRole==='magistrate' && q.targetId===id && challenger.coins<rules(room).enforce){
      q.lossCount=2;
      q.after='finish';
      q.finishTurnId=id;
      q.lossAction='enforce';
      q.reason='Failed challenge and Magistrate Enforce';
      if(challenger.influences.length===2)room.log.push(`${challenger.name} cannot pay Enforce and must lose both influences.`);
    }

  // Only settled effects and unavoidable losses can accompany a manual penalty.
  // New counter/concealment/Summon choices wait for the public loss reveal.
  if(q.after==='continue'&&challenger.influences.length>(q.lossCount||1)&&parallelContinuation(room,q)){
    return continueAlongsidePenalty(room,q);
  }
  return requestLoss(room,q);
}
// Revealed losses precede new claims and discretionary information/draw choices.
function parallelContinuation(room,q){
  if(q.wasCounter)return ['lord','assassin','swordsman','kingpin','shrineMaiden'].includes(q.counterRole);
  if(['tax','hireBlade'].includes(q.action))return true;
  if(['extort','assassinate'].includes(q.action))return q.targetChallenged===true||q.targetResponse==='allow';
  return false; // Summon, Intrigue and an undecided target wait for the reveal.
}
function continueAlongsidePenalty(room,q){
  const debt={kind:'lose',loserId:q.loserId,reason:q.reason,lossCause:q.lossCause,lossAction:q.lossAction,lossCount:q.lossCount||1,parallel:true};
  (room.challengeLosses||=[]).push(debt);
  // Two still-unpaid penalties against the same two-card hand need no choice.
  const owed=room.challengeLosses.filter(x=>x.loserId===q.loserId).reduce((n,x)=>n+(x.lossCount||1),0);
  room.pending=null;
  if(owed>=player(room,q.loserId).influences.length){
    room.challengeLosses=room.challengeLosses.filter(x=>x.loserId!==q.loserId||x===debt);
    debt.lossCount=owed;
    room.pending=q;resolveLoss(room,debt);room.pending=null;
  }
  if(room.status!=='playing')return{ok:true};
  if(q.effectResolved)return finishTurn(room,q.wasCounter?q.targetId:q.claimantId);
  if(q.wasCounter)resolveCounter(room,q);else offerCounterOrResolve(room,q);
  return{ok:true};
}
// The main action decision and each challenge debt have stable independent IDs.
function lossDecision(room,id){
  if(room.pending?.kind==='lose'&&room.pending.loserId===id)return room.pending;
  return (room.challengeLosses||[]).find(q=>q.loserId===id)||null;
}
function passChallenge(room,id,now=Date.now()) {
  if(expireChallenge(room,now))return{ok:false,error:'The challenge window has expired.'};
  const q=room.pending;
  if(!q || !['claim','counterClaim'].includes(q.kind) || q.stage!=='challenge') return {ok:false,error:'There is no claim awaiting a challenge.'};
  if(!player(room,id)?.alive || id===q.claimantId) return {ok:false,error:'The claimant cannot pass their own challenge window.'};
  if((q.passedBy||[]).includes(id)) return {ok:false,error:'You have already passed on this claim.'};
  q.passedBy=q.passedBy||[]; if(!q.passedBy.includes(id)) q.passedBy.push(id);
  const eligible=alive(room).filter(p=>p.id!==q.claimantId);
  if(!eligible.every(p=>q.passedBy.includes(p.id))) { room.log.push(`${player(room,id).name} passes on challenging.`); return {ok:true}; }
  resolveUnchallengedClaim(room,q);
  return {ok:true};
}
function resolveUnchallengedClaim(room,q) {
  room.pending=null;
  if(q.kind==='counterClaim')return resolveCounter(room,q);
  if(!player(room,q.claimantId)?.alive)return finishTurn(room,q.claimantId);
  offerCounterOrResolve(room,q);
}
function expireChallenge(room,now=Date.now()) {
  const q=room.pending;
  if(room.status!=='playing'||!['claim','counterClaim'].includes(q?.kind)||q.stage!=='challenge'||!Number.isFinite(q.challengeDeadline)||now<q.challengeDeadline)return false;
  resolveUnchallengedClaim(room,q);
  return true;
}
// Counter offers and resolution
function counterOptions(room,action,target) {
  if(!target?.alive)return[];
  return (COUNTER_ROLES[action]||[]).filter(role=>cast(room).includes(role)&&(role!=='swordsman'||target.coins>=rules(room).costs.hireGuard));
}
// The target may close the original challenge for the whole table. Eligibility
// depends only on public state. Even a target holding no counter can bluff.
function earlyCounterOptions(room,target) {
  const q=room.pending;
  if(room.status!=='playing'||q?.kind!=='claim'||q.stage!=='challenge'||room.challengeLosses?.length||
    !target?.alive||q.targetId!==target.id||q.claimantId===target.id||q.passedBy?.includes(target.id)||
    q.targetChallenged||q.targetResponse==='allow')return [];
  return counterOptions(room,q.action,target);
}
function openCounter(room,id,now=Date.now()) {
  if(expireChallenge(room,now))return{ok:false,error:'The challenge window has expired.'};
  const options=earlyCounterOptions(room,player(room,id));
  if(!options.length)return{ok:false,error:'That counter is not available to you.'};
  return offerCounter(room,room.pending,options);
}
function offerCounter(room,q,options) {
  room.pending={kind:'counterOffer',claimantId:q.claimantId,targetId:q.targetId,action:q.action,options};
  room.log.push(`${player(room,q.targetId).name} may claim a counter ability.`);
  return {ok:true};
}
function offerCounterOrResolve(room,q) {
  const options=(q.targetChallenged||q.targetResponse==='allow')?[]:counterOptions(room,q.action,player(room,q.targetId));
  if(options.length)return offerCounter(room,q,options);
  resolveAction(room,q);
}
function exchangeGossip(room,original,target){
  const participants=[original,target],count=rules(room).gossip;
  const q={kind:'gossip',action:'gossip',claimantId:original.id,targetId:target.id,count,chosen:{},choosers:[]};
  for(const p of participants){
    const all=p.influences.map((_,i)=>i);
    q.chosen[p.id]=all.length<=count?all:[];
    if(all.length>count)q.choosers.push(p.id);
  }
  room.pending=q;
  if(!q.choosers.length)return finishGossip(room,q);
  return {ok:true};
}
// The turn and next income wait for each viewer. Keep the acknowledgement
// list private along with the actual roles, slots and per-player look IDs.
function awaitReturns(room,actor,target,action='intrigue'){
  const viewers=action==='gossip'?[actor.id,target.id]:[actor.id];
  room.pending={kind:'look',action,claimantId:actor.id,targetId:target.id,viewers};
  return {ok:true};
}
function finishGossip(room,q){
  const a=player(room,q.claimantId),b=player(room,q.targetId);
  recordInvestigation(room,a,b,q.chosen[b.id]);
  recordInvestigation(room,b,a,q.chosen[a.id]);
  noteEvent(room,'gossip',{playerId:b.id,targetId:a.id});
  room.log.push(`${b.name} uses Gossip with ${a.name}. Both players privately show their chosen influences.`);
  return awaitReturns(room,a,b,'gossip');
}
function offerPayment(room,action,actor,target,turnId){
  const amount=rules(room)[action];
  if(target.coins<amount){
    noteEvent(room,'counterEffect',{playerId:actor.id,targetId:target.id,action});
    room.log.push(`${actor.name} uses Enforce against ${target.name}’s Extort. ${target.name} cannot pay and must lose an influence.`);
    return requestLoss(room,{kind:'lose',claimantId:actor.id,targetId:target.id,loserId:target.id,reason:'Enforce',lossAction:'enforce',after:'finish',finishTurnId:turnId});
  }
  room.pending={kind:'payment',action,amount,claimantId:actor.id,targetId:target.id,finishTurnId:turnId};
  return {ok:true};
}
function choosePayment(room,id,pay){
  const q=room.pending,p=player(room,id);
  if(room.status!=='playing'||q?.kind!=='payment'||q.targetId!==id||!p?.alive||typeof pay!=='boolean')
    return {ok:false,error:'No payment choice is available.'};
  if(!pay)return requestLoss(room,{kind:'lose',claimantId:q.claimantId,loserId:id,targetId:id,after:'finish',finishTurnId:q.finishTurnId,lossAction:q.action,reason:q.action==='curse'?'Curse':'Enforce'});
  if(p.coins<q.amount)return {ok:false,error:'You cannot afford this payment.'};
  const recipient=q.action==='enforce'?player(room,q.claimantId):null;
  if(q.action==='enforce'&&!recipient?.alive)return {ok:false,error:'No payment choice is available.'};
  settleCoins(room,q.action,p,recipient,q.amount);
  if(recipient)room.log.push(`${recipient.name} uses Enforce against ${p.name}’s Extort. ${p.name} pays ${q.amount} coins to ${recipient.name}.`);
  else logTransaction(room,`${p.name} pays ${q.amount} coins to the treasury for Curse.`);
  return finishTurn(room,q.finishTurnId);
}
function resolveCounter(room,q) { const target=player(room,q.claimantId); const original=player(room,q.targetId);
  if(!target?.alive||!original?.alive)return finishTurn(room,q.targetId);
  if(q.counterRole==='courtesan' && q.action==='intrigue') {
    return exchangeGossip(room,original,target);
  }
  if(['lord','assassin','kingpin','shrineMaiden'].includes(q.counterRole)){
    const role=ROLES[q.counterRole],action=ROLES[ROLE_ACTIONS[q.action]].action;
    noteEvent(room,'block',{playerId:target.id,targetId:original.id,action:q.action,role:q.counterRole});
    room.log.push(`${target.name} uses ${role.counter} to block ${original.name}’s ${action}.`);
    return finishTurn(room,original.id);
  }
  if(q.counterRole==='swordsman') {
    noteEvent(room,'counterEffect',{playerId:target.id,targetId:original.id,action:'hireGuard'});
    room.log.push(`${target.name} uses Retaliate against ${original.name}’s Assassinate. ${original.name} must lose an influence.`);
    return requestLoss(room,{kind:'lose',claimantId:target.id,targetId:original.id,loserId:original.id,reason:'Retaliate',lossAction:'hireGuard',after:'finish',finishTurnId:original.id});
  }
  if(q.counterRole==='magistrate')return offerPayment(room,'enforce',target,original,original.id);
  if(q.counterRole==='abbot'){
    room.pending={kind:'renounce',claimantId:target.id,targetId:original.id,action:'renounce'};
    if(target.influences.length===1)return chooseCard(room,target.id,0);
    return {ok:true};
  }
}
function performDeferredAction(room,q) { resolveAction(room,{claimantId:q.claimantId,targetId:q.targetId,action:q.action}); return {ok:true}; }
function declineCounter(room,id,now=Date.now()){
  expireChallenge(room,now);
  const q=room.pending,target=player(room,id);
  if(room.status!=='playing'||!target?.alive||q?.targetId!==id)return{ok:false,error:'No counter is available to decline.'};
  if(q.kind==='counterOffer'){room.pending=null;return performDeferredAction(room,q);}
  return{ok:false,error:'No counter is available to decline.'};
}
function chooseCounterRole(room,id,role) {
  const q=room.pending,target=player(room,id);
  if(room.status!=='playing'||room.challengeLosses?.length||q?.kind!=='counterOffer'||q.targetId!==id||!counterOptions(room,q.action,target).includes(role))return{ok:false,error:'That counter is not available to you.'};
  if(role==='swordsman'){
    const cost=rules(room).costs.hireGuard;
    payToTreasury(room,target,cost);
    logTransaction(room,`${target.name} pays ${cost} coins to claim Retaliate.`);
  }
  room.pending={kind:'counterClaim',claimantId:id,targetId:q.claimantId,action:q.action,role,counterRole:role,stage:'challenge',...challengeTiming(room)};
  noteEvent(room,'counter',{playerId:id,targetId:q.claimantId,role,action:ROLES[role].counterId});
  room.log.push(`${target.name} claims ${ROLES[role].name} (${ROLES[role].counter}).`); return{ok:true};
}
// Influence loss, elimination and challenge continuation
function requestLoss(room,q) {
  const loser=player(room,q.loserId);
  if(!loser || !loser.influences.length) return {ok:false,error:'No influence remains to lose.'};
  let count=Math.max(1,Math.floor(q.lossCount||1));
  const owed=(room.challengeLosses||[]).filter(x=>x.loserId===q.loserId).reduce((n,x)=>n+(x.lossCount||1),0);
  if(owed&&loser.influences.length<=count+owed){
    room.challengeLosses=room.challengeLosses.filter(x=>x.loserId!==q.loserId);
    count+=owed;q.lossCount=count;
  }
  if(loser.influences.length<=count) {
    room.pending=q;
    resolveLoss(room,q);
  } else room.pending=q;
  return {ok:true};
}
// A repeated pick is not an undo. Only a deliberate deselect can clear a
// tentative slot, so duplicate packets can't change the player's intent.
function editSelection(q,slots,index,deselect){
  const at=slots.indexOf(index);
  const alreadySelected=at>=0;
  if(deselect!==alreadySelected)return false;
  if(deselect)slots.splice(at,1);
  else slots.push(index);
  // Gossip has two independent choosers sharing the same decision window.
  if(q.kind!=='gossip')delete q.decisionId;
  return true;
}
function loseInfluence(room,id,cardIndex,deselect=false) {
  const q=lossDecision(room,id); if(room.status!=='playing'||!q)return{ok:false,error:'You are not currently required to lose influence.'};
  const p=player(room,id); if(!p?.alive||p.influences.length<=1)return{ok:false,error:'Your final influence is lost automatically.'};
  if(!Number.isInteger(cardIndex)||cardIndex<0||cardIndex>=p.influences.length)return{ok:false,error:'Choose one of your own influences.'};
  if(q.lossCount>1){
    // Wait for the full choice before turning either card face up. All slots
    // refer to the original hand, even when two influences have the same role.
    const slots=q.chosen||[];
    if(!editSelection(q,slots,cardIndex,deselect))return {ok:false,error:'Choose one of your own influences.'};
    q.chosen=slots;
    if(slots.length<q.lossCount)return {ok:true};
    return resolveLoss(room,q,slots);
  }
  if(deselect)return {ok:false,error:'Choose one of your own influences.'};
  return resolveLoss(room,q,[cardIndex]);
}
function resolveLoss(room,q,slots) {
  const p=player(room,q.loserId); if(!p)return{ok:false,error:'Player not found.'};
  const lost=[];
  // The identity of an investigated card follows its slot, not its role name.
  // Invalidate other players' older observations after a card is removed,
  // while preserving disclosure status of the surviving influence.
  const oldVisibility=[...(p.intrigueVisibility||p.influences.map(()=>0))];
  // Automatic losses take the entire remaining hand. Manual choices refer
  // to the original slots, so an earlier removal must not shift a later pick.
  const remaining=p.influences.map((_,i)=>i);
  for(const slot of slots||remaining.slice()){
    const index=remaining.indexOf(slot);
    remaining.splice(index,1);
    const [card]=p.influences.splice(index,1);
    const art=room.art?.hands[p.id].splice(index,1)[0];
    oldVisibility.splice(index,1);
    for(const investigator of room.players){
      const known=investigator.privateInvestigations?.[p.id];
      if(!known)continue;
      const shifted={};
      for(const [slot,role] of Object.entries(known)){
        const n=Number(slot);
        if(n!==index)shifted[n>index?n-1:n]=role;
      }
      investigator.privateInvestigations[p.id]=shifted;
    }
    // Preserve knowledge of surviving copies, even when both cards share a role.
    for(const observation of [
      ...(room.sharedInvestigations||[]).filter(x=>x.playerId===p.id),
      ...room.players.map(x=>x.lastInvestigation).filter(x=>x?.playerId===p.id)
    ]){
      const next=[];
      (observation.indices||observation.roles.map((_,i)=>i)).forEach((slot,i)=>{
        if(slot!==index) next.push({slot:slot>index?slot-1:slot,role:observation.roles[i]});
      });
      observation.indices=next.map(x=>x.slot);
      observation.roles=next.map(x=>x.role);
    }
    (room.revealedCards ||= []).push({role:card,...(art?{art}:{}),playerId:p.id,playerName:p.name,lossCause:q.lossCause,lossAction:q.lossAction,reason:q.reason||'Influence lost'});lost.push(card);
  }
  p.intrigueVisibility=oldVisibility;
  room.sharedInvestigations=(room.sharedInvestigations||[]).filter(x=>x.playerId!==p.id||x.roles.length);
  for(const other of room.players){
    if(other.lastInvestigation?.playerId!==p.id)continue;
    const known=other.privateInvestigations?.[p.id]||{};
    const slots=Object.keys(known).map(Number).sort((a,b)=>a-b);
    other.lastInvestigation=slots.length?{playerId:p.id,playerName:p.name,indices:slots,roles:slots.map(i=>known[i])}:null;
  }
  noteEvent(room,'loss',{playerId:p.id,count:lost.length,first:room.revealedCards.length-lost.length,...(q.lossAction?{action:q.lossAction}:{})});
  const amount=lost.length===1?'an influence':p.influences.length?'two influences':'both influences';
  room.log.push(`${p.name} loses ${amount} (${lost.map(r=>ROLES[r].name).join(', ')}).`);
  if(!p.influences.length){
    p.alive=false;p.lastInvestigation=null;p.privateInvestigations={};
    alignTurn(room);
    room.challengeLosses=(room.challengeLosses||[]).filter(x=>x.loserId!==p.id);
    // A truthful Extort still takes coins after its target pays a failed
    // challenge penalty. Settle that transfer before refunding the rest of
    // an eliminated Treasury player's coins or deciding the match winner.
    if(q.after==='continue'&&!q.wasCounter&&q.action==='extort'&&q.targetId===p.id&&q.claimantId!==p.id&&!q.finishAfterLossId&&player(room,q.claimantId)?.alive){
      collectExtort(room,player(room,q.claimantId),p);q.actionResolved=true;
    }
    if(q.after==='cancel'&&q.wasCounter&&q.action==='extort'&&q.claimantId===p.id&&player(room,q.targetId)?.alive){collectExtort(room,player(room,q.targetId),p);q.actionResolved=true;q.finishTurnId=q.targetId;}
    if(p.coins){const returned=p.coins;payToTreasury(room,p,returned);logTransaction(room,`${p.name}'s ${returned} remaining coins return to the treasury.`);}
    noteEvent(room,'elimination',{playerId:p.id});
    room.log.push(`${p.name} has been eliminated.`);
  }
  if(q.parallel)room.challengeLosses=(room.challengeLosses||[]).filter(x=>x!==q);
  if(alive(room).length===1&&!room.challengeLosses?.length){discardSummonDraw(room);room.status='finished';room.winner=alive(room)[0].name;room.winType='elimination';room.wealthVictoryEntry=null;room.pendingWealthWinnerId=null;room.finishAfterChallengesId=null;room.pending=null;room.mandatoryPurge=false;room.log.push(`${room.winner} wins the game.`);return{ok:true};}
  if(q.parallel){
    if(!room.challengeLosses?.length&&!room.pending)return finishTurn(room,room.finishAfterChallengesId||current(room)?.id);
    return{ok:true};
  }
  return continueAfterLoss(room,q);
}
function continueAfterLoss(room,q) {
  const after=q.after; const claimant=player(room,q.claimantId); room.pending=null;
  // A departure can cancel the action without canceling an already owed
  // challenge penalty. Complete that penalty before advancing the turn.
  if(q.finishAfterLossId)return finishTurn(room,q.finishAfterLossId);
  if(q.actionResolved||q.effectResolved)return finishTurn(room,q.wasCounter?q.targetId:q.claimantId);
  if(after==='continue'&&claimant?.alive) { if(q.wasCounter) resolveCounter(room,q); else offerCounterOrResolve(room,q); }
  else if(after==='continue') finishTurn(room,q.wasCounter?q.targetId:q.claimantId);
  else if(after==='finish') finishTurn(room,q.finishTurnId || q.claimantId);
  else if(after==='cancel') { if(q.wasCounter) resolveAction(room,{claimantId:q.targetId,targetId:q.claimantId,action:q.action}); else finishTurn(room,q.claimantId); }
  return{ok:true};
}

// Action effects and Summon decisions
function resolveAction(room,q) {
  const p=player(room,q.claimantId), t=player(room,q.targetId); if(!p?.alive)return finishTurn(room,q.claimantId);
  // Elimination effects and investigations need a living target. Extort's
  // owed transfer is settled in resolveLoss before elimination refunds.
  if(q.targetId && !t?.alive){
    room.log.push(`${p.name}'s ${ROLES[ROLE_ACTIONS[q.action]]?.action||q.action} has no remaining target.`);
    return finishTurn(room,p.id);
  }
  if(q.action==='tax'){const collected=settleCoins(room,'tax',null,p,rules(room).tax);logTransaction(room,`${p.name} collects ${collected} coin${collected===1?'':'s'} through Tax.`);finishTurn(room,p.id);}
  if(q.action==='intrigue'){
    if(!t?.alive)return finishTurn(room,p.id);
    const unknown=t.influences.map((_,i)=>i);
    noteEvent(room,'investigate',{playerId:p.id,targetId:t.id});
    room.log.push(`${p.name} investigates ${t.name}.`);
    if(!t.coins||unknown.length<=rules(room).minimumShown){
      recordInvestigation(room,p,t,unknown);
      return awaitReturns(room,p,t);
    }
    room.pending={kind:'information',claimantId:p.id,targetId:t.id,action:'intrigue',stage:'choice',unknownIndices:unknown};
    return;
  }
  if(q.action==='curse')return offerPayment(room,'curse',p,t,p.id);
  if(q.action==='divinate'){
    const amount=settleCoins(room,'divinate',null,p,1);
    logTransaction(room,`${p.name} collects ${amount} coin${amount===1?'':'s'} through ${ROLES.shrineMaiden.action}.`);
    if(room.status==='finished')return finishTurn(room,p.id);
    return startDraw(room,p,'divinate',rules(room).divinate);
  }
  if(q.action==='hireBlade'){room.log.push(`${t.name} must lose an influence to ${ROLES.swordsman.action}.`);requestLoss(room,{kind:'lose',claimantId:p.id,targetId:t.id,loserId:t.id,reason:ROLES.swordsman.action,lossAction:q.action,after:'finish'});}
  if(q.action==='assassinate'){room.log.push(`${t.name} must lose an influence to the Assassinate action.`);requestLoss(room,{kind:'lose',claimantId:p.id,targetId:t.id,loserId:t.id,reason:'Assassinate',lossAction:q.action,after:'finish'});}
  if(q.action==='summon')return startDraw(room,p,'summon',rules(room).summon);
  if(q.action==='extort'){collectExtort(room,p,t);finishTurn(room,p.id);}
}
function collectExtort(room,claimant,target){
  const amount=Math.min(rules(room).extort,target.coins);settleCoins(room,'extort',target,claimant,amount);
  room.log.push(`${claimant.name} takes ${amount} coin${amount===1?'':'s'} from ${target.name} through Extort.`);
}
// Multi-card draws reserve the first card until the second deck is chosen.
// No private role is delivered until all picks are committed. A held proof
// or Renounce discard cannot be shuffled back into its own replacement.
function exchangeArt(room,id,slot){
  if(!room.art)return;
  const {hands,drawn,discard}=room.art;
  const shown=hands[id][slot];
  discard.push(shown);
  hands[id][slot]=drawn.shift();
  return shown;
}
function startDraw(room,p,purpose,count,extra={}){
  const q={kind:'deckChoice',claimantId:p.id,action:purpose,purpose,count,drawnRoles:[],...extra};
  return drawNext(room,q);
}
function drawNext(room,q,from){
  const p=player(room,q.claimantId);
  while(q.drawnRoles.length<q.count){
    refill(room);
    if(!room.deck.length)break;
    if(room.revealFactions){
      const piles=counts(room.deck);
      const options=FACTIONS.filter(f=>piles[f]>0);
      if(!from&&options.length>1){
        room.pending={...q,options,pick:q.drawnRoles.length+1};
        delete room.pending.decisionId;
        return {ok:true};
      }
      from=from||options[0];
    }
    q.drawnRoles.push(draw(room,from,room.art?.drawn));
    from=null;
  }
  const drawn=q.drawnRoles,first=drawn[0];
  room.pending=null;
  if(q.purpose==='draft'){
    p.influences.push(first);p.intrigueVisibility.push(0);
    if(room.art)room.art.hands[p.id].push(room.art.drawn.shift());
    continueDraft(room);return {ok:true};
  }
  if(q.purpose==='proof'||q.purpose==='renounce'){
    const shown=p.influences[q.slot];
    if(first){
      invalidateInfluenceKnowledge(room,p.id,q.slot);
      p.influences[q.slot]=first;
      room.discard.push(shown);
      const shownArt=exchangeArt(room,p.id,q.slot);
      noteCardExchange(room,p.id,q.slot,q.purpose,shown,shownArt);
    }
    if(q.purpose==='proof'){
      if(first)room.log.push(`${p.name} draws a replacement and discards the proved ${ROLES[shown].name}.`);
      return afterProof(room,q.continuation);
    }
    return finishTurn(room,q.targetId);
  }
  if(!first){
    room.log.push(`${p.name} cannot draw a card with Summon.`);
    return finishTurn(room,p.id);
  }
  if(q.purpose==='divinate'){
    room.pending={kind:'inspect',action:'divinate',claimantId:p.id,drawnRoles:drawn,
      canReorder:drawn.length===2&&(!room.revealFactions||faction(first)===faction(drawn[1]))};
  }else if(drawn.length===2){
    room.pending={kind:'winterSummon',action:'summon',claimantId:p.id,drawnRoles:drawn,chosen:[]};
    room.log.push(`${p.name} draws two cards with Summon.`);
  }else{
    room.pending={kind:'summon',action:'summon',claimantId:p.id,stage:'preview',drawnRole:first};
    room.log.push(`${p.name} draws a card with Summon.`);
  }
  return {ok:true};
}
function chooseDeck(room,id,from){
  const q=room.pending;
  if(room.status!=='playing'||q?.kind!=='deckChoice'||q.claimantId!==id||!q.options.includes(from))
    return {ok:false,error:'Choose an available deck.'};
  return drawNext(room,q,from);
}
function returnInspection(room,id,reverse=false){
  const q=room.pending;
  if(room.status!=='playing'||q?.kind!=='inspect'||q.claimantId!==id||typeof reverse!=='boolean'||(reverse&&!q.canReorder))
    return {ok:false,error:'Invalid inspection choice.'};
  room.deck.push(...(reverse?q.drawnRoles:q.drawnRoles.slice().reverse()));
  if(room.art){
    const prints=room.art.drawn.splice(0);
    room.art.deck.push(...(reverse?prints:prints.reverse()));
  }
  noteEvent(room,'returnInspection',{playerId:id});
  room.log.push(`${player(room,id).name} returns the inspected cards face down.`);
  return finishTurn(room,id);
}
function chooseCard(room,id,index,deselect=false){
  const q=room.pending,p=player(room,id);
  const invalid={ok:false,error:'Choose one of your own influences.'};
  if(room.status!=='playing'||!p?.alive||!Number.isInteger(index)||index<0)return invalid;
  const n=p.influences.length;
  if(q?.kind==='gossip'&&q.choosers.includes(id)&&index<n){
    if(!editSelection(q,q.chosen[id],index,deselect))return invalid;
    if(q.chosen[id].length===q.count)q.choosers=q.choosers.filter(x=>x!==id);
    if(!q.choosers.length)return finishGossip(room,q);
    return {ok:true};
  }
  if(q?.claimantId!==id)return invalid;
  if(q.kind==='renounce'&&index<n&&!deselect){
    const role=p.influences[index];
    const shown=rules(room).privateRenounce?{}:{role};
    if(shown.role&&room.art)shown.art=room.art.hands[id][index];
    noteEvent(room,'renounce',{playerId:id,...shown});
    room.log.push(rules(room).privateRenounce?`${p.name} uses Renounce and discards privately.`:
      `${p.name} uses Renounce and publicly discards ${ROLES[role].name}.`);
    return startDraw(room,p,'renounce',1,{slot:index,targetId:q.targetId});
  }
  if(q.kind!=='winterSummon'||index>=n+q.drawnRoles.length||!editSelection(q,q.chosen,index,deselect))return invalid;
  if(q.chosen.length<2)return {ok:true};
  // Apply the very same ordered slot selection to roles and prints.
  function exchange(hand,drawn,discard){
    const pool=[...hand,...drawn];
    const kept=drawn.filter((_,i)=>!q.chosen.includes(n+i));
    for(const i of q.chosen){
      discard.push(pool[i]);
      if(i<n)hand[i]=kept.shift();
    }
  }
  for(const i of q.chosen)if(i<n){
    invalidateInfluenceKnowledge(room,id,i);
    noteCardExchange(room,id,i,'summon');
  }
  exchange(p.influences,q.drawnRoles,room.discard);
  if(room.art)exchange(room.art.hands[id],room.art.drawn.splice(0),room.art.discard);
  noteEvent(room,'summonWinter',{playerId:p.id});
  room.log.push(`${p.name} discards two cards with Summon.`);
  return finishTurn(room,id);
}
function discardSummonDraw(room) {
  const q=room.pending;
  const inspected=q?.kind==='inspect'||q?.purpose==='divinate';
  if(q?.kind==='summon'&&q.drawnRole)room.discard.push(q.drawnRole);
  if(inspected)room.deck.push(...q.drawnRoles.slice().reverse());
  else if(q?.drawnRoles)room.discard.push(...q.drawnRoles);
  if(room.art){
    const prints=room.art.drawn.splice(0);
    if(inspected)room.art.deck.push(...prints.reverse());
    else room.art.discard.push(...prints);
  }
}
function chooseSummon(room,id,choice,cardIndex) {
  const q=room.pending;
  const p=player(room,id);
  if(room.status!=='playing'||q?.kind!=='summon'||q.claimantId!==id||!p?.alive)
    return{ok:false,error:'You do not have a Summon decision.'};
  if(q.stage==='preview'&&choice==='discard'){
    discardSummonDraw(room);
    noteEvent(room,'summonDiscard',{playerId:p.id});
    room.log.push(`${p.name} discards the card drawn with Summon.`);
    return finishTurn(room,id);
  }
  if(q.stage==='preview'&&choice==='replace'){
    if(!Number.isInteger(cardIndex)||cardIndex<0||cardIndex>=p.influences.length)
      return{ok:false,error:'Choose one of your own influences.'};
    room.discard.push(p.influences[cardIndex]);
    invalidateInfluenceKnowledge(room,id,cardIndex);
    p.influences[cardIndex]=q.drawnRole;
    exchangeArt(room,id,cardIndex);
    noteCardExchange(room,id,cardIndex,'summon');
    noteEvent(room,'summonReplace',{playerId:p.id});
    room.log.push(`${p.name} replaces an influence with Summon.`);
    return finishTurn(room,id);
  }
  return{ok:false,error:'That Summon choice is no longer available.'};
}

// Intrigue concealment and private information sharing
function chooseCounter(room,id,counter) {
  const q=room.pending;
  if(q?.kind==='counterOffer'||q?.kind==='claim') return chooseCounterRole(room,id,counter);
  if(!q||q.kind!=='information')return{ok:false,error:'No Intrigue response is available.'};
  const t=player(room,q.targetId);
  const investigator=player(room,q.claimantId);
  if(id!==q.targetId)return{ok:false,error:'Only the targeted player may respond.'};
  if(q.stage!=='choice')return{ok:false,error:'Your Intrigue response is already in progress.'};
  const n=q.unknownIndices.length;
  const amount={revealAll:0,keepOne:1,keepTwo:2,concealAll:n}[counter];
  if(!Number.isInteger(amount)||amount>n-rules(room).minimumShown||amount>t.coins)
    return {ok:false,error:'Invalid Intrigue response.'};
  if(amount){
    settleCoins(room,'intrigue',t,investigator,amount);
    room.log.push(`${t.name} pays ${amount} coin${amount===1?'':'s'} to ${investigator.name} to conceal information.`);
    if(room.status==='finished'||amount===n)return finishTurn(room,q.claimantId);
    q.stage='selectHidden';q.hideCount=amount;q.hidden=[];
    return {ok:true};
  }
  recordInvestigation(room,investigator,t,q.unknownIndices);
  noteEvent(room,'disclose',{playerId:t.id,targetId:investigator.id});
  room.log.push(`${t.name} declines to pay. All remaining influence is revealed privately to ${investigator.name}.`);
  return awaitReturns(room,investigator,t);
}
function revealIntrigue(room,id,cardIndex,deselect=false){
  const q=room.pending;
  if(room.status!=='playing'||!q||q.kind!=='information'||q.stage!=='selectHidden'||q.targetId!==id)return{ok:false,error:'You are not choosing an influence to keep hidden.'};
  const t=player(room,id),claimant=player(room,q.claimantId);
  if(!Number.isInteger(cardIndex)||cardIndex<0||cardIndex>=t.influences.length)return{ok:false,error:'Choose one of your influences to keep hidden.'};
  q.hidden??=[];
  if(!q.unknownIndices.includes(cardIndex)||!editSelection(q,q.hidden,cardIndex,deselect))return{ok:false,error:'Choose one of your own influences.'};
  if(q.hidden.length<(q.hideCount||1))return {ok:true};
  recordInvestigation(room,claimant,t,q.unknownIndices.filter(i=>!q.hidden.includes(i)));
  return awaitReturns(room,claimant,t);
}

// Old clients cannot turn a private look into authenticated public evidence.
function closeLook(room,id,lookId){
  const p=player(room,id);
  if(!p?.lastInvestigation||lookId!==(p.lookId||0))return {ok:false,error:'This decision is no longer available.'};
  p.privateInvestigations={};p.lastInvestigation=null;
  const q=room.pending;
  // Older saved games can have a private look from an already completed turn.
  if(q?.kind==='look'&&q.viewers.includes(id)){
    q.viewers=q.viewers.filter(viewer=>viewer!==id);
    if(!q.viewers.length)return finishTurn(room,q.claimantId);
  }
  return {ok:true};
}
function sharePrivateIntel(){return {ok:false,error:'Private influences cannot be shown publicly.'};}
function chooseIntrigueSharing(room,id,share){
  const q=room.pending;
  if(share||q?.kind!=='informationShare'||q.claimantId!==id)return sharePrivateIntel();
  return finishTurn(room,id);
}
// Turn advancement
function finishTurn(room,id) {
  if(room.status!=='playing'){finishWealthAnnouncement(room);return{ok:true};}
  room.pending=null;
  if(room.challengeLosses?.length){room.finishAfterChallengesId ||= id;return{ok:true};}
  id=room.finishAfterChallengesId||id;room.finishAfterChallengesId=null;
  if(room.pendingWealthWinnerId){const winner=player(room,room.pendingWealthWinnerId);room.pendingWealthWinnerId=null;if(wealthVictory(room,winner)){finishWealthAnnouncement(room);return{ok:true};}}
  const living=alive(room);
  if(living.length<=1){room.status='finished';room.winner=living[0]?.name||null;room.winType='elimination';return{ok:true};}
  // Use the original seating order even when a counter eliminated the active player.
  const seat=room.players.findIndex(p=>p.id===id);
  const next=[...room.players.slice(seat+1),...room.players.slice(0,seat+1)].find(p=>p.alive);
  room.turn=living.indexOf(next);
  beginTurn(room);
  return{ok:true};
}
function requestEndTurn(room,id) {
  if(room.status!=='playing')return{ok:false,error:'The match is not active.'};
  if(room.pending||room.challengeLosses?.length)return{ok:false,error:'A decision is still pending.'};
  if(current(room)?.id!==id)return{ok:false,error:'It is not your turn.'};
  return{ok:false,error:'Turns advance automatically after an action resolves.'};
}
// A player leaving an active match forfeits rather than blocking other seats.
// Lost influence stays public; the other players keep playing immediately.
// Room membership, forfeits and spectators
function forfeitPlayer(room,id){
 const quitter=player(room,id);
 if(!quitter || room.status!=='playing'||!quitter.alive)return{ok:false,error:'No active influence to forfeit.'};
 const previousAlive=alive(room),currentId=current(room)?.id;
 const pending=room.pending;
 const debts=room.challengeLosses||[];
 room.challengeLosses=debts.filter(q=>q.loserId!==id);
 const hadDebts=debts.length>0;
 const quittingCurrent=currentId===id;
 const from=previousAlive.findIndex(p=>p.id===id);
 for(const [i,role] of quitter.influences.entries()){
   const art=room.art?.hands[id][i];
   (room.revealedCards||=[]).push({role,...(art?{art}:{}),playerId:id,playerName:quitter.name,lossCause:'forfeit',reason:'Forfeit'});
 }
 if(room.art)room.art.hands[id]=[];
 quitter.influences=[];quitter.intrigueVisibility=[];quitter.alive=false;
 quitter.lastInvestigation=null;quitter.privateInvestigations={};
 for(const other of room.players){
   if(other.privateInvestigations)delete other.privateInvestigations[id];
   if(other.lastInvestigation?.playerId===id)other.lastInvestigation=null;
 }
 if(quitter.coins){const returned=quitter.coins;payToTreasury(room,quitter,returned);logTransaction(room,`${quitter.name}'s ${returned} coins return to the treasury.`);}
 room.log.push(`${quitter.name} forfeits the match and loses all remaining influences.`);
 noteEvent(room,'elimination',{playerId:id});
 room.log.push(`${quitter.name} has been eliminated.`);
 const survivors=alive(room);
 if(survivors.length<=1){
  discardSummonDraw(room);
  room.pending=null;room.challengeLosses=[];room.finishAfterChallengesId=null;room.pendingWealthWinnerId=null;room.status='finished';room.winner=survivors[0]?.name||null;room.winType='elimination';room.mandatoryPurge=false;
  if(room.winner)room.log.push(`${room.winner} wins the game.`);
  return{ok:true};
 }
 if(pending?.purpose==='draft'){
   room.pending=null;continueDraft(room);return {ok:true};
 }
 // Restore the index of the current player after removing an earlier seat.
 if(!quittingCurrent)room.turn=survivors.findIndex(p=>p.id===currentId);
 // Once proved, the exchange and challenge penalty still stand if the
 // original attacker leaves while their counter is being replaced.
 if(pending?.purpose==='proof'&&pending.continuation.wasCounter&&quittingCurrent){
   room.turn=survivors.findIndex(p=>p.id===pending.claimantId);
   return {ok:true};
 }
 if(pending?.purpose==='proof'&&pending.claimantId===id){
   const q=pending.continuation,challenger=player(room,q.challengerId);
   const actor=q.wasCounter?q.targetId:q.claimantId;
   room.pending=null;
   if(quittingCurrent)room.turn=from%survivors.length;
   if(challenger?.alive)return requestLoss(room,{kind:'lose',claimantId:actor,loserId:challenger.id,reason:'Failed challenge',lossCause:'challenge',after:'finish',finishTurnId:actor});
   return finishTurn(room,actor);
 }
 if(pending?.kind==='lose'){
   if(pending.loserId===id){
     // Forfeiting satisfies this player's penalty. Other participants still
     // receive the normal action/counter continuation, where applicable.
     continueAfterLoss(room,pending);
   }else{
     // Never erase another player's established penalty when a claimant or
     // target departs. Its eventual selection finishes the canceled action.
     if(quittingCurrent||pending.claimantId===id||pending.targetId===id)pending.finishAfterLossId ||= currentId;
     if(quittingCurrent){
       const next=[...previousAlive.slice(from+1),...previousAlive.slice(0,from)].find(p=>p.alive);
       room.turn=survivors.findIndex(p=>p.id===next.id);
     }
   }
 }else if(quittingCurrent){
   discardSummonDraw(room);
   room.pending=null;finishTurn(room,currentId);
 }else if(pending && (pending.claimantId===id||pending.targetId===id||pending.loserId===id)){
   // A now-absent participant must not leave an unresolved response behind.
   discardSummonDraw(room);room.pending=null;finishTurn(room,currentId);
 }else if(pending && ['claim','counterClaim'].includes(pending.kind)){
   // The player is no longer eligible to challenge; resolve if everyone
   // remaining has already passed on the current claim.
   const others=survivors.filter(p=>p.id!==pending.claimantId);
   if(others.every(p=>(pending.passedBy||[]).includes(p.id))){
     resolveUnchallengedClaim(room,pending);
   }
 }else if(hadDebts&&!pending&&!room.challengeLosses.length){
   finishTurn(room,room.finishAfterChallengesId||currentId);
 }
 return{ok:true};
}
function removeLobbyPlayer(room,requesterId,targetId){
 if(room.status!=='lobby')return{ok:false,error:'Players can only be removed during room setup.'};
 if(room.hostId!==requesterId)return{ok:false,error:'Only the host can remove players.'};
 if(requesterId===targetId)return{ok:false,error:'The host cannot kick themselves.'};
 const index=room.players.findIndex(p=>p.id===targetId);
 if(index<0)return{ok:false,error:'That player is not in the lobby.'};
 const [removed]=room.players.splice(index,1);
 room.log.push(`${removed.name} was removed from the lobby by the host.`);
 return{ok:true,removed};
}
function addSpectator(room, id, name) {
  const clean=String(name||'').trim().slice(0,18);
  if(!clean)return{ok:false,error:'Enter a nickname.'};
  if(room.players.some(p=>p.name.toLowerCase()===clean.toLowerCase())||(room.spectators||[]).some(p=>p.name.toLowerCase()===clean.toLowerCase()))return{ok:false,error:'That nickname is already in use.'};
  room.spectators ||= []; room.spectators.push({id,name:clean,connected:true}); room.log.push(`${clean} joined as a spectator.`); return{ok:true};
}
function cardInput(you,cardIndex){
  return you.selectedSlots?.includes(cardIndex)?{cardIndex,deselect:true}:{cardIndex};
}
// Map confirmed board packets to the same operations in both match runners.
const commands={
    closeLook:(r,id,d)=>closeLook(r,id,d.lookId),
    chooseDeck:(r,id,d)=>chooseDeck(r,id,d.faction),
    chooseCard:(r,id,d)=>chooseCard(r,id,d.cardIndex,d.deselect),
    choosePayment:(r,id,d)=>choosePayment(r,id,d.pay),
    returnInspection:(r,id,d)=>returnInspection(r,id,d.reverse),
    action:(r,id,d)=>performAction(r,id,d.action,d.targetId),
    openCounter:(r,id,d,now)=>openCounter(r,id,now),
    passChallenge:(r,id,d,now)=>passChallenge(r,id,now),challenge:(r,id,d,now)=>challenge(r,id,now),
    loseInfluence:(r,id,d)=>loseInfluence(r,id,d.cardIndex,d.deselect),
    declineCounter:(r,id,d,now)=>declineCounter(r,id,now),
    counter:(r,id,d)=>chooseCounter(r,id,d.counter),summonChoice:(r,id,d)=>chooseSummon(r,id,d.choice,d.cardIndex),
    intrigueReveal:(r,id,d)=>revealIntrigue(r,id,d.cardIndex,d.deselect),intrigueSharing:(r,id,d)=>chooseIntrigueSharing(r,id,d.share,d.indices),
    sharePrivateIntel:(r,id,d)=>sharePrivateIntel(r,id,d.targetId,d.slot),endTurn:(r,id)=>requestEndTurn(r,id)
  };
const api={commands,cardInput,MAX_PLAYERS,BASE_ROLES,ROLE_COPIES,CURSE_MIN_COINS,PUBLIC_LOG_LINES,isSolo,defaultRoomName,startingEconomy,lobbySupply,wealthShortfall,SHIKI_PAIRS,rolesInPlay,validShikiCast,counterOptions,earlyCounterOptions,openCounter,requiresTarget,configureShiki,rules,closeLook,choosePayment,chooseDeck,chooseCard,returnInspection,configureMaxPlayers,lossDecision,alignTurn,beginTurn,configureChallengeTimer,configureTreasuryMode,expireChallenge,ROLES,createGame,knownDecision,publicState,privateState,startGame,assignCardArt,treasuryInvariant,performAction,challenge,passChallenge,loseInfluence,chooseCounter,declineCounter,chooseSummon,revealIntrigue,chooseIntrigueSharing,sharePrivateIntel,finishTurn,requestEndTurn,performDeferredAction,addSpectator,forfeitPlayer,removeLobbyPlayer};

if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.URAMAKU_GAME=api;
})(typeof window!=='undefined'?window:null);
