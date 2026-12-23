'use strict';
/* Run ONCE from your computer: copies accounts and content to Supabase. */
const fs=require('fs'),path=require('path'),crypto=require('crypto'),store=require('./store');
try{fs.readFileSync(path.join(__dirname,'.env'),'utf8').split(/\r?\n/).forEach(l=>{const m=/^\s*([A-Z_]+)\s*=\s*["']?([^"'#]*?)["']?\s*$/.exec(l);if(m&&!process.env[m[1]])process.env[m[1]]=m[2]})}catch(e){}
if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SECRET_KEY){console.log('Put SUPABASE_URL and SUPABASE_SECRET_KEY in server/.env first.');process.exit(1)}
const dir=path.join(__dirname,'data'),key=path.join(dir,'secret.key');fs.mkdirSync(dir,{recursive:true});
if(!fs.existsSync(key))fs.writeFileSync(key,crypto.randomBytes(32).toString('hex'),{mode:0o600});
store.push(path.join(__dirname,'..'),true).then(()=>console.log('Done. Accounts and content are in Supabase.'),e=>{console.log('Failed: '+e.message);process.exit(1)});
