/* Milliseconds for public results in a live solo match. The server leaves
   time for these same frames before starting the next bot decision. */
(function(root){
  'use strict';
  const pace=Object.freeze({
    handoff:1700,challenge:1600,proof:1900,bluff:1900,loss:2100,payment:1900,coins:1900
  });
  if(typeof module==='object'&&module.exports)module.exports=pace;
  else root.URAMAKU_SOLO_PACE=pace;
})(typeof window==='undefined'?null:window);
