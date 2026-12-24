'use strict';
// These timestamps are internal snapshot metadata, never public activity/chat.
function connected(room){return [...room.players,...(room.spectators||[])].some(p=>!p.bot&&p.connected===true);}
function expiresWhenEmpty(room){return room.status==='lobby'||room.players.some(p=>p.bot);}
// Measure retained human games separately. Only emptyLobbySince is ever
// consulted by the expiration policy. A first observation is a lower bound.
function emptySinceKey(room){
  if(connected(room))return null;
  if(expiresWhenEmpty(room))return 'emptyLobbySince';
  return room.status==='playing'?'emptyMatchSince':null;
}
function needsUpdate(room){
  const key=emptySinceKey(room);
  return (key==='emptyLobbySince'?!Number.isFinite(room.emptyLobbySince):room.emptyLobbySince!==null)||
    (key==='emptyMatchSince'?!Number.isFinite(room.emptyMatchSince):room.emptyMatchSince!=null);
}
function updateLifecycle(room,now=Date.now()){
  const key=emptySinceKey(room);
  room.emptyLobbySince=key==='emptyLobbySince'?(Number.isFinite(room.emptyLobbySince)?room.emptyLobbySince:now):null;
  if(key==='emptyMatchSince'){
    if(!Number.isFinite(room.emptyMatchSince))room.emptyMatchSince=now;
  }else delete room.emptyMatchSince;
}
function shouldRemove(room,now,lobbyTtl){
  if(connected(room))return false;
  if(room.status==='finished')return true;
  return expiresWhenEmpty(room)&&Number.isFinite(room.emptyLobbySince)&&now-room.emptyLobbySince>=lobbyTtl;
}
module.exports={connected,needsUpdate,updateLifecycle,shouldRemove};
