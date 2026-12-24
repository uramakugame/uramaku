'use strict';
// Exercise legal moves, including bluffs. Report the seed to reproduce failures.
// This is a conservation and progress test, not a model of human decisions.
const assert=require('node:assert/strict');
const g=require('../../server/game');
const seed=Number(process.env.SEED??1234567);
let rng=seed;
Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/2**32);
const choose=a=>a[Math.floor(Math.random()*a.length)];
const slot=(p,except=[])=>choose(p.influences.map((_,i)=>i).filter(i=>!except.includes(i)));
let completed=0,economic=0,chaos=0;
const seen=new Set();

function check(r,expected){
  assert(g.treasuryInvariant(r),'Closed supply changed');
  assert(r.treasuryCoins===null||r.treasuryCoins>=0);
  const q=r.pending;
  const reserved=q?.drawnRoles??(q?.drawnRole?[q.drawnRole]:[]);
  const cards=[...r.deck,...r.discard,...r.revealedCards.map(c=>c.role),...r.players.flatMap(p=>p.influences),...reserved];
  assert.deepEqual(cards.sort(),expected);
  for(const p of r.players){
    assert(Number.isInteger(p.coins)&&p.coins>=0);
    if(r.turnNumber)assert.equal(p.alive,!!p.influences.length);
    if(r.treasuryMode&&r.status==='playing'&&!r.pendingWealthWinnerId)assert(p.coins<r.economyWinThreshold);
  }
  if(r.treasuryCoins===0)chaos++;
}

function step(r){
  const alive=r.players.filter(p=>p.alive),q=r.pending;
  const find=id=>alive.find(p=>p.id===id);
  if(r.challengeLosses.length&&(!q||Math.random()<0.5)){
    const {loserId}=choose(r.challengeLosses);
    return g.loseInfluence(r,loserId,slot(find(loserId),g.lossDecision(r,loserId).chosen));
  }
  if(q){
    seen.add(q.kind);
    const p=find(q.claimantId),target=find(q.targetId);
    switch(q.kind){
      case 'look':{
        const id=choose(q.viewers);
        return g.closeLook(r,id,g.privateState(r,id).lookId);
      }
      case 'claim':case 'counterClaim':{
        const id=choose(alive.filter(other=>other!==p&&!q.passedBy?.includes(other.id))).id;
        if(id===target?.id&&g.earlyCounterOptions(r,target).length&&Math.random()<.5){
          seen.add('openCounter');
          return g.openCounter(r,id);
        }
        return (Math.random()<.17?g.challenge:g.passChallenge)(r,id);
      }
      case 'counterOffer':return Math.random()<.5?g.chooseCounter(r,target.id,choose(q.options)):g.declineCounter(r,target.id);
      case 'lose':return g.loseInfluence(r,q.loserId,slot(find(q.loserId),q.chosen));
      case 'deckChoice':return g.chooseDeck(r,p.id,choose(q.options));
      case 'inspect':return g.returnInspection(r,p.id,q.canReorder&&Math.random()<.5);
      case 'winterSummon':return g.chooseCard(r,p.id,slot({influences:p.influences.concat(q.drawnRoles)},q.chosen));
      case 'summon':return g.chooseSummon(r,p.id,choose(['replace','discard']),slot(p));
      case 'payment':return g.choosePayment(r,target.id,Math.random()<.7);
      case 'renounce':return g.chooseCard(r,p.id,slot(p));
      case 'gossip':{
        const id=choose(q.choosers);
        return g.chooseCard(r,id,slot(find(id),q.chosen[id]));
      }
      case 'information':{
        if(q.stage==='selectHidden')return g.revealIntrigue(r,target.id,slot(target,q.hidden));
        const limit=g.privateState(r,target.id).informationChoice.maxHide;
        return g.chooseCounter(r,target.id,choose(['revealAll','keepOne','keepTwo','concealAll'].slice(0,limit+1)));
      }
      default:throw Error('No handler for '+q.kind);
    }
  }
  const p=alive[r.turn],others=alive.filter(other=>other!==p);
  const rich=others.filter(o=>o.coins>=g.CURSE_MIN_COINS),wealth=others.filter(o=>o.coins);
  const {costs}=g.rules(r),riot=r.treasuryCoins===0;
  if(r.mandatoryPurge)return g.performAction(r,p.id,'purge',choose(others).id);
  const actions=[];
  if(riot){if(wealth.length)actions.push(['loot',choose(wealth).id]);}
  else actions.push(['earn']);
  const purge=riot?'overthrow':'purge';
  if(p.coins>=costs[purge])actions.push([purge,choose(others).id]);
  for(const role of r.cast){
    const action=g.ROLES[role].actionId;
    if(riot&&action==='tax')continue;
    if(p.coins<(costs[action]||0))continue;
    const options=action==='curse'?rich:action==='extort'?wealth:others;
    if(options.length)actions.push([action,choose(options).id]);
  }
  return g.performAction(r,p.id,...choose(actions));
}

