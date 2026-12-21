'use strict';
const assert=require('node:assert/strict');
const {create,available}=require('../../public/layouts/scenes');
const game=require('../../shared/game');
const preview=require('../helpers/preview-harness');

for(const season of [null,'spring','summer','fall','winter'])for(const factions of [false,true]){
  const modes={riot:true,seasons:!!season,season,factions};
  for(let n=2;n<=6;n++)for(const scene of ['enforce','enforcePay','enforceLast','enforceCounter']){
    assert(!available(scene,{}));
    const model=create(scene,n,modes);
    const {room,kind}=model.snapshot();
    assert(room.riot&&game.treasuryInvariant(room));
    const price=season==='winter'?3:2;
    const reverse=scene==='enforceCounter',exact=scene==='enforcePay';
    const attacker=reverse?1:0;
    assert.equal(room.players[attacker].coins,price-Number(!exact));
    assert.equal(kind,reverse?'counterOffer':'counterClaim');
    if(reverse)model.dispatch('counter','magistrate');
    else model.dispatch('pass');
    if(exact){
      const choice=model.snapshot();
      assert.equal(choice.kind,'payment');
      assert.equal(choice.room.pending.amount,price);
      model.dispatch('payment','yes');
    }else if(scene==='enforce'){
      assert.equal(model.snapshot().kind,'lose');
      model.dispatch('card','0');
    }
    const end=model.snapshot();
    assert.equal(end.kind,'done');
    assert(game.treasuryInvariant(end.room));
    assert.equal(end.room.players[attacker].influenceCount,room.players[attacker].influenceCount-Number(!exact));
    if(exact)assert.equal(end.room.players[1].coins,room.players[1].coins+price);
    if(n===2&&scene==='enforceLast'){
      assert.equal(end.room.status,'finished');
      assert.equal(end.room.winner,'Mei');
      assert(!end.room.players[1].influences);
    }
  }
}
const h=preview('?modes=riot,seasons,factions&scene=enforce');
h.select('#season','winter');
assert.match(h.find('.mast .mode').textContent,/Shiki .* Seasons .* Factions .* Riot .* 4 players/);
for(const selector of ['.round .season-name','.round span','.bank small','.decks .pile']){
  assert(h.find('.mast .match-details '+selector));
}
assert.match(h.find('.match-details .season-name').textContent,/Winter/);
h.click('[data-pass]');
h.drain();
assert.match(h.find('.prompt').textContent,/Lose an influence.*Enforce/);
h.click('#reset');
assert(h.find('[data-pass]'));
// Challenging the true counter when short in Winter costs two influences.
const duel=create('enforce',2,{riot:true,seasons:true,season:'winter'});
duel.dispatch('challenge');
assert.equal(duel.snapshot().room.pending.lossCount,2);
duel.dispatch('card','0');
duel.dispatch('card','0');
assert.deepEqual(duel.snapshot().you.selectedSlots,[]);
duel.dispatch('card','1');
duel.dispatch('card','2');
assert.deepEqual(duel.snapshot().you.influences,['kingpin']);
console.log('Enforce scenes, coin conservation, seasonal prices, header groups and reset passed.');
