'use strict';
const assert=require('node:assert/strict');
const game=require('../../shared/game');
const browser=require('../helpers/browser-room-harness');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function setup(settings,{riot=false,factions=false}={}){
  const seat=id=>({id,name:id,ready:true,alive:true,connected:true,coins:0,influences:[]});
  const r=game.createGame('DEAL',seat('a'));
  r.players.push(seat('b'),seat('c'),seat('d'));
  assert(game.configureShiki(r,'a',settings).ok);
  r.treasuryMode=riot;r.revealFactions=factions;
  const h=browser('en',false,true);
  h.value("roomCode='DEAL'");
  const paint=()=>h.handlers.state({room:game.publicState(r),you:game.privateState(r,'a')});
  paint();
  game.startGame(r,{shuffleSeats:false});
  return {r,h,paint,find:s=>h.app.querySelector(s)};
}

async function check(){
  // In a real shadow tree a stylesheet's sheet is null until it loads.
  // Exercise the first deal with delayed styles, including out-of-order loads.
  for(const settings of [{enabled:false},{enabled:true,handSize:2},{enabled:true,handSize:3}]){
    const {r,h,paint,find}=setup(settings);
    const element=Object.getPrototypeOf(h.app);
    element.sheet=null;
    element.animate=()=>({cancel(){}});
    h.window.matchMedia=()=>({matches:false});
    const bounds=element.getBoundingClientRect;
    let measured=0;
    element.getBoundingClientRect=function(){measured++;return bounds.call(this);};
    paint();
    const links=h.app.querySelectorAll('link[rel="stylesheet"]');
    assert.equal(links.length,3);
    assert(!find('#preview img'));
    links[2].onload();links[0].onload();
    await tick();
    assert(!find('#preview img'));
    assert.equal(measured,0);
    links[1].onload();
    await tick();
    assert(measured>0);
    assert.equal(find('.pile img').getAttribute('width'),'21');
    assert.equal(find('.pile img').getAttribute('height'),'28');
    assert.equal(h.app.querySelectorAll('.card-flip-layer').length,r.handSize);
    assert(find('.stage').inert);
    h.value('liveMatch.clear()');
  }
  for(const cancel of [false,true]){
    const {h,paint,find}=setup({enabled:true});
    Object.getPrototypeOf(h.app).sheet=null;
    paint();
    const links=h.app.querySelectorAll('link[rel="stylesheet"]');
    if(cancel)h.value('liveMatch.clear()');
    links[0].onload();links[1].onload();links[2].onerror();
    await tick();
    assert.equal(!!find('.stage'),!cancel,'A late stylesheet cannot restore a cleared table');
    if(!cancel)assert(!h.value('window.URAMAKU_PRESENTATION.busy(app)'));
  }
  // Each valid six-role setup reuses the eight-button grid, even with expansion roles.
  for(const removed of [[],...game.SHIKI_PAIRS])for(const seasons of [true,false]){
    const cast=game.SHIKI_PAIRS.flat().filter(id=>!removed.includes(id));
    const {h,paint,find}=setup({enabled:true,handSize:2,seasons,cast},{riot:seasons,factions:!seasons});
    paint();
    assert.equal(h.app.querySelectorAll('.dock .move').length,cast.length+2);
    assert.equal(!!find('.stage.expanded'),cast.length===8);
    assert.equal(!!find('.stage.seasonal'),seasons);
    assert(!find('.stage.fit'));
    assert(find('.own-hand [data-reaction-toggle]'));
    for(const id of removed)assert(!find('.move[data-value="'+game.ROLES[id].actionId+'"]'));
  }
}
check().then(()=>console.log('Opening styles, deal measurements, teardown and Shiki action sizes passed.')).catch(error=>{console.error(error);process.exitCode=1;});
