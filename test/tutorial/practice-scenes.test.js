'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const preview=require('../helpers/preview-harness');
const html=fs.readFileSync(require.resolve('../../public/tutorial.html'),'utf8');
assert(!/socket\.io|tutorial\.js|app\.js/.test(html));
const practice=(search='',enabled=true,animate=false)=>preview(search,enabled,animate,html);
{
  const h=practice();
  const sound=h.find('.practice-tools #uramakuSoundControls');
  assert(sound&&!h.find('footer')&&h.find('#practiceNav').hidden);
  h.click('#uramakuSoundSettings');
  assert(!h.find('#uramakuSoundPanel').hidden);
  const volume=h.find('#sound-master');
  volume.value='38';volume.oninput();
  assert.equal(h.find('#sound-master-value').textContent,'38%');
  h.click('#closeSoundSettings');
  h.click('[data-lesson="deal"]');
  assert.equal(h.find('.practice-tools #uramakuSoundControls'),sound);
  assert(!h.find('#practiceNav').hidden);
  for(const id of ['allLessons','scene','reset'])assert(h.find('.practice-tools #practiceNav #'+id));
  assert.match(h.find('.prompt').textContent,/6 types of influence.*3 copies of each/);
  h.click('#uramakuSoundSettings');
  assert.equal(h.find('#sound-master').getAttribute('value'),'38');
  h.dispatchDocument('keydown',{key:'Escape',preventDefault(){}});
  assert(h.find('#uramakuSoundPanel').hidden);
  h.click('#allLessons');
  assert(h.find('#practiceNav').hidden&&!h.find('footer'));
  h.click('[data-lesson="spring"]');
  assert.equal(sound.getAttribute('data-season'),'spring');
  h.click('#uramakuSoundToggle');
  assert.equal(sound.getAttribute('data-season'),'spring');
  h.click('#allLessons');
  assert(!sound.getAttribute('data-season'));
}
{
  const h=practice('?lesson=divinate&layout=compare',false);
  assert(!h.find('#lessonLibrary').hidden);
  assert.equal(h.find('.course-intro h1').textContent,'Tutorials');
  assert.equal(h.find('.course-intro p').textContent,'Choose a tutorial');
  assert(!h.find('[data-lesson="shiki"]'));
  assert(!h.find('[data-lesson="divinate"]'));
  assert(h.find('[data-lesson="factions"]'));
  assert(h.find('[data-lesson="riot"]'));
  assert(!h.find('#languageToggle'));
  h.click('[data-lesson="tax"]');
  h.click('.move[data-value="earn"]');h.click('[data-do="play"]');
  assert.equal(h.find('.prompt-done h2').textContent,'Try again');
  assert(!h.find('[data-do="next"]'));
  h.click('[data-do="reset"]');
  h.click('.face[data-value="tax"]');assert(!h.find('[data-view]'));
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Lord');
  h.click('[data-do="play"]');
  assert.equal(h.find('.prompt-done h2').textContent,'Tutorial complete');
  h.click('[data-do="next"]');
  assert.equal(h.find('.decision-question').textContent,'Challenge Tax');
  h.click('[data-pass]');
  assert.equal(h.find('.prompt-done h2').textContent,'Try again');
  h.click('#allLessons');
  assert(h.find('.complete[data-lesson="tax"]'));
  assert(!h.find('.complete[data-lesson="bluff"]'));
  assert(h.find('#preview').hidden);
}
{
  const h=practice('?layout=table&lesson=springIntrigue');
  h.click('[data-counter="lord"]');
  assert.equal(h.find('.prompt-done h2').textContent,'Try again');
  assert(!h.find('[data-do="next"]'));
  h.click('[data-do="reset"]');
  h.click('[data-decline]');
  assert.equal(h.find('.prompt h2').textContent,'Hide 2 influences');
  h.click('[data-counter="keepOne"]');
  assert.match(h.find('.prompt').textContent,/Choose 1 influence/);
  h.click('[data-do="card"][data-value="0"]');
  assert(!h.find('[data-do="next"]'));
  h.click('[data-do="reset"]');
  h.click('[data-counter="courtesan"]');
  h.click('[data-do="card"][data-value="0"]');
  assert.match(h.find('.prompt').textContent,/1 more influence/);
  h.click('[data-do="card"][data-value="1"]');
  h.click('[data-do="close"]');
  assert(h.find('[data-do="next"]'));
  h.click('[data-do="reset"]');
  assert(!h.find('[data-do="next"]'));
}
for(const layout of ['table','hand']){
  const h=practice('?layout='+layout);
  const act=(action,target=false)=>{
    if(!h.find('.move[data-value="'+action+'"]'))h.click('[data-do="drawer"]');
    h.click('.move[data-value="'+action+'"]');
    if(target)h.click('.select-seat[data-value="mei"]');
    h.click('[data-do="play"]');
  };
  const cmd=name=>h.click('[data-do="'+name+'"]');
  const counter=role=>h.click('[data-counter="'+role+'"]');
  const card=i=>h.click('[data-do="card"][data-value="'+i+'"]');
  const steps={
    deal(){cmd('deal');assert.equal(h.find('.self').querySelectorAll('.room-role-card').length,2);},
    earn(){act('earn');}, tax(){act('tax');}, bluff(){h.click('[data-challenge]');assert.match(h.find('.prompt').textContent,/You challenge Mei/);h.drain();assert(h.find('[data-seat="mei"] .lost'));},
    extort(){act('extort',true);},intrigue(){act('intrigue',true);cmd('close');},summon(){act('summon');card(1);},
    assassinate(){act('assassinate',true);},contract(){act('hireBlade',true);},purge(){act('purge',true);},
    defense(){h.click('[data-open-counter]');counter('swordsman');},protect(){counter('magistrate');},
    privacy(){counter('courtesan');card(0);cmd('close');},hide(){counter('keepOne');card(1);},loss(){
      assert.match(h.find('.prompt').textContent,/Mei uses Purge on you/);
      assert(!h.find('[data-do="card"]'));cmd('continue');
      assert.match(h.find('.prompt').textContent,/Lose an influence/);card(0);
    },
    factions(){cmd('deal');h.click('[data-deck="order"]');h.click('[data-deck="underworld"]');},
    factionSummon(){
      act('summon');h.click('[data-deck="order"]');
      assert(h.find('.prompt-summon'));card(1);
      assert.match(h.find('.prompt').textContent,/draw from Order/);
    },
    factionProof(){
      act('tax');assert.match(h.find('.prompt').textContent,/Mei challenges you/);h.drain();assert.match(h.find('.prompt').textContent,/Mei challenged/);
      h.click('[data-deck="underworld"]');h.drain();assert(h.find('[data-seat="mei"] .lost'));
      assert.match(h.find('.prompt').textContent,/from Veil/);
    },
    riotEarn(){
      assert.equal(h.find('.bank .coin').textContent,'4');act('earn');
      assert.equal(h.find('.bank .coin').textContent,'2');
    },
    riotTax(){
      assert.equal(h.find('.bank .coin').textContent,'2');act('tax');
      assert(h.find('.bank.chaos'));assert.equal(h.find('.bank .coin').textContent,'0');
    },
    riot(){act('loot',true);assert(h.find('.bank.chaos'));},
    riotOverthrow(){
      assert(h.find('.bank.chaos'));act('overthrow',true);
      assert(!h.find('.bank.chaos'));assert.equal(h.find('.bank .coin').textContent,'5');
      assert.match(h.find('.prompt').textContent,/Mei lost 1 influence to Overthrow/);
      h.fire(1500);
      assert.equal(h.find('.bank .coin').textContent,'4');
    },
    riotWealth(){
      assert.equal(h.find('.bank .coin').textContent,'1');act('earn');
      assert.equal(h.find('.prompt h2').textContent,'You gain 1 coin from Earn.');
      h.fire(1500);
      assert.match(h.find('.prompt-done').textContent,/You won with 14 coins/);
    },
    shiki(){cmd('deal');assert.equal(h.find('.self').querySelectorAll('.room-role-card').length,3);assert(!h.find('.seasonal'));},
    curse(){act('curse',true);},ward(){counter('abbot');card(0);},
    spring(){act('tax');},
    springIntrigue(){h.click('[data-decline]');assert(!h.find('[data-counter="concealAll"]'));counter('keepTwo');card(0);card(1);},
    divineBasic(){
      act('divinate');
      assert.equal(h.find('.prompt').querySelectorAll('.room-role-card').length,1);
      assert(!h.find('[data-inspect="reverse"]'));
      h.click('[data-inspect="keep"]');
    },
    divinate(){
      act('divinate');
      assert.equal(h.find('[data-draw-order="1"] .draw-number').textContent,'1st draw');
      assert.equal(h.find('[data-draw-order="2"] .draw-number').textContent,'2nd draw');
      assert.notEqual(h.find('[data-draw-order="1"] img').getAttribute('src'),h.find('[data-draw-order="2"] img').getAttribute('src'));
      h.click('[data-inspect="reverse"]');
      assert(h.find('.prompt-done').textContent.includes('2nd draw'));
    },
    fall(){act('purge',true);},winter(){act('summon');h.click('[data-choose-card]');card(0);}
  };
  const categories=Array.from(h.find('#lessonLibrary').querySelectorAll('h2'),el=>el.textContent);
  assert(categories.includes('Factions')&&categories.includes('Riot')&&!categories.includes('Game modes'));
  const tiles=h.find('#lessonLibrary').querySelectorAll('[data-lesson]');
  assert.equal(tiles.length,Object.keys(steps).length);
  for(const tile of tiles){
    const id=tile.dataset.lesson;
    h.click('[data-lesson="'+id+'"]');
    assert(h.window.location.search.includes('lesson='+(id==='divinate'?'divine':id)));
    assert(h.find('.table.n4'));assert(!h.find('[data-view]'));
    assert(!h.find('#lessonCoach'));
    assert(!h.find('.scene-guide'));
    const title=h.find('.prompt h2')||h.find('.prompt .decision-question');
    assert(title?.textContent,id);
    const hint=h.find('.prompt .step-hint')||h.find('.prompt .challenge-claim-summary');
    assert(hint?.textContent.length>12,id);
    if(id==='tax')assert.equal(title.textContent,'Tax');
    if(id==='bluff')assert.equal(title.textContent,'Challenge Tax');
    assert(!h.find('[data-do="next"]'));
    steps[id]();
    h.drain();
    assert.equal(h.find('.prompt-done h2')?.textContent,'Tutorial complete',id);
    assert(!h.find('[data-do="continue"]'));
    assert(h.find('[data-do="next"]'),id);
    assert(!/undefined|\bnull\b|NaN/.test(h.find('#preview').innerHTML),id);
    if(id==='winter')cmd('next');
    else h.click('#allLessons');
    assert(h.find('.complete[data-lesson="'+id+'"]'),id);
  }
  assert.equal(h.find('.course-progress b').textContent,tiles.length+' / '+tiles.length);
}
{
  const h=practice('?lesson=deal',true,true);
  h.click('[data-do="deal"]');assert(h.find('.card-flip-layer'));
  h.click('#allLessons');h.drain();
  assert(!h.find('.card-flip-layer'));assert(!h.find('#preview').hasAttribute('aria-busy'));
}
{
  const h=practice('?layout=hand&lesson=riot',false);
  h.click('.face[data-value="extort"]');h.click('.select-seat');h.click('[data-do="play"]');
  assert.match(h.find('.prompt-done').textContent,/Extort took 2 coins/);
  assert(h.find('[data-do="next"]'));
}
{
  const h=practice('?layout=hand&lesson=riotWealth',false);
  h.click('.face[data-value="extort"]');h.click('.select-seat');h.click('[data-do="play"]');
  assert.match(h.find('.prompt h2').textContent,/You extorted 2 coins from/);
  h.fire(1500);
  assert.match(h.find('.prompt-done').textContent,/You won with 15 coins/);
  assert(h.find('[data-do="next"]'));
}
{
  const h=practice('?layout=table&lesson=factionSummon',false);
  h.click('.move[data-value="summon"]');h.click('[data-do="play"]');
  h.click('[data-deck="underworld"]');h.click('[data-do="discard"]');
  assert.match(h.find('.prompt-done').textContent,/discarded the draw from Veil/);
  assert(h.find('[data-do="next"]'));
}
{
  const h=practice('?layout=table&lesson=loss',true,true);
  assert(h.find('.action-flight'));assert(!h.find('[data-do="card"]'));h.drain();
  h.click('[data-do="continue"]');assert(h.find('[data-do="card"]'));
}
{
  const h=practice('?layout=table&lesson=riotEarn',true,true);
  h.click('.move[data-value="earn"]');h.click('[data-do="play"]');
  assert.match(h.find('.prompt-handoff').textContent,/4 → 3/);h.fire(850);
  assert.match(h.find('.prompt-done').textContent,/leaving 2/);
}
console.log('All tutorials complete in Table, including saved Hand links. Gating, replay, feedback, progress, opening animation cancellation and private choices passed.');
