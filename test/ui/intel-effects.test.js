'use strict';
const assert=require('node:assert/strict'),cards=require('../../public/js/components/role-cards'),{harness}=require('../tutorial/browser-harness');
const tick=async()=>{for(let n=0;n<4;n++)await Promise.resolve();};
function setup(lang='en'){
 const h=harness(lang),animations=[],timers=[];h.window.matchMedia=()=>({matches:false});
 const proto=Object.getPrototypeOf(h.app);proto.animate=function(frames,options){const a={element:this,frames,options,done:false};animations.push(a);return{cancel(){},finished:{then(finish,cancel){a.finish=()=>{if(!a.done){a.done=true;finish();}};a.cancel=cancel;}}};};
 h.context.setTimeout=(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer;};h.context.clearTimeout=t=>{if(t)t.canceled=true;};return{...h,animations,timers};
}
async function main(){
 for(const lang of ['en','jp']){
  const h=setup(lang),api=h.window.URAMAKU_INTEL,flow=h.window.URAMAKU_PRESENTATION;flow.sync(h.app,{code:'GUI'});
  const paint=role=>{h.app.innerHTML='<div class="player" data-player-id="b">'+cards.revealed({role,name:role,slot:0})+cards.revealed({role:'lord',name:'Lord',slot:1})+'</div>';api.sync(h.app,{code:'GUI',lang});};paint('magistrate');
  const event={code:'GUI',id:'b',slot:0,type:'private',role:'magistrate'};
  h.window.URAMAKU_FEEDBACK.animate({flips:[{id:'b',kind:'reveal',slot:0}],intel:[event]},{container:h.app,lang});assert(h.animations.some(a=>a.element.classList.contains('card-flip-turner')));assert(!h.app.querySelector('.intel-effect'),'Information emphasis waits for the card to finish flipping');
  h.animations.find(a=>a.element.classList.contains('card-flip-turner')).finish();const overlay=h.app.querySelector('.intel-private');assert(overlay);assert(overlay.querySelector('svg'));assert(!h.app.querySelector('[data-influence-slot="1"] .intel-effect'),'Only the shared influence is emphasized');let complete=0;flow.whenIdle(h.app,()=>complete++);assert.equal(complete,0);
  const count=h.animations.length;paint('magistrate');assert.equal(h.app.querySelector('.intel-private'),overlay);api.sync(h.app,{code:'GUI',lang:lang==='en'?'jp':'en'});assert.equal(h.animations.length,count,'Language/render changes move the existing overlay without replay');h.animations.find(a=>a.element===overlay).finish();assert.equal(complete,1);assert(!h.app.querySelector('.intel-effect'));
  api.animate([{...event,type:'public',own:true,by:'Mei <b>'}],{container:h.app,lang});const publicOverlay=h.app.querySelector('.intel-public'),notice=h.app.querySelector('.intel-owner-notice');assert(publicOverlay);assert(notice);assert.equal(notice.children.length,0,'A nickname is text, never HTML');assert(notice.textContent.includes('Mei <b>'));assert(notice.textContent.includes(h.window.URAMAKU_I18N.role('magistrate',lang)));assert(!h.app.querySelector('.intel-private'));
  api.sync(h.app,{code:'GUI',lang:lang==='en'?'jp':'en'});assert(notice.textContent.includes(h.window.URAMAKU_I18N.role('magistrate',lang==='en'?'jp':'en')));paint('assassin');assert(!h.app.querySelector('.intel-effect'));assert(!h.app.querySelector('.intel-owner-notice'),'An invalidated card cannot retain its public-information notice');
  paint('magistrate');h.window.matchMedia=()=>({matches:true});const prior=h.animations.length;api.animate([event],{container:h.app,lang});assert(h.app.querySelector('.intel-private'));assert.equal(h.animations.length,prior);let idle=0;flow.whenIdle(h.app,()=>idle++);assert.equal(idle,1,'Reduced motion retains the icon but adds no wait');h.timers.at(-1).fn();assert(!h.app.querySelector('.intel-private'));
  h.window.matchMedia=()=>({matches:false});api.animate([{...event,type:'public',own:true,by:'Mei'}],{container:h.app,lang});flow.sync(h.app,{code:null});assert(!h.app.querySelector('.intel-effect'));assert(!h.app.querySelector('.intel-owner-notice'));
 }
 // Real tutorial: Gossip flips private intel, emphasizes it, then hands off.
 const h=harness('en');h.click('#startTutorial');h.value("while(tutorial.step.id!=='choose-gossip')handle(tutorial.step.input)");const animations=[],timers=[];h.window.matchMedia=()=>({matches:false});Object.getPrototypeOf(h.app).animate=function(frames,options){const a={element:this,done:false};animations.push(a);return{cancel(){},finished:{then(finish){a.finish=()=>{if(!a.done){a.done=true;finish();}};}}};};h.context.setTimeout=(fn,ms)=>{const t={fn,ms};timers.push(t);return t;};h.context.clearTimeout=t=>{if(t)t.canceled=true;};h.click('[data-choose-card="0"]');assert(!h.app.querySelector('.intel-private'));for(const a of animations.filter(a=>a.element.classList.contains('card-flip-turner')))a.finish();assert.equal(h.app.querySelectorAll('.intel-private').length,2);assert(!animations.some(a=>a.element.classList.contains('turn-handoff-ring')));for(const a of animations.filter(a=>a.element.classList.contains('intel-effect')))a.finish();await tick();
 assert(!animations.some(a=>a.element.classList.contains('turn-handoff-ring')));
 assert.equal(h.state().room.pending.kind,'look');
 h.value("handle(tutorial.step.input)");await tick();
 assert(animations.some(a=>a.element.classList.contains('turn-handoff-ring')));
 for(let n=0;n<20;n++){for(const a of animations.filter(a=>!a.done))a.finish();for(const t of timers.filter(t=>!t.done&&!t.canceled)){t.done=true;t.fn();}await tick();if(!h.window.URAMAKU_PRESENTATION.busy(h.app))break;}assert(!h.window.URAMAKU_PRESENTATION.busy(h.app));assert.equal(h.state().room.turnPlayerId,'akira');
 console.log('Private eye/public broadcast effects: flip-first ordering, one affected slot, safe bilingual owner notices, rerender/language continuity, invalidation/navigation cleanup, reduced-motion icons, and real Gossip-before-turn sequence passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
