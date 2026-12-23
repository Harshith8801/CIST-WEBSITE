'use strict';
/* node server/users.js faculty <username> "<Full name>"
   node server/users.js partner <username> "<Full name>" "<Village>"
   Creates the account, or resets its password. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const [role,u,name,village]=process.argv.slice(2);
if(!['hod','faculty','partner'].includes(role)||!u||!name||(role==='partner'&&!village)){console.log('Usage: node server/users.js faculty|partner <username> "<Full name>" ["<Village>"]');process.exit(1)}
const dir=path.join(__dirname,'data'),f=path.join(dir,role!=='partner'?'faculty.json':'partners.json');fs.mkdirSync(dir,{recursive:true});
const list=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):[],id=u.toLowerCase();
const other=path.join(dir,role!=='partner'?'partners.json':'faculty.json');
if(fs.existsSync(other)&&JSON.parse(fs.readFileSync(other,'utf8')).some(x=>x.username===id)){console.log('That username is used by the other role.');process.exit(1)}
const pw=crypto.randomBytes(9).toString('base64url'),salt=crypto.randomBytes(16).toString('hex');
const a={username:id,name,salt,hash:crypto.scryptSync(pw,salt,64).toString('hex'),...(village&&{village}),...(role==='hod'&&{hod:true})};
fs.writeFileSync(f,JSON.stringify(list.filter(x=>x.username!==id).concat(a),null,1),{mode:0o600});
console.log('Account ready. Username: '+id+'  Password: '+pw+'  (shown once)');
