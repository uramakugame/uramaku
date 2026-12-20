(function(root){
  'use strict';
  const el=id=>document.getElementById(id);
  const params=new URLSearchParams(root.location.search);
  const modes=(params.get('modes')||'').split(',');
  const enabled=id=>modes.includes(id)||params.get(id)==='1';

  function start(options){
    const example=params.get('example');
    const seasons=options.shiki&&enabled('seasons');
    const shiki=options.shiki&&(enabled('shiki')||seasons);
    const match=root.URAMAKU_PLAYBACK.create({example,shiki,seasons,factions:enabled('factions'),riot:enabled('riot')});
    const guide=root.URAMAKU_GUIDE.create({document,getRoom:()=>match.frame().room,getLanguage:()=>'en'});
    const tools=el('reviewControls'),setup=el('setup');
    let auto=false,watch=enabled('watch'),timer,busy=false;
    const board=root.URAMAKU_LIVE.create({app:el('app'),clock:Date.now,send:(event,data)=>move(()=>match.send(event,data)),
      toolbar:()=>'',bindToolbar(){
        el('liveTools').appendChild(tools);
        tools.hidden=false;
      }});
    function sync(){
      clearTimeout(timer);
      const {room,label}=match.frame();
      const finished=room.status==='finished';
      const input=match.needsInput()&&!watch;
      const replay=!match.atEnd();
      if(finished)auto=false;
      el('backStep').disabled=busy||!match.index;
      el('nextStep').disabled=busy||finished||input;
      el('autoPlay').disabled=finished;
      el('autoPlay').setAttribute('aria-pressed',String(auto));
      el('autoPlay').textContent=auto?'Pause':'Auto';
      el('watchSeat').disabled=busy||finished;
      el('watchSeat').setAttribute('aria-pressed',String(watch));
      el('watchSeat').textContent=watch?'Take my seat':'Watch bots';
      const mode=busy?'Resolving':finished?'Match complete':replay?'Replay':input?'Your move':watch?'Watching':'Bot table';
      el('stepCount').textContent=mode+' · '+(match.index+1)+(replay?' / '+match.length:'');
      el('stepLabel').textContent=busy?'':label;
      if(auto&&!busy&&!input&&!document.hidden)timer=setTimeout(()=>move(()=>match.next(watch)),1800);
    }
    function paint(previous,rewind=false){
      const {room,you,outcome}=match.frame();
      busy=true;
      board.present({room,you,previous:previous?.room,previousYou:previous?.you,
        review:{rewind,readOnly:watch||!match.atEnd(),outcome},
        current:()=>match.frame().room===room,complete(){busy=false;sync();}});
      if(busy)sync();
    }
    function move(operation,rewind=false){
      if(busy)return false;
      const previous=match.frame();
      const result=operation();
      if(result&&!result.ok){
        auto=false;board.notice(result.error);sync();return false;
      }
      board.notice('');
      paint(previous,rewind);
      return true;
    }
    function pause(){auto=false;sync();}
    el('autoPlay').onclick=()=>{auto=!auto;sync();};
    el('backStep').onclick=()=>{auto=false;move(match.back,true);};
    el('nextStep').onclick=()=>{auto=false;move(()=>match.next(watch));};
    el('watchSeat').onclick=()=>{watch=!watch;paint(null,true);};
    el('matchRules').onclick=()=>{pause();guide.toggle();};
    el('newMatch').onclick=()=>{pause();setup.showModal();};
    el('closeSetup').onclick=()=>setup.close();
    const initial=match.frame().room;
    el('shikiOption').hidden=el('seasonsOption').hidden=!options.shiki;
    el('shiki').checked=initial.shiki;
    el('seasons').checked=initial.seasons;
    el('factions').checked=initial.revealFactions;
    el('riot').checked=initial.treasuryMode;
    el('shiki').onchange=()=>{if(!el('shiki').checked)el('seasons').checked=false;};
    el('seasons').onchange=()=>{if(el('seasons').checked)el('shiki').checked=true;};
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    const deal=!['proof','enforce'].includes(example)&&!initial.revealFactions;
    paint(deal?{room:{status:'lobby'}}:null);
  }
  root.fetch('/layouts/options.json').then(res=>res.ok?res.json():{}).then(start,()=>start({}));
})(window);
