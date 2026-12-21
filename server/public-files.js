'use strict';
const express=require('express'),fs=require('node:fs'),path=require('node:path');
const site=path.join(__dirname,'../public');

function installPublicFiles(app,{previews,shikiEnabled}){
  // Tutorials use the same settings, board and styles as the live game.
  app.get('/layouts/options.json',(_req,res)=>{
    res.set('Cache-Control','no-store').json({shiki:shikiEnabled});
  });
  if(previews){
    // Only mount the review table and sample lobby in development. The real
    // single-player game uses the normal multiplayer client on both branches.
    // Keep previously shared bot links working alongside the scene picker.
    app.get(['/layouts/','/layouts/index.html'],(req,res,next)=>{
      if(!req.query.example&&req.query.watch!=='1')return next();
      res.sendFile(path.join(__dirname,'development','bots.html'));
    });
    app.use('/layouts',express.static(path.join(__dirname,'development'),{cacheControl:false}));
    const sample=fs.readFileSync(path.join(site,'index.html'),'utf8')
      .replace('<!-- lobby-preview -->','<script src="/layouts/entrance.js"></script>');
    app.get(['/', '/index.html'],(req,res,next)=>{
      if(req.query.preview!=='lobby')return next();
      res.set('Cache-Control','no-store').send(sample);
    });
  }
  app.use(express.static(site));
  app.use('/shared',express.static(path.join(__dirname,'../shared')));
}
module.exports={installPublicFiles};
