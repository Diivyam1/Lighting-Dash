// Run with node tests/browser-accounts.js, then open the printed loopback URL.
// Every run uses a new, disposable SQLite database and synthetic drivers.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
process.env.LD_DATABASE=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ld-browser-')),'qa.sqlite');
process.env.PORT='31439';
process.env.LD_ORIGIN='http://127.0.0.1:31439';
const server=require('../server');
function suite(){
  window.addEventListener('load',async()=>{
    const $=id=>document.getElementById('driver-'+id);
    const banner=document.createElement('pre');
    banner.style.cssText='position:fixed;top:15%;left:5%;color:white;background:#121921;padding:10px;z-index:99999';
    document.body.append(banner);
    const log=t=>banner.textContent='Driver QA '+t;
    const step=Number(sessionStorage.step||0);
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const me=async()=> (await fetch('/api/me')).json();
    function check(x,msg){if(!x)throw Error(msg);}
    try{
      const p=await me();
      log(step);
      if(!step)sessionStorage.seed=crypto.randomUUID();
      const first='Racer'+sessionStorage.seed.slice(0,6);
      const login=(name,register)=>{
        $('open').click();
        if(register)$('switch').click();
        $('name').value=name;
        $('password').value=sessionStorage.seed;
        $('action').click();
      };
      sessionStorage.step=step+1;
      if(step===0)login(first,true);
      if(step===1){
        check(p.user.name===first,'registration');
        const car=LD.Fleet.models[2].id;
        LD.Fleet.choose(car);
        LD.Progression.recordRace({circuitId:'neon-bay',mode:'quick',vehicleId:car,place:1,laps:3,bestLapMs:72000});
        await sleep(950);
        check((await me()).history.length===1,'finish save '+$('status').textContent);
        const real=window.fetch;
        window.fetch=(url,...args)=>url==='/api/save'?Promise.reject(Error('offline')):real(url,...args);
        LD.Fleet.choose(LD.Fleet.models[3].id);
        await sleep(550);
        location.reload();
      }
      if(step===2){
        await sleep(950);
        check((await me()).settings['lightingdash.garage']===LD.Fleet.models[3].id,'reconnect');
        $('open').click();$('logout').click();
      }
      if(step===3){check(!p,'logout');login(first+'B',true);}
      if(step===4){
        check(p.user.name===first+'B'&&!p.history.length&&!LD.Progression.profile.stats.races,'isolation');
        $('open').click();$('logout').click();
      }
      if(step===5)login(first,false);
      if(step===6){
        check(p.user.name===first && LD.Fleet.current.id===LD.Fleet.models[3].id && LD.Progression.profile.stats.races===1 && p.records[0].best===72000,'restore');
        log('PASS registration, race save, network retry, refresh, logout, isolation and login');
        sessionStorage.removeItem('step');sessionStorage.removeItem('seed');
      }
    }catch(e){log('FAIL '+e.message);}
  });
}
server.prependListener('request',(req,res)=>{
  if(req.url!=='/')return;
  const end=res.end.bind(res);
  res.end=page=>end(page.toString().replace('</body>',()=>'<script>('+suite.toString()+')()</script></body>'));
});
server.listen(31439,'127.0.0.1',()=>console.log(process.env.LD_ORIGIN));