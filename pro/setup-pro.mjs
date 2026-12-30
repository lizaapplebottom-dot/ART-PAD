const basePath=new URL('.',import.meta.url);
const logo=new URL('artifact-master-star.jpeg',basePath).href;
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hashPass=async (pass,salt)=>{
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);
 return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new Uint8Array(salt.match(/../g).map(x=>parseInt(x,16))),iterations:100000,hash:'SHA-256'},key,256)),v=>v.toString(16).padStart(2,'0')).join('');
}
const passKey=scope=>scope+':device-passcode';
function getPass(scope){try{return JSON.parse(localStorage.getItem(passKey(scope))||'null')}catch{return null}}
async function setPass(scope,pass){if(!pass)return;const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(passKey(scope),JSON.stringify({salt,digest:await hashPass(pass,salt)}))}
export function configurePasscode(art){
 art.hasPasscode=!!getPass(art.scope);art.settingsGrant=false;art.unlockGrant=false;
 if(!art.hasPasscode){art.verifyPasscode=async()=>true;return}
 let check=null;
 art.verifyPasscode=()=>check||(check=new Promise(resolve=>{
   const layer=document.createElement('div');layer.id='proSetup';layer.dataset.mode=document.querySelector('#display')?.classList.contains('light')?'light':'dark';
   layer.innerHTML='<div class="wizardTop"><div class="wizardBrand"><img src="'+logo+'">ARTIFACT</div><div></div><div></div></div><div class="wizardBody"><div class="wizardPane"><h2>Enter Passcode</h2><p class="wizardDesc">Unlock your ART PAD or change its protected settings.</p><form class="wizardGlass proPass"><input aria-label="Passcode" type="password" maxlength="15" autocomplete="off"><button class="wizardPill primary" type="submit">Continue</button><button type="button" class="wizardPill">Cancel</button><p class="wizardDesc" role="status"></p></form></div></div>';
   document.body.append(layer);let f=layer.querySelector('form'),input=f.querySelector('input'),status=f.querySelector('[role=status]');
   const close=v=>{input.value='';layer.remove();resolve(v)};f.querySelector('button[type=button]').onclick=()=>close(false);
   f.onsubmit=async e=>{e.preventDefault();let rec=getPass(art.scope);if(!rec)return close(false);let pass=input.value;input.value='';if(await hashPass(pass,rec.salt)===rec.digest)close(true);else{status.textContent='Incorrect passcode. Try again.';input.focus()}};
   input.focus();
 })).finally(()=>{check=null});
}
const accents={champagne:'#b5a27e',rose:'#be809d',sage:'#79a89b',silver:'#a1afc4',ice:'#74a6c4',lavender:'#9a89cd'};
const names={champagne:'Champagne',rose:'Rose',sage:'Muted Sage',silver:'Silver',ice:'Ice Blue',lavender:'Lavender'};
const zones=['America/Chicago','America/New_York','America/Denver','America/Los_Angeles','America/Phoenix','America/Anchorage','Pacific/Honolulu','America/Toronto','Europe/London','Europe/Paris','Europe/Rome','Asia/Tokyo','Asia/Seoul','Australia/Sydney','UTC'];
const locales={'en-US':'English (United States)','en-GB':'English (United Kingdom)','fr-FR':'Français (France)','es-ES':'Español (España)','it-IT':'Italiano (Italia)','pt-BR':'Português (Brasil)','ja-JP':'日本語 (日本)','ko-KR':'한국어 (대한민국)'};
const wifiSvg='<svg viewBox="0 0 24 24"><path d="M3 9a15 15 0 0 1 18 0M6 13a10 10 0 0 1 12 0M9 17a5 5 0 0 1 6 0M12 20h.01"/></svg>';
const checkSvg='<svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>';
export async function firstSetup(art){
 const key=art.scope+':pro-setup-v1',saved=art.preferences||{};
 if(!document.querySelector('#pro-setup-style')){const style=document.createElement('link');style.id='pro-setup-style';style.rel='stylesheet';style.href=new URL('setup-pro.css',basePath).href;document.head.append(style)}
 try{if(localStorage.getItem(key)==='complete'){configurePasscode(art);return}}catch{}
 const state={name:saved.name||'ART PAD Pro',locale:'en-US',zone:saved.zone&&saved.zone!=='local'?saved.zone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',hour24:!!saved.hour24,dark:!!saved.dark,accent:accents[saved.theme]?saved.theme:'champagne',wifi:'Skipped',pass:''};
 let step=1,working=false;
 const layer=document.createElement('div');layer.id='proSetup';layer.dataset.mode=state.dark?'dark':'light';
 layer.innerHTML='<div class="wizardTop"><div class="wizardBrand"><img src="'+logo+'">ART PAD <span style="letter-spacing:.04em">PRO</span></div><div class="wizardProgress" aria-label="Setup progress">'+Array.from({length:8},()=>'<i></i>').join('')+'</div><div class="wizardCount"></div></div><div class="wizardBody"></div><div class="wizardNav"><button data-back>‹ &nbsp; Back</button><p id="setupMessage" role="status"></p><button class="primary" data-next>Continue &nbsp; ›</button></div>';
 document.body.append(layer);
 const body=layer.querySelector('.wizardBody'),back=layer.querySelector('[data-back]'),next=layer.querySelector('[data-next]'),notice=layer.querySelector('[role=status]');
 const option=(v,label,selected)=>'<option value="'+safe(v)+'" '+(selected?'selected':'')+'>'+safe(label)+'</option>';
 const title=(cap,head,desc)=>'<div class="wizardCap">'+cap+'</div><h2>'+head+'</h2><p class="wizardDesc">'+desc+'</p>';
 function read(){
  if(step===2){state.name=body.querySelector('#proName').value.trim();state.locale=body.querySelector('#proLocale').value;state.zone=body.querySelector('#proZone').value;state.hour24=body.querySelector('#proClock').value==='24';if(!state.name){notice.textContent='Enter a name for this ART PAD.';return false}}
  if(step===6){state.pass=body.querySelector('#proPass').value;const confirm=body.querySelector('#proPassConfirm').value;if(state.pass&&(state.pass.length<3||state.pass.length>15||!/^[A-Za-z0-9]+$/.test(state.pass)||state.pass!==confirm)){notice.textContent='Use 3–15 matching letters or numbers.';return false}}
  return true;
 }
 function render(){
  notice.textContent='';layer.dataset.mode=state.dark?'dark':'light';layer.style.setProperty('--accent-w',accents[state.accent]);layer.querySelector('.wizardCount').textContent=step+' / 8';layer.querySelectorAll('.wizardProgress i').forEach((n,i)=>n.className=i+1===step?'current':i+1<step?'done':'');back.hidden=step===1;next.innerHTML=step===1?'Get Started &nbsp; ›':step===8?'Launch experience &nbsp; ›':'Continue &nbsp; ›';
  let h='';
  if(step===1)h='<div class="introOrb"><img src="'+logo+'" alt="ARTIFACT"></div><h1>Hello</h1><p class="wizardDesc">A world made yours. Let’s personalize your ART PAD Pro.</p>';
  if(step===2)h=title('Localization','Language &amp; Region','Make your clock, dates and location feel at home.')+'<div class="wizardGlass wizardFields"><label>Device name<input id="proName" maxlength="24" value="'+safe(state.name)+'"></label><label>Regional date &amp; time<select id="proLocale">'+Object.entries(locales).map(([v,l])=>option(v,l,v===state.locale)).join('')+'</select></label><label>Time zone<select id="proZone">'+[...new Set([state.zone,...zones])].map(z=>option(z,z.replaceAll('_',' '),z===state.zone)).join('')+'</select></label><label>Clock format<select id="proClock">'+option('12','12-hour',!state.hour24)+option('24','24-hour',state.hour24)+'</select></label><div class="localePreview"><span>LIVE LOCALE PREVIEW</span><b id="proLocalePreview"></b></div></div>';
  if(step===3)h=title('Personalization','Appearance &amp; Atmosphere','Choose the canvas and signature accent that reflect you.')+'<div class="appearanceCards">'+[['light','Ivory','Pure light · soft pearl'],['dark','Midnight','Quiet depth · black glass']].map(([m,n,d])=>'<button class="appearanceCard" data-mode="'+m+'" aria-pressed="'+(state.dark===(m==='dark'))+'"><span class="appearanceMock '+m+'"><i></i><b></b></span><strong>'+n+'</strong><small>'+d+'</small></button>').join('')+'</div><div class="accentRow"><span class="wizardCap">Accent</span>'+Object.keys(accents).map(a=>'<button data-accent="'+a+'" style="--chip:'+accents[a]+'" aria-pressed="'+(state.accent===a)+'"><i></i>'+names[a]+'</button>').join('')+'</div>';
  if(step===4)h=title('Connectivity','Choose a Wi-Fi Network','Choose a network preference or skip for now.')+'<div class="wizardGlass wizardNetworks">'+['ARTIFACT Private 6E','ART Cloud Guest','Personal Hotspot'].map(n=>'<button data-wifi="'+n+'" aria-pressed="'+(state.wifi===n)+'">'+wifiSvg+'<span>'+n+'</span><span class="networkSelection">'+(state.wifi===n?'✓':'⌁')+'</span></button>').join('')+'</div><button data-skip class="wifiSkip">Continue without Wi-Fi (Skip for now)</button><p class="wizardDesc">ART Cloud device connection is already verified.</p>';
  if(step===5)h=title('Intelligence &amp; Privacy','Designed around you','Your personal choices stay under your control.')+'<div class="wizardInfo"><div class="infoRow"><div><strong>Verified owner</strong><small>Connected through your Second Life device.</small></div><span class="infoState">Verified</span></div><div class="infoRow"><div><strong>ART Cloud</strong><small>Keep your account across ARTIFACT devices.</small></div><span class="infoState">Connected</span></div><div class="infoRow"><div><strong>Personal appearance</strong><small>Choose your preferred theme and display.</small></div></div></div>';
  if(step===6)h=title('Security','Set up Owner ID','Your physical device has confirmed your identity. Choose a device-local passcode if you want one.')+'<div class="securityOrb"><svg viewBox="0 0 32 32"><path d="M6 13V6h7M19 6h7v7M26 19v7h-7M13 26H6v-7"/><circle cx="16" cy="13" r="3"/><path d="M10 22c1-5 11-5 12 0"/></svg></div><div class="wizardGlass proPass"><input id="proPass" aria-label="Choose passcode" type="password" maxlength="15" placeholder="3–15 letters or numbers" autocomplete="off" value="'+safe(state.pass)+'"><input id="proPassConfirm" aria-label="Confirm passcode" type="password" maxlength="15" placeholder="Confirm passcode" autocomplete="off" value="'+safe(state.pass)+'"></div><p class="wizardDesc">Leave both empty to skip the local passcode.</p>';
  if(step===7)h=title('ART Cloud','Connect your ART ID','Your verified Second Life owner ID keeps your ART Cloud account connected.')+'<div class="wizardGlass wizardCloud"><div class="wizardCap">Verified Second Life owner</div><b>'+safe(art.identity.name)+'</b><p class="wizardDesc">ART ID '+safe(art.identity.artNumber||'Not assigned')+'</p><span class="infoState">Connected</span></div>';
  if(step===8)h='<div class="wizardCheck">'+checkSvg+'</div><h2>Welcome to ARTIFACT.</h2><p class="wizardDesc">Everything is tuned to you. Review your ART PAD Pro before you begin.</p><div class="wizardSummary">'+[['Device',state.name],['Region',state.zone],['Appearance',state.dark?'Midnight':'Ivory'],['Accent',names[state.accent]],['Network',state.wifi],['Owner ID','Verified'],['ART Cloud',art.identity.name]].map(([a,b])=>'<div><small>'+safe(a)+'</small><b>'+safe(b)+'</b></div>').join('')+'</div>';
  body.innerHTML='<div class="wizardPane">'+h+'</div>';
  if(step===2){const preview=()=>{try{body.querySelector('#proLocalePreview').textContent=new Intl.DateTimeFormat(body.querySelector('#proLocale').value,{dateStyle:'short',timeStyle:'short',timeZone:body.querySelector('#proZone').value,hour12:body.querySelector('#proClock').value==='12'}).format(new Date())}catch{}};body.querySelectorAll('select').forEach(x=>x.onchange=preview);preview()}
  body.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{state.dark=b.dataset.mode==='dark';render()});
  body.querySelectorAll('[data-accent]').forEach(b=>b.onclick=()=>{state.accent=b.dataset.accent;render()});
  body.querySelectorAll('[data-wifi]').forEach(b=>b.onclick=()=>{state.wifi=b.dataset.wifi;render()});
  if(body.querySelector('[data-skip]'))body.querySelector('[data-skip]').onclick=()=>{state.wifi='Skipped';step++;render()};
 }
 render();
 await new Promise(resolve=>{
  back.onclick=()=>{if(working)return;if(step>1){if(step===2)read();step--;render()}};
  next.onclick=async()=>{if(working||!read())return;if(step<8){step++;render();return}working=true;next.disabled=true;notice.textContent='Saving your ART PAD preferences…';
   try{const prefs={...saved,name:state.name,zone:state.zone,hour24:state.hour24,dark:state.dark,theme:saved.theme||'light',didSetup:true};
    await art.client.savePreferences(prefs);await setPass(art.scope,state.pass);
    art.preferences=prefs;const localKey=art.scope+':prefs';let local={};try{local=JSON.parse(localStorage.getItem(localKey)||'{}')}catch{}
    local.dark=state.dark;local.proLocale=state.locale;local.proWifi=state.wifi;local.s7={...(local.s7||{}),profileName:state.name,timezone:state.zone,hour24:state.hour24,accent:accents[state.accent]};localStorage.setItem(localKey,JSON.stringify(local));localStorage.setItem(key,'complete');state.pass='';configurePasscode(art);layer.remove();resolve();
   }catch(e){notice.textContent='Could not save yet. Your choices are kept. Try again.'}finally{working=false;next.disabled=false}
  };
 });
}
