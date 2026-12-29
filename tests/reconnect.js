// Load real client modules against the HTTP server, with no graphics or browser.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const path=require('node:path');
const origin=process.env.LD_ORIGIN;
module.exports=async function reconnect(cookie){
  const local=new Map();
  let offline=true;
  const request=(url,opts)=>fetch(origin+url,{...opts,headers:{...opts?.headers,origin,cookie}});
  async function boot(){
    const page=await (await request('/')).text();
    const data=page.match(/id="driver-data"[^>]*>([^<]+)</)[1];
    const nodes={'driver-data':{textContent:data}};
    const ctx=vm.createContext({document:{getElementById:id=>nodes[id]??={},addEventListener(){}},
      LD:{},crypto,location:{protocol:'http:'},setTimeout:(fn,t)=>setTimeout(fn,t).unref(),clearTimeout,AbortSignal,addEventListener(){},
      localStorage:{getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)},
      fetch:(url,opts)=>offline?Promise.reject(Error('disconnected')):request(url,opts)});
    ctx.window=ctx;
    for(const f of ['player','racing/progression'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/'+f+'.js'),'utf8'),ctx);
    return ctx.LD;
  }
  const a=await boot();
  a.Progression.recordRace({mode:'quick',place:1,laps:3,circuitId:'red-mesa',vehicleId:'mclaren-mcl39-2025',bestLapMs:73210});
  await new Promise(r=>setTimeout(r,80));
  assert.equal(local.size,1);
  offline=false;
  const b=await boot();
  assert.equal(b.Progression.profile.stats.races,1);
  await new Promise(r=>setTimeout(r,600));
  const state=await (await request('/api/me')).json();
  assert.equal(state.history.length,2);
  assert.equal(local.size,0);
  const c=await boot();
  assert.equal(c.Progression.profile.stats.bestLaps['red-mesa.mclaren-mcl39-2025'],73210);
  console.log('Real profile client, interrupted finish, journal replay, SQLite and page reload passed');
};