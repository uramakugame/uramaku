'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {installPublicFiles}=require('../../server/public-files');
const {harness}=require('../tutorial/browser-harness');
const manifest=require('../../server/development/portraits/vermilion/artwork-manifest.json');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

function routes(previews){
  const handlers=new Map();
  installPublicFiles({use(){},get(paths,handler){
    for(const route of [].concat(paths))handlers.set(route,handler);
  }},{previews,shikiEnabled:true});
  return handlers;
}
const development=routes(true);
const regular=routes(false);
for(const url of ['/','/index.html','/tutorial.html','/tutorial-guided.html']){
  assert(!regular.has(url));
  let page;
  development.get(url)({query:{}},{set(){return this},send(html){page=html}});
  assert.match(page,/action-assets\.js[\s\S]*\/layouts\/card-art\.js[\s\S]*role-cards\.js/);
  assert.match(page,/\/layouts\/card-art\.css/);
}
for(const file of ['index.html','tutorial.html','tutorial-guided.html'])assert(!read('public/'+file).includes('/layouts/card-art'));
assert.equal(manifest.roles.length,24);
const assets=new Set();
for(const {asset,assetSHA256} of manifest.roles){
  const data=fs.readFileSync(path.join(root,'server/development',asset.replace(/^\/layouts\//,'')));
  assert.equal(createHash('sha256').update(data).digest('hex'),assetSHA256);
  assert.equal(data.toString('ascii',8,12),'WEBP');
  assets.add(asset);
}
function preview(localStorage){
  const h=harness();
  h.window.localStorage=localStorage;
  for(const file of ['server/development/card-art.js','public/js/components/role-cards.js','public/js/components/game-panels.js',
    'public/js/components/guide.js','public/layouts/board.js','public/layouts/scenes.js','public/layouts/views.js']){
    vm.runInContext(read(file),h.context,{filename:file});
  }
  return h;
}
const storage=new Map();
const saved={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
const {window:w,document:doc,dispatchDocument}=preview(saved);
const cards=w.URAMAKU_ROLE_CARDS,art=w.URAMAKU_ACTION_ART;
const original=require('../../public/js/config/action-assets');
const src=(id,copy='a')=>'/layouts/portraits/vermilion/'+copy+'/'+id+'.webp';
const selector=w.URAMAKU_CARD_ART.selector('en');
assert.match(selector,/Ink & Ivory/);
assert.match(selector,/value="vermilion" selected/);
assert.match(w.URAMAKU_CARD_ART.selector('jp'),/カードの絵柄/);
for(const {id,actionId} of Object.values(w.URAMAKU_ROLES)){
  for(const copy of ['a','b','c']){
    assert(assets.has(src(id,copy)));
    assert.equal(cards.portrait(id,copy),src(id,copy));
  }
  assert.equal(art[actionId],src(id));
  assert.equal(cards.portrait(id),src(id));
}

// Tutorial tables, reference lists and the action dock use A, even for
// a role whose actual physical copy is B or C in the player's hand.
const table=doc.createElement('div');
const fixture=w.URAMAKU_SCENES.create('turn',4,{shiki:true}).snapshot();
const sources=selector=>table.querySelectorAll(selector).map(img=>img.getAttribute('src'));
const checkA=(selector,count)=>{
  const portraits=sources(selector).filter(s=>s.includes('/portraits/'));
  assert.equal(portraits.length,count);
  assert(portraits.every(s=>s.includes('/vermilion/a/')));
};
table.innerHTML=w.URAMAKU_VIEWS.render(fixture,'table');
checkA('.self .cards img',3);
fixture.you.influenceArt=['b','c','a'];
table.innerHTML=w.URAMAKU_VIEWS.render(fixture,'table');
assert.deepEqual(sources('.self .cards img'),Array.from(fixture.you.influences,(role,i)=>src(role,fixture.you.influenceArt[i])));
checkA('.dock .move img',8);
for(const lang of ['en','jp']){
  table.innerHTML=w.URAMAKU_GUIDE.content(fixture.room,lang,'actions');
  checkA('.guide-character img',8);
}

const host=doc.createElement('div');
host.id='liveBoard';
doc.body.appendChild(host);
const cover=['swordsman','courtesan','lord'].map(w.URAMAKU_CARD_ART.cover);
assert.deepEqual(cover,[src('swordsman','c'),src('courtesan'),src('lord','c')]);
host.innerHTML='<img src="'+art.tax+'"><div class="fan-influence"><img src="'+cover[0]+'"></div>';
const scope=host.shadowRoot=doc.createElement('div');
scope.innerHTML=['a','b','c'].map(art=>cards.revealed({role:'abbot',art,name:'Abbot'})).join('')+
  cards.hidden({faction:'order'})+'<img src="'+art.earn+'"><button data-do="play">Confirm</button>';
const [a,b,c,back,earn]=scope.querySelectorAll('img'),confirm=scope.querySelector('button');
const faces=()=>[a,b,c].map(el=>el.getAttribute('src'));
const change=value=>dispatchDocument('change',{target:{id:'cardArt',value}});
const expected=['a','b','c'].map(copy=>src('abbot',copy));
assert.deepEqual(faces(),expected);
change('ivory');
assert.deepEqual({...art},original);
assert.deepEqual(faces(),Array(3).fill(original.curse));
assert.equal(preview(saved).window.URAMAKU_ACTION_ART.tax,original.tax);
assert.equal(host.querySelector('.fan-influence img').getAttribute('src'),cover[0]);
change('vermilion');
assert.deepEqual(faces(),expected);
assert.equal(host.querySelector('img').getAttribute('src'),src('lord'));
assert.equal(back.getAttribute('src'),cards.backPath('order'));
assert(!back.hasAttribute('data-print'));
assert.equal(earn.getAttribute('src'),original.earn);
assert.equal(scope.querySelector('button'),confirm);
assert.equal(preview({getItem:()=>'c'}).window.URAMAKU_ACTION_ART.tax,src('lord'));
const blocked=preview({getItem(){throw Error()},setItem(){throw Error()}});
blocked.dispatchDocument('change',{target:{id:'cardArt',value:'ivory'}});
assert.equal(blocked.window.URAMAKU_ACTION_ART.tax,original.tax);
console.log('Mixed art, fixed cover, role references, hidden cards and all 24 files passed.');
