/* The sample lobby uses the same settings and presentation as a real room.
   Only the explicit preview URL runs locally without a socket connection. */
(function(root){
 'use strict';
 const game=root.URAMAKU_GAME;
 function example(){
   const seats=['You','Mei','Akira','Sora'].map((name,i)=>({
     id:'sample'+i,name,connected:true,alive:true,ready:i===1||i===2,influences:[],coins:0
   }));
   const room=game.createGame('DEMO',seats[0]);
   room.players=seats;room.name='The Moon Pavilion';
   const id=room.hostId;
   function snapshot(){
     return {room:{...game.publicState(room),shikiAvailable:room.shikiAvailable===true},you:game.privateState(room,id)};
   }
   function update(event,data){
     switch(event){
       case 'setRoomDetails':
         if(data.name)room.name=data.name;
         if(data.visibility)room.visibility=data.visibility;
         break;
       case 'setMaxPlayers':return game.configureMaxPlayers(room,id,data.maxPlayers);
       case 'setChallengeTimer':return game.configureChallengeTimer(room,id,data);
       case 'setRevealFactions':room.revealFactions=data.enabled;break;
       case 'setTreasuryMode':return game.configureTreasuryMode(room,id,data);
       case 'setShiki':if(!room.shikiAvailable)return {ok:false};return game.configureShiki(room,id,data);
       case 'kickPlayer':return game.removeLobbyPlayer(room,id,data.targetId);
       case 'ready':room.players[0].ready=data.ready;break;
       default:return {ok:false};
     }
     return {ok:true};
   }
   function options(redraw){
     root.fetch('/layouts/options.json',{cache:'no-store'}).then(r=>r.json()).then(options=>{
       if(options.shiki===true){room.shikiAvailable=true;redraw();}
     }).catch(()=>{}); // Stay on the base game if the flag is unavailable.
   }
   return {snapshot,update,options};
 }
 const preview=new URLSearchParams(root.location.search).get('preview')==='lobby';
 root.URAMAKU_ENTRANCE={sample:preview?example():null};
})(window);
