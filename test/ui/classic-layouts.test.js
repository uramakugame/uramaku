'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {create,scenes,available}=require('../../public/layouts/scenes');
const {render,designs}=require('../../public/layouts/views');
const game=require('../../shared/game');
const {harness}=require('../tutorial/browser-harness');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'public/layouts/index.html'),'utf8');
assert(!/socket\.io|tutorial\.js|app\.js/.test(html));
const scripts=Array.from(html.matchAll(/<script src="([^"]+)"/g),m=>m[1]);
const assets=new Set();
for(let n=2;n<=6;n++){
  for(const modes of [{},{seasons:true,factions:true,riot:true}])for(const scene of Object.keys(scenes)){
    if(!available(scene,modes))continue;
    const model=create(scene,n,modes),view=model.snapshot();
    assert.equal(view.count,n);
    for(const layout of Object.keys(designs)){
      const markup=render(view,layout);
      assert(!/undefined|\bnull\b|NaN|Shiki|game-log-panel|game-outcome-panel/.test(markup));
      assert.equal((markup.match(/class="seat seat-/g)||[]).length,n);
      assert.equal((markup.match(/class="room-role-card hidden-role-card/g)||[]).length,scene==='deal'?0:(n-1)*view.room.handSize);
      assert.equal((markup.match(/class="pile"/g)||[]).length,modes.factions?2:1);
      for(const source of markup.matchAll(/src="([^"]+)"/g))assets.add(source[1]);
      for(const seat of markup.matchAll(/<article data-seat="(?!you)[^]*?<\/article>/g)){
        assert(!seat[0].includes('/portraits/'),'Opponent hand must stay hidden');
      }
    }
    assert.deepEqual(model.snapshot(),view,'Viewing another layout cannot advance play');
  }
  for(const [action,coins] of Object.entries({earn:8,purge:0,assassinate:4,hireBlade:2,extort:9,intrigue:7,summon:7,tax:9})){
    const m=create('turn',n);
    m.dispatch('action',action);
    if(game.requiresTarget(action)){
      m.dispatch('play');
      assert.equal(m.snapshot().ended,false);
      m.dispatch('target','mei');
    }
    m.dispatch('play');
    assert.equal(m.snapshot().you.coins,coins);
    if(action==='intrigue'){
      assert.deepEqual(m.snapshot().you.investigated.roles,['assassin','courtesan']);
      m.dispatch('close');
      assert.equal(m.snapshot().you.investigated,null);
    }
    if(action==='summon')m.dispatch('discard');
    assert.equal(m.snapshot().kind,'done');
  }
}
for(const src of assets){
  assert(src.startsWith('/assets/'));
  assert(fs.existsSync(path.join(root,'public',src)),src);
}
const css=fs.readFileSync(path.join(root,'public/layouts/layouts.css'),'utf8');
assert.equal(css.split('{').length,css.split('}').length);
assert(css.includes('@container board'));

// Load the exact browser scripts in page order, without the multiplayer client.
function preview(search,enabled=true,animate=false){
  const timers=new Map(),sounds=[];
  let serial=0;
  function drain(){
    for(let n=0;n<500&&timers.size;n++){
      const [id,job]=Array.from(timers).sort((a,b)=>a[1].delay-b[1].delay)[0];
      timers.delete(id);job.fn();
    }
    assert(!timers.size);
  }
  const h=harness('en',({Element})=>{
    if(animate)Element.prototype.animate=function(){return {cancel(){}};};
    Object.defineProperty(Element.prototype,'firstElementChild',{get(){return this.firstChild;}});
    Object.defineProperty(Element.prototype,'parentElement',{get(){return this.parentNode;}});
    Object.defineProperty(Element.prototype,'clientWidth',{get(){return 320;}});
  },false);
  const document=h.document;
  if(animate){
    const createElement=document.createElement;
    document.createElement=tag=>{
      const element=createElement(tag);
      element.style.setProperty=(k,v)=>{element.style[k]=v;};
      return element;
    };
  }
  document.body.innerHTML=html.split('<body>')[1].split('<script')[0];
  const window={document,matchMedia:()=>({matches:!animate}),location:{search},innerHeight:800,addEventListener(){},history:{replaceState(a,b,query){window.location.search=query;}}};
  // Fulfil the capability request during bootstrap in the synchronous DOM adapter.
  window.fetch=url=>{
    assert.equal(url,'/layouts/options.json');
    let result={ok:true,json(){return {seasons:enabled};}};
    return {then(fn){result=fn(result);return this;}};
  };
  const context=vm.createContext({window,document,URLSearchParams,structuredClone,console,setTimeout(fn,delay){
    if(!animate)return;
    timers.set(++serial,{fn,delay});return serial;
  },clearTimeout(id){timers.delete(id);}});
  for(const script of scripts){
    const file=path.join(root,script.startsWith('/shared/')?'':'public',script);
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  window.UramakuAudio.play=kind=>sounds.push(kind);
  const find=selector=>document.querySelector(selector);
  const click=selector=>{const el=find(selector);assert(el,'Missing '+selector);el.click();};
  const select=(selector,value)=>{const el=find(selector);el.value=value;el.onchange();};
  return {window,find,click,select,sounds,drain,scene:name=>select('#scene',name)};
}
for(const layout of Object.keys(designs)){
  const {window,find,click,select,scene}=preview('?layout='+layout+'&seats=6');
  assert(find('.'+layout+'.n6'));
  if(layout==='hand')click('[data-do="drawer"]');
  click('.move[data-value="extort"]');
  click('.select-seat[data-value="mei"]');
  click('[data-view="compare"]');
  assert.equal(find('.compare').querySelectorAll('.frame').length,2);
  assert.equal(find('.frame').firstElementChild.style.transform,'scale(0.25)');
  click('[data-do="open"][data-value="hand"]');
  assert(find('.chosen'));
  click('[data-view="'+layout+'"]');
  click('[data-do="play"]');
  assert(find('.prompt-done'));
  click('[data-do="reset"]');
  click('.face[data-value="tax"]');
  assert.equal(find('[data-do="play"]').textContent.trim(),'Claim Lord');
  click('[data-do="back"]');
  scene('challenge');
  click('[data-challenge]');
  assert.equal(find('.self').querySelectorAll('.lost').length,2);
  click('#reset');
  click('[data-pass]');
  assert(find('.prompt-counterOffer'));
  click('[data-counter="swordsman"]');
  assert(find('.prompt-done'));
  assert(find('.lost'));
  scene('counter');
  click('[data-counter="assassin"]');
  assert(!find('.lost'));
  click('#reset');
  click('[data-decline]');
  click('[data-do="card"][data-value="0"]');
  assert(find('.self .lost .portrait-lord'));
  scene('intrigue');
  click('[data-counter="keepOne"]');
  click('[data-do="card"]');
  assert(find('.prompt-done'));
  scene('gossip');
  click('[data-do="card"]');
  assert(find('.prompt-look .portrait-assassin'));
  click('[data-do="close"]');
  assert(!find('.prompt-look'));
  scene('summon');
  assert(find('.drawn .portrait-kingpin'));
  click('[data-do="card"]');
  assert(find('.self .portrait-kingpin'));
  select('#count','2');
  assert(find('.n2'));
  assert(window.location.search.includes('scene=summon&seats=2'));
}
assert(preview('?layout=__proto__&scene=invalid&seats=9').find('.table.n4'));
console.log('Table, Hand and archived Gallery share the same private decisions, card assets and mode previews.');

// The review controls follow the server flag, even for saved Seasons links.
const disabled=preview('?layout=hand&scene=divinate&modes=seasons,factions',false);
assert(disabled.find('[data-mode="seasons"]').hidden);
assert(!disabled.find('.expanded'));
assert.equal(disabled.find('#scene').value,'turn');
assert(!disabled.find('.portrait-abbot'));
assert(disabled.find('[data-pile="order"]'));
for(const layout of ['table','hand']){
  const {find,click,select,scene}=preview('?layout='+layout+'&seats=6&scene=deal');
  click('[data-mode="seasons"]');click('[data-mode="factions"]');click('[data-mode="riot"]');
  assert.equal(find('.stage').querySelectorAll('.empty-card').length,18);
  assert.equal(find('.stage').getAttribute('data-season'),'spring');
  assert.equal(find('[data-pile="order"] b').textContent,'12');
  click('[data-do="deal"]');
  for(const deck of ['order','underworld','order'])click('[data-deck="'+deck+'"]');
  assert.equal(find('.self').querySelectorAll('.room-role-card').length,3);
  assert.equal(find('.stage').querySelectorAll('.hidden-role-card').length,15);
  assert.equal(find('.stage').querySelectorAll('.empty-card').length,0);
  assert.equal(Number(find('[data-pile="order"] b').textContent)+Number(find('[data-pile="underworld"] b').textContent),6);
  assert(find('.prompt-turn'));
  click('.move[data-value="earn"]');click('[data-do="play"]');click('[data-do="continue"]');
  assert.equal(find('.stage').getAttribute('data-season'),'summer');
  scene('turn');
  if(layout==='hand')click('[data-do="drawer"]');
  assert(find('[data-value="curse"] img').getAttribute('src').endsWith('/abbot.png'));
  assert(find('.move[data-value="divinate"] img').getAttribute('src').endsWith('/shrineMaiden.png'));
  click('.move[data-value="summon"]');
  assert.equal(find('[data-do="play"]').textContent.trim(),'Claim Magistrate');
  click('[data-do="play"]');click('[data-deck="order"]');
  assert(find('.prompt-summon'));
  click('[data-do="discard"]');
  assert(find('.prompt-done'));
  scene('divinate');
  click('[data-deck="order"]');
  assert(!find('.private-draw'));
  click('[data-deck="underworld"]');
  assert.equal(find('.private-draw').querySelectorAll('.room-role-card').length,2);
  assert(!find('[data-inspect="reverse"]'));
  click('[data-inspect="keep"]');
  assert.equal(Number(find('[data-pile="order"] b').textContent),3);
  scene('curse');click('[data-counter="abbot"]');
  click('[data-do="card"]');click('[data-deck="underworld"]');
  assert(find('.prompt-done'));
  select('#season','winter');
  scene('summon');
  click('[data-deck="order"]');click('[data-deck="order"]');
  assert.equal(find('.private-draw').querySelectorAll('[data-choose-card]').length,2);
  click('[data-choose-card]');click('[data-do="card"]');
  assert(find('.prompt-done'));
  scene('chaos');
  assert(find('.move[data-value="loot"]'));
  click('.move[data-value="overthrow"]');click('.select-seat[data-value="mei"]');click('[data-do="play"]');
  assert(!find('.bank.chaos'));
  click('[data-mode="classic"]');
  assert.equal(find('#scene').value,'turn');
  assert(!find('.bank'));assert(!find('.expanded'));assert(!find('[data-pile="underworld"]'));
  scene('deal');click('[data-do="deal"]');
  assert.equal(find('.self').querySelectorAll('.room-role-card').length,2);
  assert(find('.prompt-turn'));
}
console.log('Opening deal, three mixed modes, role claims, deck counts, seasonal choices, hiding Seasons and next round passed.');

for(const layout of ['hand','table']){
  const h=preview('?layout='+layout+'&scene=deal&seats=4&modes=seasons',true,true);
  h.click('[data-do="deal"]');
  assert(h.find('.stage').inert);
  assert(h.find('.card-flip-layer'));
  h.drain();
  assert(!h.find('.stage').inert);
  assert(!h.find('.card-flip-layer'));
  assert.equal(h.sounds.filter(s=>s==='draw').length,12);
  h.scene('summon');
  h.drain();
  h.click('[data-do="discard"]');
  assert(h.find('.spent-flight'));
  assert(h.sounds.includes('discard'));
  h.drain();
  assert(!h.find('.spent-flight'));
  h.scene('turn');
  if(layout==='hand')h.click('[data-do="drawer"]');
  h.click('.move[data-value="assassinate"]');
  h.click('.select-seat[data-value="mei"]');
  h.click('[data-do="play"]');
  assert(h.find('.action-flight'));
  assert(h.sounds.includes('attackAssassinate'));
  h.drain();
  assert(!h.find('.action-flight'));
  h.scene('deal');
  h.click('[data-do="deal"]');
  h.click('[data-view="compare"]');
  h.drain();
  assert(!h.find('.card-flip-layer'));
  assert(!h.find('#preview').hasAttribute('aria-busy'));
}
console.log('Staggered animated deal, cancellation on layout switch, sound cues, attack and discard cleanup passed.');
