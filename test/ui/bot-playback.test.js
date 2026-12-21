'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const preview=require('../helpers/preview-harness');
const {create}=require('../../server/development/playback');
const game=require('../../shared/game');
const panels=require('../../public/js/components/game-panels');
const guide=require('../../public/js/components/guide');
const html=fs.readFileSync(require.resolve('../../server/development/bots.html'),'utf8');
const open=(query='',enabled=true)=>preview(query,enabled,true,html);
assert(!html.includes('socket.io'));
{
  const m=create({example:'proof'});
  const q=m.frame().room.pending;
  assert.equal(q.provedRole,'lord');
  assert.equal(q.purpose,'proof');
  for(const key of ['slot','drawnRoles','continuation','indices'])assert(!Object.hasOwn(q,key));
  assert(!m.frame().room.players.some(p=>p.influences));
  const before=JSON.stringify(m.frame());
  m.back();
  assert.equal(m.frame().room.pending.kind,'claim');
  assert(!m.send('challenge',{}).ok);
  assert(m.next().ok);
  assert.equal(JSON.stringify(m.frame()),before);
  assert(m.next().ok);
  const replacement=m.frame();
  assert.equal(replacement.room.discardPile.count,1);
  assert.equal(replacement.room.challengeLosses.length,1);
  assert(m.next().ok);
  m.back();
  assert.equal(m.frame(),replacement);
  m.back();assert(m.next().ok);
  assert.equal(m.frame(),replacement);
}
{
  const m=create({example:'enforce'});
  const before=m.frame();
  assert(m.send('passChallenge',{}).ok);
  assert(m.send('counter',{counter:'magistrate'}).ok);
  assert.equal(m.frame().room.pending.kind,'counterClaim');
  assert(m.next().ok);
  const {room,you}=m.frame();
  assert.equal(room.status,'finished');
  assert.equal(room.winner,room.players[0].name);
  assert.equal(room.pending,null);
  assert.equal(room.players.at(-1).influenceCount,0);
  assert.equal(room.revealedCards.at(-1).playerName,'Sora');
  assert.equal(room.cardMoveNumber,before.room.cardMoveNumber);
  assert.deepEqual(room.factionPiles,before.room.factionPiles);
  assert.deepEqual(you.influences,before.you.influences);
}
{
  const h=open('?example=proof');
  assert.equal(h.find('.prompt h2').textContent,'Mei proved Lord');
  assert.match(h.find('.prompt').textContent,/Akira lost the challenge.*Mei is choosing a deck/);
  h.click('#backStep');
  assert(h.find('#preview').inert);
  assert.match(h.find('.prompt').textContent,/Mei claims Lord/);
  h.click('#nextStep');
  assert.match(h.find('.prompt').textContent,/Akira challenges Mei/);
  h.fire(1200);
  assert.match(h.find('.prompt').textContent,/Mei reveals Lord/);
  h.fire(1500);
  assert(!h.find('#preview').inert);
  h.click('#autoPlay');
  h.fire(1800);
  assert.equal(h.find('.prompt h2').textContent,'Mei gains 2 coins from Tax.');
  h.click('#autoPlay');h.drain();
  assert.match(h.find('.prompt').textContent,/Akira is choosing/);
  h.click('#backStep');h.drain();
  assert.equal(h.find('#autoPlay').getAttribute('aria-pressed'),'false');
  assert.equal(h.find('.prompt h2').textContent,'Mei proved Lord');
}
{
  const h=open('?example=enforce');
  assert(h.find('#nextStep').disabled);
  h.click('#autoPlay');h.drain();
  assert.equal(h.find('[data-pass]').textContent,'Pass');
  assert.equal(h.find('[data-open-counter]').textContent,'Counter');
  h.click('[data-open-counter]');h.click('[data-counter="magistrate"]');
  h.fire(1800);h.drain();
  assert.equal(h.find('.prompt h2').textContent,'You win');
  assert(h.find('#nextStep').disabled);
  assert(!h.find('#backStep').disabled);
  h.click('#backStep');h.click('#nextStep');
  assert.match(h.find('.prompt').textContent,/Sora challenges you/);
  assert.equal(h.find('#stepLabel').textContent,'');
  h.fire(1200);
  assert.match(h.find('.prompt').textContent,/You reveal Magistrate/);
  assert(h.find('[data-reveal="proof"] .portrait-magistrate'));
  h.fire(1500);
  assert.match(h.find('.prompt').textContent,/Sora is eliminated/);
  h.fire(1500);
  assert.equal(h.find('.prompt h2').textContent,'You win');
}
{
  const h=open('?modes=shiki,seasons',false);
  h.drain();assert(h.find('#shikiOption').hidden);
  assert.equal(h.find('.self').querySelectorAll('.room-role-card').length,2);
  h.click('.move[data-value="earn"]');h.click('[data-do="play"]');
  assert.match(h.find('.prompt').textContent,/Mei plays next/);
  h.click('#nextStep');
  assert.match(h.find('.prompt').textContent,/Mei is choosing/);
  h.click('#backStep');
  assert.match(h.find('.prompt').textContent,/Mei plays next/);
}
{
  const h=open('?modes=seasons,riot,factions');
  assert(h.find('#shiki').checked&&h.find('#seasons').checked);
  h.click('#watchSeat');h.click('#nextStep');h.drain();
  assert.equal(h.find('.self').querySelectorAll('.room-role-card').length,1);
  h.click('#watchSeat');
  assert.equal(h.find('#watchSeat').textContent,'Watch bots');
}
{
  const {room,you}=create({shiki:true,seasons:true,riot:true}).frame();
  const expected=['lord','courtesan','shrineMaiden','abbot','swordsman','assassin','magistrate','kingpin'];
  // Rooms saved with the old cast order should use today's display order.
  room.cast=[...game.BASE_ROLES,'shrineMaiden','abbot'];
  const ids=[];
  panels.actions({room,you,renderAction:({role})=>{if(role)ids.push(role);return '';}});
  assert.deepEqual(ids,expected);
  assert.deepEqual(Array.from(guide.content(room,'en','actions').matchAll(/data-guide-role="(\w+)"/g),m=>m[1]),expected);
  assert.match(guide.content(room,'en','riot'),/Win by elimination/);
  assert.match(guide.content({...room,economyWinThreshold:null},'en','riot'),/Win by elimination/);
  const names=['Spring','Summer','Fall','Winter'];
  for(const [i,move] of ['Income','Earn','Purge','Income'].entries()){
    const snapshot={...room,season:names[i].toLowerCase(),rules:game.rules({seasons:true,roundNumber:i+1})};
    const actions=guide.content(snapshot,'en','actions');
    assert(actions.includes(move+' <em>'+names[i]+'</em>'),move+' in '+names[i]);
    if(i===1)assert(!actions.includes('Purge <em>'));
    if(i>=2)assert(guide.content(snapshot,'en','riot').includes((i===2?'Overthrow':'Loot')+' <em>'+names[i]+'</em>'));
  }
}
console.log('Bot playback, replay privacy, last challenger, role order and season tags passed.');
