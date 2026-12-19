'use strict';
const assert=require('node:assert/strict');
const harness=require('../helpers/browser-room-harness');
const game=require('../../shared/game');
const server=require('../helpers/server-harness');

async function main(){
  for(const query of ['','?style=bad','?preview=lobby']){
    const h=harness('en',false,true,query);
    assert(!h.app.querySelector('.design-switch'));
    assert(h.app.querySelector('#create'));assert(!h.app.querySelector('.lobby-dashboard'));
  }
  for(const style of ['jade','ink','festival']){
    const h=harness('en',false,true,'?style='+style);
    const find=x=>h.app.querySelector(x);
    assert.equal(find('.lobby-shell').getAttribute('data-style'),style);
    assert.equal(h.app.querySelectorAll('.design-switch button').length,3);
    assert.equal(find('[data-front-link]').getAttribute('href'),'/?style='+style+'&preview=lobby');
    for(const id of ['create','join','browseRooms','playBots'])assert(find('#'+id));
    for(const [look,art] of [['ink','.ink-portrait'],['festival','.ensemble'],['jade','.fan-influence']]){
      h.click('[data-front="'+look+'"]');
      assert(find(art));
      assert.equal(find('.lobby-shell').getAttribute('data-style'),look);
      assert.equal(find('[data-front-link]').getAttribute('href'),'/?style='+look+'&preview=lobby');
      assert(!find('#languageToggle'));assert(!find('.lobby-roster'));
    }
    h.click('#create');assert(h.document.getElementById('entryNickname'));
    h.document.getElementById('roomEntryDialog').querySelector('.room-entry-close').click();
    h.click('#join');assert(h.document.getElementById('entryCode'));
    assert.equal(h.sent.length,0);

    const p=harness('en',false,true,'?style='+style+'&preview=lobby');
    await new Promise(resolve=>setImmediate(resolve));
    const el=x=>p.app.querySelector(x);
    const change=(selector,checked=true)=>{
      const target=el(selector);assert(target,selector);target.checked=checked;
      target.listeners.change[0]({target});
    };
    assert.equal(p.value('socket.options.autoConnect'),false);
    assert.equal(p.app.querySelectorAll('.lobby-seat').length,4);
    assert(el('#copy').disabled);assert(el('#start').disabled);
    change('#shiki');change('#seasons');change('#treasuryMode');change('#revealFactions');
    p.click('[data-hand-size="2"]');p.click('[data-cast="swordsman"]');
    assert.equal(p.value('state.cast.length'),6);assert(p.value('state.seasons&&state.revealFactions&&state.treasuryMode'));
    const draft=el('#roomName');draft.value='No name lost';el('#roomOptions').open=true;
    p.click('[data-front="festival"]');
    assert.equal(el('#roomName'),draft);assert(el('#roomOptions').open);
    assert.equal(el('[data-front-link]').getAttribute('href'),'/?style=festival');
    p.click('#ready');assert(p.value('state.players[0].ready'));
    assert.equal(el('.lobby-shell').getAttribute('data-style'),'festival');
    assert(!p.value('state.cast.includes("assassin")'));
    p.click('[data-kick-id="sample1"]');assert.equal(p.app.querySelectorAll('.lobby-seat').length,3);
    assert.equal(p.sent.length,0);
    p.click('#exitRoom');assert.equal(p.window.location.href,'/?style=festival');
  }

  // A style is a browser preference. Changing it does not send a lobby command.
  const h=harness('en',false,true,'?style=ink');
  const s=server({SHIKI_ENABLED:'true'});
  try{
    const host=s.client('host');
    const {code}=host.send('createRoom',{nickname:'Owner'});
    h.value('roomCode="'+code+'"');
    const paint=()=>h.handlers.state(host.events.filter(e=>e.event==='state').at(-1).payload);
    paint();
    assert(!h.app.querySelector('[data-front-link]'));
    h.click('[data-front="jade"]');assert.equal(h.sent.length,0);
    assert(host.send('setShiki',{enabled:true,handSize:2,seasons:true}).ok);paint();
    for(const pair of game.SHIKI_PAIRS){
      h.click('[data-cast="'+pair[0]+'"]');
      assert(host.send(...h.sent.shift()).ok);paint();
      const r=s.rooms.get(code);
      assert(r.seasons);
      assert.equal(r.cast.length,6);assert(pair.every(id=>!r.cast.includes(id)));
    }
    for(const cast of [
      ['swordsman','lord','kingpin','magistrate'],
      ['lord','courtesan','kingpin','assassin','abbot','shrineMaiden'],
      ['lord','courtesan','kingpin','assassin','abbot','shrineMaiden','swordsman']
    ])assert(host.send('setShiki',{enabled:true,handSize:2,cast}).error);
    h.click('[data-front="festival"]');h.click('#botStart');
    assert(host.send(...h.sent.shift()).ok);paint();
    assert(h.app.querySelector('.stage.table'));assert(!h.app.querySelector('.design-switch'));
    assert.equal(h.app.querySelectorAll('[data-reaction-toggle]').length,1);
  }finally{s.close();}
  console.log('Home and room themes, offline previews, real lobby changes, server pair constraints, and Table start passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
