'use strict';
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const derive = require('node:util').promisify(crypto.scrypt);
const token = () => crypto.randomBytes(32).toString('hex');
const digest = s => crypto.createHash('sha256').update(s).digest('hex');
const week = 604800;
const deny = (code, message) => { throw Object.assign(new Error(message), {status:code}); };
function valid(ok) { if (!ok) deny(400,'Check your input.'); }
const tracks = ['neon-bay','aurora-coast','sunset-ridge','midnight-city','red-mesa','glacier-pass'];
const cars = new Set(require('./data/vehicles/catalogue.json').vehicles.map(v=>v.id));
const object = v => !!v && typeof v==='object' && !Array.isArray(v);
function clean(x,depth=0) {
  valid(depth<10);
  if (typeof x==='string') valid(x.length<=300 && !/[<>]/.test(x));
  if (typeof x==='number') valid(Number.isFinite(x) && Math.abs(x)<1e13);
  if (x && typeof x==='object') for (const [key,val] of Object.entries(x)) {
    valid(/^[\w.-]{1,120}$/.test(key) && !['__proto__','constructor','prototype'].includes(key));
    clean(val,depth+1);
  }
}
function validate(key,value) {
  valid(typeof value==='string' && value.length<=65536 && key.startsWith('lightingdash.'));
  const k=key.slice(13);
  if(k.startsWith('lap.')) return valid(tracks.includes(k.slice(4)) && /^\d{1,8}$/.test(value) && Number(value)>0);
  if(k==='garage') return valid(cars.has(value));
  if(k==='circuit') return valid(/^[0-5]$/.test(value));
  if(['weather','time','flashes'].includes(k)) return valid(/^[\w-]{1,25}$/.test(value));
  if(/^best\.long\.[\w-]+\.[\w-]+$/.test(k)) return valid(/^\d{1,10}$/.test(value));
  valid(['profile.v1','graphics.v1','controls.v1','audio.v1'].includes(k) ||
    (k.startsWith('setups.v1.') && cars.has(k.slice(10))));
  const data=JSON.parse(value);
  valid(object(data)); clean(data);
  if(k==='graphics.v1') valid(['low','medium','high','ultra'].includes(data.preset));
  if(k==='profile.v1'){
    valid(data.version===1 && Object.keys(data).every(k=>['version','createdAt','credits','ownedVehicles','upgrades','paint','achievements','stats'].includes(k)));
    valid(Array.isArray(data.ownedVehicles) && data.ownedVehicles.every(x=>typeof x==='string'));
    valid(object(data.stats) && object(data.stats.bestLaps) && Array.isArray(data.stats.modesFinished));
    valid(['paint','achievements','upgrades'].every(x=>object(data[x])));
    for(const n of [data.credits,data.stats.races,...Object.values(data.stats.bestLaps)]) valid(Number.isSafeInteger(n)&&n>=0);
  }
}
function validateRace(r){
  valid(object(r));clean(r);
  valid(typeof r.id==='string' && /^[a-f0-9-]{36}$/.test(r.id) && tracks.includes(r.track) && cars.has(r.car));
  valid(['quick','championship','time-trial','elimination','drift','endurance'].includes(r.mode));
  valid(Number.isInteger(r.place)&&r.place>0&&r.place<=100);
  valid(r.lap===null || (Number.isInteger(r.lap)&&r.lap>0&&r.lap<86400000));
  valid(Number.isSafeInteger(r.at)&&r.at>0);
}
module.exports=function accounts(origin) {
  const file=path.resolve(process.env.LD_DATABASE || path.join(require('node:os').homedir(),'.lighting-dash','players.sqlite'));
  if(!file.endsWith('.sqlite')) throw Error('LD_DATABASE must end with .sqlite');
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  const db=new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000');
  const sql=q=>db.prepare(q);
  const version=sql('PRAGMA user_version').get().user_version;
  if(version>2) throw Error('Unsupported database version');
  if(!version) db.exec('BEGIN IMMEDIATE;'+fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8')+'COMMIT;');
  if(version<2)db.exec('BEGIN IMMEDIATE; ALTER TABLE users ADD COLUMN recovery TEXT; PRAGMA user_version=2; COMMIT;');
  const secure=origin.startsWith('https:');
  const cookie=secure?'__Host-ldsid':'ldsid';
  const sid=req=>digest((req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||'');
  const session=req=>sql('SELECT u.id,u.name,u.version,u.lastPlayed FROM users u JOIN sessions s ON s.owner=u.id WHERE s.hash=? AND s.expires>?').get(sid(req),Date.now());
  function snapshot(req){
    const user=session(req);
    if(!user) return null;
    const settings=Object.fromEntries(sql('SELECT key,value FROM saves WHERE owner=?').all(user.id).map(x=>[x.key,x.value]));
    const history=sql('SELECT * FROM races WHERE owner=? ORDER BY at DESC LIMIT 20').all(user.id);
    const records=sql('SELECT track,min(lap) AS best,count(*) AS races FROM races WHERE owner=? GROUP BY track').all(user.id);
    for(const track of tracks){
      const lap=Number(settings['lightingdash.lap.'+track]);
      if(!lap)continue;
      const record=records.find(r=>r.track===track);
      if(record)record.best=Math.min(record.best||Infinity,lap);
      else records.push({track,best:lap,races:0});
    }
    return {user,settings,history,records,unlocked:tracks};
  }
  function save(user,b){
    valid(b.owner===user.id && Number.isInteger(b.version) && object(b.changes) && Array.isArray(b.races) && b.races.length<=100);
    for(const [k,v] of Object.entries(b.changes)) validate(k,v);
    b.races.forEach(validateRace);
    db.exec('BEGIN IMMEDIATE');
    try{
      const updated=sql('UPDATE users SET version=version+1,lastPlayed=? WHERE id=? AND version=?').run(Date.now(),user.id,b.version);
      if(!updated.changes) deny(409,'Another save arrived. Refresh to reconcile.');
      const upsert=sql("INSERT INTO saves VALUES(?,?,?) ON CONFLICT(owner,key) DO UPDATE SET value=CASE WHEN substr(excluded.key,1,16)='lightingdash.lap' THEN CAST(min(CAST(saves.value AS INTEGER),CAST(excluded.value AS INTEGER)) AS TEXT) ELSE excluded.value END");
      for(const [k,v] of Object.entries(b.changes)) upsert.run(user.id,k,v);
      const record=sql('INSERT INTO races VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner,id) DO NOTHING');
      for(const r of b.races) record.run(user.id,r.id,r.track,r.car,r.mode,r.place,r.lap,r.at);
      db.exec('COMMIT');
      return {version:b.version+1};
    } catch(e){db.exec('ROLLBACK');throw e;}
  }
  const attempts=new Map();
  let busy=0;
  async function handle(req,res,url){
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    const send=data=>res.end(JSON.stringify(data));
    try{
      if(url==='/api/me' && req.method==='GET') return send(snapshot(req));
      if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json') deny(403,'Invalid request origin or format.');
      const chunks=[];let bytes=0;
      for await(const chunk of req){bytes+=chunk.length;if(bytes>262144) deny(413,'Save too large.');chunks.push(chunk);}
      const b=JSON.parse(Buffer.concat(chunks).toString());
      valid(object(b));
      if(url==='/api/save'){
        const u=session(req);
        if(!u) deny(401,'Sign in again.');
        return send(save(u,b));
      }
      const setCookie=(val,age)=>res.setHeader('Set-Cookie',cookie+'='+val+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(secure?'; Secure':''));
      const revoke=()=>sql('DELETE FROM sessions WHERE hash=? OR expires<=?').run(sid(req),Date.now());
      if(url==='/api/logout'){revoke();setCookie('',0);return send({ok:true});}
      valid(['/api/login','/api/register','/api/code','/api/recover'].includes(url));
      valid(typeof b.name==='string' && /^[a-zA-Z0-9_-]{3,24}$/.test(b.name));
      valid(typeof b.password==='string' && b.password.length>=12 && b.password.length<=128 && !!b.password.trim());
      const now=Date.now(), ip=req.socket.remoteAddress;
      for(const [k,v] of attempts) if(v.until<now) attempts.delete(k);
      const entry=attempts.get(ip)||{count:0,until:now+60000};
      attempts.set(ip,entry);
      if(++entry.count>15||busy>=2) deny(429,'Try again in a minute.');
      const register=url==='/api/register';
      const old=sql('SELECT * FROM users WHERE name=?').get(b.name);
      const recover=url==='/api/recover';
      if(recover)valid(typeof b.code==='string' && /^[a-f0-9]{64}$/.test(b.code));
      const salt=recover?token():old?.salt||token();
      let hash;
      busy++;
      try{hash=await derive(b.password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024});}finally{busy--;}
      let id=old?.id;
      if(register){
        id=crypto.randomUUID();
        if(!sql('INSERT OR IGNORE INTO users(id,name,salt,hash,lastPlayed) VALUES(?,?,?,?,?)').run(id,b.name,salt,hash,Date.now()).changes) deny(409,'Choose another driver name.');
      } else if(recover){
        db.exec('BEGIN IMMEDIATE');
        try{
          const changed=sql('UPDATE users SET salt=?,hash=?,recovery=NULL WHERE name=? AND recovery=?').run(salt,hash,b.name,digest(b.code));
          if(!changed.changes)deny(401,'Invalid or already used recovery code.');
          sql('DELETE FROM sessions WHERE owner=?').run(id);
          db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
      } else {
        // Re-read after asynchronous scrypt in case another session reset the password.
        const current=sql('SELECT hash FROM users WHERE name=?').get(b.name);
        if(!old || !current || !crypto.timingSafeEqual(hash,current.hash)) deny(401,'Incorrect driver name or password.');
        if(url==='/api/code'){
          if(session(req)?.id!==id)deny(401,'Sign in again.');
          const code=token();
          sql('UPDATE users SET recovery=? WHERE id=?').run(digest(code),id);
          return send({code});
        }
      }
      revoke();
      const secret=token();
      sql('INSERT INTO sessions VALUES(?,?,?)').run(digest(secret),id,Date.now()+week*1000);
      sql('UPDATE users SET lastPlayed=? WHERE id=?').run(Date.now(),id);
      setCookie(secret,week);send({ok:true});
    }catch(e){
      res.statusCode=e.status||(e instanceof SyntaxError?400:500);
      send({error:e.status?e.message:'Unable to process request.'});
    }
  }
  return {handle,snapshot,close:()=>db.close()};
};
