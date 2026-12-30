import {ArtCloudPro} from './art-cloud-pro.mjs';
import {ReleaseControls} from './release-controls.mjs';
import {firstSetup} from './setup-pro.mjs';
const gate=document.getElementById('pro-connect'),status=gate.querySelector('[role=status]'),button=gate.querySelector('button');
// Import the legacy approved grant only from the current same-origin, same-device store.
// No grant is copied through a media URL or disclosed in the UI.
function grantTransaction(device,value){
 return new Promise(resolve=>{
  let done=false;const finish=v=>{if(done)return;done=true;clearTimeout(timer);resolve(v||'')};
  const timer=setTimeout(()=>finish(''),3500);
  let req;try{req=indexedDB.open('artpad-user-grants',1)}catch{return finish('')}
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('tablets'))req.result.createObjectStore('tablets')};
  req.onerror=()=>finish('');
  req.onsuccess=()=>{const db=req.result;try{
   const tx=db.transaction('tablets',value===undefined?'readonly':'readwrite');
   const store=tx.objectStore('tablets'),job=value===undefined?store.get(device):store.put(value,device);
   tx.oncomplete=()=>{db.close();finish(value===undefined?job.result:value)};
   tx.onerror=tx.onabort=()=>{db.close();finish('')};
  }catch{db.close();finish('')}};
 });
}
const cookieKey=device=>'artpad_resume_'+device;
const cookieGet=device=>{try{return (document.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieKey(device)+'='))||'').split('=')[1]||''}catch{return ''}};
const grantStore={read:async device=>{const c=cookieGet(device);return /^[0-9a-f]{64}$/.test(c)?c:grantTransaction(device)},write:async(device,value)=>{try{document.cookie=cookieKey(device)+'='+value+'; Max-Age=2592000; Path=/ART-PAD/; Secure; SameSite=Strict'}catch{}return grantTransaction(device,value)}};

const client=new ArtCloudPro({location:location.href,storage:localStorage,grantStore});
let working=false;
async function cleanResetScope(){
 const marker=client.resetMarker, key='art-os-pro:reset-marker:'+client.owner+':'+client.device;
 const prefix='art-os-pro:'+client.owner+':'+client.device;
 let previous=null;try{previous=localStorage.getItem(key)}catch{}
 if(marker&&marker!==previous){
  const expired=new Set([prefix,...(previous?[prefix+':'+encodeURIComponent(previous)]:[])]);
  try{for(let n=localStorage.length-1;n>=0;n--){const k=localStorage.key(n);if([...expired].some(x=>k?.startsWith(x+':'))&&!k.startsWith(prefix+':'+encodeURIComponent(marker)+':'))localStorage.removeItem(k)}}catch{}
  if(indexedDB.databases){try{for(const x of await indexedDB.databases()){if(x.name?.startsWith(prefix+':')&&!x.name.startsWith(prefix+':'+encodeURIComponent(marker)+':'))indexedDB.deleteDatabase(x.name)}}catch{}}
  else for(const x of expired)for(const suffix of [':art-messages-media-v1',':artifact-photos-v1'])try{indexedDB.deleteDatabase(x+suffix)}catch{}
 }
 try{localStorage.setItem(key,marker)}catch{}
}

const report=(message)=>{status.textContent=message};
async function boot(identity){
  if(!identity||!client.scope)throw Error('ART Cloud verification required.');
  await cleanResetScope();
  const preferences=await client.preferences();
  const inbox=await client.inbox();
  const baseline=await fetch('./synapse-catalog-v1.json',{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error('App catalog unavailable');return r.json()});
  window.ART_RELEASE=new ReleaseControls({location:location.href,installed:'3.0.0',catalog:baseline,cloud:client});
  window.ART_PRO={client,identity,scope:client.scope,preferences,inbox};
  await firstSetup(window.ART_PRO);
  // Only start the redesigned UI after the actual device and account have been verified.
  for(const source of ['pro-emoji.js','pro-ui.js'])await new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=source;script.onload=resolve;script.onerror=()=>reject(Error('ART OS could not load'));document.body.appendChild(script);
  });
  gate.remove();document.getElementById('display').inert=false;
}
async function start(){
 if(working)return;working=true;button.disabled=true;
 try {
   report('Connecting to ART Cloud…');
   let identity=await client.restore();
   if(!identity){report('Approve the connection on your tablet.');const c=await client.beginApproval();
    report('Confirm '+c.match+' in Second Life.');
    const deadline=Date.now()+Math.min(c.expiresIn||75,75)*1000;
    while(!identity&&Date.now()<deadline){await new Promise(r=>setTimeout(r,1500));identity=await client.claim(c);}
    if(!identity)throw Error('Approval expired. Try again.');}
   await boot(identity);
 }catch(error){report(error.message);button.disabled=false;}finally{working=false}
}
button.addEventListener('click',start);
if(!client.linked){report('Wear your ART PAD Pro to connect.');button.disabled=true}
else{working=true;button.disabled=true;report('Restoring your saved connection…');client.restore().then(identity=>identity?boot(identity):report('Continue with your Second Life avatar.')).catch(error=>report(error.message)).finally(()=>{working=false;if(button.isConnected)button.disabled=false})}
