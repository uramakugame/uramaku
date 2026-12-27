'use strict';
// Browser acceptance checks run against an ephemeral loopback server. No
// deployed rooms, existing browser profiles or environment credentials.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright-core');
const {launch}=require('../test/helpers/live-server');

function watchBacks(page){
  const requests=new Set();
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if(path.startsWith('/assets/card-backs/'))requests.add(path.split('/').pop());
  });
  return requests;
}

// Read the final crop in its real stylesheet scope. The Table has its own
// shadow styles, and the expansion's printed cards have a separate trim.
async function checkPortraits(page,selector,count,standard='50% 20%',expanded='50% 4%'){
  const images=page.locator(selector+'[src*="/assets/portraits/"]');
  const crops=await images.evaluateAll(nodes=>Promise.all(nodes.map(async image=>{
    await image.decode();
    const {objectFit,objectPosition}=getComputedStyle(image);
    return {objectFit,objectPosition,printed:image.src.endsWith('.png')};
  })));
  assert.equal(crops.length,count,selector);
  for(const crop of crops){
    assert.equal(crop.objectFit,'cover',selector);
    assert.equal(crop.objectPosition,crop.printed?expanded:standard,selector);
  }
}

// Use only fixed public scenes for screenshot comparisons between builds.
async function portraitPreview(page,selector){
  const shot=await page.locator(selector).screenshot({animations:'disabled'});
  console.log('Portrait preview',selector,createHash('sha256').update(shot).digest('hex'));
}

async function guidedPortraits(browser,url){
  const page=await browser.newPage({reducedMotion:'reduce'});
  try{
    await page.goto(new URL('/tutorial-guided.html',url).href);
    await page.locator('#startTutorial').click();
    await page.locator('#continueLesson').waitFor();
    await checkPortraits(page,'.t-board .player-roles .room-role-card>img',2);
    await checkPortraits(page,'.t-shell .action-portrait',6);
    await portraitPreview(page,'.t-shell .game-actions-panel .actions');
  }finally{await page.close();}
}

async function coldHome(browser,url){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    const network=await page.context().newCDPSession(page);
    await network.send('Network.enable');
    await network.send('Network.emulateNetworkConditions',{offline:false,latency:100,
      downloadThroughput:500000,uploadThroughput:200000,connectionType:'cellular4g'});
    const requests=watchBacks(page);
    await page.goto(url);
    await page.locator('#create').waitFor();
    const metrics=await page.evaluate(()=>({
      firstPaintMs:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),
      loadMs:Math.round(performance.now())
    }));
    await checkPortraits(page,'.fan-influence img',3);
    await portraitPreview(page,'.front-art');
    assert.equal(requests.size,0,'Home should not request any card backs');
    console.log('Cold mobile home',JSON.stringify({...metrics,cardBackRequests:requests.size}));
  }finally{await page.close();}
}

