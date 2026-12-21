'use strict';
const assert=require('node:assert/strict');
const preview=require('../helpers/preview-harness');
const table=(scene,options='',animate=false)=>preview('?layout=table&scene='+scene+options,true,animate);
const summer='&modes=seasons&season=summer';
const spring='&modes=seasons&season=spring';

{
  const h=table('turn',spring);
  assert(!h.find('.move-reference'));
  assert(!h.find('[data-reference]'));
  assert(!h.find('.move').hasAttribute('title'));
  assert(!h.find('.face').hasAttribute('title'));
  h.click('.face[data-value="tax"]');
  assert.match(h.find('.prompt').textContent,/Collect 3 coins/);
  assert(!h.find('.move[data-value="earn"]').onpointermove);
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Lord');
  h.click('.move[data-value="extort"]');
  h.click('.select-seat[data-value="mei"]');
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Kingpin on Mei');
  h.click('[data-view="hand"]');
  assert(!h.find('.move-reference'));
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Kingpin on Mei');
}
{
  const h=table('intrigue');
  h.click('[data-counter="keepOne"]');
  assert.match(h.find('.prompt').textContent,/Choose 1 influence to keep hidden/);
  assert(!h.find('.move-slot'));
  assert.match(table('gossip').find('.prompt').textContent,/Choose 1 influence to show privately/);
  const two=table('gossip',spring);
  assert.match(two.find('.prompt').textContent,/Choose 2 influences to show privately/);
  two.click('[data-do="card"][data-value="0"]');
  assert.match(two.find('.prompt').textContent,/Choose 1 more influence/);
  const winter=table('summon','&modes=seasons&season=winter');
  assert.match(winter.find('.prompt').textContent,/Choose 2 influences to discard/);
  winter.click('[data-choose-card="4"]');
  assert.match(winter.find('.prompt').textContent,/Choose 1 more influence to discard/);
  const chosen=winter.find('[data-choose-card="4"]');
  assert.equal(chosen.getAttribute('aria-pressed'),'true');
  assert(chosen.classList.contains('card-chosen'));
  chosen.onkeydown({key:'Enter',preventDefault(){}});
  assert(!winter.find('.card-chosen'));
  assert.match(winter.find('.prompt').textContent,/Choose 2 influences to discard/);
  winter.click('[data-do="card"][data-value="1"]');
  assert(winter.find('[data-do="card"][data-value="1"]').classList.contains('selected-card'));
  winter.click('.selected-card');
  assert(winter.find('[data-do="card"][data-value="1"]').classList.contains('pick'));
  assert.match(winter.find('.prompt').textContent,/Choose 2 influences to discard/);
  winter.click('[data-do="card"][data-value="0"]');
  winter.click('[data-choose-card="3"]');
  assert(winter.find('.prompt-done'));
}
for(const scene of ['divine','divinate']){
  const h=table(scene,summer);
  assert(h.window.location.search.includes('scene=divine'));
  assert.equal(h.find('.prompt h2').textContent,'You gain 1 coin from Divine.');
  assert.doesNotMatch(h.find('#preview').textContent,/Divinate|within one deck|single deck/);
  assert.match(h.find('.prompt').textContent,/which influence goes back on top/);
}
{
  const h=table('divine',summer.replace('seasons','seasons,factions'));
  assert.match(h.find('.prompt').textContent,/Reorder only within one deck/);
  h.click('[data-deck="order"]');h.click('[data-deck="underworld"]');
  assert(!h.find('[data-inspect="reverse"]'));
}
function extort(h){
  h.click('.move[data-value="extort"]');h.click('.select-seat[data-value="mei"]');h.click('[data-do="play"]');
}
for(const [options,income] of [['','+1'],[spring,'+2'],['&modes=seasons&season=winter',null]]){
  const h=table('turn',options,true);
  extort(h);
  assert(h.find('.prompt-handoff'));
  assert(h.find('.stage').inert);
  assert(h.find('.active[data-seat="you"]'));
  assert.equal(h.find('[data-seat="mei"] .change').textContent,income?'-2':'-3');
  h.fire(850);
  assert(!h.find('#preview').hasAttribute('aria-busy'));
  assert(h.find('.prompt-done'));
  assert(h.find('.active[data-seat="mei"]'));
  assert.equal(h.find('[data-seat="mei"] .change')?.textContent??null,income);
  h.drain();
  h.click('[data-do="continue"]');
  assert(h.find('.prompt-handoff'));
  assert(!h.find('.self .change'));
  h.fire(850);
  assert(h.find('.active.self'));
  assert.equal(h.find('.self .change').textContent,income===null?'+2':'+1');
  h.drain();
}
{
  const h=table('turn','',true);
  extort(h);h.click('#reset');h.drain();
  assert(h.find('.prompt-turn'));assert(h.find('.active.self'));
  extort(h);h.click('[data-view="hand"]');h.drain();
  assert(h.find('.hand .prompt-done'));assert(!h.find('#preview').hasAttribute('aria-busy'));
  const instant=table('turn');
  extort(instant);assert(instant.find('.prompt-done'));
}
console.log('Unobstructed Table, influence instructions, Divine deck rules, separate action and income, cancellation and reduced motion passed.');
