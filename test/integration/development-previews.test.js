'use strict';
const assert=require('node:assert/strict');
const {IncomingMessage,ServerResponse}=require('node:http');
const {Duplex}=require('node:stream');
const express=require('express');
const {runtimeConfig}=require('../../server/runtime-config');
const {installPublicFiles}=require('../../server/public-files');

// Exercise the actual Express routes and static file resolution in memory.
function request(app,url){
  return new Promise((resolve,reject)=>{
    const chunks=[];
    const socket=new Duplex({writableHighWaterMark:1024*1024,read(){},write(chunk,_,done){chunks.push(chunk);done();}});
    const req=new IncomingMessage(socket);
    Object.assign(req,{method:'GET',url,headers:{host:'localhost'},complete:true});
    const res=new ServerResponse(req);
    const timeout=setTimeout(()=>reject(Error('Unfinished request to '+url)),3000);
    res.assignSocket(socket);
    res.on('error',reject);
    res.on('finish',()=>{
      clearTimeout(timeout);
      socket.destroy();
      const response=Buffer.concat(chunks).toString();
      resolve({status:res.statusCode,body:response.slice(response.indexOf('\r\n\r\n')+4)});
    });
    app(req,res);
  });
}
async function check(config){
  const app=express();
  installPublicFiles(app,config);
  app.use((_req,res)=>res.sendStatus(404));
  const read=async(url,status=200)=>{
    const response=await request(app,url);
    assert.equal(response.status,status,url);
    return response.body;
  };
  const home=await read('/');
  assert(!home.includes('entrance.js'));
  for(const url of ['/?preview=lobby','/index.html?style=jade&preview=lobby']){
    const page=await read(url);
    if(config.previews){
      assert(page.includes('/layouts/entrance.js'));
      assert(page.indexOf('/layouts/entrance.js')<page.indexOf('/js/app.js'));
    }else assert.equal(page,home);
  }
  for(const path of ['/layouts/','/layouts/index.html','/layouts/?example=proof','/layouts/?example=enforce',
    '/layouts/bots.html','/layouts/?watch=1','/layouts/entrance.js','/layouts/review.js','/layouts/review.css','/layouts/playback.js','/layouts/%72eview.js']){
    await read(path,config.previews?200:404);
  }
  if(config.previews){
    const scenes=await read('/layouts/?modes=riot&scene=enforce');
    for(const id of ['scene','count','season','reset'])assert(scenes.includes('id="'+id+'"'));
    assert(scenes.includes('/layouts/controls.js'));
    assert(scenes.includes('/layouts/bots.html'));
    for(const url of ['/layouts/bots.html','/layouts/?example=proof','/layouts/?watch=1']){
      assert((await read(url)).includes('/layouts/review.js'));
    }
  }
  await read('/js/components/entrance.js',404);
  for(const path of ['/tutorial.html','/layouts/board.js','/layouts/live.js','/layouts/layouts.css','/layouts/controls.js','/layouts/lessons.js','/shared/game.js'])await read(path);
  assert.equal(JSON.parse(await read('/layouts/options.json')).shiki,config.shikiEnabled);
}
async function main(){
  const production={NODE_ENV:'production',SQLITE_PATH:require('node:path').join(__dirname,'unused.sqlite')};
  assert(runtimeConfig({}).previews);
  assert(!runtimeConfig(production).previews);
  assert(!runtimeConfig({...production,RAILWAY_ENVIRONMENT_NAME:'production'}).previews);
  assert(!runtimeConfig({RAILWAY_GIT_BRANCH:'main',RAILWAY_ENVIRONMENT_NAME:'development'}).previews);
  for(const branch of ['development','main'])for(const enabled of ['true','false']){
    const config=runtimeConfig({...production,RAILWAY_GIT_BRANCH:branch,SHIKI_ENABLED:enabled});
    assert.equal(config.previews,branch==='development');
    await check(config);
  }
  console.log('Production serves the normal lobby and shared game assets. Only development serves previews.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