async function match(server,browsers,factions){
  const a=await server.connect(),b=await server.connect();
  const send=async(client,event,data)=>{
    const reply=await client.timeout(5000).emitWithAck(event,data);
    assert(reply.ok,event+' failed');
    return reply;
  };
  const host=await send(a,'createRoom',{nickname:'North'});
  const guest=await send(b,'joinRoom',{nickname:'South',code:host.code});
  await send(a,'setShiki',{enabled:true});
  if(factions)await send(a,'setRevealFactions',{enabled:true});
  await send(a,'setChallengeTimer',{enabled:false});
  await send(b,'ready',{ready:true});
  a.disconnect();b.disconnect();

  const errors=[],backs=[];
  const pages=await Promise.all([host,guest].map(async(seat,i)=>{
    const page=await browsers[i].newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
      reducedMotion:i?'reduce':'no-preference'});
    page.setDefaultTimeout(15000);
    backs[i]=watchBacks(page);
    if(!i)await page.route('**/assets/card-backs/*.png',async route=>{
      await new Promise(resolve=>setTimeout(resolve,750));
      await route.continue();
    });
    page.on('pageerror',error=>errors.push(error.name));
    await page.addInitScript(data=>sessionStorage.setItem('uramaku-seat',JSON.stringify(data)),
      {code:seat.code,token:seat.resumeToken});
    await page.goto(server.url,{waitUntil:'domcontentloaded'});
    await page.locator('.lobby-code').first().waitFor();
    return page;
  }));
  const [owner,peer]=pages;
  await checkPortraits(owner,'.deck-sample img',4);
  await owner.locator('#start').click();
  if(factions){
    // Real opening draft with slow images. Only the active seat gets a deck choice.
    for(let i=0;i<6;i++){
      const actor=await Promise.any(pages.map(async p=>{
        await p.locator('[data-deck]').first().waitFor();return p;
      }));
      await actor.locator('[data-deck]').first().click();
      await actor.locator('[data-deck]').first().waitFor({state:'hidden'});
    }
  }
  for(const page of pages){
    await page.locator('.self .cards .room-role-card').nth(2).waitFor();
    await page.locator('.stage.table[data-season="spring"]').waitFor();
  }
  for(const requests of backs)assert.deepEqual([...requests].sort(),factions?['order.png','underworld.png']:['standard.png']);
  if(factions){
    assert.deepEqual(errors,[]);
    console.log('Shiki Faction draft passed with delayed images and only Order and Veil requests.');
    await Promise.all(pages.map(p=>p.close()));
    return;
  }
  await owner.locator('.self .cards .card-flipping').first().waitFor({state:'detached'});
  for(const width of [360,390,570,860,900,1280]){
    await owner.setViewportSize({width,height:844});
    await checkPortraits(owner,'.self .cards .room-role-card>img',3,'50% 10%','50% 0px');
    await checkPortraits(owner,'.dock .move img',8,'50% 14%');
    const button=owner.locator('#matchMenuToggle');
    assert.equal(await button.isVisible(),width<=860);
    if(width<=860){
      const menu=await button.boundingBox(),brand=await owner.locator('.mast h1').boundingBox();
      assert(menu.x+menu.width<=brand.x+1,'Menu overlaps the title at '+width);
      await button.tap();
      await owner.locator('#matchExit').waitFor();
      const panel=await owner.locator('#matchControls').boundingBox();
      assert(panel.x>=0&&panel.x+panel.width<=width+1);
      await owner.keyboard.press('Escape');
      await owner.locator('#matchExit').waitFor({state:'hidden'});
      assert(await button.evaluate(el=>el===document.activeElement));
    }else assert(await owner.locator('#matchRules').isVisible());
  }
  const art=owner.locator('#matchArtwork');
  const portraits='img[src^="/assets/portraits/ember/"]';
  await art.click();
  assert.equal(await owner.evaluate(()=>localStorage.getItem('uramaku-artwork')),'ember');
  assert.equal(await owner.locator('.self .cards '+portraits).count(),3);
  assert.equal(await owner.locator('.dock .move '+portraits).count(),8);
  assert.equal(await peer.locator(portraits).count(),0);
  await checkPortraits(owner,'.self .cards .room-role-card>img',3,'50% 10%');
  await checkPortraits(owner,'.dock .move img',8,'50% 14%');
  await owner.setViewportSize({width:390,height:844});
  await owner.locator('#matchMenuToggle').tap();
  await art.tap();
  await owner.locator('#matchControls').waitFor({state:'hidden'});
  assert.equal(await owner.locator(portraits).count(),0);
  await checkPortraits(owner,'.self .cards .room-role-card>img',3,'50% 10%','50% 0px');
  await owner.locator('#matchMenuToggle').tap();
  await owner.locator('#matchRules').waitFor();
  await owner.locator('#matchRules').tap();
  await owner.locator('#guide-actions').click();
  assert.match(await owner.locator('#guide-page').innerText(),/Retaliate/i);
  await checkPortraits(owner,'.guide-character img',8);
  await portraitPreview(owner,'[data-guide-role="swordsman"] img');
  await owner.keyboard.press('Escape');
  await owner.locator('#rulesReferenceOverlay').waitFor({state:'hidden'});

  const acting=await Promise.any(pages.map(async p=>{
    await p.locator('.move[data-value="divinate"]:enabled').waitFor();return p;
  }));
  const other=pages.find(p=>p!==acting);
  async function claim(page,id){
    await page.locator('.move[data-value="'+id+'"]:enabled').click();
    await page.locator('[data-do="play"]').click();
  }
  await claim(acting,'divinate');
  await other.locator('[data-pass]').click();
  await acting.locator('[data-inspect="keep"]').waitFor();
  assert.equal(await other.locator('[data-inspect]').count(),0);
  await acting.reload();
  await acting.locator('[data-inspect="keep"]').click();
  await claim(other,'tax');
  await acting.locator('[data-challenge]').click();
  const loser=await Promise.any(pages.map(async p=>{
    await p.locator('.self [data-do="card"]').first().waitFor();return p;
  }));
  await loser.locator('.self [data-do="card"]').first().click();
  await acting.locator('.move[data-value="earn"]:enabled').waitFor();
  await peer.close();
  await owner.locator('#matchMenuToggle').tap();
  owner.once('dialog',dialog=>dialog.accept());
  await owner.locator('[data-kick-id]').tap();
  await owner.locator('#dismissVictory').click();
  await owner.locator('#matchMenuToggle').tap();
  await owner.locator('#matchControls [data-rematch]').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Two browsers passed Shiki deal, six header widths, guide, private Divine return after reload, challenge, loss and mobile recovery.');
}

async function main(){
  const server=await launch(':memory:',{HOST:'127.0.0.1',SHIKI_ENABLED:'true',RAILWAY_GIT_BRANCH:'main',METRICS_PASSWORD:''});
  const browsers=[];
  try{
    for(let i=0;i<2;i++)browsers.push(await chromium.launch({channel:'chrome',headless:true}));
    await coldHome(browsers[0],server.url);
    await guidedPortraits(browsers[0],server.url);
    await match(server,browsers,false);
    await match(server,browsers,true);
  }finally{
    await Promise.all(browsers.map(b=>b.close()));
    await server.stop();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
