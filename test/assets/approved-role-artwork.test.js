'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const rolesRoot=path.join(__dirname,'../../public/assets/portraits');
const catalog=require('../../public/js/config/action-assets.js');
const roleCards=require('../../public/js/components/role-cards.js');
const manifest=JSON.parse(fs.readFileSync(path.join(rolesRoot,'artwork-manifest.json'),'utf8'));
const mapping={lord:'tax',courtesan:'intrigue',assassin:'assassinate',swordsman:'hireBlade',kingpin:'extort',magistrate:'summon',shrineMaiden:'divinate',abbot:'curse'};
assert.equal(manifest.roles.length,8,'Eight approved character portraits must exist');
assert.equal(manifest.ember.roles.length,8);
assert.deepEqual(fs.readdirSync(path.join(rolesRoot,'ember')).sort(),Object.keys(mapping).map(id=>id+'.webp').sort());
for(const [role,action] of Object.entries(mapping)){
 const item=manifest.roles.find(r=>r.roleId===role);
 assert.ok(item,`Missing portrait metadata for ${role}`);
 const full=['abbot','shrineMaiden'].includes(role);
 const portrait=`/assets/portraits/${role}.${full?'png':'jpg'}`;
 assert.equal(item.asset,portrait);
 assert.equal(catalog[action],portrait,`${action} must use shared role art`);
 const roleCard=roleCards.revealed({role,name:item.role});
 assert.ok(roleCard.includes(`src="${portrait}"`),`Player card must use same portrait (${role})`);
 const bytes=fs.readFileSync(path.join(rolesRoot,path.basename(portrait)));
 assert.ok(bytes.length>80_000,`${role} unexpectedly small`);
 if(full){
   assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[825,1125]);
   assert.equal(item.sourceSHA256,item.assetSHA256);
 }else{
   assert.equal(bytes[0],0xff);assert.equal(bytes[1],0xd8);
   assert.equal(bytes[bytes.length-2],0xff);assert.equal(bytes[bytes.length-1],0xd9);
   assert.deepEqual(item.dimensionsPx,[620,670]);
 }
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),item.assetSHA256);
 const ember=manifest.ember.roles.find(r=>r.roleId===role);
 assert.equal(ember.asset,'/assets/portraits/ember/'+role+'.webp');
 const webp=fs.readFileSync(path.join(rolesRoot,'ember',role+'.webp'));
 assert.equal(webp.toString('ascii',8,16),'WEBPVP8 ');
 assert.deepEqual([webp.readUInt16LE(26),webp.readUInt16LE(28)],manifest.ember.dimensionsPx);
 assert.equal(webp.length,ember.bytes);
 assert.equal(crypto.createHash('sha256').update(webp).digest('hex'),ember.assetSHA256);
}
// A new page restores the local choice, even if opened directly on a tutorial.
function page(localStorage){
 const window={URAMAKU_ROLES:require('../../shared/roles')};
 vm.runInNewContext(fs.readFileSync(require.resolve('../../public/js/config/action-assets'),'utf8'),{window,localStorage});
 return window;
}
const saved=new Map();
const storage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
page(storage).URAMAKU_ARTWORK.toggle();
const restored=page(storage);
for(const [role,action] of Object.entries(mapping)){
 assert.equal(restored.URAMAKU_ACTION_ART[action],'/assets/portraits/ember/'+role+'.webp');
}
restored.URAMAKU_ARTWORK.toggle();
assert.equal(page(storage).URAMAKU_ACTION_ART.tax,catalog.tax);
function blocked(){throw Error('Storage blocked');}
const privatePage=page({getItem:blocked,setItem:blocked});
assert.equal(privatePage.URAMAKU_ACTION_ART.tax,catalog.tax);
privatePage.URAMAKU_ARTWORK.toggle();
assert.equal(privatePage.URAMAKU_ACTION_ART.tax,'/assets/portraits/ember/lord.webp');
assert.equal(manifest.roles.find(r=>r.roleId==='assassin').sourceFile,'All_Cards_Warmer.png');
const bannerBytes=fs.readFileSync(path.join(__dirname,'../../public/assets/images/lobby-banner.png'));
assert.equal(crypto.createHash('sha256').update(bannerBytes).digest('hex'),manifest.banner.sourceSHA256);
assert.deepEqual([bannerBytes.readUInt32BE(16),bannerBytes.readUInt32BE(20)],manifest.banner.dimensionsPx);
const tutorial=fs.readFileSync(path.join(__dirname,'../../public/js/tutorial.js'),'utf8');
assert.ok(tutorial.includes('window.URAMAKU_ROLE_CARDS.revealed'), 'Tutorial uses the shared portrait renderer');
const panels=require('../../public/js/components/game-panels');
const actions=panels.actions({you:{influences:[]},room:{roles:require('../../shared/roles'),shiki:true},allowedAction:false});
for(const action of Object.keys(mapping).map(role=>mapping[role]))assert(actions.includes(`src="${catalog[action]}"`),'Shared action panel uses approved art');
assert.ok(tutorial.includes('panels.actions('), 'Tutorial uses shared actions');
console.log('Approved eight-role portrait assets, mappings, and shared UI paths passed.');
