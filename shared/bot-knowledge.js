/* One observer per seat. Inputs are the public snapshot and that seat's
   private snapshot, including the cards the player actually got to inspect. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const game=node?require('./game'):root.URAMAKU_GAME;
const copies=game.ROLE_COPIES;
const count=(list,role)=>list.filter(id=>id===role).length;
const deckFor=(room,role)=>room.revealFactions?game.ROLES[role].factionId:'standard';

// Losing a different, face-up influence doesn't explain away an earlier
// Intimidate or Enforce. An unseen exchange could have removed either one.
function handChanged(player,shown){
  player.claims={};
  for(const role of Object.keys(player.defenses)){
    if(!shown||shown.includes(role)||!['kingpin','magistrate'].includes(role))delete player.defenses[role];
  }
}

function observe(memory,room,you){
  const events=room.events||[],key=JSON.stringify([room.code,room.matchNumber,you.id]);
  if(memory.key!==key||memory.event>(events.at(-1)?.id||0)||memory.turn>room.turnNumber||
     events[0]?.id>memory.event+1){
    Object.assign(memory,{key,event:0,move:0,turn:0,players:new Map(),publicDiscards:[],
      privateDiscards:[],inspected:[],seenBy:[],previous:null});
  }
  const previous=memory.previous;
  const fresh=events.filter(e=>e.id>memory.event);
  const moves=(room.cardMoves||[]).filter(m=>m.number>memory.move);
  const recycled=fresh.some(e=>e.type==='shuffle');
  const piles=room.factionPiles?.draw||{standard:room.drawPile.count};
  for(const p of room.players)if(!memory.players.has(p.id)){
    memory.players.set(p.id,{known:{},claims:{},defenses:{},absent:new Set(),bluffs:0,proofs:0,challenges:0});
  }
  // No proof or discard remains unavailable after a shuffle. If observation
  // begins mid-match, never assume an old exchange is still in the discard.
  if(recycled){memory.publicDiscards=[];memory.privateDiscards=[];}
  if(previous){
    memory.inspected=memory.inspected.filter(role=>{
      const pile=deckFor(room,role);
      return !recycled&&piles[pile]===previous.piles[pile];
    });
  }
  for(const event of fresh){
    const player=memory.players.get(event.playerId);
    if(event.type==='claim'||event.type==='counter'){
      player.claims[event.role]=(player.claims[event.role]||0)+1;
      // Count defensive uses separately from action claims. By the
      // next action a challenge will have caused a loss or a replacement,
      // clearing this evidence. Only uncontested counters accumulate.
      if(event.type==='counter')player.defenses[event.role]=(player.defenses[event.role]||0)+1;
    }else if(event.type==='challenge'){
      const speaker=memory.players.get(event.claimantId);
      memory.players.get(event.challengerId).challenges++;
      if(event.proved)speaker.proofs++;
      else{speaker.bluffs++;speaker.absent.add(event.role);delete speaker.defenses[event.role];}
    }else if(event.type==='loss'||event.type==='elimination'){
      // Surviving slots may have shifted. The current private snapshot below
      // supplies any observations the rules engine can still confirm.
      player.known={};
      const lost=event.type==='loss'&&Number.isInteger(event.first)?
        room.revealedCards.slice(event.first,event.first+event.count):[];
      handChanged(player,lost.length===event.count?lost.map(card=>card.role):null);
      if(event.playerId===you.id)memory.seenBy=[];
    }else if(event.type==='returnInspection'&&event.playerId===you.id&&previous?.kind==='inspect'){
      memory.inspected=previous.draw;
    }
  }
  for(const move of moves){
    const player=memory.players.get(move.playerId);
    delete player.known[move.slot];
    if(move.playerId===you.id)delete memory.seenBy[move.slot];
    handChanged(player,move.shownRole?[move.shownRole]:null);
    player.absent.clear();
    if(!previous&&(recycled||events[0]?.id>1))continue;
    if(move.shownRole)memory.publicDiscards.push(move.shownRole);
    else if(move.reason==='renounce'&&move.playerId===you.id&&previous?.hand[move.slot]){
      memory.privateDiscards.push(previous.hand[move.slot]);
    }
  }
  // Compare only this seat's hand and private draw. This also accounts for
  // duplicate roles and either selection order in Winter Summon.
  if(previous&&fresh.some(e=>e.playerId===you.id&&['summonWinter','summonDiscard','summonReplace'].includes(e.type))){
    const left=[...previous.hand,...previous.draw];
    for(const role of you.influences){
      const index=left.indexOf(role);
      if(index>=0)left.splice(index,1);
    }
    if(previous.draw.length)memory.privateDiscards.push(...left);
  }
  if(memory.publicDiscards.length+memory.privateDiscards.length>room.discardPile.count){
    memory.publicDiscards=[];memory.privateDiscards=[];
  }
  for(const [id,slots] of Object.entries(you.privateInvestigations||{})){
    const target=memory.players.get(id);
    if(target)Object.assign(target.known,slots);
  }
  for(const [slot,ids] of (you.intelKnownBy||[]).entries()){
    const known=memory.seenBy[slot]??=new Set();
    for(const id of ids)known.add(id);
  }
  memory.event=events.at(-1)?.id||0;
  memory.turn=room.turnNumber;
  memory.move=room.cardMoveNumber||0;
  memory.previous={kind:room.pending?.kind,piles:{...piles},hand:you.influences.slice(),
    draw:you.privateDraw?.slice()||(you.summonDrawnRole?[you.summonDrawnRole]:[])};
  return memory;
}

function evidence(room,you,memory={}){
  observe(memory,room,you);
  const roles=game.rolesInPlay(room),faction=role=>deckFor(room,role);
  const visible=room.revealedCards.map(c=>c.role).concat(memory.publicDiscards);
  const hands=new Map(room.players.map(p=>[p.id,{...memory.players.get(p.id).known}]));
  const publicSlots=new Map();
  for(const item of room.sharedInvestigations||[]){
    const slots=publicSlots.get(item.playerId)||{};
    item.roles.forEach((role,i)=>{slots[item.indices?.[i]??i]=role;});
    publicSlots.set(item.playerId,slots);
  }
  for(const [id,slots] of publicSlots){
    visible.push(...Object.values(slots));
    Object.assign(hands.get(id),slots);
  }
  const privateHand=you.influences.filter((_,slot)=>!publicSlots.get(you.id)?.[slot]);
  const accounted=visible.concat(privateHand,memory.inspected,memory.privateDiscards,memory.previous.draw);
  for(const [id,slots] of hands)if(id!==you.id){
    for(const [i,role] of Object.entries(slots))if(!publicSlots.get(id)?.[i])accounted.push(role);
  }
  const unseen=Object.fromEntries(roles.map(role=>[role,Math.max(0,copies-count(accounted,role))]));
  const pool={};
  for(const role of roles)pool[faction(role)]=(pool[faction(role)]||0)+unseen[role];
  const history=id=>memory.players.get(id);
  const fits=(p,i,role)=>!room.revealFactions||!p.influenceFactions?.[i]||p.influenceFactions[i]===faction(role);
  function probability(p,role){
    if(!p?.alive||!roles.includes(role))return 0;
    if(p.id===you.id)return Number(you.influences.includes(role));
    const known=hands.get(p.id);
    if(Object.values(known).includes(role))return 1;
    if(!unseen[role]||history(p.id).absent.has(role))return 0;
    // Chance of at least one copy in compatible unknown slots, sampling
    // without replacement. Claims affect judgment, never the physical count.
    let miss=1,left=pool[faction(role)];
    for(let i=0;i<p.influenceCount&&left>0;i++)if(!known[i]&&fits(p,i,role)){
      miss*=Math.max(0,1-unseen[role]/left--);
    }
    return 1-miss;
  }
  function canClaim(role,desperate=false){
    if(!roles.includes(role))return false;
    if(you.influences.includes(role))return true;
    const me=room.players.find(p=>p.id===you.id);
    if(count(visible,role)>=copies||history(you.id).absent.has(role))return false;
    const plausible=you.influences.map((_,i)=>i).filter(i=>fits(me,i,role)&&!publicSlots.get(you.id)?.[i]);
    if(!plausible.length)return false;
    // A living investigator who saw every compatible slot can disprove it.
    return desperate||!room.players.some(p=>p.alive&&p.id!==you.id&&plausible.every(i=>memory.seenBy[i]?.has(p.id)));
  }
  return {probability,canClaim,history,unseen,known:id=>Object.values(hands.get(id)||{}),
    publicCopies:role=>count(visible,role)};
}
const api={observe,evidence};
if(node)module.exports=api;else root.URAMAKU_BOT_KNOWLEDGE=api;
})(typeof window!=='undefined'?window:null);
