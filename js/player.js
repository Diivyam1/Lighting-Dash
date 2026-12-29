/* Account data is injected by the same-origin server before any game module loads.
   Guest storage is separate. Only unacknowledged edits need a browser journal. */
(()=>{
  const $=id=>document.getElementById(id);
  const raw=$('driver-data').textContent.trim();
  const snap=raw.startsWith('{')?JSON.parse(raw):null;
  const user=snap?.user, button=$('driver-open'), dialog=$('driver-dialog');
  const form=$('driver-form'), message=$('driver-message'), status=$('driver-status');
  const base=snap?.settings||{}, key='ld.pending.'+user?.id;
  let version=user?.version, timer, sending, delay=1000, conflict=false;
  let changes={}, races=[], saved='Saved';
  function report(s){
    saved=s;
    status.textContent=s;
    button.textContent=user?user.name+(s==='Saved'?'':' *'):'Sign in';
  }
  // Inform other tabs when this browser changes identity. Never let an old
  // session write under the new cookie. The API also checks the owner ID.
  function changedIdentity(){
    try{localStorage.setItem('ld.session-change',crypto.randomUUID());}catch{}
    location.reload();
  }
  addEventListener('storage',e=>{if(e.key==='ld.session-change')location.reload();});
  function journal(){
    try{
      if(Object.keys(changes).length||races.length) localStorage.setItem(key,JSON.stringify({version,changes,races}));
      else localStorage.removeItem(key);
    }catch{report('Storage unavailable. Keep this page open.');}
  }
  async function post(path,body){
    const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    const result=await r.json();
    if(!r.ok) throw Object.assign(Error(result.error),{status:r.status});
    return result;
  }
  function schedule(ms=300){
    clearTimeout(timer);
    timer=setTimeout(flush,ms);
  }
  function queue(){
    if(!conflict)report('Saving...');
    journal();
    schedule();
  }
  async function flush(){
    clearTimeout(timer);
    if(sending) return sending;
    if(conflict||!user) return false;
    if(!Object.keys(changes).length&&!races.length) return true;
    const batch={owner:user.id,version,changes:{...changes},races:races.slice(0,100)};
    sending=post('save',batch).then(result=>{
      version=result.version;
      Object.assign(base,batch.changes);
      for(const [k,v] of Object.entries(batch.changes)) if(changes[k]===v) delete changes[k];
      races.splice(0,batch.races.length);
      journal();
      delay=1000;
      if(races.length||Object.keys(changes).length){schedule(0);return false;}
      report('Saved');
      return true;
    }).catch(e=>{
      if(e.status===409||e.status===401||e.status===400){
        conflict=true;
        report(e.message+' Edits retained on this device.');
      }else{
        report('Offline / retry pending');
        schedule(delay);
        delay=Math.min(delay*2,30000);
      }
      return false;
    }).finally(()=>{sending=null;});
    return sending;
  }
  if(user){
    report('Saved');
    try{
      const p=JSON.parse(localStorage.getItem(key));
      if(p){
        changes=p.changes;
        races=p.races;
        if(p.version!==version){
          const matched=Object.keys(changes).every(k=>base[k]===changes[k]);
          if(!matched) {
            conflict=true;
            report('A different save exists. Review before syncing.');
            $('driver-resolve').hidden=false;
          }
        }
        if(!conflict) schedule();
      }
    }catch{report('Could not read queued changes');}
    LD.PlayerStorage={
      getItem:k=>changes[k]??base[k]??null,
      setItem(k,v){
        if((changes[k]??base[k])===String(v))return;
        changes[k]=String(v);
        queue();
      },
      race(r){
        races.push({id:crypto.randomUUID(),at:Date.now(),track:r.circuitId,car:r.vehicleId,
          mode:r.mode,place:r.place,lap:r.bestLapMs||null});
        queue();
        schedule(0);
      }
    };
    addEventListener('online',()=>schedule(0));
    addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
    $('driver-resolve').onclick=()=>{
      if(!confirm('Replace conflicting server settings and career totals with the queued edits on this device? Saved race history will remain.'))return;
      conflict=false;
      $('driver-resolve').hidden=true;
      queue();
    };
  }
  let register=false,recover=false;
  dialog.addEventListener?.('keydown',e=>e.stopPropagation());
  dialog.onclose=()=>{
    form.reset();
    $('driver-verify').reset();
    $('driver-once').textContent='';
    recover=register=false;
  };
  $('driver-verify').onsubmit=async e=>{
    e.preventDefault();
    try{
      const result=await post('code',{name:user.name,password:$('driver-confirm').value});
      if(dialog.open)$('driver-once').textContent='Keep this single-use code private. It replaces any earlier code and disappears on close. '+result.code;
    }catch(err){message.textContent=err.status?err.message:'Reconnect and try again.';}
    finally{$('driver-verify').reset();}
  };
  function mode(){
    $('driver-title').textContent=user?user.name:recover?'Recover account':register?'Join the grid':'Driver sign-in';
    $('driver-action').textContent=recover?'Reset password and sign in':register?'Create account':'Sign in';
    $('driver-switch').textContent=register?'Already registered? Sign in':'New driver? Create account';
    $('recovery-label').hidden=$('driver-code').disabled=!recover;
    $('driver-forgot').hidden=register;
    $('driver-forgot').textContent=recover?'Back to sign in':'Use recovery code';
    $('driver-password').placeholder=recover?'New password (12+ characters)':'At least 12 characters';
    $('driver-password').autocomplete=(register||recover)?'new-password':'current-password';
    message.textContent='';
  }
  button.onclick=()=>{
    mode();
    form.hidden=!!user;
    $('driver-profile').hidden=!user;
    function renderResults(){
      const p=LD.Progression.profile;
      const racesText=snap.history.slice(0,5).map(r=>'P'+r.place+'   '+r.track+' / '+r.car);
      $('driver-results').textContent=[
        p.stats.races+' races    '+p.stats.wins+' wins    '+p.credits+' CR',
        snap.unlocked.length+' circuits open    '+Object.keys(p.achievements).length+' achievements',
        ...snap.records.map(r=>r.track+'   '+(r.best?(r.best/1000).toFixed(3)+' s':'No timed lap')),
        ...(racesText.length?['','Recent finishes',...racesText]:[])
      ].join('\n');
    }
    if(user){
      renderResults();
      report(saved);
      fetch('/api/me',{cache:'no-store'}).then(r=>r.json()).then(s=>{
        if(s?.user.id===user.id){Object.assign(snap,{history:s.history,records:s.records});if(dialog.open)renderResults();}
      }).catch(()=>{});
    }
    dialog.showModal();
  };
  $('driver-close').onclick=()=>dialog.close();
  $('driver-forgot').onclick=()=>{form.reset();recover=!recover;mode();};
  $('driver-switch').onclick=()=>{recover=false;register=!register;mode();};
  form.onsubmit=async e=>{
    e.preventDefault();
    $('driver-action').disabled=true;
    try{
      await post(recover?'recover':register?'register':'login',{code:recover?$('driver-code').value:undefined,name:$('driver-name').value.trim(),password:$('driver-password').value});
      form.reset();
      changedIdentity();
    }catch(err){message.textContent=err.status?err.message:'Start the game server and reconnect.';}
    finally{$('driver-action').disabled=false;}
  };
  $('driver-logout').onclick=async()=>{
    try{
      if(!await flush()&&!confirm('Unsynced edits will remain queued in this browser for your next sign-in. Sign out?'))return;
      await post('logout',{});
      changedIdentity();
    }catch{message.textContent='Reconnect to sign out securely.';}
  };
  // Static hosting and exported single-file games have no same-origin API.
  if(!user && raw!=='null')button.hidden=true;
})();