'use strict';
const {isSolo}=require('./game');
// These timestamps are internal snapshot metadata, never public activity/chat.
function connected(room){return [...room.players,...(room.spectators||[])].some(p=>!p.bot&&p.connected===true);}
const EMPTY_MATCH_TTL_MS=5*60*1000;
// Keep the human match grace period independent of lobby and solo settings.
function emptySinceKey(room){
  if(connected(room))return null;
  if(room.status==='lobby'||isSolo(room))return 'emptyLobbySince';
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
  if(room.status==='finished')return !connected(room);
  const key=emptySinceKey(room);
  if(!key||!Number.isFinite(room[key]))return false;
  const ttl=key==='emptyMatchSince'?EMPTY_MATCH_TTL_MS:lobbyTtl;
  return now-room[key]>=ttl;
}
module.exports={connected,needsUpdate,updateLifecycle,shouldRemove};
