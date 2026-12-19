'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const preview=require('../helpers/preview-harness');
const html=fs.readFileSync(require.resolve('../../public/tutorial.html'),'utf8');
assert(!/socket\.io|tutorial\.js|app\.js/.test(html));
const practice=(search='',enabled=true,animate=false)=>preview(search,enabled,animate,html);
{
  const h=practice('?lesson=divinate&layout=compare',false);
  assert(!h.find('#lessonLibrary').hidden);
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
  h.click('.face[data-value="tax"]');h.click('[data-view="hand"]');
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Lord');
  h.click('[data-do="play"]');
  assert.equal(h.find('.prompt-done h2').textContent,'Scene complete');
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
    earn(){act('earn');}, tax(){act('tax');}, bluff(){h.click('[data-challenge]');assert(h.find('[data-seat="mei"] .lost'));},
    extort(){act('extort',true);},intrigue(){act('intrigue',true);cmd('close');},summon(){act('summon');card(1);},
    assassinate(){act('assassinate',true);},contract(){act('hireBlade',true);},purge(){act('purge',true);},
    defense(){h.click('[data-pass]');counter('swordsman');},protect(){counter('magistrate');},
    privacy(){counter('courtesan');card(0);cmd('close');},hide(){counter('keepOne');card(1);},loss(){card(0);},
    factions(){cmd('deal');h.click('[data-deck="order"]');h.click('[data-deck="underworld"]');},
    riot(){act('loot',true);},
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
  const tiles=h.find('#lessonLibrary').querySelectorAll('[data-lesson]');
  assert.equal(tiles.length,Object.keys(steps).length);
  for(const tile of tiles){
    const id=tile.dataset.lesson;
    h.click('[data-lesson="'+id+'"]');
    assert(h.window.location.search.includes('lesson='+(id==='divinate'?'divine':id)));
    assert(h.find('.'+layout+'.n4'));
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
    assert.equal(h.find('.prompt-done h2')?.textContent,'Scene complete',id);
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
console.log('All practice scenes complete in Table and Hand. Gating, replay, feedback, progress, opening animation cancellation and private choices passed.');
