'use strict';
const fs=require('fs'),path=require('path'),store=require('../server/store');
const SRC=path.join(__dirname,'..'),ROOT='/tmp/cist-'+process.pid;
fs.cpSync(path.join(SRC,'site'),path.join(ROOT,'site'),{recursive:true});fs.mkdirSync(path.join(ROOT,'server','data'),{recursive:true});
process.env.APP_ROOT=ROOT;store.setShipped(ROOT);
let app,queue=Promise.resolve();
module.exports=async(req,res)=>{
 const url=(req.url||'/').split('?')[0];
 const write=req.method==='POST'&&!/^\/api\/(polish|chat)$/.test(url);
 const fresh=!app||url.startsWith('/api/')||/assets\/(cist-data\.js|uploads\/)/.test(url);
 let done;const prev=queue;queue=new Promise(r=>done=r);await prev;
 let unlock;
 try{
  if(write)unlock=await store.lock();
  if(fresh)await store.pull(ROOT);
  if(!app)app=require('../server/server');
 }catch(e){console.error(e);if(unlock)await unlock().catch(()=>{});done();res.writeHead(503,{'content-type':'application/json'});return res.end('{"error":"The database is not reachable. Try again."}')}
 if(!write){done();return app(req,res)}
 const end=res.end.bind(res);
 await new Promise(finish=>{
  res.end=(...a)=>{store.push(ROOT).then(()=>end(...a),e=>{console.error(e);res.destroy()}).then(()=>unlock().catch(()=>{})).then(()=>{done();finish()})};
  app(req,res);
 });
};
