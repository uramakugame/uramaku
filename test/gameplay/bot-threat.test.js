'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const bots=require('../../shared/bots');

// Real public snapshots, with the other hands hidden from the acting bot.
function position(name,sizes,coins,hand,{riot=false,bank=0,turn=0,round=0}={}){
  const players=sizes.map((count,i)=>({id:String(i),name:i?'Seat '+i:name,alive:true,
    coins:coins[i],influences:i?Array(count).fill('lord'):hand}));
  const r=game.createGame('TEST',players[0]);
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
    riot.room.events=[{id:1,type:'coins',action:'loot'},{id:2,type:'coins',action:'loot'}];
    assert.equal(riot.move()[1],coins===9?'loot':'overthrow');
  }
}
console.log('Bot priorities, wealth denial, helpful attacks, public evidence and opening caution passed.');
