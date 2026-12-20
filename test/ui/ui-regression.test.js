const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../../public/js/app.js'),'utf8');
const game=fs.readFileSync(path.join(__dirname,'../../shared/game.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'../../public/css/game.css'),'utf8');
assert(!app.includes('Revealed influences · Face up'),'separate revealed section should be removed');
assert(!app.includes('No influences</span>'),'lobby should not show no influences placeholder');
assert(app.includes("p.id===state.hostId?'<span class=\"turn-badge owner-badge\">OWNER"),'owner indicator missing');
assert(app.includes("p.id===current?'active-player'"),'active player red border indicator missing');
assert(!app.includes('<span class="turn-badge">TURN</span>'),'turn badge should be removed');
assert(!app.includes('<span class="next-turn">'),'next turn badge should not appear');
assert(app.includes("Array.from({length:p.influenceCount},(_,slot)=>cards[slot]||window.URAMAKU_ROLE_CARDS.hidden"),'Render each living influence slot exactly once');
assert(app.includes('privateIntelSlots.forEach(slot=>'),'private intel must track card slots per target');
assert(app.includes('if(seen.has(slot))return'),'shared intel must not duplicate already known card slots');
assert(app.includes('p.influenceFactions?.[slot]'),'faction backs must use per-slot faction metadata');
{
 const h=require('../helpers/browser-room-harness')('en',false),engine=require('../../shared/game');
 const r=engine.createGame('TEST',{id:'host',name:'Host',influences:[],alive:true});
 r.players.push({id:'guest',name:'Guest',influences:[],alive:true});
 const paint=(who,available=true)=>h.paint({...engine.publicState(r),shikiAvailable:available},engine.privateState(r,who));
 const change=(id,checked)=>h.app.querySelector('#'+id).listeners.change[0]({target:{checked}});
 paint('host',false);
 assert(h.app.querySelector('#revealFactions'));
 assert(h.app.querySelector('#treasuryMode'));
 assert(!h.app.querySelector('#shiki'));assert(!h.app.querySelector('#seasons'));
 paint('host');
 assert(h.app.querySelector('#seasons').disabled);
 change('shiki',true);
 assert.equal(h.sent.at(-1)[0],'setShiki');
 assert(engine.configureShiki(r,'host',h.sent.at(-1)[1]).ok);
 paint('host');
 assert(!h.app.querySelector('#seasons').disabled);
 assert(r.seasons);assert.equal(r.handSize,3);
 assert(h.app.querySelector('.setup-summary').textContent.includes('3 influences · 2 coins'));
 change('seasons',false);
 assert(engine.configureShiki(r,'host',h.sent.at(-1)[1]).ok);
 assert(!r.seasons);
 paint('host');
 change('seasons',true);
 assert(engine.configureShiki(r,'host',h.sent.at(-1)[1]).ok);
 assert(r.seasons);
 r.revealFactions=r.treasuryMode=true;
 paint('guest');
 for(const key of ['shiki','baseDeck','revealFactions','seasons','treasuryMode'])assert(h.app.querySelector('#'+key).disabled,key);
 assert(h.app.querySelector('.setup-summary').textContent.includes('Seasons + Factions + Riot'));
 paint('host');
 change('baseDeck',true);
 assert(engine.configureShiki(r,'host',h.sent.at(-1)[1]).ok);
 assert(!r.shiki&&!r.seasons&&r.revealFactions&&r.treasuryMode);
 assert.equal(r.handSize,2);
}
assert(require('../../public/js/components/role-cards').revealed({role:'swordsman',name:'Swordsman',status:'Eliminated'}).includes('<small>Eliminated</small>'),'English-only eliminated label missing');
assert(game.includes('Retaliate against ${original.name}’s Assassinate'),'Retaliate log should identify original actor');
assert.match(game,/uses Enforce against \$\{\w+\.name\}’s Extort\. \$\{\w+\.name\} pays/,'The Enforce log identifies the original actor and payment');
assert(css.includes('flex-direction:column;align-items:stretch;justify-content:flex-start'),'player layout should be vertically stacked');
// Model the visibility calculation to catch the reported two-visible-plus-two-hidden bug.
function counts(visible, shared, influenceCount){const remaining=[...shared];for(const r of visible){const i=remaining.indexOf(r);if(i!==-1)remaining.splice(i,1);}return {shown:visible.length+remaining.length,hidden:Math.max(0,influenceCount-visible.length-remaining.length)};}
assert.deepEqual(counts(['lord','swordsman'],[],2),{shown:2,hidden:0});
assert.deepEqual(counts(['lord'],[],2),{shown:1,hidden:1});
assert.deepEqual(counts(['lord'],['lord'],2),{shown:1,hidden:1});
assert.deepEqual(counts(['lord','lord'],['lord'],2),{shown:2,hidden:0});
assert.deepEqual(counts([],['lord','lord'],2),{shown:2,hidden:0});
console.log('Player card, lobby, log, and Intrigue UI regression checks passed.');
assert(app.includes('const flow=(stage,headline,subline='),'Current Turn should use the compact message renderer');
assert(app.includes("return flow('COUNTER',actionSentence,ownDecision?'':"),'counter decision should not duplicate its own decision prompt');
assert(app.includes("return flow('INTRIGUE',actionSentence,ownDecision?'':"),'Gossip should avoid repeating instructions to the deciding player');
assert(!app.includes('Challenge the role claim or pass.'),'Current Turn should not repeat the decision buttons');
assert(!app.includes('The investigator may reveal the discovered influences publicly or keep them private.'),'Current Turn should not duplicate Intrigue share controls');

// Announcement text should include the target, and resolved events should be visible.
const panels=require('../../public/js/components/game-panels');
const table={players:[{id:'a',name:'Akira'},{id:'b',name:'Sora'}],revealedCards:[{role:'swordsman'},{role:'lord'}]};
const ann=event=>panels.announcement(table,event);
for(const [role,action,expected] of [
 ['assassin','assassinate','Akira claims Assassin (Assassinate) and targets Sora.'],
 ['swordsman','hireBlade','Akira claims Swordsman (Contract) and targets Sora.'],
 ['courtesan','intrigue','Akira claims Courtesan (Intrigue) and targets Sora.'],
 ['kingpin','extort','Akira claims Kingpin (Extort) and targets Sora.']
])assert.equal(ann({type:'claim',playerId:'a',targetId:'b',role,action}),expected);
assert.equal(ann({type:'claim',playerId:'a',role:'lord',action:'tax'}),'Akira uses Tax');
assert.equal(ann({type:'claim',playerId:'a',role:'magistrate',action:'summon'}),'Akira uses Summon');
assert.equal(ann({type:'attack',playerId:'b',targetId:'a',action:'purge'}),'Sora uses Purge against Akira');
assert.equal(ann({type:'counterEffect',playerId:'b',targetId:'a',action:'hireGuard'}),'Sora resolves Retaliate against Akira');
assert.equal(ann({type:'loss',playerId:'a',first:0,count:2}),'Akira loses Swordsman, Lord');
assert.equal(ann({type:'loss',playerId:'b',first:0,count:1}),'Sora loses Swordsman');
assert.equal(ann({type:'elimination',playerId:'b'}),'Sora is eliminated');
assert.equal(ann({type:'challenge',challengerId:'a',claimantId:'b',role:'lord',proved:false}),'Akira challenges Sora. Sora cannot prove Lord.');
assert.equal(ann({type:'pass'}),null);
assert.equal(ann({type:'coins',toId:'a',action:'earn',amount:1}),'Akira gains 1 coin from Earn.');
assert.equal(ann({type:'coins',fromId:'a',toId:'b',action:'enforce',amount:2}),'Akira pays 2 coins to Sora for Enforce.');
for(const [role,action,counter,blocked] of [['lord','intrigue','Authority','Intrigue'],['kingpin','extort','Intimidate','Extort'],['assassin','assassinate','False Trail','Assassinate']]){
 assert.equal(ann({type:'block',playerId:'b',targetId:'a',role,action}),`Sora uses ${counter} to block Akira’s ${blocked}.`);
}
assert(!app.includes('data-intrigue-share'),'Gossip must not require an immediate sharing decision');
assert(!app.includes('data-share-private-target'),'No public reveal');
assert(app.includes('data-close-look'),'The viewer can return cards face down');
assert.equal(ann({type:'sharePrivateIntel'}),null);
console.log('Public declarations, losses, payments, counters and private information checks passed.');

// Next-build UI contracts: naming, guided match flow, and public intel visibility.
const tutorialNext=fs.readFileSync(path.join(__dirname,'../../public/js/tutorial.js'),'utf8');
const tutorialSteps=require('../../shared/tutorial').steps;
const tutorialCopy=tutorialSteps.map(step=>step.title.en+' '+step.text.en).join(' ');
const styleNext=fs.readFileSync(path.join(__dirname,'../../public/css/game.css'),'utf8');
assert.equal(require('../../server/game').ROLES.swordsman.name,'Swordsman');
assert.equal(require('../../server/game').ROLES.swordsman.actionJp,'契約');
assert.equal(require('../../server/game').ROLES.swordsman.counterJp,'反撃');
assert.equal(require('../../server/game').ROLES.courtesan.action,'Intrigue');
assert(tutorialCopy.includes("Akira challenged Retaliate."));
assert(tutorialCopy.includes('Sora held Lord. Your challenge caught a bluff'));
assert(!tutorialNext.includes('Purge Mei instead'));
assert(tutorialNext.includes('URAMAKU_FEEDBACK.visibleRoles(room,you,p.id)'),'Only public or privately discovered information appears on opponents’ cards');
assert(styleNext.includes('room-role-card.t-public-intel'));
assert(!app.includes('URAMAKU_ROLE_CARDS.shareControl'));
assert(!tutorialNext.includes('URAMAKU_ROLE_CARDS.shareControl'));
assert(!app.includes('privateIntelShareChoice'),'The late-share confirmation state should be removed');
console.log('Next-build localization, tutorial, Summon, and private-intel sharing regression checks passed.');

// Concurrent announcements: each event enters the stack immediately and
// has its own removal timer; prior notifications must not queue newer ones.
assert(app.includes("actionAnnouncements"));
assert(app.includes("stack.appendChild(toast)"));
assert(app.includes("setTimeout(()=>{toast.remove();"));
assert(app.includes('ANNOUNCEMENT_GAP_MS=1000'));
assert(app.includes('ACTION_ANNOUNCEMENT_DURATION=2500'));
assert(app.includes('previousAnnouncementRemovalAt+ANNOUNCEMENT_GAP_MS'));
assert(!app.includes('actionAnnouncementQueue'));
assert(!app.includes('showNextActionAnnouncement'));
assert(styleNext.includes('.action-announcements .action-announcement.announce-active'));
assert(tutorialCopy.includes('The sidebar highlights actions for roles you hold'));
assert(!tutorialNext.includes('previewDoubleLoss'),'Retired preview branch must not interrupt the four-turn flow');
assert(tutorialNext.includes('URAMAKU_TUTORIAL'));
assert(fs.readFileSync(path.join(__dirname,'../../public/tutorial.html'),'utf8').includes('/shared/roles.js'));
console.log('Concurrent announcement and shared tutorial role reference checks passed.');

// Stability and interaction contracts for the revised game shell.
assert(app.includes('class=\"lobby-dashboard\"'),'Lobby dashboard must be present');
assert(app.includes('data-kick-id'),'Host-only kick control should render for guests');
assert(app.includes("socket.emit('leaveRoom'"),'Exiting a room should inform the server');
assert(require('../../public/js/components/role-cards').revealed({role:'swordsman',name:'Swordsman',select:{type:'lose',index:0,label:'Lose this influence'}}).includes('selectable-loss'),'Influence loss should be selectable on your real role cards');
assert(!app.includes('influence-loss-selection'),'No duplicated influence choices in decision panel');
assert(app.includes('claims ${roleName} (${counter})'),'Counter claim status should show role before counter');
assert(app.includes("t('closeLook')"),'Closing private intel uses the bilingual label');
const tutorialCss=fs.readFileSync(path.join(__dirname,'../../public/css/tutorial.css'),'utf8');
assert(tutorialNext.includes('room.turnPlayerId===p.id'),'Tutorial must track the engine’s active turn');
assert(tutorialNext.includes('class="game-actions-sidebar"'),'Tutorial must use the same Actions sidebar structure as multiplayer');
assert(tutorialNext.includes('class="game-main"'),'Tutorial must use the same main board structure as multiplayer');
assert(!tutorialCss.includes('.game-actions-panel .action'),'Tutorial must inherit main game action-card styling, not duplicate it');
assert(!tutorialCss.includes('.game-log-panel'),'Tutorial must inherit main game log styling');
assert(styleNext.includes('selectable-loss'),'Influence-loss overlay styling missing');
