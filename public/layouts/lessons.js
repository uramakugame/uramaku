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
      deal:deal('Your opening hand','Start the deal. You start with 2 hidden influences. Lose both and you’re out.'),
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
      defense:respond('challenge','Pass and counter','assassinate','Pass on the challenge, then try a counter. You can bluff when claiming a counter, too.'),
      protect:respond('protect','Stop Extort','summon','Mei wants your coins. Try Intimidate to block her or Enforce to demand payment.'),
      privacy:respond('privacy','Authority or Gossip','intrigue','Keep your hand private with Authority or trade a glimpse with Gossip. You hold both roles.'),
      hide:respond('intrigue','Pay for secrecy','earn','The counter window has closed. Decide how much to pay to keep influences hidden from Mei.'),
      loss:respond('loss','Lose an influence','purge','Mei used Purge. Choose which influence to turn face up. The other influence stays hidden.')
    }],
    ['Game modes',{
      factions:deal('Factions','Start the draft. Choose Order or Veil for each draw. Other players see the faction of each influence.',{factions:true}),
      riot:respond('chaos','Riot','loot','The treasury is empty. Try Loot to take a coin or Overthrow to spend 5 and remove an influence.',{riot:true})
    }],
    ['Shiki',{
      shiki:deal('The expanded hand','Deal three influences each. Shiki adds Shrine Maiden and Abbot. Seasons is off for this scene.',shiki),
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
    return `<div class="course-intro"><div><small>Uramaku</small><h1 tabindex="-1">Practice scenes</h1>
      <p>Choose a scene to play against scripted opponents. Replay it to try a different choice.</p></div>
      <div class="course-progress"><b>${count} / ${list.length}</b> completed<progress value="${count}" max="${list.length}" aria-label="Scenes completed"></progress></div>
      </div><div class="lesson-grid">${cards}</div>`;
  }
  function hint(item,v,layout){
    if(v.lessonResult)return v.lessonResult.passed?'Replay to try another choice, or move on.':item.goal;
    if(v.kind==='turn'){
      if(item.id==='riot'&&v.drawer)return 'Choose Back to hand to find Loot and Overthrow.';
      if(v.action&&item.action&&v.action!==item.action)return 'You can explore this move. To finish this scene, cancel and choose '+i18n.action(item.action,'en')+'.';
      if(v.action&&v.needsTarget&&!v.target)return v.action==='curse'?'Choose an opponent with 5 or more coins.':'Select a highlighted opponent. You can change your target before confirming.';
      if(v.action)return 'Check the effect and confirm your choice. You can still cancel.';
      if(v.drawer&&item.action)return 'Choose '+i18n.action(item.action,'en')+' from the cast. You can claim a role even if it isn’t in your hand.';
      const extra=layout==='hand'&&item.action&&!['earn','purge'].includes(item.action)&&
        !v.you.influences.some(id=>v.room.roles[id].actionId===item.action);
      return item.goal+(extra?' Open “Claim any role” to find it.':'');
    }
    if(v.kind==='counterOffer'&&item.id==='defense')return 'False Trail blocks for free. Retaliate costs 5 coins and makes the attacker lose an influence.';
    if(item.id==='springIntrigue'&&v.kind==='gossip')return 'Select two different influences from your hand to show Mei privately.';
    if(item.id==='springIntrigue'&&v.kind==='information')return v.chooseCard?'Pick the influences to keep hidden. Mei will only see the rest.':'You can hide up to two influences. One must be shown even if you can afford all three.';
    if(v.kind==='information'&&v.chooseCard)return 'Select the influence you want to keep hidden. Only Mei will see what you reveal.';
    const hints={
      look:'Only you can see this view. Return the influences when you’re ready.',
      deckChoice:'Choose a pile for this draw. The two counts track how many influences are left in each deck.',
      summon:'Select an influence in your hand to replace it or discard the draw to keep both influences.',
      winterSummon:'Pick two discards from your hand and the two new influences. Your first selection is marked.',
      inspect:'The 1st draw was on top. Choose which influence will be drawn next.',
      renounce:'Choose an influence to discard publicly. Draw a replacement and keep all three influences.',
      gossip:'Select one influence to show Mei. She will show you one influence in return.',
      payment:'Pay the treasury or choose one of your hidden influences to lose.',
      lose:'Select an influence in your hand. A lost influence stays face up and cannot be drawn again.'
    };
    return hints[v.kind]||item.goal;
  }
  function outcome(item,record,v,layout){
    const {action,counter,challenged,inspect}=record;
    if(item.action&&item.action!==action)return [false,'You used '+i18n.action(action,'en')+'. Replay and try '+i18n.action(item.action,'en')+' to finish this scene.'];
    if(item.scene==='deal'){
      const coins=v.room.shiki?2:1;
      return [true,`Everyone started with ${v.room.handSize} influences and ${coins} coin${coins===1?'':'s'}. You received 1 more coin for taking the first turn.`];
    }
    if(item.id==='bluff')return challenged?[true,'Mei couldn’t prove Lord. Tax failed and she lost an influence.']:[false,'Mei collected 2 coins. Replay and try challenging her claim.'];
    if(item.id==='defense'&&challenged)return [false,'Mei proved Assassin. The failed challenge and the attack cost you both influences. Try passing first.'];
    if(item.id==='divinate')return [true,'The '+(inspect==='reverse'?'2nd':'1st')+' draw is now on top. You gained 1 coin and kept your original hand.'];
    if(item.id==='riot')return ['loot','overthrow'].includes(action)?
      [true,action==='loot'?'Loot took 1 coin. Chaos continues while the treasury is empty.':'Overthrow returned 5 coins to the treasury. Earn and Purge are available again.']:
      [false,'That role still works during Chaos. Try Loot or Overthrow to see how the general actions change.'];
    if(item.id==='springIntrigue'){
      if(counter==='courtesan')return [true,'Gossip showed two influences each in Spring. You each kept your third influence private.'];
      if(layout==='table'&&record.concealment!=='keepTwo'){
        return [false,'To finish the scene, choose Gossip or allow Intrigue and pay to hide 2 influences.'];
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
