// Consume only after administrator authentication. Reload before mounting App,
// whose view modules initialize several preference values at import time.
export async function consumeRestoredPreferences(){
 const preferences=await window.lumina.command({type:'backup.consumePreferences'});
 if(!preferences)return false;
 for(const key of Object.keys(localStorage))if(key.startsWith('lumina.'))localStorage.removeItem(key);
 for(const [key,value] of Object.entries(preferences))localStorage.setItem(key,String(value));
 await window.lumina.command({type:'backup.ackPreferences'});
 return true;
}
