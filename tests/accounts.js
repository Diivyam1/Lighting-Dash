'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ld-'));
process.env.LD_DATABASE=path.join(dir,'qa.sqlite');
process.env.LD_ORIGIN='http://127.0.0.1:31435';
process.env.PORT='31435';
const server=require('../server');
const origin=process.env.LD_ORIGIN;
async function call(action,status,body,cookie='',source=origin){
  const r=await fetch(origin+'/api/'+action,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Origin:source,Cookie:cookie},body:body?JSON.stringify(body):undefined});
  const value=await r.json();
  assert.equal(r.status,status,action+' '+JSON.stringify(value));
  const session=r.headers.get('set-cookie');
  if(session) assert.match(session,/HttpOnly; SameSite=Strict/);
  return session?.split(';')[0]||value;
}
async function run(){
  const p={name:'Alice',password:require('node:crypto').randomUUID()};
  await call('register',400,{...p,password:'short'});
  await call('register',403,p,'','https://example.org');
  const a=await call('register',200,p);
  await call('register',409,p);
  const b=await call('register',200,{...p,name:'Bobby'});
  const owner=(await call('me',200,null,a)).user.id;
  const car='mclaren-mcl39-2025', changes={'lightingdash.garage':car};
  const race={id:require('node:crypto').randomUUID(),track:'neon-bay',lap:65000,car,place:1,mode:'quick',at:Date.now()};
  const body={owner,version:0,changes,races:[race]};
  await call('save',401,body);
  await call('save',400,body,b);
  await call('save',400,{...body,changes:{'lightingdash.garage':'invalid'}},a);
  await call('save',200,body,a);
  await call('save',409,body,a);
  await call('save',200,{...body,version:1},a);
  assert.deepEqual((await call('me',200,null,b)).settings,{});
  await call('logout',200,{},a);
  assert.equal(await call('me',200,null,a),null);
  await call('login',401,{...p,password:p.password+'x'});
  const again=await call('login',200,p);
  const loaded=await call('me',200,null,again);
  assert.deepEqual(loaded.settings,changes);
  assert.equal(loaded.history.length,1);
  assert.equal(loaded.records[0].best,65000);
  for(const [v,lap] of [[2,'61000'],[3,'68000']]){
    await call('save',200,{owner,version:v,changes:{'lightingdash.lap.neon-bay':lap},races:[]},again);
  }
  assert.equal((await call('me',200,null,again)).records[0].best,61000);
  await require('./reconnect')(again);
  await call('code',401,p,b);
  const {code}=await call('code',200,p,again);
  const reset={...p,code,password:require('node:crypto').randomUUID()};
  const replacement=await call('recover',200,reset);
  assert.equal(await call('me',200,null,again),null);
  assert.equal((await call('me',200,null,replacement)).history.length,2);
  await call('recover',401,reset);
  await call('login',401,p);
  await call('login',200,reset);
  console.log('Recovery ownership, revocation, code reuse, password replacement and saved history passed');
  for(const path of ['/accounts.js','/.env','/schema.sql','/tests/browser-accounts.js']) assert.equal((await fetch(origin+path)).status,404);
  for(const path of ['/tests/acceptance.html','/tests/phases-2-6-7-8.js','/js/player.js','/vendor/three.module.js','/css/driver.css']){
    const resource=await fetch(origin+path);
    assert.equal(resource.status,200);await resource.arrayBuffer();
  }
  assert.equal(fs.readFileSync(process.env.LD_DATABASE+'-wal').includes(p.password),false);
  console.log('Two drivers, origin, validation, login, ownership, stale writes, retries, records and logout passed');
}
server.listen(31435,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close(()=>{
  for(const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
  fs.rmdirSync(dir);
})));
