'use strict';
/* Keeps the website's changing files in a Supabase table so they survive on Vercel. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const URL_=()=>process.env.SUPABASE_URL.replace(/\/$/,''),KEY=()=>process.env.SUPABASE_SECRET_KEY;
async function db(q,opt={}){
 const k=KEY(),r=await fetch(URL_()+'/rest/v1/kv'+q,{...opt,signal:AbortSignal.timeout(15000),headers:{apikey:k,...(k.startsWith('eyJ')&&{authorization:'Bearer '+k}),'content-type':'application/json',...opt.headers}});
 if(!r.ok){const e=new Error('Database error '+r.status);e.status=r.status;throw e}
 return opt.method?null:r.json();
}
const hash=b=>crypto.createHash('sha1').update(b).digest('hex');
const q=p=>'?path=eq.'+encodeURIComponent(p);
function files(root){
 const out=[],walk=d=>{if(fs.existsSync(path.join(root,d)))for(const f of fs.readdirSync(path.join(root,d),{withFileTypes:true})){const p=d+'/'+f.name;if(f.isDirectory())walk(p);else if(!f.name.endsWith('.tmp'))out.push(p)}};
 walk('server/data');walk('site/assets/uploads');
 if(fs.existsSync(path.join(root,'site/assets/cist-data.js')))out.push('site/assets/cist-data.js');
 return out;
}
const known=new Map();
async function pull(root){
 const rows=await db('?select=path,ver&path=neq.~lock&limit=1000'),live=new Set(rows.map(r=>r.path));
 for(const r of rows){const k=known.get(r.path);if(k&&k.ver===r.ver)continue;
  const [x]=await db(q(r.path)+'&select=body,ver');if(!x)continue;const b=Buffer.from(x.body,'base64'),f=path.join(root,r.path);
  fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b);known.set(r.path,{ver:x.ver,hash:hash(b)})}
 for(const p of known.keys())if(!live.has(p)){fs.rmSync(path.join(root,p),{force:true});known.delete(p)}
}
async function push(root,all){
 const now=files(root);
 for(const p of now){const b=fs.readFileSync(path.join(root,p)),h=hash(b),k=known.get(p);
  if(k?k.hash===h:!all&&p==='site/assets/cist-data.js'&&h===shipped)continue;
  const ver=crypto.randomUUID();await db('',{method:'POST',headers:{prefer:'resolution=merge-duplicates'},body:JSON.stringify({path:p,ver,body:b.toString('base64')})});known.set(p,{ver,hash:h})}
 for(const p of [...known.keys()])if(!now.includes(p)){await db(q(p),{method:'DELETE'});known.delete(p)}
}
async function lock(){
 for(let i=0;i<60;i++){
  try{await db('',{method:'POST',body:JSON.stringify({path:'~lock',ver:String(Date.now()+60000),body:''})});return()=>db(q('~lock'),{method:'DELETE'})}
  catch(e){if(e.status!==409)throw e;await db(q('~lock')+'&ver=lt.'+Date.now(),{method:'DELETE'});await new Promise(r=>setTimeout(r,250))}
 }
 throw new Error('Busy');
}
let shipped='';
const setShipped=root=>{shipped=hash(fs.readFileSync(path.join(root,'site/assets/cist-data.js')))};
module.exports={pull,push,lock,setShipped};