// A decision can span multiple submissions. While its actor lives, nobody
// else may take the turn. A handoff follows original seats, even on forfeit.
function checkedStep(r,departures){
  const turn=r.turnNumber,seat=r.lastTurnSeat,round=r.roundNumber;
  const living=r.players.filter(p=>p.alive);
  const before=r.events.at(-1)?.id||0;
  const result=departures&&living.length>2&&Math.random()<.052?
    g.forfeitPlayer(r,choose(living).id):step(r);
  assert(result.ok,result.error);
  const income=r.events.filter(e=>e.id>before&&e.type==='income');
  if(r.turnNumber===turn){
    assert.equal(r.roundNumber,round);
    assert.equal(income.length,0);
    if(turn&&r.status==='playing'&&r.players[seat].alive){
      assert.equal(r.lastTurnSeat,seat);
      assert.equal(r.players.filter(p=>p.alive)[r.turn]?.id,r.players[seat].id);
    }
    return;
  }
  const next=[...r.players.slice(turn?seat+1:0),...r.players.slice(0,turn?seat+1:0)].find(p=>p.alive);
  assert.equal(r.turnNumber,turn+1);
  assert.equal(r.players[r.lastTurnSeat],next);
  assert.equal(r.roundNumber,turn?round+Number(r.lastTurnSeat<=seat):1);
  assert.deepEqual(income.map(e=>[e.turnNumber,e.playerId]),[[turn+1,next.id]]);
}

console.log('Seed',seed);
const setups=[{enabled:false}];
for(const seasons of [false,true]){
  setups.push({enabled:true,seasons,handSize:3},{enabled:true,seasons,handSize:2});
  for(const omitted of g.SHIKI_PAIRS){
    const cast=g.SHIKI_PAIRS.filter(pair=>pair!==omitted).flat();
    setups.push({enabled:true,seasons,handSize:2,cast});
  }
}
// 520 combinations. Each has two ordinary runs and one with departures.
for(const setup of setups)for(const factions of [false,true])for(const supply of [null,0,1,2])
for(let seats=2;seats<=6;seats++)for(let game=0;game<3;game++){
  const riot=supply!==null;
  const participants=Array.from({length:seats},(_,i)=>({id:'p'+i,name:'Player '+i,ready:true}));
  const r=g.createGame('SIM',participants[0]);
  r.players=participants;r.revealFactions=factions;r.treasuryMode=riot;r.challengeTimerEnabled=false;
  assert(g.configureShiki(r,'p0',setup).ok);
  if(riot){
    const supplies=g.startingEconomy(r).supplies;
    assert(g.configureTreasuryMode(r,'p0',{coinsPerPlayer:supplies[supply]}).ok);
  }
  g.startGame(r);
  const expected=r.cast.flatMap(k=>[k,k,k]).sort();
  try{
    for(let i=0;r.status==='playing'&&i<800;i++){
      check(r,expected);
      checkedStep(r,game===2);
    }
    check(r,expected);
    assert.equal(r.status,'finished','Match stalled');
    assert(r.winner);
    if(r.winType==='economy')economic++;
    completed++;
  }catch(e){
    console.error({setup,factions,supply,seats,game,round:r.roundNumber,history:r.log.slice(-10),pending:r.pending});
    throw e;
  }
}
for(const kind of ['openCounter','payment','inspect','deckChoice','renounce','winterSummon','gossip','information'])assert(seen.has(kind),kind);
console.log(`${completed} complete matches, ${economic} wealth wins, ${chaos} Riot snapshots. All cards and coins accounted for.`);
