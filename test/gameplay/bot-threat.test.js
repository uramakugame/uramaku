'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const bots=require('../../shared/bots');

// Real public snapshots, with the other hands hidden from the acting bot.
function position(name,sizes,coins,hand,{riot=false,bank=0,turn=0,round=0,classicCast=false}={}){
  const players=sizes.map((count,i)=>({id:String(i),name:i?'Seat '+i:name,alive:true,
    coins:coins[i],influences:i?Array(count).fill('lord'):hand}));
  const r=game.createGame('TEST',players[0]);
  if(classicCast)assert(game.configureShiki(r,'0',{enabled:true,seasons:true,handSize:2,cast:game.BASE_ROLES}).ok);
  Object.assign(r,{status:'playing',players,turn,turnNumber:1,roundNumber:round||1,
    shiki:!!round||sizes.includes(3),seasons:!!round,treasuryMode:riot,treasuryCoins:riot?bank:null,
    economyWinThreshold:riot?16:null,challengeTimerEnabled:false});
  const room=game.publicState(r),you=game.privateState(r,'0');
  function claim(action,role,targetId,kind='claim'){
    room.pending={kind,stage:'challenge',claimantId:'1',targetId,action,role};
  }
  return {room,you,claim,move:(roll=.5)=>bots.decide(room,you,typeof roll==='function'?roll:()=>roll)};
}
let seed=42;
const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
for(const name of ['Mei','Akira','Sora','Ren']){
  // Spending seven coins to pick off the weakest seat leaves two stronger
  // opponents untouched. Rotate the weak seat to avoid testing a tie-break.
  for(const weak of [1,2,3]){
    const sizes=[3,3,3,3];sizes[weak]=1;
    const p=position(name,sizes,[7,2,2,2],['lord','magistrate','courtesan'],{round:1});
    for(const coins of [7,10]){
      p.room.mandatoryPurge=coins===10;
      p.room.players[0].coins=p.you.coins=coins;
      for(let i=0;i<40;i++){
        const [,action,target]=p.move(random);
        if(coins===10)assert.equal(action,'purge');
        assert.notEqual(target,String(weak));
      }
    }
  }
  // An unchallenged knockout looks like a win but the last card has
  // every incentive to dispute it. Count avoidable attack bluffs in duels.
  for(const round of [1,2,3,4])for(const enemyCoins of [1,7])for(const coins of [3,4,5,6]){
    const duel=position(name,[3,1],[coins,enemyCoins],['lord','magistrate','courtesan'],{round});
    for(let i=0;i<15;i++){
      const [,move]=duel.move(random);
      assert(!['assassinate','hireBlade'].includes(move),name+' bluffed '+move+' with a 3–1 lead');
    }
  }
  const attack=position(name,[3,1],[3,1],['assassin','lord','magistrate']);
  assert.equal(attack.move()[1],'assassinate');
  const contract=position(name,[3,1],[5,1],['swordsman','lord','magistrate']);
  assert.equal(contract.move()[1],'hireBlade');
  const build=position(name,[3,1],[5,1],['lord','magistrate','courtesan']);
  assert.equal(build.move()[1],'tax');
  const danger=position(name,[1,1],[3,9],['lord']);
  assert(['assassinate','extort'].includes(danger.move()[1]));
  // A one-card rival about to win by Income still takes priority.
  const rich=position(name,[2,1,3],[7,15,1],['lord','magistrate'],{riot:true,bank:1});
  assert.deepEqual(rich.move(),['performAction','purge','1']);
  // A hit won't stop a multi-card opponent from winning next turn.
  const drain=position(name,[2,3,1],[7,15,1],['lord','kingpin'],{riot:true,bank:1});
  assert.deepEqual(drain.move(),['performAction','extort','1']);
  const observer=position(name,[2,2,3],[3,1,9],['lord','kingpin'],{turn:1,round:2,riot:true,bank:5});
  observer.claim('assassinate','assassin','2');
  for(const roll of [0,.05,.5,.999])assert.deepEqual(observer.move(roll),['passChallenge']);
  observer.claim('extort','kingpin','2');
  assert.deepEqual(observer.move(0),['passChallenge']);
  // A win for the claimant or actual proof of a bluff outweighs table politics.
  observer.room.players[1].coins=14;
  assert.deepEqual(observer.move(.5),['challenge']);
  observer.room.players[1].coins=1;
  observer.claim('assassinate','assassin','2');
  observer.you.privateInvestigations={'1':{0:'lord',1:'magistrate'}};
  assert.deepEqual(observer.move(.999),['challenge']);

  const start=position(name,[2,2,2,2],[1,2,1,1],['courtesan','magistrate'],{turn:1});
  start.claim('tax','lord',null);
  const rate=()=>Array.from({length:100},(_,i)=>start.move(i/100)[0]).filter(x=>x==='challenge').length;
  const fresh=rate();
  assert(fresh<=3,name+' opening challenges '+fresh);
  start.room.revealedCards=[{role:'lord'},{role:'lord'}];
  assert(rate()>fresh);
  start.room.revealedCards.push({role:'lord'});
  assert.equal(rate(),100);
}
// Each seat took Loot on its last turn, returning the same coin.
function lootRotation(room){
  room.turnNumber=room.players.length+1;
  room.events=room.players.map((p,i)=>({id:i+1,turnNumber:i+1,type:'coins',action:'loot',
    amount:1,toId:p.id,fromId:room.players.at(i-1).id}));
}
// A credible counter and a repeated Loot exchange both call for a change
// of plan. Always take the immediate wealth win when it becomes available.
{
  const duel=position('Sora',[2,1],[3,1],['assassin','lord']);
  assert.equal(duel.move()[1],'assassinate');
  duel.room.events=[
    {id:1,type:'counter',playerId:'1',role:'assassin'},
    {id:2,type:'block',playerId:'1',role:'assassin',action:'assassinate'}
  ];
  assert.equal(duel.move()[1],'tax');
  for(const coins of [6,9]){
    const riot=position('Sora',[2,2],[coins,10-coins],['lord','magistrate'],{riot:true});
    riot.room.economyWinThreshold=10;
    assert.equal(riot.move()[1],'loot');
    lootRotation(riot.room);
    assert.equal(riot.move()[1],coins===9?'loot':'overthrow');
    riot.room.turnNumber+=2; // An intervening turn broke the cycle.
    assert.equal(riot.move()[1],'loot');
  }
}
// Two-card Shiki Seasons without Shrine Maiden or Abbot. Compare the
// same dice and seats, changing only the number of successful defenses.
{
  const p=position('Akira',[1,1,1],[2,4,0],['kingpin'],{round:5,classicCast:true});
  const tries=[];
  for(let blocks=0;blocks<=4;blocks++){
    if(blocks)p.room.events.push({id:blocks*2-1,type:'counter',playerId:'1',targetId:'0',role:'kingpin',action:'intimidate'},
      {id:blocks*2,type:'block',playerId:'1',targetId:'0',action:'extort',role:'kingpin'});
    seed=123;
    let count=0;
    for(let i=0;i<300;i++)if(p.move(random)[1]==='extort')count++;
    tries.push(count);
  }
  assert(tries[0]>0);
  assert.deepEqual(tries.slice(1),[0,0,0,0]);
  p.room.players[2].coins=4;
  assert.deepEqual(p.move(),['performAction','extort','2']);
}
for(const name of ['Mei','Akira','Sora','Ren']){
  // Earn is better than wasting a turn. Both counters count, including
  // defenses against a different player and Enforce without a block event.
  for(const role of ['kingpin','magistrate']){
    const p=position(name,[1,1],[2,4],['kingpin']);
    const counter={id:1,type:'counter',playerId:'1',targetId:'0',role,action:game.ROLES[role].counterId};
    p.room.events=[counter];
    assert.equal(p.move()[1],'earn');
    const other=position(name,[1,1,1],[2,4,4],['kingpin']);
    other.room.events=[{...counter,targetId:'2'}];
    assert.deepEqual(other.move(),['performAction','extort','2']);
    // A lethal Purge next turn gives us one last try, never a third.
    p.room.players[1].coins=6;
    assert.equal(p.move()[1],'extort');
    for(let i=2;i<=4;i++){
      p.room.events.push({...counter,id:i});
      assert.equal(p.move()[1],'earn');
    }
    // Take a guaranteed win first. Otherwise Loot prevents Overthrow
    // without risking another counter.
    const riot=position(name,[1,1],[5,5],['kingpin'],{riot:true});
    riot.room.economyWinThreshold=10;
    riot.room.events=[counter];
    assert.equal(riot.move()[1],'overthrow');
    riot.room.players[1].influenceCount=2;
    assert.equal(riot.move()[1],'loot');
  }
  // Loot can take a rival below the price of Overthrow, even in Fall.
  // Prefer that guaranteed transfer to Extort against a richer seat.
  for(const round of [0,3]){
    const coins=round?[2,8,6,4]:[2,7,6,5];
    const p=position(name,[2,2,2,2],coins,['kingpin','lord'],{riot:true,round});
    assert.deepEqual(p.move(),['performAction','loot','3']);
  }
  // A no-progress cycle can involve the whole table, or a last-card
  // duel where both Loot and Overthrow prevent immediate defeat.
  const table=position(name,[2,2,2,2],[7,4,4,5],['lord','magistrate'],{riot:true});
  const duel=position(name,[1,2],[5,5],['kingpin'],{riot:true});
  for(const p of [table,duel]){
    lootRotation(p.room);
    assert.equal(p.move()[1],'overthrow');
  }
}
{
  const p=position('Sora',[1,1,1],[2,5,0],['courtesan'],{round:5,classicCast:true});
  const table=bots.createTable();
  p.you.privateInvestigations={'1':{0:'kingpin'}};
  table.observe(p.room,p.you);
  p.you.privateInvestigations={}; // Close the private reveal.
  const decide=()=>table.decide(p.room,p.you,random);
  for(let i=0;i<100;i++)assert.notDeepEqual(decide(),['performAction','intrigue','1']);
  p.room.cardMoves=[{number:1,playerId:'1',slot:0,reason:'proof',shownRole:'kingpin'}];
  p.room.cardMoveNumber=1;p.room.discardPile.count=1;
  assert(Array.from({length:100},decide).some(([,a,t])=>a==='intrigue'&&t==='1'));
}
for(const name of ['Mei','Akira','Sora','Ren']){
  // Extort now puts the Kingpin in range of a Fall Purge. Either
  // challenge or commit to a counter, even after a normal pass.
  const p=position(name,[1,1],[2,4],['courtesan'],{round:6,turn:1,classicCast:true});
  p.claim('extort','kingpin','0');
  for(const roll of [0,.5,.999])assert(['challenge','openCounter'].includes(p.move(roll)[0]));
  p.you.privateInvestigations={'1':{0:'kingpin'}};
  assert.deepEqual(p.move(0),['openCounter']);
  p.room.pending={kind:'counterOffer',targetId:'0',claimantId:'1',action:'extort',options:['magistrate','kingpin']};
  assert.equal(p.move(.999)[0],'chooseCounter');
  // Do not risk a bluff when the remaining balance still wins first.
  p.room.players[0].coins=p.you.coins=7;
  assert.deepEqual(p.move(.999),['declineCounter']);
  // A theft can also take away the only affordable genuine elimination.
  const strike=position(name,[1,1],[2,1],['assassin'],{round:6,turn:1,classicCast:true});
  strike.claim('extort','kingpin','0');
  strike.you.privateInvestigations={'1':{0:'kingpin'}};
  assert.deepEqual(strike.move(.999),['openCounter']);
  strike.you.influences=['courtesan'];
  assert.deepEqual(strike.move(.999),['passChallenge']);
  strike.room.events=[{id:1,type:'coins',action:'extort',fromId:'0',toId:'1',amount:2}];
  assert.deepEqual(strike.move(.999),['openCounter']);
  // Privately exposed bluffs are a last resort. Public contradictions
  // and absent roles remain off limits even with no safe turn left.
  const loss=position(name,[1,1],[4,7],['courtesan'],{round:7,classicCast:true});
  loss.you.intelKnownBy=[['1']];loss.you.privateInvestigations={'1':{0:'kingpin'}};
  assert(['assassinate','hireBlade'].includes(loss.move()[1]));
  loss.room.revealedCards=Array(3).fill({role:'assassin'});
  assert.equal(loss.move()[1],'hireBlade');
  loss.room.revealedCards.push(...Array(3).fill({role:'swordsman'}));
  assert.equal(loss.move()[1],'earn');
}
// The rival cannot Purge immediately, but can Earn in Spring and finish
// in Summer. If we can get to seven first, keep the safe plan instead.
{
  const p=position('Sora',[1,1],[3,3],['courtesan'],{round:8,classicCast:true});
  // The rival acts first after the season wraps.
  p.room.players.reverse();
  assert.equal(p.move()[1],'extort');
  p.you.privateInvestigations={'1':{0:'kingpin'}};
  assert.equal(p.move()[1],'assassinate');
  p.room.players[1].coins=p.you.coins=4;
  assert.equal(p.move()[1],'earn');
}
console.log('Bot priorities, wealth denial, helpful attacks, public evidence and opening caution passed.');
