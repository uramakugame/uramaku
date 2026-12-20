'use strict';
const {cooldown,duration}=require('../shared/reactions');

// Only public events can trigger a reaction. In particular an unchallenged
// claim looks the same whether it was a bluff or the speaker held the role.
const styles={
  Mei:  {chance:.40,target:'suspicious',success:'bold',setback:'ouch',claim:'believe'},
  Akira:{chance:.33,target:'bold',success:'bold',setback:'wellPlayed',claim:'believe'},
  Sora: {chance:.23,target:'thinking',success:'wellPlayed',setback:'thinking',claim:'thinking'},
  Ren:  {chance:.28,target:'thinking',success:'wellPlayed',setback:'ouch',claim:'believe'}
};

function createBotReactions(){
  let match,lastEvent=0,nextAt=0,finished=false;
  const ready=new Map();
  return function react(room,now,random=Math.random){
    if(room.matchNumber!==match){
      match=room.matchNumber;lastEvent=0;nextAt=0;finished=false;ready.clear();
      // On process recovery skip history the client is not seeing live.
      if(room.turnNumber>1||room.status==='finished'){
        lastEvent=room.events.at(-1)?.id||0;finished=room.status==='finished';
      }
    }
    const fresh=room.events.filter(e=>e.id>lastEvent);
    lastEvent=room.events.at(-1)?.id||0;
    const final=room.status==='finished'&&!finished;
    finished=room.status==='finished';
    if(now<nextAt||!room.players.some(p=>!p.bot&&p.connected))return;
    const candidates=[];
    function offer(id,kind,weight=1){
      const player=room.players.find(p=>p.bot&&p.id===id);
      if(!player||now<(ready.get(id)||0))return;
      const style=styles[player.name]||styles.Ren;
      candidates.push({id,reaction:style[kind]||kind,chance:style.chance*weight});
    }
    if(final){
      const winner=room.players.find(p=>p.name===room.winner);
      if(winner?.bot)offer(winner.id,'wellPlayed',2);
      else for(const p of room.players)offer(p.id,'wellPlayed',1.5);
    }
    for(const e of fresh){
      if(e.type==='challenge'){
        offer(e.proved?e.claimantId:e.challengerId,'success',1.5);
        offer(e.proved?e.challengerId:e.claimantId,'setback',1.2);
      }else if(e.type==='block'||e.type==='counterEffect'||e.type==='renounce'){
        offer(e.playerId,'success');
      }else if(e.type==='loss'){
        offer(e.playerId,'setback');
      }else if(e.type==='claim'||e.type==='counter'){
        offer(e.targetId,'target',.53);
        if(['assassinate','hireBlade','hireGuard'].includes(e.action))offer(e.playerId,'claim',.6);
      }else if(e.type==='coins'&&e.fromId&&e.toId){
        offer(e.fromId,'setback',.6);
      }
    }
    if(!candidates.length)return;
    const pick=candidates[Math.floor(random()*candidates.length)];
    if(random()>=pick.chance)return;
    nextAt=now+2*cooldown;
    ready.set(pick.id,now+4*cooldown);
    return {playerId:pick.id,reaction:pick.reaction};
  };
}

function broadcast(socketsByPlayer,room,playerId,reaction,now){
  const event={roomCode:room.code,matchNumber:room.matchNumber||1,playerId,reaction,expiresAt:now+duration};
  for(const person of [...room.players,...(room.spectators||[])]){
    const recipient=socketsByPlayer.get(person.id);
    if(recipient?.data.room===room.code)recipient.emit('reaction',event);
  }
}
module.exports={createBotReactions,broadcast};
