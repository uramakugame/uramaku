'use strict';
const assert=require('node:assert/strict');
const preview=require('../helpers/preview-harness');
const {create,available}=require('../../public/layouts/scenes');

assert(!available('renounce',{}));
assert(available('opponentSummon',{}));
assert(!preview('?scene=renounce&modes=shiki',false).find('[value="renounce"]'));

// Exercise the engine, including the extra faction choice and a challenged Abbot.
// No replacement identity may appear in the viewer's public exchange history.
for(const scene of ['renounce','opponentSummon'])for(const n of [2,4,6]){
  for(const season of [null,'spring','summer','fall','winter'])for(const factions of [false,true]){
    const model=create(scene,n,{shiki:true,seasons:!!season,season,factions,riot:true});
    const renounce=scene==='renounce';
    const start=model.snapshot();
    assert.equal(start.kind,renounce?'counterClaim':'claim');
    assert.equal(start.room.pending.claimantId,'mei');
    model.dispatch('challenge');
    const proved=model.snapshot();
    assert.equal(proved.kind,'lose');
    assert.equal(proved.room.cardMoves[0].shownRole,renounce?'abbot':'magistrate');
    model.dispatch('card',1);
    const {kind,room}=model.snapshot();
    assert.equal(kind,'done');
    const moves=room.cardMoves.slice(1);
    assert.equal(moves.length,!renounce&&season==='winter'?2:1);
    assert.equal(room.discardPile.count,moves.length+1);
    for(const move of moves){
      assert.equal(move.playerId,'mei');
      assert.equal(move.reason,renounce?'renounce':'summon');
      assert.equal(move.shownRole,renounce&&season!=='summer'?'assassin':undefined);
      assert(!Object.hasOwn(move,'drawnRole'));
    }
  }
}
for(const layout of ['table','hand'])for(const season of ['spring','summer']){
  const h=preview('?layout='+layout+'&scene=renounce&modes=shiki,seasons,factions&season='+season,true,true);
  assert.match(h.find('.prompt').textContent,/Renounce.*your Curse/);
  h.click('[data-pass]');
  const seat=h.find('[data-seat="mei"]');
  assert(seat.querySelector('.card-discard'));
  assert(seat.querySelector('.card-arrival .hidden-role-card'));
  assert.equal(!!seat.querySelector('.card-discard .card-flip-turner'),season!=='summer');
  assert.equal(seat.textContent.includes('Assassin'),season!=='summer');
  if(layout==='table'&&season==='spring'){
    h.fire(850);
    assert(h.find('.prompt-handoff'),'Income must not cut off a public reveal');
  }
  h.drain();
  assert(!h.find('.card-motion-layer'));
  assert(!h.find('[data-seat="mei"] .portrait-assassin'));
  const detail=h.find('.prompt-done').textContent;
  assert.equal(detail.includes('publicly discarded Assassin'),season!=='summer');
  assert.equal(detail.includes('Assassin'),season!=='summer');
  assert(h.sounds.indexOf('discard')>=0&&h.sounds.indexOf('draw')>h.sounds.indexOf('discard'));
}
{
  const h=preview('?scene=renounce&modes=shiki',true,true);
  h.click('[data-pass]');h.fire(850);h.click('#reset');h.drain();
  assert(h.find('.prompt-counterClaim'));
  assert(!h.find('#preview').hasAttribute('aria-busy'));
  assert(!h.find('.card-motion-layer'));
  const classic=preview('?scene=opponentSummon');
  classic.click('[data-pass]');
  assert.match(classic.find('.prompt-done').textContent,/1 influence face down/);
  const winter=preview('?scene=opponentSummon&modes=seasons&season=winter');
  winter.click('[data-pass]');
  assert.match(winter.find('.prompt-done').textContent,/2 influences face down/);
}
{
  const h=preview('?scene=chaos&modes=riot');
  assert.equal(h.find('#preview').getAttribute('data-chaos'),'true');
  h.click('[data-view="hand"]');
  assert.equal(h.find('#preview').getAttribute('data-chaos'),'true');
  h.click('[data-view="table"]');
  h.click('.move[data-value="overthrow"]');h.click('.select-seat[data-value="mei"]');
  h.click('[data-do="play"]');
  assert.equal(h.find('#preview').getAttribute('data-chaos'),'false');
}
console.log('Public proof, private replacements, seasonal Renounce, Summon, animation cleanup and Chaos transitions passed.');
