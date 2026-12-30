'use strict';
const assert=require('node:assert/strict');
const harness=require('../helpers/browser-room-harness');
const game=require('../../shared/game');
const server=require('../helpers/server-harness');
const el=(h,selector)=>h.app.querySelector(selector);
function change(h,selector,value=true){
  const target=el(h,selector);assert(target,selector);
  if(typeof value==='boolean')target.checked=value;
  else target.value=value;
  target.listeners.change[0]({target});
}
function typeName(h,name){
  const input=el(h,'#roomName');input.value=name;input.oninput();
}
function submitName(h){el(h,'#roomDetails').onsubmit({preventDefault(){}});}
async function main(){
  for(const query of ['','?style=jade','?style=ink','?style=festival','?style=bad']){
    const h=harness('en',false,true,query);
    assert(el(h,'.lobby-shell.jade'));
    assert.equal(el(h,'.lobby-welcome-intro p').textContent,'Power lies not in who you are, but in who others believe you to be.');
    const pdf=el(h,'.learn-links .classic-rules');
    assert.equal(pdf.getAttribute('href'),'/rulebook/uramaku-classic.pdf');
    assert.match(pdf.textContent,/Or read the rules/);
    assert(el(h,'.learn-links .shiki-rules').hidden);
    assert(!el(h,'.project-disclosure a'));assert(!el(h,'.project-footer a'));
    assert.equal(h.app.querySelectorAll('.footer-topics span').length,3);
    assert.equal(h.app.querySelectorAll('.fan-influence img').length,3);
    assert(el(h,'.fan-influence .portrait-courtesan'));
    for(const selector of ['.fan-influence span','.design-switch','[data-front-link]','#languageToggle','.lobby-roster'])assert(!el(h,selector));
    for(const id of ['create','join','browseRooms','playBots'])assert(el(h,'#'+id));
    h.click('#create');assert(h.document.getElementById('entryNickname'));
    h.document.getElementById('roomEntryDialog').querySelector('.room-entry-close').click();
    h.click('#join');assert(h.document.getElementById('entryCode'));
    assert.equal(h.sent.length,0);
  }

  for(const [lang,label] of [['en','Shiki PDF'],['jp','四季 拡張 PDF（英語）']]){
    const h=harness(lang,true,true);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(el(h,'.shiki-rules').hidden,false);
    h.value('render()');
    assert.equal(el(h,'.shiki-rules').hidden,false);
    const links=h.app.querySelectorAll('.rulebook-links a');
    assert.deepEqual(links.map(a=>a.getAttribute('href')),['/rulebook/uramaku-classic.pdf','/rulebook/uramaku-shiki.pdf']);
    assert(links[1].textContent.includes(label));
    for(const link of links){
      assert.equal(link.getAttribute('target'),'_blank');
      assert.equal(link.getAttribute('rel'),'noopener');
    }
  }

  for(const query of ['?preview=lobby','?style=jade&preview=lobby']){
    const p=harness('en',false,true,query);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(p.value('socket.options.autoConnect'),false);
    assert.equal(p.app.querySelectorAll('.lobby-seat').length,4);
    assert(el(p,'#copy').disabled);assert(el(p,'#start').disabled);
    assert(!el(p,'#roomOptions'));assert(!el(p,'#roomName'));
    assert(el(p,'.room-name-line #editRoomName'));assert(el(p,'.lobby-roster-panel #roomVisibility'));
    assert.equal(el(p,'.deck-tile strong').textContent,'Classic');
    assert.equal(el(p,'.setup-summary').textContent,'Classic · 2 influences · 1 coin');
    assert.match(el(p,'.mode-choices').textContent,/The treasury supply is fixed\. An empty treasury unlocks Loot and Overthrow\./);
    const description=()=>p.app.querySelectorAll('.deck-tile')[1].textContent;
    const original=description();
    assert.doesNotMatch(el(p,'.deck-tiles').textContent,/coin/);
    assert.match(original,/3 influences/);assert.match(original,/Adds Shrine Maiden and Abbot/);
    change(p,'#shiki');
    assert.equal(el(p,'.setup-summary').textContent,'Shiki · Seasons · 3 influences · 2 coins');
    change(p,'#treasuryMode');change(p,'#revealFactions');
    change(p,'#treasuryCoinsPerPlayer','8');
    p.click('[data-hand-size="2"]');
    assert.equal(description(),original);
    assert.match(el(p,'.cast-options small').textContent,/8 roles.*2 influences.*strongly recommend 6 roles.*one pair/);
    assert(!el(p,'#visibilityHelp'));
    p.click('[data-cast="lord"]');
    assert.equal(description(),original);
    assert.match(el(p,'.setup-summary').textContent,/2 influences \(Lord \+ Courtesan excluded\) · 1 coin/);
    p.click('[data-cast="swordsman"]');
    assert.match(el(p,'.setup-summary').textContent,/2 influences \(Swordsman \+ Assassin excluded\)/);
    assert.equal(description(),original);
    assert.equal(p.value('state.cast.length'),6);assert(p.value('state.seasons&&state.revealFactions&&state.treasuryMode'));
    assert.equal(p.value('state.treasuryCoinsPerPlayer'),5);
    p.click('[data-cast="swordsman"]');assert.doesNotMatch(el(p,'.setup-summary').textContent,/excluded/);
    p.click('[data-cast="lord"]');p.click('[data-hand-size="3"]');
    assert.equal(p.value('state.cast.length'),8);assert.doesNotMatch(el(p,'.setup-summary').textContent,/excluded/);
    assert.equal(description(),original);
    p.click('#editRoomName');typeName(p,'Unsent');
    el(p,'#roomName').onkeydown({key:'Escape',preventDefault(){}});
    assert.equal(el(p,'.room-name-line h1').textContent,'The Moon Pavilion');
    p.click('#editRoomName');typeName(p,'  ');submitName(p);assert(el(p,'#roomName'));
    typeName(p,'Tea Garden');p.click('#ready');assert(p.value('state.players[0].ready'));
    assert.equal(el(p,'#roomName').value,'Tea Garden');
    submitName(p);assert.equal(el(p,'.room-name-line h1').textContent,'Tea Garden');
    p.click('[data-visibility="public"]');assert.equal(el(p,'[data-visibility="public"]').getAttribute('aria-pressed'),'true');
    assert.equal(p.value('state.visibility'),'public');
    change(p,'#maxPlayers','5');assert.equal(p.value('state.maxPlayers'),5);
    p.click('[data-kick-id="sample1"]');assert.equal(p.app.querySelectorAll('.lobby-seat').length,3);
    assert.equal(p.sent.length,0);
    p.click('#exitRoom');assert.equal(p.window.location.href,'/');
  }

  // Exercise the multiplayer handlers, persisted settings and actual Table start.
  const h=harness('en',false,true);
  const s=server({SHIKI_ENABLED:'true'});
  try{
    const host=s.client('host');
    const {code}=host.send('createRoom',{nickname:'Owner'});
    h.value('roomCode="'+code+'"');
    const latest=()=>host.events.filter(e=>e.event==='state').at(-1).payload;
    const paint=()=>h.handlers.state(latest());
    const send=()=>{assert(host.send(...h.sent.shift()).ok);paint();};
    paint();
    assert(el(h,'.lobby-shell.jade'));
    h.click('[data-visibility="private"]');assert.equal(h.sent.length,0);
    h.click('[data-visibility="public"]');send();assert.equal(s.rooms.get(code).visibility,'public');
    h.click('#editRoomName');typeName(h,'  Jade Garden  ');submitName(h);send();
    assert.equal(el(h,'.room-name-line h1').textContent,'Jade Garden');
    assert.equal(s.rooms.get(code).visibility,'public');
    h.click('[data-visibility="private"]');send();
    change(h,'#shiki');send();
    assert(latest().room.seasons);
    change(h,'#seasons',false);send();
    change(h,'#treasuryMode');send();
    change(h,'#treasuryCoinsPerPlayer','8');send();
    h.click('[data-hand-size="2"]');send();
    assert(!latest().room.seasons);
    assert.equal(latest().room.treasuryCoinsPerPlayer,5);
    assert(host.send('setTreasuryMode',{coinsPerPlayer:8}).error);
    change(h,'#treasuryCoinsPerPlayer','6');send();
    for(const pair of game.SHIKI_PAIRS){
      h.click('[data-cast="'+pair[0]+'"]');send();
      const r=s.rooms.get(code);
      assert(!r.seasons);
      assert.equal(r.cast.length,6);assert(pair.every(id=>!r.cast.includes(id)));
      assert.equal(s.store.loadAll()[0].treasuryCoinsPerPlayer,6);
    }
    h.click('[data-cast="shrineMaiden"]');send();
    change(h,'#seasons',true);send();
    assert.deepEqual(latest().room.cast,game.BASE_ROLES);
    assert.equal(latest().room.startingCoins,1);
    assert.equal(latest().room.treasuryCoinsPerPlayer,6);
    const guest=harness('en',false,true);
    guest.paint(latest().room,null);
    assert(!el(guest,'#editRoomName'));assert(!el(guest,'#roomName'));
    for(const selector of ['#maxPlayers','#roomVisibility','.roster-settings'])assert(!el(guest,selector));
    assert(el(guest,'#treasuryCoinsPerPlayer').disabled);
    assert.equal(el(guest,'.setup-summary').textContent,el(h,'.setup-summary').textContent);
    for(const cast of [
      ['swordsman','lord','kingpin','magistrate'],
      ['lord','courtesan','kingpin','assassin','abbot','shrineMaiden'],
      ['lord','courtesan','kingpin','assassin','abbot','shrineMaiden','swordsman']
    ])assert(host.send('setShiki',{enabled:true,handSize:2,cast}).error);
    h.click('#addBots');send();
    assert.equal(latest().room.status,'lobby');
    assert.equal(h.app.querySelectorAll('.lobby-seat').length,4);
    h.click('#start');send();
    assert.equal(s.rooms.get(code).totalCoins,24);
    assert.equal(s.store.loadAll()[0].totalCoins,24);
    assert.equal(latest().room.economyWinThreshold,14);
    assert.equal(latest().room.season,'spring');
    assert.deepEqual(latest().room.players.map(p=>p.coins),[3,1,1,1]);
    assert(el(h,'.stage.table'));assert(!el(h,'.jade'));
    assert.equal(h.app.querySelectorAll('[data-reaction-toggle]').length,1);
  }finally{s.close();}
  console.log('Jade home and lobby, sample, host controls, stable deck copy, role exclusions, Shiki Riot persistence and Table start passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
