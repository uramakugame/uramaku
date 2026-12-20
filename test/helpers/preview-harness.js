'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {harness}=require('../tutorial/browser-harness');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'test/helpers/layout-study.html'),'utf8');
// Load the exact browser scripts in page order, without the multiplayer client.
module.exports=function preview(search,enabled=true,animate=false,page=html){
  const scripts=Array.from(page.matchAll(/<script src="([^"]+)"/g),m=>m[1]);
  const timers=new Map(),sounds=[];
  let serial=0;
  function fire(delay){
    const [id,job]=Array.from(timers).find(([,t])=>t.delay===delay)||[];
    assert(job,'Missing timer at '+delay+'ms');
    timers.delete(id);job.fn();
  }
  function drain(){
    for(let n=0;n<500&&timers.size;n++){
      const [id,job]=Array.from(timers).sort((a,b)=>a[1].delay-b[1].delay)[0];
      timers.delete(id);job.fn();
    }
    assert(!timers.size);
  }
  const h=harness('en',({Element})=>{
    if(animate)Element.prototype.animate=function(){return {cancel(){}};};
    Object.defineProperty(Element.prototype,'firstElementChild',{get(){return this.firstChild;}});
    Object.defineProperty(Element.prototype,'parentElement',{get(){return this.parentNode;}});
    Object.defineProperty(Element.prototype,'clientWidth',{get(){return 320;}});
  },false);
  const document=h.document;
  if(animate){
    const createElement=document.createElement;
    document.createElement=tag=>{
      const element=createElement(tag);
      element.style.setProperty=(k,v)=>{element.style[k]=v;};
      return element;
    };
  }
  document.body.innerHTML=page.split('<body>')[1].split('<script')[0];
  const window={document,matchMedia:()=>({matches:!animate}),location:{search},innerHeight:800,addEventListener(){},history:{replaceState(a,b,query){window.location.search=query;}}};
  window.localStorage=h.context.localStorage;
  // Fulfil the capability request during bootstrap in the synchronous DOM adapter.
  window.fetch=url=>{
    assert.equal(url,'/layouts/options.json');
    let result={ok:true,json(){return {shiki:enabled};}};
    return {then(fn){result=fn(result);return this;}};
  };
  const context=vm.createContext({window,document,URLSearchParams,structuredClone,console,setTimeout(fn,delay){
    // Reading time still applies when the browser prefers reduced motion.
    timers.set(++serial,{fn,delay});return serial;
  },clearTimeout(id){timers.delete(id);}});
  for(const script of scripts){
    const review=path.join(root,'server/development',path.basename(script));
    const file=script.startsWith('/layouts/')&&fs.existsSync(review)?review:
      path.join(root,script.startsWith('/shared/')?'':'public',script);
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  window.UramakuAudio.play=kind=>sounds.push(kind);
  const find=selector=>document.querySelector(selector);
  const click=selector=>{const el=find(selector);assert(el,'Missing '+selector);el.click();};
  const select=(selector,value)=>{const el=find(selector);el.value=value;el.onchange();};
  return {window,find,click,select,sounds,drain,fire,dispatchDocument:h.dispatchDocument,scene:name=>select('#scene',name)};
};
