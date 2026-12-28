/* Policy for a single seat. No access to a server room, a deck or any other
   seat's private snapshot. Rules determine legality, preferences break ties. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const game=node?require('./game'):root.URAMAKU_GAME;
const knowledge=node?require('./bot-knowledge'):root.URAMAKU_BOT_KNOWLEDGE;
const profiles={
  Mei:  {direct:1.85,observer:.85,defense:1.55,attack:.4,bluff:4.2,information:.6,threat:.85,noise:3.1},
  Akira:{direct:1.15,observer:1.1,defense:1.1,attack:2.5,bluff:4.1,information:0,threat:.8,noise:3.5},
  Sora: {direct:.69,observer:.63,defense:.8,attack:0,bluff:6.5,information:1.6,threat:1.4,noise:2},
  Ren:  {direct:1,observer:1,defense:1,attack:.5,bluff:5,information:.5,threat:1,noise:2.3}
};
const clamp=x=>Math.max(0,Math.min(1,x));
const attacks=['assassinate','hireBlade'];
const attack=action=>attacks.includes(action);
const scoreBest=(list,score)=>list.map(value=>({value,score:score(value)})).sort((a,b)=>b.score-a.score)[0]?.value;

// A wrap in the original seat order advances the season, even after a loss.
function forecast(room,target,coins=target.coins,treasury=room.treasuryCoins,lootable){
  const index=id=>room.players.findIndex(p=>p.id===id);
  const current=index(room.turnPlayerId),seat=index(target.id);
  const roundAt=i=>room.roundNumber+Number(i<=current);
  const rulesAt=i=>game.rules({seasons:room.seasons,roundNumber:roundAt(i)});
  const rules=rulesAt(seat);
  // Reserve Income in seat order. The last treasury coin cannot fund every
  // rival's next turn. Don't predict any voluntary spending in between.
  if(room.treasuryMode&&current>=0&&seat>=0){
    for(let i=(current+1)%room.players.length;i!==seat&&treasury>0;i=(i+1)%room.players.length){
      if(room.players[i].alive)treasury=Math.max(0,treasury-rulesAt(i).income);
    }
  }
  if(room.treasuryMode&&lootable==null&&treasury<=rules.income){
    lootable=Math.max(0,...room.players.filter(p=>p.alive&&p.id!==target.id).map(p=>p.coins));
  }
  return {roundNumber:roundAt(seat),...budget(room,rules,coins,treasury,lootable)};
}

// Only guaranteed Income and unchallengeable actions count in a race.
// A treasury emptied by Income changes both the action and its price.
function budget(room,rules,coins,treasury,lootable){
  const limited=room.treasuryMode;
  const income=limited?Math.min(treasury,rules.income):rules.income;
  const bank=limited?treasury-income:null;
  const loot=bank===0;
  const safeGain=loot?Math.min(rules.loot,lootable):limited?Math.min(bank,rules.earn):rules.earn;
  const total=coins+income;
  return {rules,coins:total,bank,loot,safeGain,purge:total>=(loot?rules.costs.overthrow:rules.costs.purge),
    wealth:limited&&total>=room.economyWinThreshold,canWin:limited&&total+safeGain>=room.economyWinThreshold};
}

function decide(room,you,random=Math.random,memory={}){
  const me=room.players.find(p=>p.id===you.id);
  const others=room.players.filter(p=>p.alive&&p.id!==you.id);
  const {rules,mandatoryPurge,riot,treasuryMode,economyWinThreshold:goal,pending:q}=room;
  const held=you.influences,last=held.length===1,duel=others.length===1;
  const style=Object.hasOwn(profiles,me.name)?profiles[me.name]:profiles.Ren;
  const facts=knowledge.evidence(room,you,memory);
  const cast=game.rolesInPlay(room);
  const gain=n=>treasuryMode?Math.min(room.treasuryCoins,n):n;
  const win=(p,n)=>treasuryMode&&p.coins+n>=goal;
  const counterRoles=(action,target)=>game.counterOptions(room,action,target);
  const live=id=>room.players.find(p=>p.id===id);
  const handValue=role=>{
    switch(role){
      case 'lord':return gain(rules.tax)>gain(rules.earn)?5:2;
      case 'assassin':return 6+style.attack;
      case 'swordsman':return you.coins>=rules.costs.hireGuard?6:3;
      case 'kingpin':return rules.extort+3;
      case 'magistrate':return 3+rules.summon;
      case 'shrineMaiden':return 2+rules.divinate;
      case 'abbot':return others.some(p=>p.coins>=game.CURSE_MIN_COINS)?4:2;
      default:return 2+style.information;
    }
  };
  function slot(cards=held,keep=false){
    const selected=you.selectedSlots||[];
    const selectable=you.informationChoice?.unknownIndices||cards.map((_,i)=>i);
    const slots=selectable.filter(i=>!selected.includes(i));
    return scoreBest(slots,i=>{
      const duplicate=slots.some(j=>j!==i&&cards[j]===cards[i]);
      const value=handValue(cards[i])-(duplicate?4:0)-(you.intelKnownBy?.[i]?.length?1:0);
      return (keep?value:-value)+random();
    });
  }
  if(game.lossDecision(room,you.id))return ['loseInfluence',slot()];

  // Compare seats before applying personality. A spare influence is worth
  // roughly as much as having a guaranteed attack on the next turn.
  function threat(p){
    const future=forecast(room,p);
    const costs=future.rules.costs;
    const ready=future.purge?2.5:!cast.includes('assassin')?0:
      future.coins>=costs.hireBlade?1.6:future.coins>=costs.assassinate?1:0;
    const wealth=treasuryMode?3*future.coins/goal+(future.wealth?9:future.canWin?6:goal-future.coins<=2?2:0):0;
    const soon=p.id===room.nextTurnPlayerId&&ready ? .5:0;
    return 2.4*(p.influenceCount-1)+ready+wealth+soon;
  }
  // Claims are evidence of intent, not confirmed cards. Past bluffs and
  // claiming more distinct roles than available slots weaken credibility.
  function credibility(p,role){
    const prior=facts.probability(p,role);
    if(prior===0||prior===1)return prior;
    const seen=facts.history(p.id);
    const excess=Math.max(0,Object.keys(seen.claims).length-p.influenceCount);
    const repeat=Math.max(0,(seen.claims[role]||0)-1);
    let bluffRate=.16+.09*excess+.1*seen.bluffs/(1+seen.proofs);
    if(me.name==='Mei')bluffRate+=.065*Math.min(3,repeat);
    if(q?.kind==='counterClaim'&&p.influenceCount===1&&q.action==='assassinate')bluffRate+=.28;
    return prior/(prior+(1-prior)*bluffRate);
  }
  function gainFromClaim(target){
    if(q.kind==='counterClaim')return q.role==='magistrate'&&target.coins>=rules.enforce?rules.enforce:0;
    if(q.action==='tax')return gain(rules.tax);
    if(q.action==='divinate')return gain(1);
    if(q.action==='extort')return Math.min(target.coins,rules.extort);
    return 0;
  }
  // During a claim, compare both next turns with and without the transfer.
  // Let a theft through if we can still finish first without a bluff.
  function economicStakes(amount){
    if(!amount)return;
    const rival=live(q.claimantId);
    if(win(rival,amount))return 'defend';
    if(!last||!duel)return;
    const theft=q.action==='extort';
    const balance=you.coins-(theft?amount:0);
    const bank=treasuryMode&&!theft?room.treasuryCoins-amount:room.treasuryCoins;
    const ours=forecast(room,me,balance,bank,rival.coins+amount);
    const final=rival.influenceCount===1;
    if(ours.canWin||final&&ours.purge)return 'finish';
    const strike=game.ROLES[held[0]].actionId;
    const price=ours.rules.costs[strike];
    const realAttack=final&&attack(strike);
    if(realAttack&&ours.coins>=price){
      const counters=game.counterOptions({...room,roundNumber:ours.roundNumber},strike,{...rival,coins:rival.coins+amount});
      if(!counters.some(role=>facts.probability(rival,role)>0))return 'finish';
    }
    const theirs=forecast(room,rival,rival.coins+amount,bank,balance);
    if(theirs.canWin||theirs.purge)return 'defend';
    if(!theft)return;
    const before=forecast(room,me);
    if(before.canWin||final&&before.purge)return 'defend';
    // Repeated theft can keep even a bluff permanently out of reach.
    // Protect a genuine strike on the first attempt, or a plausible one
    // once the same rival has already taken coins from us.
    const repeated=room.events?.some(e=>e.type==='coins'&&e.action==='extort'&&e.fromId===me.id&&e.toId===rival.id);
    if(final&&cast.some(role=>{
      const action=game.ROLES[role].actionId,cost=ours.rules.costs[action];
      return attack(action)&&before.coins>=cost&&ours.coins<cost&&
        (held.includes(role)||repeated&&facts.canClaim(role));
    }))return 'defend';
  }
  function counter(options){
    const real=options.filter(role=>held.includes(role));
    if(real.length){
      if(real.includes('magistrate'))return 'magistrate';
      if(real.includes('swordsman')&&real.includes('assassin')){
        const cost=rules.costs.hireGuard;
        const lethal=live(q.claimantId).influenceCount===1;
        return lethal||(!treasuryMode&&you.coins-cost>=rules.costs.assassinate)?'swordsman':'assassin';
      }
      return real.find(role=>role==='lord'||role==='shrineMaiden')||real[0];
    }
    const stakes=q.action==='extort'&&economicStakes(gainFromClaim(me));
    if(stakes==='finish')return null;
    const force=last&&attack(q.action)||stakes==='defend';
    const plausible=options.filter(role=>facts.canClaim(role,force));
    if(force&&q.action==='extort'&&plausible.includes('magistrate')&&forecast(room,live(q.claimantId)).purge)return 'magistrate';
    if(!plausible.length)return null;
    const benefit=q.action==='assassinate' ? .48:.13;
    if(!force&&random()>=benefit*style.defense*(last ? .38:1))return null;
    return scoreBest(plausible,role=>random()-.32*facts.publicCopies(role)
      -(role==='swordsman'?rules.costs.hireGuard*.15:0)+(role==='magistrate' ? .2:0));
  }
  function respond(){
    const speaker=live(q.claimantId),direct=q.targetId===you.id;
    const confidence=credibility(speaker,q.role);
    const options=game.earlyCounterOptions(room,you);
    const fatal=direct&&last&&(q.kind==='claim'?attack(q.action):
      q.role==='swordsman'||q.role==='magistrate'&&you.coins<rules.enforce);
    if(confidence===0)return ['challenge'];
    if(options.some(id=>held.includes(id)))return ['openCounter'];
    if(fatal){
      // Declining a last-card attack is certain elimination. A credible
      // Assassin claim may be safer to block than to challenge.
      if(options.some(role=>facts.canClaim(role,confidence===1))&&confidence>.48)return ['openCounter'];
      return ['challenge'];
    }
    const target=live(q.targetId),isCounter=q.kind==='counterClaim';
    const amount=gainFromClaim(target);
    const decisive=amount>0&&win(speaker,amount);
    const stakes=!isCounter&&(direct||duel)&&economicStakes(amount);
    if(stakes==='finish')return ['passChallenge'];
    if(stakes==='defend'){
      // Never challenge a confirmed Kingpin. When uncertain, bolder
      // personalities are more willing to call the bluff than to block.
      const canBlock=options.some(role=>facts.canClaim(role,true));
      if(canBlock&&(confidence===1||random()>=(1-confidence)*style.direct))return ['openCounter'];
      if(confidence<1)return ['challenge'];
    }
    if(confidence===1)return ['passChallenge'];
    if(duel&&direct&&last&&isCounter){
      const after=forecast(room,speaker,speaker.coins+amount);
      if(after.purge||after.canWin)return ['challenge'];
    }
    // Bystanders benefit when someone else spends a turn weakening a
    // stronger rival. A counter also protects its claimant from the attacker.
    const disruption=attack(q.action)||q.action==='extort'||q.action==='curse';
    const lead=target&&disruption?threat(target)-threat(speaker):0;
    if(!direct&&!decisive&&lead>=1.5)return ['passChallenge'];

    const seen=facts.history(speaker.id);
    const untested=!seen.bluffs&&Object.keys(seen.claims).length<=speaker.influenceCount&&
      facts.unseen[q.role]>=game.ROLE_COPIES-1&&!facts.known(speaker.id).length;
    let risk=(.055+Math.max(0,.78-confidence)*.92)*(direct?style.direct:style.observer);
    if(untested){
      const bold=me.name==='Mei'||me.name==='Akira';
      const opening=direct?(bold ? .65:.4):(bold ? .35:.2);
      risk*=room.roundNumber===1?opening:(bold ? .85:.6);
    }
    if(!direct&&disruption){
      if(lead>0)risk*=.35;
      else if(lead < -1.5)risk*=1.3;
    }
    if(direct&&attack(q.action)&&(!isCounter||q.role==='swordsman'))risk*=held.length===2 ? .65:1.25;
    if(isCounter&&direct)risk*=1.2;
    if(me.name==='Sora'&&confidence<.42&&!last)risk+=direct ? .22:.08;
    if(last)risk*=direct ? .46:.12;
    if(decisive)risk=Math.max(risk,.82);
    return [random()<clamp(risk)?'challenge':'passChallenge'];
  }
  switch(q?.kind){
    case 'claim':case 'counterClaim':return respond();
    case 'counterOffer':{
      const chosen=counter(q.options);
      return chosen?['chooseCounter',chosen]:['declineCounter'];
    }
    case 'look':return ['closeLook',you.lookId];
    case 'deckChoice':{
      const value=deck=>{
        const roles=cast.filter(k=>game.ROLES[k].factionId===deck);
        const total=roles.reduce((n,k)=>n+facts.unseen[k],0);
        return roles.reduce((n,k)=>n+facts.unseen[k]*(handValue(k)-(held.includes(k)?3:0)),0)/Math.max(1,total)+random()*2;
      };
      return ['chooseDeck',scoreBest(q.options,value)];
    }
    case 'inspect':return ['returnInspection',q.canReorder===true&&handValue(you.privateDraw[1])>handValue(you.privateDraw[0])];
    case 'winterSummon':return ['chooseCard',slot(held.concat(you.privateDraw))];
    case 'summon':{
      const index=slot(),drawn=you.summonDrawnRole;
      const improve=handValue(drawn)+(new Set(held).size<held.length?2:0)-(held.includes(drawn)?3:0);
      return ['chooseSummon',improve+random()>handValue(held[index])?'replace':'discard',index];
    }
    case 'payment':{
      const opponentWins=q.action==='enforce'&&win(live(q.claimantId),q.amount);
      return ['choosePayment',you.coins>=q.amount&&(!opponentWins||last)];
    }
    case 'renounce':case 'gossip':return ['chooseCard',slot()];
    case 'information':{
      const {stage,maxHide,unknownIndices}=you.informationChoice;
      if(stage==='selectHidden')return ['revealIntrigue',slot(held,true)];
      const safe=treasuryMode?Math.max(0,goal-live(q.claimantId).coins-1):maxHide;
      const limit=Math.min(safe,maxHide,unknownIndices.length-rules.minimumShown);
      const amount=Math.min(limit,Math.floor(random()*(limit+1)),rules.income?you.coins:Math.max(0,you.coins-1));
      return ['chooseCounter',['revealAll','keepOne','keepTwo','concealAll'][amount]];
    }
  }

  // Compare the legal choices using the income and elimination price at
  // the next opponent's turn, including an empty or replenished treasury.
  const purge=riot?'overthrow':'purge',costs=rules.costs;
  const next=others.find(p=>p.id===room.nextTurnPlayerId)||others[0];
  const future=forecast(room,next);
  const emergency=duel&&(future.canWin||future.purge);
  const ownNext=game.rules({seasons:room.seasons,roundNumber:room.roundNumber+1});
  const options=[];
  let lastResort;
  const targets=others.map(p=>({p,threat:threat(p)}));
  const highest=Math.max(...targets.map(t=>t.threat));
  // About one or two spare influences of advantage, adjusted for coins,
  // seating and season. A rival about to win overrides a comfortable lead.
  const lead=threat(me)-highest;
  // A rival's next Purge is only lethal if it takes our final card.
  const urgent=future.canWin||duel&&last&&future.purge;
  // Compare one more rotation only for last-card duels. If both seats
  // take their safe gain, who gets the first unchallengeable finish?
  function losingRace(){
    const safe=riot?Math.min(next.coins,rules.loot):gain(rules.earn);
    if(win(me,safe))return false;
    const saved=you.coins+safe;
    const rival=budget(room,future.rules,next.coins-(riot?safe:0),
      treasuryMode&&!riot?room.treasuryCoins-safe:room.treasuryCoins,saved);
    if(rival.canWin||rival.purge)return true;
    const bank=treasuryMode&&!rival.loot?rival.bank-rival.safeGain:rival.bank;
    const theirs=rival.coins+rival.safeGain;
    const ours=budget(room,ownNext,saved-(rival.loot?rival.safeGain:0),bank,theirs);
    if(ours.canWin||next.influenceCount===1&&ours.purge)return false;
    const following=game.rules({seasons:room.seasons,roundNumber:future.roundNumber+1});
    const finish=budget(room,following,theirs,ours.bank,ours.coins);
    return finish.canWin||finish.purge;
  }
  const behind=duel&&last&&!urgent&&losingRace();
  // A whole table can pass the same coin around. Break the cycle if we
  // gained nothing over a rotation and can already afford Overthrow.
  const seats=others.length+1;
  const rotation=riot&&(room.events||[]).filter(e=>e.type==='coins').slice(-seats);
  const lootCycle=riot&&you.coins>=costs.overthrow&&rotation.length===seats&&
    rotation.every((e,i)=>e.action==='loot'&&e.turnNumber===room.turnNumber-seats+i)&&
    rotation.reduce((net,e)=>net+(e.toId===you.id?e.amount:e.fromId===you.id?-e.amount:0),0)<=0;
  const riskCost=urgent ? .25:behind ? .5:lead>=4.5?2:lead>=2?1.5:lead<=-4.5 ? .6:lead<=-2 ? .8:1;
  function offer(action,role,target){
    const p=target?.p,price=costs[action]||0;
    // Risk a privately exposed bluff only if it can actually buy survival.
    const desperate=duel&&urgent&&(attack(action)||action==='extort'||action==='curse');
    if(price>you.coins||role&&!facts.canClaim(role,desperate))return;
    if(action==='curse'&&p.coins<game.CURSE_MIN_COINS)return;
    if(['loot','extort'].includes(action)&&!p.coins)return;
    if(action==='intrigue'&&!you.intrigueEligibleTargets.includes(p.id))return;
    if(action==='tax'&&(riot||gain(rules.tax)<=gain(rules.earn)))return;
    const bluff=role&&!held.includes(role);
    const hit=attack(action)||action===purge;
    const kill=hit&&p.influenceCount===1;
    const amount=action==='loot'?Math.min(rules.loot,p.coins):action==='extort'?Math.min(rules.extort,p.coins):
      action==='curse'?rules.curse:action==='divinate'?gain(1):action==='tax'||action==='earn'?gain(rules[action]):0;
    // Loot takes the same coins without risking a challenge or counter.
    if(action==='extort'&&riot&&amount<=rules.loot)return;
    const profit=action==='curse'?0:amount;
    const defender=p&&facts.history(p.id);
    let repeats=0;
    const blocking=p?counterRoles(action,p).map(id=>{
      const chance=facts.probability(p,id);
      if(!chance||chance===1)return chance;
      const count=defender.defenses[id]||0;
      repeats+=count;
      // Hearing a claim is weaker evidence than watching it work twice.
      if(!count&&!defender.claims[id])return chance;
      return chance+(1-chance)*Math.min(.9,.3+.2*count);
    }):[];
    const blocked=1-blocking.reduce((chance,n)=>chance*(1-n),1);
    if(blocked===1)return;
    // Switch targets or build coins after a credible block. Allow one
    // last attempt only if it's the only way to avert immediate defeat.
    const retry=action==='extort'&&repeats>0;
    if(retry&&(repeats>1||!urgent||p!==next))return;
    if(!urgent&&repeats&&(hit||repeats>=3))return;
    let score=0;
    if(hit){
      score=12+style.attack-price*.34+(action===purge?2.5:0);
      if(kill){
        // Don't spend a turn removing a weak seat that could still pressure
        // the leader, especially if it would leave us in a losing duel.
        if(duel||highest-target.threat<=1||forecast(room,p).purge)score+=2.5;
        else score-=others.length===2?4:2;
      }
      if(action==='hireBlade')score+=1.4; // Contract cannot be countered.
      if(action==='assassinate'&&p.coins>=costs.hireGuard)score-=2*facts.probability(p,'swordsman');
    }else if(action==='intrigue'){
      const unknown=p.influenceCount-facts.known(p.id).length;
      if(unknown<=0)return;
      score=(4+style.information+rules.minimumShown*1.6+Math.min(2,p.coins*.4))*unknown/p.influenceCount;
    }else if(action==='summon'){
      score=2.3+rules.summon+style.information+(new Set(held).size<held.length?2:0);
    }else if(action==='divinate'){
      score=1.7+profit*2.25+rules.divinate+style.information;
    }else if(action==='curse'){
      score=2+amount*1.65;
    }else if(action==='loot'){
      // Both sides of the transfer are guaranteed. Prefer taking away
      // the coin a rival needs for Overthrow, including Fall's discount.
      score=2.5+2*amount*2.45;
      const rival=forecast(room,p);
      if(rival.purge&&rival.coins-amount<rival.rules.costs.overthrow)score+=3.5;
    }else{
      score=2.5+profit*2.45+(action==='extort'?amount*.85:0);
    }
    if(p){
      // Reward pressure on the leader without inflating every attack as
      // the table gets richer. Keep the full gap between potential targets.
      const pressure=target.threat-highest+Math.min(1.8,highest*.6);
      score+=pressure*style.threat*(hit||action==='curse'||action==='loot' ? 1:.5);
    }
    score-=blocked*(hit?8:5)*style.threat;
    if(repeats)score-=Math.min(3,repeats)*(urgent?1:2.5);
    // Coins spent in Riot also cost progress toward wealth. Prefer building
    // toward that finish when close, especially with a safe gain available.
    if(treasuryMode){
      const progress=you.coins/goal;
      if(hit&&!kill&&!mandatoryPurge&&!emergency)score-=price*progress*style.threat*1.65;
      if(profit)score+=profit*progress*(1+style.threat*2);
      if(profit&&you.coins+profit+Math.min(ownNext.income,room.treasuryCoins)>=goal)score+=4;
    }
    if(profit){
      if(!rules.income||!ownNext.income)score+=1.3;
      if(you.coins+profit+ownNext.income>=ownNext.costs.assassinate)score+=style.attack*.7;
    }
    // A last-card target gains nothing from letting a lethal bluff through.
    // Contract leaves only a challenge. Assassin can draw a counter instead.
    const lethalBluff=bluff&&kill;
    if(lethalBluff){
      score-=blocked>0?8:12;
      if(duel&&!last&&!urgent)score-=3;
    }
    if(bluff){
      const visible=facts.publicCopies(role);
      const vulnerability=others.reduce((risk,opponent)=>{
        const seen=facts.history(opponent.id);
        return risk+(opponent.influenceCount>1?1:0)+Math.min(2,seen.challenges)*.45;
      },0);
      const history=facts.history(you.id);
      score-=style.bluff*riskCost+visible*1.45+vulnerability*.4+(last?2.8:0);
      if(attack(action))score+=style.attack*.95;
      if(Object.keys(history.claims).length>=held.length&&!history.claims[role])score-=1.4;
    }
    // A safe gain can put an unchallengeable finish within reach. Reserve
    // intervening Income before checking our next Purge or Overthrow cost.
    if(duel&&!urgent&&you.coins<costs[purge]&&next.influenceCount===1&&profit&&!bluff){
      const bank=room.treasuryCoins-(p?0:profit);
      if(forecast(room,me,you.coins+profit,bank).purge)score+=5*(1-blocked);
    }
    if(behind){
      // Take coins before they can fund a Purge. When no drain is
      // credible, prepare a real attack or risk an affordable bluff.
      if(action==='extort'||action==='curse'||action==='loot')score+=amount*6*(1-blocked);
      const strike=game.ROLES[held[0]].actionId;
      if(profit&&attack(strike)&&forecast(room,me,you.coins+profit,room.treasuryCoins-(p?0:profit)).coins>=ownNext.costs[strike])score+=5;
    }
    let saves=false;
    if(treasuryMode||emergency){
      const drain=p===next&&['loot','extort','curse'].includes(action)?amount:0;
      const bank=room.treasuryCoins+price+(action==='curse'?amount:p?0:-profit)+(kill?p.coins:0);
      const removed=kill&&p===next;
      const after=forecast(room,next,next.coins-drain,bank,duel?you.coins+profit-price:undefined);
      saves=removed||!after.canWin&&(!last||!after.purge);
      // Removing an influence alone doesn't stop a wealth victory. In a
      // multiplayer race, prefer an actual drain or a decisive elimination.
      if(future.canWin&&(removed||!after.canWin))score+=bluff?16:30;
      if(!future.canWin&&!removed&&after.canWin)score-=20;
      if(emergency&&!lethalBluff){
        if(!after.canWin&&!after.purge&&drain>0)score+=(last||future.wealth?42:13)*(1-blocked);
        else if(drain)score+=drain*1.4;
        // Paying an attack cost can end Riot and push the price back up.
        if(!after.wealth&&!after.purge&&hit)score+=last?32:12;
        if(kill)score+=last||future.wealth?45:20;
      }
    }
    // Remove the last opponent or take an immediate wealth win before
    // spending another turn building a hand. Unchallengeable wins come first.
    const wins=duel&&kill||profit>0&&win(me,profit);
    if(retry){
      if(saves||wins)lastResort=['performAction',action,p.id];
      return;
    }
    if(wins){
      if(!bluff)score+=role?72:120;
      else{
        // Only gamble heavily on a last-card bluff when waiting means defeat.
        const urgency=urgent?1:behind ? .55:lethalBluff ? .1:Math.min(1,1/riskCost);
        score+=25*urgency*(1-blocked);
      }
    }
    if(lootCycle&&action==='loot'&&!wins)score-=12;
    options.push({move:['performAction',action,p?.id],score:score+random()*style.noise,
      saves:saves||wins});
  }
  if(you.coins>=costs[purge])for(const target of targets)offer(purge,null,target);
  if(!mandatoryPurge){
    if(riot)for(const target of targets)offer('loot',null,target);
    else offer('earn');
    for(const role of cast){
      const action=game.ROLES[role].actionId;
      if(game.requiresTarget(action))for(const target of targets)offer(action,role,target);
      else offer(action,role);
    }
  }
  // Never let personality or noise pick certain defeat over a legal out.
  if(lastResort&&!options.some(option=>option.saves))return lastResort;
  const escapes=duel&&urgent?options.filter(option=>option.saves):[];
  return scoreBest(escapes.length?escapes:options,choice=>choice.score)?.move;
}
const api={decide,forecast,profiles};
if(node)module.exports=api;else root.URAMAKU_BOT_STRATEGY=api;
})(typeof window!=='undefined'?window:null);
