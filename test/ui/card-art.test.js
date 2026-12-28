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
  for(const file of ['server/development/card-art.js','public/js/components/role-cards.js','public/js/components/game-panels.js']){
    vm.runInContext(read(file),h.context,{filename:file});
  }
  return h;
}
const storage=new Map();
const saved={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
const {window:w,document:doc,dispatchDocument}=preview(saved);
const cards=w.URAMAKU_ROLE_CARDS,art=w.URAMAKU_ACTION_ART;
const original={...art};
assert.equal(cards.portrait('abbot'),'/assets/portraits/abbot.png');
assert.match(w.URAMAKU_CARD_ART.selector('en'),/Ink & Ivory/);
assert.match(w.URAMAKU_CARD_ART.selector('jp'),/カードの絵柄/);

const host=doc.createElement('div');
host.id='liveBoard';
doc.body.appendChild(host);
host.innerHTML='<img src="'+art.tax+'">';
const scope=host.shadowRoot=doc.createElement('div');
scope.innerHTML=cards.revealed({role:'abbot',name:'Abbot'})+cards.hidden({faction:'order'})+
  '<img src="'+art.earn+'"><button data-do="play">Confirm</button>';
const [face,back,earn]=scope.querySelectorAll('img'),confirm=scope.querySelector('button');
const change=value=>dispatchDocument('change',{target:{id:'cardArt',value}});
for(const set of ['a','b','c']){
  change(set);
  for(const {id,actionId} of Object.values(w.URAMAKU_ROLES)){
    const src='/layouts/portraits/vermilion/'+set+'/'+id+'.webp';
    assert(assets.has(src));
    assert.equal(cards.portrait(id),src);
    assert.equal(art[actionId],src);
  }
  assert.equal(host.querySelector('img').getAttribute('src'),art.tax);
  assert.equal(face.getAttribute('src'),art.curse);
  assert.equal(back.getAttribute('src'),cards.backPath('order'));
  assert.equal(earn.getAttribute('src'),original.earn);
  assert.equal(scope.querySelector('button'),confirm);
}
change('unknown');
assert.match(art.tax,/vermilion\/c\/lord/);
assert.equal(preview(saved).window.URAMAKU_ACTION_ART.tax,art.tax);
change('ivory');
assert.deepEqual({...art},original);
assert.equal(face.getAttribute('src'),original.curse);
const blocked=preview({getItem(){throw Error()},setItem(){throw Error()}});
blocked.dispatchDocument('change',{target:{id:'cardArt',value:'b'}});
assert.match(blocked.window.URAMAKU_ACTION_ART.tax,/vermilion\/b\/lord/);
console.log('Development card art, switching, storage and 24 artwork files passed.');
