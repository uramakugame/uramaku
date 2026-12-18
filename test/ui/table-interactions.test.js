'use strict';
const assert=require('node:assert/strict');
const preview=require('../helpers/preview-harness');
const table=(scene,options='',animate=false)=>preview('?layout=table&scene='+scene+options,true,animate);
const summer='&modes=seasons&season=summer';
const spring='&modes=seasons&season=spring';

{
  const h=table('turn',spring);
  const hover=h.find('[data-reference="intrigue"]');
  const panel=h.find('.table-center .move-reference');
  assert(!hover.hasAttribute('title'));
  assert(!h.find('.face').hasAttribute('title'));
  hover.onpointermove({pointerType:'touch'});
  assert(panel.hidden);
  hover.onpointermove({pointerType:'mouse'});
  assert(!panel.hidden);
  assert.equal(hover.getAttribute('aria-describedby'),panel.id);
  assert.match(panel.textContent,/Courtesan.*Intrigue.*at least 1.*Gossip.*2 cards/s);
  hover.onpointerleave();
  assert(panel.hidden);
  assert(!hover.hasAttribute('aria-describedby'));
  h.click('.face[data-value="tax"]');
  assert.match(h.find('.prompt').textContent,/Collect 3 coins/);
  const earn=h.find('[data-reference="earn"]');
  earn.onfocus();
  assert.match(h.find('.move-reference').textContent,/Cannot be challenged/);
  assert.doesNotMatch(h.find('.move-reference').textContent,/Counter/);
  h.dispatchDocument('keydown',{key:'Escape'});
  assert(h.find('.move-reference').hidden);
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Lord');
  h.click('.move[data-value="extort"]');
  h.click('.select-seat[data-value="mei"]');
  const other=h.find('[data-reference="tax"]');
  other.onfocus();other.onblur();
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Kingpin on Mei');
  h.click('[data-view="hand"]');
  assert(!h.find('.move-reference'));
  assert.equal(h.find('[data-do="play"]').textContent,'Claim Kingpin on Mei');
}
{
  const h=table('intrigue');
  h.click('[data-counter="keepOne"]');
  assert.match(h.find('.prompt').textContent,/Choose 1 card to keep hidden/);
  const disabled=h.find('.move-slot[data-reference="tax"]');
  disabled.onfocus();
  assert.match(h.find('.move-reference').textContent,/Tax.*Authority.*Block Intrigue/s);
  disabled.onblur();
  assert(h.find('.prompt-information'));
  assert.match(table('gossip').find('.prompt').textContent,/Choose 1 card to show privately/);
  const two=table('gossip',spring);
  two.click('[data-do="card"][data-value="0"]');
  assert.match(two.find('.prompt').textContent,/Choose 1 more/);
}
for(const scene of ['divine','divinate']){
  const h=table(scene,summer);
  assert(h.window.location.search.includes('scene=divine'));
  assert.equal(h.find('.prompt h2').textContent,'Divine');
  h.find('[data-reference="divinate"]').onfocus();
  assert.doesNotMatch(h.find('#preview').textContent,/Divinate|within one deck|single deck/);
  assert.match(h.find('.move-reference').textContent,/Divine.*2 cards.*Purify/s);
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
console.log('Table action previews, one-card instructions, Divine deck rules, separate action and income, cancellation and reduced motion passed.');
