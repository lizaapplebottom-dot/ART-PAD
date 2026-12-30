// Shared ARTIFACT release client. Only this product's trusted same-origin release
// endpoint; checks are read-only. No pretend completion or data resets.
const ver=v=>typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v);
const cmp=(a,b)=>{const aa=a.split('.').map(Number),bb=b.split('.').map(Number);for(let i=0;i<3;i++)if(aa[i]!==bb[i])return Math.sign(aa[i]-bb[i]);return 0};
const hex=/^[a-f0-9]{64}$/;
const hash=async (bytes,crypto)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export class ReleaseControls {
 constructor({location,fetcher=globalThis.fetch.bind(globalThis),crypto=globalThis.crypto,installed='3.0.0',catalog,cloud}) {
  this.origin=new URL(location).origin; this.manifestURL=new URL('release.json',location).href; this.fetcher=fetcher; this.crypto=crypto;this.installed=installed;this.catalog=catalog;this.cloud=cloud;
 }
 async checkSystem(){
  const r=await this.fetcher(this.manifestURL,{cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Software update service unavailable');
  const m=await r.json();
  if(m.product!=='ART PAD Pro'||!ver(m.version)||!Number.isSafeInteger(m.sequence)||m.sequence<1)throw Error('Invalid software release');
  const relation=cmp(m.version,this.installed);if(relation<=0)return {status:relation===0?'current':'newer-installed',version:m.version};
  if(!Array.isArray(m.files)||!m.files.length||m.files.length>40||typeof m.entry!=='string')throw Error('Release package unavailable');
  const unique=new Set();let total=0;
  for(const f of m.files){const u=new URL(f.path,this.origin);
   if(u.origin!==this.origin||u.search||u.hash||!u.pathname.startsWith('/ART-PAD/pro/releases/'+m.version+'/')||unique.has(u.href)||!hex.test(f.sha256)||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>25000000)throw Error('Invalid release file');
   unique.add(u.href);total+=f.bytes;
  }
  if(total>80000000||!unique.has(new URL(m.entry,this.origin).href))throw Error('Invalid release entry');
  return {status:'available',version:m.version,manifest:m,total};
 }
 async verifySystem(release,progress=()=>{}){
  if(release?.status!=='available')throw Error('No update available');
  let done=0;progress({phase:'Downloading',done,total:release.total});
  for(const f of release.manifest.files){
   const r=await this.fetcher(new URL(f.path,this.origin).href,{cache:'reload',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   if(!r.ok||!r.body)throw Error('Update download failed');
   const reader=r.body.getReader(),parts=[];let n=0;
   for(;;){const {value,done:end}=await reader.read();if(end)break;n+=value.length;if(n>f.bytes){await reader.cancel();throw Error('Update size mismatch')}parts.push(value);progress({phase:'Downloading',done:done+n,total:release.total})}
   if(n!==f.bytes)throw Error('Update size mismatch');
   const buffer=new Uint8Array(n);let offset=0;for(const p of parts){buffer.set(p,offset);offset+=p.length}
   progress({phase:'Verifying',done:done+n,total:release.total});
   if(await hash(buffer,this.crypto)!==f.sha256)throw Error('Update integrity check failed');
   done+=n;
  }
  return {verified:true,entry:new URL(release.manifest.entry,this.origin).href,version:release.version};
 }
 async checkApps(){
  const remote=await this.cloud.synapseCatalog();
  if(remote?.schema!==1||remote.product!=='SYNAPSE'||!Number.isSafeInteger(remote.catalogRevision)||!Array.isArray(remote.tracks)||!hex.test(remote.digest)||remote.tracks.length>5000)throw Error('Invalid app catalog');
  const {schema,product,catalogRevision,tracks}=remote;
  if(await hash(new TextEncoder().encode(canonical({schema,product,catalogRevision,tracks})),this.crypto)!==remote.digest)throw Error('Catalog integrity check failed');
  const seen=new Set();for(const t of tracks){if(typeof t.id!=='string'||seen.has(t.id)||!hex.test(t.sha256)||!Number.isSafeInteger(t.durationMs)||t.durationMs<=0)throw Error('Invalid catalog track');seen.add(t.id)}
  const byId=new Map(tracks.map(t=>[t.id,t]));
  for(const t of this.catalog.tracks){const n=byId.get(t.id);if(!n||n.sha256!==t.sha256||n.durationMs!==t.durationMs||n.mediaPath!==t.mediaPath)throw Error('Existing SYNAPSE collection changed');}
  if(catalogRevision<this.catalog.catalogRevision)throw Error('Older catalog rejected');
  const allowedOrigin='https://gle-private-edition.robynnparadise3.workers.dev';
  const mediaOrigin=remote.mediaOrigin===allowedOrigin?allowedOrigin:null;
  if(mediaOrigin){for(const t of tracks){if(!/^\/assets\/synapse\/collection\/[a-f0-9]+\.mp3$/.test(t.mediaPath)||!/^\/assets\/synapse\/collection\/[a-f0-9]+\.(jpg|jpeg|webp|png)$/.test(t.artPath)||!hex.test(t.artSHA256)||!Number.isSafeInteger(t.bytes)||t.bytes<=0)throw Error('Invalid authorized media path')}}
  return {status:catalogRevision===this.catalog.catalogRevision?'current':'available',revision:catalogRevision,count:tracks.length,digest:remote.digest,mediaOrigin,verifiedCatalog:{schema,product,catalogRevision,tracks,digest:remote.digest}};
 }
}
