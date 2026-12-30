// Transport for the existing signed ART PAD device service. No secret, no new account,
// no registration or database migration from the browser. Same-origin legacy grant.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hex=/^[0-9a-f]{64}$/;
export class ArtCloudPro {
 #token=''; #expires=0; #session=null; #status=null; #busy=null;
 constructor({location,fetcher=globalThis.fetch.bind(globalThis),storage,grantStore=null,crypto=globalThis.crypto,base='https://art-pad-server.lizaapplebottom.workers.dev',now=Date.now}={}){
  const p=new URL(location).searchParams;
  this.device=(p.get('device')||'').toLowerCase(); this.owner=(p.get('owner')||'').toLowerCase(); this.link=p.get('link')||'';
  if(base!=='https://art-pad-server.lizaapplebottom.workers.dev')throw Error('Unknown ART Cloud environment');
  this.base=base; this.fetcher=fetcher; this.storage=storage; this.grantStore=grantStore; this.now=now;
  this.client=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  this.crypto=crypto;
 }
 get linked(){return uuid.test(this.owner)&&uuid.test(this.device)&&hex.test(this.link)}
 get resetMarker(){return this.#status?.reset_marker||''}
 get identity(){return this.#session ? {...this.#session} : null}
 get scope(){return this.identity ? 'art-os-pro:'+this.owner+':'+this.device+(this.#status?.reset_marker?':'+encodeURIComponent(String(this.#status.reset_marker)):'') : null}
 get grantKey(){return 'artpad.resume.v21.'+this.device}
 async #request(path,body,token=''){
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),12000);
  try{const r=await this.fetcher(this.base+path,{signal:controller.signal,method:body===undefined?'GET':'POST',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const j=await r.json(); if(!r.ok)throw Object.assign(Error(j.error||'ART Cloud unavailable'),{status:r.status}); return j;}finally{clearTimeout(timeout)}
 }
 async status(){
  if(!this.linked)throw Error('Wear your ART PAD to continue.');
  const result=await this.#request('/v2/browser/status?'+new URLSearchParams({device:this.device,owner:this.owner,link:this.link}));
  if(result.owner!==this.owner)throw Error('Current owner verification failed');
  this.#status=result; return {online:!!result.online,approved:!!result.approved,controller:!!result.controller,resetMarker:result.reset_marker||''};
 }
 async #browser(action,body){return this.#request('/v2/browser/'+action,{...body,device:this.device,owner:this.owner,link:this.link,client:this.client})}
 async #accept(r){
  if(!r||r.device_id!==this.device||r.account?.avatar_uuid!==this.owner||typeof r.account.id!=='string'||!hex.test(r.token||'')||!Number.isFinite(r.expires_in)||r.expires_in<=0)throw Error('Mismatched device session');
  this.#token=r.token; this.#expires=this.now()+Math.min(1200,r.expires_in)*1000;
  this.#session={id:r.account.id,name:String(r.account.display_name||''),artNumber:r.account.art_number||null,avatarUUID:this.owner};
  if(hex.test(r.refresh||'')){try{this.storage?.setItem(this.grantKey,r.refresh)}catch{}if(this.grantStore)await this.grantStore.write(this.device,r.refresh)}
  return this.identity;
 }
 // Restore only an existing, owner-approved grant. Never take control using a URL alone.
 restore(){
  if(this.#busy)return this.#busy;
  this.#busy=(async()=>{
    this.#token='';this.#session=null;
    const st=await this.status();
    if(!st.online)throw Error('Your tablet is offline.');
    let grant='';try{grant=this.storage?.getItem(this.grantKey)||''}catch{}
    if(!hex.test(grant)&&this.grantStore)grant=await this.grantStore.read(this.device);
    if(!st.approved||!hex.test(grant))return null;
    try{return await this.#accept(await this.#browser('shared-resume',{refresh:grant}));}catch(err){if(err.status===401)return null;throw err;}
  })().finally(()=>{this.#busy=null});
  return this.#busy;
 }
 // Called only by the explicit Continue with Avatar action.
 async beginApproval(){
  const s=await this.status();if(!s.online)throw Error('Your tablet is offline.');
  const verifier=Array.from(this.crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  const c=await this.#browser('start',{verifier});
  if(!uuid.test(c.id)||!/^\d{6}$/.test(c.match))throw Error('Invalid approval response');
  return {id:c.id,match:c.match,verifier,expiresIn:c.expires_in};
 }
 async claim(challenge){
  const r=await this.#browser('claim',{id:challenge.id,verifier:challenge.verifier,shared:true});
  return r.pending?null:this.#accept(r);
 }
 async cancel(challenge){return this.#browser('cancel',{id:challenge.id,verifier:challenge.verifier})}
 async #cloud(path,body){
  if(!this.#session||!this.#token)throw Error('Connect your ART Cloud account first.');
  if(this.#expires-this.now()<45000){
   const restored=await this.restore();if(!restored)throw Error('Reconnect to ART Cloud.');
  }
  // No silent replay of writes. Server request IDs make explicit text retry idempotent.
  return this.#request('/v1/cloud/'+path,body,this.#token);
 }
 async preferences(){return (await this.#cloud('device-preferences')).settings}
 async savePreferences(settings){if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Invalid device preferences');return this.#cloud('device-preferences',{settings})}
 async inbox(){return this.#cloud('sync?v3=1&contacts=1')}
 async synapseCatalog(){return this.#cloud('v3/synapse/catalog')}
 async requestFactoryReset(){if(!this.#session||!this.#token)throw Error('Owner connection required');return this.#request('/v2/browser/reset-request',{device:this.device,owner:this.owner,link:this.link,client:this.client},this.#token)}
 async hardware(after=null){if(after!==null&&(!Number.isSafeInteger(after)||after<0))throw Error('Invalid hardware cursor');return this.#cloud('hardware'+(after===null?'':'?after='+after))}
 async contacts(){return (await this.#cloud('contacts')).contacts}
 async changeContact({artNumber,avatarUUID,remove=false}){let body={remove:!!remove};if(/^\d{10}$/.test(artNumber||''))body.art_number=artNumber;else if(uuid.test(avatarUUID||''))body.avatar_uuid=avatarUUID;else throw Error('Enter an ART number or avatar UUID');return this.#cloud('contacts',body)}
 async reaction({id,glyph,rev}){if(typeof id!=='string'||!Number.isSafeInteger(rev)||rev<0||!(glyph===null||['❤️','👍','👎','HAHA','‼️','❓'].includes(glyph)))throw Error('This reaction is not supported by the connected service');return this.#cloud('v3/state',{id,op:'glyph',value:glyph,rev})}
 async sendMessage({to,content,request,kind='text',effect=null,reply=null}){
  const allowed=kind==='text'&&typeof content==='string'&&content.trim()&&content.length<=4000||kind==='uuid'&&uuid.test(content||'')||kind==='image'&&typeof content==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(content)&&content.length<=350000;
  if(!(uuid.test(to)||(/^g-/.test(to)&&uuid.test(to.slice(2))))||!allowed||!uuid.test(request)||!(effect===null||['bubble_pop','bubble_whisper','bubble_pulse','screen_heart_bloom','screen_spotlight','screen_confetti'].includes(effect))||!(reply===null||typeof reply==='string'))throw Error('Invalid or unsupported message draft');
  return this.#cloud('messages',{to,kind,content:kind==='text'?content.trim():content,request,...(effect?{effect}:{}),...(reply?{reply}:{})});
 }
 async sendText(draft){return this.sendMessage(draft)}
}
