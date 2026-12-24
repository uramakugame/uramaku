'use strict';
// Bounded, in-memory timings, reset on restart. No request payloads or identities.
function runtimeMetrics(){
 const bounds=[1,2,5,10,25,50,100,250,500,1000,Infinity],counts=bounds.map(()=>0);
 let count=0,failed=0,total=0,max=0;
 const botRetries={recovered:0,exhausted:0,rejected:0,storage:0,exception:0};
 return {
  botReport(){return {...botRetries};},
  recordBotRecovery(){botRetries.recovered++;},
  recordBotFailure(reason){
   botRetries.exhausted++;
   botRetries[reason==='storage'||reason==='rejected'?reason:'exception']++;
  },
  recordTransaction(ms,ok){count++;if(!ok)failed++;total+=ms;max=Math.max(max,ms);counts[bounds.findIndex(bound=>ms<=bound)]++;},
  report(){let n=0;const index=counts.findIndex(c=>(n+=c)>=Math.ceil(count*.95));const upper=bounds[index];return {transactions:count,failed,meanMs:count?total/count:null,maxMs:count?max:null,p95UpperMs:count&&Number.isFinite(upper)?upper:null,p95Over1000Ms:count>0&&upper===Infinity};}
 };
}
// Run only for an authenticated dashboard request. Serializing the history
// on every player command would add work to the path being measured.
function roomReport(rooms,capacity,now=Date.now()){
 const result={used:rooms.size,capacity,emptyHumanMatches:0,oldestEmptyMs:null,longestLogLines:0,largestLogBytes:0};
 for(const room of rooms.values()){
  if(Number.isFinite(room.emptyMatchSince)){
   result.emptyHumanMatches++;
   result.oldestEmptyMs=Math.max(result.oldestEmptyMs||0,now-room.emptyMatchSince);
  }
  result.longestLogLines=Math.max(result.longestLogLines,room.log.length);
  result.largestLogBytes=Math.max(result.largestLogBytes,Buffer.byteLength(JSON.stringify(room.log)));
 }
 return result;
}
module.exports={runtimeMetrics,roomReport};
