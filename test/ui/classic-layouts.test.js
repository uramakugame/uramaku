'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {create,scenes}=require('../../public/layouts/scenes');
const {render,designs}=require('../../public/layouts/views');
const game=require('../../shared/game');
const {harness}=require('../tutorial/browser-harness');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'public/layouts/index.html'),'utf8');
assert(!/socket\.io|tutorial\.js|app\.js/.test(html));
const scripts=Array.from(html.matchAll(/<script src="([^"]+)"/g),m=>m[1]);
const assets=new Set();
for(let n=2;n<=6;n++){
  for(const scene of Object.keys(scenes)){
    const model=create(scene,n),view=model.snapshot();
    assert.equal(view.count,n);
    for(const layout of Object.keys(designs)){
      for(const fit of [false,true]){
        const markup=render(view,layout,fit);
        assert(!/undefined|\bnull\b|NaN|Shiki|game-log-panel|game-outcome-panel/.test(markup));
        assert.equal((markup.match(/class="seat seat-/g)||[]).length,n);
        assert.equal((markup.match(/class="room-role-card hidden-role-card/g)||[]).length,(n-1)*(fit?3:2));
        assert.equal((markup.match(/class="pile"/g)||[]).length,fit?2:1);
        for(const source of markup.matchAll(/src="([^"]+)"/g))assets.add(source[1]);
        for(const seat of markup.matchAll(/<article class="seat seat-[1-5][^]*?<\/article>/g)){
          assert(!seat[0].includes('/portraits/'),'Opponent hand must stay hidden');
        }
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
function preview(search){
  const h=harness('en',({Element})=>{
    Object.defineProperty(Element.prototype,'firstElementChild',{get(){return this.firstChild;}});
    Object.defineProperty(Element.prototype,'parentElement',{get(){return this.parentNode;}});
    Object.defineProperty(Element.prototype,'clientWidth',{get(){return 320;}});
  },false);
  const document=h.document;
  document.body.innerHTML=html.split('<body>')[1].split('<script')[0];
  const window={document,location:{search},innerHeight:800,addEventListener(){},history:{replaceState(a,b,query){window.location.search=query;}}};
  const context=vm.createContext({window,document,URLSearchParams,structuredClone,console});
  for(const script of scripts){
    const file=path.join(root,script.startsWith('/shared/')?'':'public',script);
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  const find=selector=>document.querySelector(selector);
  const click=selector=>{const el=find(selector);assert(el,'Missing '+selector);el.click();};
  const select=(selector,value)=>{const el=find(selector);el.value=value;el.onchange();};
  return {window,find,click,select,scene:name=>select('#scene',name)};
}
for(const layout of Object.keys(designs)){
  const {window,find,click,select,scene}=preview('?layout='+layout+'&seats=6');
  assert(find('.'+layout+'.n6'));
  if(layout==='hand')click('[data-do="drawer"]');
  click('.move[data-value="extort"]');
  click('.select-seat[data-value="mei"]');
  click('[data-view="compare"]');
  assert.equal(find('.compare').querySelectorAll('.frame').length,3);
  assert.equal(find('.frame').firstElementChild.style.transform,'scale(0.25)');
  click('[data-do="open"][data-value="gallery"]');
  assert(find('.chosen'));
  click('#fit');
  assert(find('.stage').hasAttribute('inert'));
  assert.equal(find('.stage').querySelectorAll('.room-role-card').length,18);
  assert.equal(find('.stage').querySelectorAll('.pile').length,2);
  click('#fit');
  click('[data-view="'+layout+'"]');
  click('[data-do="play"]');
  assert(find('.prompt-done'));
  click('[data-do="reset"]');
  click('.face[data-value="tax"]');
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
console.log('Classic studies share eight decisions at 2–6 seats. Claims, private cards, layout switching and isolated size previews passed.');
