'use strict';
const express=require('express'),fs=require('node:fs'),path=require('node:path');
const site=path.join(__dirname,'../public');

function installPublicFiles(app,{previews,shikiEnabled}){
  // The printed Classic booklet links to this short address.
  app.get('/rulebook',(_req,res)=>res.redirect('/rulebook/uramaku-classic.pdf'));
  // Tutorials use the same settings, board and styles as the live game.
  app.get('/layouts/options.json',(_req,res)=>{
    res.set('Cache-Control','no-store').json({shiki:shikiEnabled});
  });
  function page(file){
    const html=fs.readFileSync(path.join(site,file),'utf8');
    if(!previews)return html;
    return html.replace('<!-- card-art-preview -->','<script src="/layouts/card-art.js"></script>')
      .replace('</head>','<link rel="stylesheet" href="/layouts/card-art.css">\n</head>');
  }
  if(previews||shikiEnabled){
    const index=page('index.html');
    const home=shikiEnabled?index.replace('<div id="app">','<div id="app" data-shiki-enabled>'):index;
    const sample=previews&&home.replace('<!-- lobby-preview -->','<script src="/layouts/entrance.js"></script>');
    app.get(['/', '/index.html'],(req,res)=>{
      res.set('Cache-Control','no-store').send(previews&&req.query.preview==='lobby'?sample:home);
    });
  }
  if(previews){
    // Only mount the review table and sample lobby in development. The real
    // single-player game uses the normal multiplayer client on both branches.
    // Keep previously shared bot links working alongside the scene picker.
    app.get(['/layouts/','/layouts/index.html'],(req,res,next)=>{
      if(!req.query.example&&req.query.watch!=='1')return next();
      res.sendFile(path.join(__dirname,'development','bots.html'));
    });
    app.use('/layouts',express.static(path.join(__dirname,'development'),{cacheControl:false}));
    for(const file of ['tutorial.html','tutorial-guided.html']){
      const tutorial=page(file);
      app.get('/'+file,(_req,res)=>res.set('Cache-Control','no-store').send(tutorial));
    }
  }
  app.use(express.static(site));
  app.use('/shared',express.static(path.join(__dirname,'../shared')));
}
module.exports={installPublicFiles};
