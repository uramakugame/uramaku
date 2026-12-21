/* A practice scene is one decision on the same board as the layout study.
   Keep coaching separate from the engine. Never read an opponent's private hand. */
(function(root){
  'use strict';
  const i18n=root.URAMAKU_I18N, art=root.URAMAKU_ACTION_ART;
  const shiki={shiki:true};
  const season=name=>({...shiki,seasons:true,season:name});
  const play=(action,goal,detail,options={},label=i18n.action(action,'en'))=>
    ({action,art:art[action],label,goal,detail,options,scene:'turn'});
  const respond=(scene,label,image,goal,options={})=>({scene,label,art:art[image]||image,goal,options});
  const deal=(label,goal,options={})=>respond('deal',label,'/assets/card-backs/'+(options.factions?'order':'standard')+'.png',goal,options);
  const riot=(coins,hand=['lord','courtesan'])=>({riot:true,coins,hand});
  const groups=[
    ['First steps',{
      deal:deal('Your opening hand',i18n.get('tutorialDeck',i18n.getLanguage(),{
        types:root.URAMAKU_GAME.BASE_ROLES.length,copies:root.URAMAKU_GAME.ROLE_COPIES
      })),
      earn:play('earn','Choose Earn. This general action gives you a coin without making a role claim.',
        'You gained 1 coin. Earn is separate from the income you receive at the start of a turn.'),
      tax:play('tax','Select Tax or your Lord, then claim Lord. A player can challenge a role claim.',
        'The table passed. Tax gave you 2 coins and your Lord stayed hidden.'),
      bluff:respond('bluff','Challenge a claim','tax','Mei claims Lord. Challenge her to make her prove it. If she can, you lose an influence.')
    }],
    ['Take an action',{
      extort:play('extort','Try a bluff. You have no Kingpin, but you can still use Extort on another player.',
        'Your bluff worked. You took 2 coins. A successful challenge would have cost you an influence.'),
      intrigue:play('intrigue','Use Intrigue on an opponent. They can pay you to keep influences hidden.',
        'Your opponent revealed their influences privately. You returned them without taking an influence.'),
      summon:play('summon','Claim Magistrate with Summon. Choose whether to keep the new influence.',
        'You discarded one influence. Your hand size stayed the same.'),
      assassinate:play('assassinate','Claim Assassin and choose a target. Assassinate costs 3 coins.',
        'Nobody challenged or countered. Your target lost an influence and you spent 3 coins.'),
      contract:play('hireBlade','Use Contract to claim Swordsman. Choose a target and pay 5 coins.',
        'Contract cost 5 coins. A player could challenge the claim, but the target had no counter.'),
      purge:play('purge','Spend all 7 coins on Purge. No role is required.',
        'Purge removed an influence. Nobody could challenge or counter this general action.')
    }],
    ['Defend your hand',{
      defense:respond('challenge','Counter an attack','assassinate','Choose Counter to close challenges for everyone. You can still allow the attack. Pass lets others challenge first.'),
      protect:respond('protect','Stop Extort','summon','Mei wants your coins. Try Intimidate to block her or Enforce to demand payment.'),
      privacy:respond('privacy','Authority or Gossip','intrigue','Keep your hand private with Authority or trade a glimpse with Gossip. You hold both roles.'),
      hide:respond('intrigue','Pay for secrecy','earn','The counter window has closed. Decide how much to pay to keep influences hidden from Mei.'),
      loss:respond('loss','Lose an influence','purge','Mei pays 7 coins. Purge cannot be challenged or countered. Continue to choose which influence you lose.',{introducePurge:true})
    }],
    ['Factions',{
      factions:deal('Opening draft','Start the draft. Choose Order or Veil for each draw. Other players see the faction of each influence.',{factions:true}),
      factionSummon:play('summon','Claim Magistrate with Summon. Choose which faction to draw from, then decide whether to keep the influence.',
        '',{factions:true,hand:['magistrate','courtesan']},'Summon from a faction'),
      factionProof:play('tax','Claim Lord with Tax. Mei will challenge you. Prove your Lord and choose a replacement deck.',
        '',{factions:true,challenge:'tax'},'Replace a proven influence')
    }],
    ['Riot',{
      riotEarn:play('earn','Take 1 coin with Earn. Watch the treasury as your turn ends and Mei receives income.',
        'Earn took 1 coin from the treasury, leaving 3. Mei took 1 more as income, leaving 2.',riot([4,4,4,4]),'Draw from the treasury'),
      riotTax:play('tax','Only 2 coins remain in the treasury. Claim Lord with Tax to take both and trigger Riot.',
        'Tax emptied the treasury. Mei received no income. Loot and Overthrow replace Earn and Purge until a coin returns.',riot([5,5,4,4]),'Trigger Riot'),
      riot:respond('chaos','Loot or Extort','loot','Use Loot or Extort on an opponent. Both take coins directly from a player. You can also select your Lord to see why Tax is unavailable.',
        riot([4,6,5,5],['lord','kingpin'])),
      riotOverthrow:play('overthrow','Spend 5 coins on Overthrow. Choose an opponent and watch what happens to the empty treasury.',
        'Overthrow returned 5 coins and your target lost an influence. Order returned, so Mei received 1 coin as income. The treasury now holds 4.',riot([5,5,5,5]),'Restore order'),
      riotWealth:respond('turn','Win by wealth','earn','You have 13 coins. Reach 14 this turn to win. Earn can take the last treasury coin without a challenge.',
        riot([13,2,2,2],['lord','kingpin']))
    }],
    ['Shiki',{
      shiki:deal('The expanded hand','Deal three influences each. Shiki adds Shrine Maiden and Abbot. Seasons is off for this tutorial.',shiki),
      divineBasic:play('divinate','Select Divine or your Shrine Maiden. Inspect the top influence, then return it face down.',
        'You gained 1 coin and returned the same influence to the top of the deck.',shiki,'Divine'),
      curse:play('curse','Claim Abbot and target a player with at least 5 coins. They can pay the treasury or lose an influence.',
        'The target paid 2 coins to the treasury. You received none of that payment.',shiki),
      ward:respond('curse','Counter Curse','divinate','Use Purify to block Curse or try Renounce to replace an influence as well.',shiki)
    }],
    ['Seasons',{
      spring:play('tax','Try Tax in Spring. The season changes once everyone has taken a turn.',
        'Tax gave you 3 coins. Spring also raises start-of-turn income to 2.',season('spring'),'Spring · Tax'),
      springIntrigue:respond('privacy','Spring · Intrigue','intrigue','Allow Intrigue and pay to keep two influences hidden, or choose Gossip to exchange two influences each.',season('spring')),
      divinate:play('divinate','Select Divine or your Shrine Maiden. In Summer, you can inspect two influences and decide which goes on top.',
        '',season('summer'),'Summer · Divine'),
      fall:play('purge','Use Purge at its Fall price. Attacks cost 1 coin less this round.',
        'You spent 6 coins and kept 1. This discount ends when Winter begins.',season('fall'),'Fall · Purge'),
      winter:play('summon','Try Summon in Winter. You get two draws to reshape your hand.',
        'You discarded 2 of the 5 influences. You kept 3 influences. Winter also suspends turn income.',season('winter'),'Winter · Summon')
    }]
  ];
  const all=groups.flatMap(([group,entries])=>Object.entries(entries).map(([id,lesson])=>({id,group,...lesson})));
  const catalog=enabled=>all.filter(item=>enabled||!item.options.shiki);
  const storageKey=id=>'uramaku.practice.v1.'+id;
  function completed(id){
    try{return root.localStorage.getItem(storageKey(id))==='done';}catch{return false;}
  }
  function menu(list){
    const count=list.filter(item=>completed(item.id)).length;
    const cards=list.map((item,i)=>{
      const done=completed(item.id),newGroup=list[i-1]?.group!==item.group;
      return (newGroup?`<h2>${item.group}</h2>`:'')+`<button data-lesson="${item.id}" class="lesson-tile ${done?'complete':''}">
        <img src="${item.art}" alt=""><span><small>${i===0&&!done?'Start here':String(i+1).padStart(2,'0')}</small>
        <strong>${item.label}</strong></span>${done?'<b aria-label="Completed">✓</b>':'<b aria-hidden="true">→</b>'}
      </button>`;
    }).join('');
    return `<div class="course-intro"><div><small>Uramaku</small><h1 tabindex="-1">Tutorials</h1>
      <p>Choose a tutorial</p></div>
      <div class="course-progress"><b>${count} / ${list.length}</b> completed<progress value="${count}" max="${list.length}" aria-label="Tutorials completed"></progress></div>
      </div><div class="lesson-grid">${cards}</div>`;
  }
  function hint(item,v,layout){
    if(v.lessonResult||v.kind==='handoff')return '';
    if(v.kind==='turn'){
      if(item.id==='riot'&&v.drawer)return 'Choose Extort here or go back to your hand for Loot.';
      if(item.id==='riot'&&v.action&&!['loot','extort'].includes(v.action))return 'Cancel and choose Loot or Extort to complete this tutorial.';
      if(v.action&&item.action&&v.action!==item.action)return 'You can explore this move. To finish this tutorial, cancel and choose '+i18n.action(item.action,'en')+'.';
      if(v.action&&v.needsTarget&&!v.target)return v.action==='curse'?'Choose an opponent with 5 or more coins.':'Select a highlighted opponent. You can change your target before confirming.';
      if(v.action)return 'Confirm your selection to use '+i18n.action(v.action,'en')+'.';
      if(v.drawer&&item.action)return 'Choose '+i18n.action(item.action,'en')+' from the cast. You can claim a role even if it isn’t in your hand.';
      const extra=layout==='hand'&&item.action&&!['earn','purge','loot','overthrow'].includes(item.action)&&
        !v.you.influences.some(id=>root.URAMAKU_ROLES[id].actionId===item.action);
      return item.goal+(extra?' Open “Claim any role” to find it.':'');
    }
    if(v.kind==='deckChoice'&&v.room.pending.purpose==='proof')return 'Mei challenged your Lord. You proved it. Choose Order or Veil for your replacement before Tax resolves.';
    if(v.kind==='deckChoice'&&item.id==='factionSummon')return 'Draw from Order or Veil. Only you see the influence. Everyone can see which deck you chose.';
    if(v.kind==='counterOffer'&&item.id==='defense')return 'False Trail blocks for free. Retaliate costs 5 coins and makes the attacker lose an influence.';
    if(item.id==='springIntrigue'&&v.kind==='information'&&!v.chooseCard)return 'Choose “Pay 2 to hide 2”. Mei must see at least 1 influence in Spring.';
    if(v.kind==='gossip'||(v.kind==='information'&&v.chooseCard)||v.kind==='winterSummon')return '';
    const hints={
      look:v.room.pending?.action==='gossip'?'You each see the other player’s choice. Return the influences to finish Gossip.':'Only you see this reveal. Return the influences to end your turn.',
      deckChoice:'Choose a pile for this draw. The two counts track how many influences are left in each deck.',
      summon:'Select an influence in your hand to replace it or discard the draw to keep both influences.',
      inspect:v.you.privateDraw?.length===1?'Only you can see this influence. Select Return influence to put it back on top.':'The 1st draw was on top. Choose which influence will be drawn next.',
      renounce:'Choose an influence to discard publicly. Draw a replacement and keep all three influences.',
      payment:'Pay the treasury or choose one of your hidden influences to lose.',
      lose:'Select an influence in your hand. A lost influence stays face up and cannot be drawn again.'
    };
    return hints[v.kind]||item.goal;
  }
  function outcome(item,record,v,layout){
    const {action,counter,challenged,inspect}=record;
    if(item.action&&item.action!==action)return [false,'You used '+i18n.action(action,'en')+'. Replay and try '+i18n.action(item.action,'en')+' to finish this tutorial.'];
    if(item.scene==='deal'){
      const coins=v.room.startingCoins;
      return [true,`Everyone started with ${v.room.handSize} influences and ${coins} coin${coins===1?'':'s'}. You received 1 more coin for taking the first turn.`];
    }
    if(item.id==='bluff')return challenged?[true,'Mei couldn’t prove Lord. Tax failed and she lost an influence.']:[false,'Mei collected 2 coins. Replay and try challenging her claim.'];
    if(item.id==='defense'&&challenged)return [false,'Mei proved Assassin. The failed challenge and the attack cost you both influences. Try Counter next time.'];
    if(item.id==='divinate')return [true,'The '+(inspect==='reverse'?'2nd':'1st')+' draw is now on top. You gained 1 coin and kept your original hand.'];
    if(item.id==='factionSummon'||item.id==='factionProof'){
      const deck=i18n.get(record.deck,'en');
      if(item.id==='factionSummon')return [!!record.deck,record.discard?
        'You discarded the draw from '+deck+'. Your hand stayed the same.':
        'You kept the draw from '+deck+' and discarded one influence. The new back shows its faction.'];
      const proved=v.room.cardMoves.some(move=>move.reason==='proof'&&move.playerId===v.you.id);
      return [!!record.deck&&proved,'You replaced Lord from '+deck+'. Mei lost an influence for the failed challenge. Tax still paid you 2 coins.'];
    }
    if(item.id==='riotWealth'){
      const {winType,winner,economyWinThreshold:goal}=v.room;
      if(winType!=='economy'||!v.room.players.some(p=>p.id===v.you.id&&p.name===winner))return [false,'You still need to reach '+goal+' coins. Replay and try Earn.'];
      const how=v.room.treasuryCoins===0?'You took the last treasury coin.':'You took coins from another player.';
      return [true,how+' You won with '+v.you.coins+' coins. Reaching '+goal+' ends this match immediately, even with opponents still in play.'];
    }
    if(item.id==='riot')return ['loot','extort'].includes(action)?
      [true,action==='loot'?'Loot took 1 coin without a challenge. The treasury stayed empty, so Riot continues.':
        'Extort took 2 coins from your opponent. They could have challenged or countered. The treasury stayed empty.']:
      [false,'Choose Loot or Extort to take coins from another player during Riot.'];
    if(item.id==='springIntrigue'){
      if(counter==='courtesan')return [true,'Gossip showed two influences each in Spring. You each kept your third influence private.'];
      if(record.concealment!=='keepTwo'){
        return [false,'To finish the tutorial, choose Gossip or allow Intrigue and pay to hide 2 influences.'];
      }
      if(counter==='lord')return [true,'Authority stopped Intrigue before its Spring rule could apply. Replay and allow Intrigue to try hiding influences.'];
      const hidden=7-v.you.coins;
      return [true,`You showed ${3-hidden} of your 3 influences privately. In Spring you must show at least 1.`];
    }
    if(item.id==='hide'){
      const spent=7-v.you.coins;
      return [true,spent?`You paid Mei ${spent} coin${spent===1?'':'s'} to hide ${spent===1?'one influence':'both influences'}.`:'You showed Mei both influences privately and kept your coins.'];
    }
    if(item.id==='loss')return [true,'The face-up influence stays out of play. You can still claim any role with your remaining influence.'];
    if(item.detail)return [true,item.detail];
    const outcomes={
      assassin:'False Trail blocked Assassinate. You kept your coins and both influences.',
      swordsman:'You paid 5 coins to Retaliate. Mei lost an influence instead.',
      kingpin:'Intimidate stopped Extort. Your coins are safe.',
      magistrate:'Mei chose to pay 2 coins to you when you claimed Enforce.',
      lord:'Authority stopped Intrigue. Mei saw neither influence.',
      courtesan:'You each showed one influence privately. Neither player lost an influence.',
      shrineMaiden:'Purify blocked Curse. Your hand and coins stayed intact.',
      abbot:'Renounce blocked Curse. You discarded one influence publicly and drew a replacement.'
    };
    return outcomes[counter]?[true,outcomes[counter]]:[false,'You let the action through. Replay and choose a counter to block it.'];
  }
  function create(item,last){
    const model=root.URAMAKU_SCENES.create(item.scene,4,item.options);
    const record={};
    let lessonResult,watching=!!model.opening;
    function dispatch(cmd,value,layout){
      const before=model.snapshot();
      if(lessonResult)return;
      if(watching){if(cmd==='continue')watching=false;return;}
      model.dispatch(cmd,value);
      const v=model.snapshot();
      if(cmd==='play')record.action=before.action;
      if(cmd==='counter'&&before.kind==='counterOffer')record.counter=value;
      if(cmd==='counter'&&before.kind==='information')record.concealment=value;
      if(cmd==='challenge')record.challenged=true;
      if(cmd==='inspect')record.inspect=value;
      if(cmd==='deck')record.deck=value;
      if(cmd==='discard')record.discard=true;
      if(v.kind==='done'||(item.scene==='deal'&&v.kind==='turn')){
        const [passed,detail]=outcome(item,record,v,layout);
        lessonResult={passed,detail,last};
        if(passed)try{root.localStorage.setItem(storageKey(item.id),'done');}catch{}
      }
    }
    function snapshot(){
      const v=model.snapshot();
      if(watching)return {...v,kind:'purgeIntro',chooseCard:false};
      return lessonResult?{...v,kind:'done',lessonResult}:v;
    }
    return {dispatch,snapshot,opening:model.opening};
  }
  root.URAMAKU_LESSONS={catalog,menu,hint,create};
})(window);
