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
  const groups=[
    ['First steps',{
      deal:deal('Your opening hand','Start the deal. Your two hidden cards are your influences. Lose both and you’re out.'),
      earn:play('earn','Choose Earn. This general action gives you a coin without making a role claim.',
        'You gained 1 coin. Earn is separate from the income you receive at the start of a turn.'),
      tax:play('tax','Select Tax or your Lord, then claim Lord. A player can challenge a role claim.',
        'The table passed. Tax gave you 2 coins and your Lord stayed hidden.'),
      bluff:respond('bluff','Challenge a claim','tax','Mei claims Lord. Challenge her to make her prove it. If she can, you lose an influence.')
    }],
    ['Take an action',{
      extort:play('extort','Try a bluff. You have no Kingpin, but you can still use Extort on another player.',
        'Your bluff worked. You took 2 coins. A successful challenge would have cost you an influence.'),
      intrigue:play('intrigue','Use Intrigue on an opponent. They can pay you to keep cards hidden.',
        'Your opponent revealed their cards privately. You returned them without taking an influence.'),
      summon:play('summon','Claim Magistrate with Summon. Choose whether to keep the new card.',
        'You discarded one card. Your hand size stayed the same.'),
      assassinate:play('assassinate','Claim Assassin and choose a target. Assassinate costs 3 coins.',
        'Nobody challenged or countered. Your target lost an influence and you spent 3 coins.'),
      contract:play('hireBlade','Use Contract to claim Swordsman. Choose a target and pay 5 coins.',
        'Contract cost 5 coins. A player could challenge the claim, but the target had no counter.'),
      purge:play('purge','Spend all 7 coins on Purge. No role is required.',
        'Purge removed an influence. Nobody could challenge or counter this general action.')
    }],
    ['Defend your hand',{
      defense:respond('challenge','Pass and counter','assassinate','Pass on the challenge, then try a counter. You can bluff when claiming a counter, too.'),
      protect:respond('protect','Stop Extort','summon','Mei wants your coins. Try Intimidate to block her or Enforce to demand payment.'),
      privacy:respond('privacy','Authority or Gossip','intrigue','Keep your hand private with Authority or trade a glimpse with Gossip. You hold both roles.'),
      hide:respond('intrigue','Pay for secrecy','earn','The counter window has closed. Decide how much to pay to keep cards hidden from Mei.'),
      loss:respond('loss','Lose an influence','purge','Mei used Purge. Choose which card to turn face up. The other card stays hidden.')
    }],
    ['Game modes',{
      factions:deal('Factions','Start the draft. Choose Order or Veil for each card. Other players can see the back of each card.',{factions:true}),
      riot:respond('chaos','Riot','loot','The treasury is empty. Try Loot to take a coin or Overthrow to spend 5 and remove an influence.',{riot:true})
    }],
    ['Shiki',{
      shiki:deal('The expanded hand','Deal three cards each. Shiki adds Shrine Maiden and Abbot. Seasons is off for this scene.',shiki),
      curse:play('curse','Claim Abbot and target a player with at least 5 coins. They can pay the treasury or lose an influence.',
        'The target paid 2 coins to the treasury. You received none of that payment.',shiki),
      ward:respond('curse','Counter Curse','divinate','Use Purify to block Curse or try Renounce to replace a card as well.',shiki)
    }],
    ['Seasons',{
      spring:play('tax','Try Tax in Spring. The season changes once everyone has taken a turn.',
        'Tax gave you 3 coins. Spring also raises start-of-turn income to 2.',season('spring'),'Spring · Tax'),
      springIntrigue:respond('privacy','Spring · Intrigue','intrigue','Allow Intrigue and pay to keep two cards hidden, or choose Gossip to exchange two cards each.',season('spring')),
      divinate:play('divinate','Select Divine or your Shrine Maiden. In Summer, you can inspect two cards and decide which goes on top.',
        '',season('summer'),'Summer · Divine'),
      fall:play('purge','Use Purge at its Fall price. Attacks cost 1 coin less this round.',
        'You spent 6 coins and kept 1. This discount ends when Winter begins.',season('fall'),'Fall · Purge'),
      winter:play('summon','Try Summon in Winter. You get two draws to reshape your hand.',
        'You discarded 2 of the 5 cards. You kept 3 influences. Winter also suspends turn income.',season('winter'),'Winter · Summon')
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
    return `<div class="course-intro"><div><small>Uramaku</small><h1 tabindex="-1">Practice scenes</h1>
      <p>Choose a scene to play against scripted opponents. Replay it to try a different choice.</p></div>
      <div class="course-progress"><b>${count} / ${list.length}</b> completed<progress value="${count}" max="${list.length}" aria-label="Scenes completed"></progress></div>
      </div><div class="lesson-grid">${cards}</div>`;
  }
  function hint(item,v,layout){
    if(v.lessonResult)return v.lessonResult.passed?'Replay to try another choice, or move on.':item.goal;
    if(v.kind==='turn'){
      if(item.id==='riot'&&v.drawer)return 'Choose Back to hand to find Loot and Overthrow.';
      if(layout==='table'&&item.id==='riot'&&v.action&&!['loot','overthrow'].includes(v.action))return 'Cancel and choose Loot or Overthrow to finish this scene.';
      if(v.action&&item.action&&v.action!==item.action)return 'You can explore this move. To finish this scene, cancel and choose '+i18n.action(item.action,'en')+'.';
      if(v.action&&v.needsTarget&&!v.target)return v.action==='curse'?'Choose an opponent with 5 or more coins.':'Select a highlighted opponent. You can change your target before confirming.';
      if(layout==='table'&&v.action){
        const role=Object.values(root.URAMAKU_ROLES).find(r=>r.actionId===v.action);
        const who=v.room.players.find(p=>p.id===v.target)?.name;
        return 'Select “'+(role?'Claim '+role.name:'Use '+i18n.action(v.action,'en'))+(who?' on '+who:'')+'” to play this action.';
      }
      if(v.action)return 'Check the effect and confirm your choice. You can still cancel.';
      if(v.drawer&&item.action)return 'Choose '+i18n.action(item.action,'en')+' from the cast. You can claim a role even if it isn’t in your hand.';
      const extra=layout==='hand'&&item.action&&!['earn','purge'].includes(item.action)&&
        !v.you.influences.some(id=>v.room.roles[id].actionId===item.action);
      return item.goal+(extra?' Open “Claim any role” to find it.':'');
    }
    if(v.kind==='counterOffer'&&item.id==='defense')return 'False Trail blocks for free. Retaliate costs 5 coins and makes the attacker lose an influence.';
    if(layout==='table'&&v.kind==='gossip')return v.room.pending.count===1?'Choose 1 card to show Mei privately. She will show you 1 in return.':
      v.you.selectedSlots.length?'Choose 1 more card to show Mei. Your last card stays hidden.':'Choose 2 cards to show Mei privately. She will show you 2 in return.';
    if(layout==='table'&&v.kind==='information'&&v.chooseCard)return v.room.pending.hideCount===1?'Choose 1 card to keep hidden from Mei.':
      v.you.selectedSlots.length?'Choose 1 more card to keep hidden. Mei will see the remaining card.':'Choose 2 cards to keep hidden. Mei will see the remaining card.';
    if(layout==='table'&&item.id==='springIntrigue'&&v.kind==='information')return 'Select “Pay 2 to hide 2”. In Spring you must show at least 1 card, even if you can afford to hide all 3.';
    if(item.id==='springIntrigue'&&v.kind==='gossip')return 'Select two different cards from your hand to show Mei privately.';
    if(item.id==='springIntrigue'&&v.kind==='information')return v.chooseCard?'Pick the cards to keep hidden. Mei will only see the rest.':'You can hide up to two cards. One must be shown even if you can afford all three.';
    if(v.kind==='information'&&v.chooseCard)return 'Select the card you want to keep hidden. Only Mei will see what you reveal.';
    const hints={
      look:'Only you can see this view. Return the cards when you’re ready.',
      deckChoice:'Choose a pile for this draw. The two counts track how many cards are left in each deck.',
      summon:'Select a card in your hand to replace it or discard the draw to keep both cards.',
      winterSummon:'Pick two discards from your hand and the two new cards. Your first selection is marked.',
      inspect:'The 1st draw was on top. Choose which card will be drawn next.',
      renounce:'Choose a card to discard publicly. Draw a replacement and keep all three influences.',
      gossip:'Select one card to show Mei. She will show you one card in return.',
      payment:'Pay the treasury or choose one of your hidden cards to lose.',
      lose:'Select a card in your hand. A lost influence stays face up and cannot be drawn again.'
    };
    return hints[v.kind]||item.goal;
  }
  function outcome(item,record,v,layout){
    const {action,counter,challenged,inspect}=record;
    if(item.action&&item.action!==action)return [false,'You used '+i18n.action(action,'en')+'. Replay and try '+i18n.action(item.action,'en')+' to finish this scene.'];
    if(item.scene==='deal'){
      const coins=v.room.shiki?2:1;
      return [true,`Everyone started with ${v.room.handSize} cards and ${coins} coin${coins===1?'':'s'}. You received 1 more coin for taking the first turn.`];
    }
    if(item.id==='bluff')return challenged?[true,'Mei couldn’t prove Lord. Tax failed and she lost an influence.']:[false,'Mei collected 2 coins. Replay and try challenging her claim.'];
    if(item.id==='defense'&&challenged)return [false,'Mei proved Assassin. The failed challenge and the attack cost you both cards. Try passing first.'];
    if(item.id==='divinate')return [true,'The '+(inspect==='reverse'?'2nd':'1st')+' draw is now on top. You gained 1 coin and kept your original hand.'];
    if(item.id==='riot')return ['loot','overthrow'].includes(action)?
      [true,action==='loot'?'Loot took 1 coin. Chaos continues while the treasury is empty.':'Overthrow returned 5 coins to the treasury. Earn and Purge are available again.']:
      [false,'That role still works during Chaos. Try Loot or Overthrow to see how the general actions change.'];
    if(item.id==='springIntrigue'){
      if(counter==='courtesan')return [true,'Gossip showed two cards each in Spring. You each kept your third card private.'];
      if(layout==='table'&&record.concealment!=='keepTwo'){
        return [false,'To finish the scene, choose Gossip or allow Intrigue and pay to hide 2 cards.'];
      }
      if(counter==='lord')return [true,'Authority stopped Intrigue before its Spring rule could apply. Replay and allow Intrigue to try hiding cards.'];
      const hidden=7-v.you.coins;
      return [true,`You showed ${3-hidden} of your 3 cards privately. In Spring you must show at least 1.`];
    }
    if(item.id==='hide'){
      const spent=7-v.you.coins;
      return [true,spent?`You paid Mei ${spent} coin${spent===1?'':'s'} to hide ${spent===1?'one card':'both cards'}.`:'You showed Mei both cards privately and kept your coins.'];
    }
    if(item.id==='loss')return [true,'The face-up card stays out of play. You can still claim any role with your remaining influence.'];
    if(item.detail)return [true,item.detail];
    const outcomes={
      assassin:'False Trail blocked Assassinate. You kept your coins and both influences.',
      swordsman:'You paid 5 coins to Retaliate. Mei lost an influence instead.',
      kingpin:'Intimidate stopped Extort. Your coins are safe.',
      magistrate:'Mei chose to pay 2 coins to you when you claimed Enforce.',
      lord:'Authority stopped Intrigue. Mei saw neither card.',
      courtesan:'You each showed one card privately. Neither player lost an influence.',
      shrineMaiden:'Purify blocked Curse. Your hand and coins stayed intact.',
      abbot:'Renounce blocked Curse. You discarded one card publicly and drew a replacement.'
    };
    return outcomes[counter]?[true,outcomes[counter]]:[false,'You let the action through. Replay and choose a counter to block it.'];
  }
  function create(item,last){
    const model=root.URAMAKU_SCENES.create(item.scene,4,item.options);
    const record={};
    let lessonResult;
    function dispatch(cmd,value,layout){
      const before=model.snapshot();
      if(lessonResult)return;
      model.dispatch(cmd,value);
      const v=model.snapshot();
      if(cmd==='play')record.action=before.action;
      if(cmd==='counter'&&before.kind==='counterOffer')record.counter=value;
      if(cmd==='counter'&&before.kind==='information')record.concealment=value;
      if(cmd==='challenge')record.challenged=true;
      if(cmd==='inspect')record.inspect=value;
      if(v.kind==='done'||(item.scene==='deal'&&v.kind==='turn')){
        const [passed,detail]=outcome(item,record,v,layout);
        lessonResult={passed,detail,last};
        if(passed)try{root.localStorage.setItem(storageKey(item.id),'done');}catch{}
      }
    }
    function snapshot(){
      const v=model.snapshot();
      return lessonResult?{...v,kind:'done',lessonResult}:v;
    }
    return {dispatch,snapshot};
  }
  root.URAMAKU_LESSONS={catalog,menu,hint,create};
})(window);
