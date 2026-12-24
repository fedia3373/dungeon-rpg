"use strict";
// Static client modules are loaded once, from the HTML of this build.
window.checkAndDownloadUpdates=async function(url){
  if(!url)return false;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1500);
  try{
    const origin=new URL(url).origin.replace(/^ws/,"http");
    const manifest=await (await fetch(origin+"/manifest.json",{signal:controller.signal,cache:"no-store"})).json();
    if(manifest.version&&"v"+manifest.version!==window.CLIENT_VERSION){
      window.pendingClientVersion=manifest.version;
    }
  }catch(e){ /* Offline or legacy server. Connection status belongs to the login form. */ }
  finally{clearTimeout(timer)}
  return false;
};
