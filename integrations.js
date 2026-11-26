'use strict';
const spotifyCallback=location.origin+'/';
const sessionKey='clive-spotify-session', handshake='clive-spotify-handshake';
let playingId='',spotifyBusy=false;
const token=()=>JSON.parse(sessionStorage.getItem(sessionKey)||'null');
const encodeURL=buf=>btoa(bytes64(buf)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
async function connectSpotify(id){
  if(!/^[a-f0-9]{32}$/i.test(id))throw Error('Enter the client ID from your Spotify developer app.');
  const verifier=encodeURL(crypto.getRandomValues(new Uint8Array(48))),nonce=crypto.randomUUID();
  const challenge=encodeURL(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
  sessionStorage.setItem(handshake,JSON.stringify({id,verifier,nonce}));
  const params=new URLSearchParams({client_id:id,response_type:'code',redirect_uri:spotifyCallback,state:nonce,code_challenge_method:'S256',code_challenge:challenge,scope:'user-read-currently-playing user-read-playback-state user-modify-playback-state playlist-modify-private'});
  location.assign('https://accounts.spotify.com/authorize?'+params);
}
async function exchange(id,params){
  const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',body:new URLSearchParams({client_id:id,...params})});
  if(!r.ok)throw Error('Spotify authorization expired or was declined. Reconnect in Music.');
  const result=await r.json();const data={id,access:result.access_token,refresh:result.refresh_token||token()?.refresh,expires:Date.now()+result.expires_in*1000};sessionStorage.setItem(sessionKey,JSON.stringify(data));return data;
}
let refreshing;
async function spotify(path,method='GET',body){
  let t=token();if(!t)throw Error('Connect Spotify first.');
  if(t.expires<Date.now()+30000){refreshing??=exchange(t.id,{grant_type:'refresh_token',refresh_token:t.refresh}).finally(()=>refreshing=null);t=await refreshing}
  const r=await fetch('https://api.spotify.com/v1/'+path,{method,headers:{Authorization:'Bearer '+t.access,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  if(!r.ok)throw Error('Spotify returned '+r.status+'. Check your account permissions and active playback device.');
  const raw=await r.text();return raw?JSON.parse(raw):null;
}
async function recognition(){
  if(!token()||document.hidden||spotifyBusy)return;
  spotifyBusy=true;
  try{
    const now=await spotify('me/player/currently-playing'),track=now?.item;
    window.cliveTrack=track&&now.is_playing?track.name+' · '+(track.artists||[]).map(a=>a.name).join(', '):'Playback idle';
    if(track&&now.is_playing&&track.id!==playingId){
      playingId=track.id;
      if(['Music','Dashboard'].includes(page)){
        document.body.dataset.reaction=state().reaction;
        if(state().reaction!=='Ambient')broadcast('Now playing '+window.cliveTrack+'. The lighting department is awake.', 'Now playing '+window.cliveTrack+'. Somebody gave the damn lighting department a budget.');
      }
    }
    const ui=document.querySelector('#current-track');if(ui)ui.textContent=window.cliveTrack;
    if(page==='Dashboard'){const n=document.querySelector('.station:last-child small');if(n)n.textContent=window.cliveTrack}
  }finally{spotifyBusy=false}
}
async function research(kind,q=''){
  const r=await fetch('/.netlify/functions/research?'+new URLSearchParams({kind,q}));
  const data=await r.json();if(!r.ok)throw Error(data.error||'Source unavailable');return data;
}
function sourceLink(text,url){try{if(new URL(url).protocol==='https:')return el('a',text,{href:url,target:'_blank',rel:'noopener noreferrer'})}catch{}return el('span',text)}
function resultsBox(kind,title,initial){
  const box=section(title),input=field(box,'Artist or search term',el('input',null,{value:initial,maxLength:120})),output=el('output');
  box.append(action('Search',async()=>{output.textContent='Checking source…';try{
    const data=await research(kind,input.value);output.replaceChildren();
    if(!data.items.length)output.textContent='No matching results from this source.';
    for(const item of data.items.slice(0,20)){const row=el('article',item.date+' · ');row.append(sourceLink(item.title,item.url));output.append(row)}
  }catch(e){output.textContent=e.message}}),output);
}
function musicView(){
  const s=state(),box=section('Listening session'),now=el('output',window.cliveTrack||'No playback data',{id:'current-track'});box.append(now);
  const style=field(box,'Reaction',choices(['Ambient','Hype','Full Chaos']));style.value=s.reaction;style.onchange=()=>{s.reaction=style.value;document.body.dataset.reaction=s.reaction;save()};
  if(!token()){
    box.append(el('p','Register '+spotifyCallback+' as the redirect URI in your Spotify app. Use its public client ID to connect this tab.'));
    const id=field(box,'Spotify client ID',el('input',null,{maxLength:32}));box.append(action('Connect Spotify',()=>connectSpotify(id.value.trim())));
  }else{
    box.append(action('Refresh track',recognition));
    for(const [name,path,method] of [['Previous','previous','POST'],['Play','play','PUT'],['Pause','pause','PUT'],['Next','next','POST']])box.append(action(name,async()=>{await spotify('me/player/'+path,method);await recognition()}));
    const playlist=field(box,'Private playlist name',el('input',null,{maxLength:80}));
    box.append(action('Create private playlist',async()=>{if(!playlist.value.trim())throw Error('Enter a playlist name.');const p=await spotify('me/playlists','POST',{name:playlist.value.trim(),public:false});sessionStorage.setItem('clive-playlist',p.id);now.textContent='Created '+p.name}));
    box.append(action('Add current track to this playlist',async()=>{const id=sessionStorage.getItem('clive-playlist');if(!id)throw Error('Create a session playlist first.');const p=await spotify('me/player/currently-playing');if(!p?.item?.uri)throw Error('No current track.');await spotify('playlists/'+encodeURIComponent(id)+'/items','POST',{uris:[p.item.uri]});now.textContent='Added '+p.item.name}));
    box.append(action('Disconnect this tab',()=>{sessionStorage.removeItem(sessionKey);sessionStorage.removeItem('clive-playlist');playingId='';window.cliveTrack='';delete document.body.dataset.reaction;render()}));
  }
  resultsBox('releases','Release discovery','Meshuggah');resultsBox('concerts','Concerts within 150 miles of Manassas','');
}
const missionKinds=['Daily career search','Due reminders','Daily operations summary'];
const descriptions=['Read the daily public employer-feed results and report regional operations roles.','Check local reminders and surface each one when due.','Report open tasks, milestones and earned Aura once per day.'];
async function jobResults(){
  const data=await research('jobs');return {data,line:data.jobs.length+' regional operations leads · checked '+new Date(data.checked).toLocaleString()+(data.failed.length?' · '+data.failed.length+' sources unavailable':'')};
}
let running=new Set();
async function runMission(m,manual=false){
  if(m.status!=='Active'||running.has(m.id)||document.hidden)return;
  if(m.stop&&today()>m.stop){m.status='Completed';activity('Mission ended · '+m.kind);refresh();return}
  if(!manual&&m.kind!=='Due reminders'&&(m.day===today()||Date.now()-(m.attempt||0)<900000))return;
  running.add(m.id);m.attempt=Date.now();let line;
  try{
    if(m.kind==='Daily career search'){line=(await jobResults()).line}
    else if(m.kind==='Due reminders'){
      const due=state().reminders.filter(r=>!r.done&&!r.alerted&&Date.parse(r.due)<=Date.now());
      if(!due.length)return;
      line=due.map(r=>r.title).join(' · ');due.forEach(r=>r.alerted=true);
      broadcast('Reminder due: '+line);
    }else line=d.tasks.filter(t=>!t.done).length+' open tasks · '+count('milestones')+' completed milestones · '+holoValue('aura')+' Aura';
    if(!state().missions.includes(m)||m.status!=='Active')return;
    m.day=today();m.last=line;activity(m.kind+' · '+line);save();
  }catch(e){if(state().missions.includes(m)&&m.status==='Active'){m.last=e.message;activity(m.kind+' · '+e.message);save()}}
  finally{running.delete(m.id);if(page==='Mission Mode')render()}
}
function missions(){
  const box=section('Mission Mode','Choose the work Clive may do. Device missions run while Clive is open and check again when you return. Public job feeds refresh daily on the server.');
  const kind=field(box,'Goal',choices(missionKinds)),info=el('p',descriptions[0]);kind.onchange=()=>info.textContent=descriptions[kind.selectedIndex];box.append(info);
  const stop=field(box,'Last day (optional)',el('input',null,{type:'date',min:today()}));
  box.append(action('Authorize mission',()=>{if(state().missions.some(m=>m.kind===kind.value&&['Active','Paused'].includes(m.status)))throw Error('This mission already exists.');
    const m={id:crypto.randomUUID(),kind:kind.value,status:'Active',stop:stop.value};state().missions.push(m);activity('Authorized · '+m.kind);refresh();save();void runMission(m)}));
  state().missions.forEach(m=>{const row=el('article',m.kind+' · '+m.status+' · '+(m.last||'Awaiting first result')+' · '+(m.stop?'Ends '+m.stop:'Until revoked'));box.append(row);
    if(!['Active','Paused'].includes(m.status))return;
    function update(status){m.status=status;activity(status+' · '+m.kind);refresh()}
    row.append(action(m.status==='Active'?'Pause':'Resume',()=>update(m.status==='Active'?'Paused':'Active')),action('Cancel',()=>update('Cancelled')),action('Revoke permission',()=>update('Revoked')));
    if(m.status==='Active')row.append(action('Check now',()=>runMission(m,true)));
  });
}
function careerResearch(){
  const box=section('Daily career research','Employer feeds from AXS, SeatGeek and AECOM. Matches use role and regional location. Confirm commute, year-round status and the $50,000–$60,000 target against each posting.');
  const output=el('output');box.append(action('Review latest openings',async()=>{output.textContent='Checking employer feeds…';try{
    const {data,line}=await jobResults();output.textContent=line;
    data.jobs.forEach(j=>{const row=el('article');row.append(sourceLink(j.title,j.url),el('p',[j.employer,j.location,j.employment||'Employment type unverified'].join(' · ')));output.append(row)});
  }catch(e){output.textContent=e.message}}),output);
}
window.renderDepartments=()=>{if(page==='Music')musicView();if(page==='Mission Mode')missions();if(page==='Career')careerResearch()};
async function wake(){if(document.hidden)return;for(const m of state().missions)await runMission(m);if(['Music','Dashboard'].includes(page))await recognition().catch(()=>{})}
setInterval(wake,60000);document.addEventListener('visibilitychange',wake);
(async()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('code')||params.has('error')){
    const pending=JSON.parse(sessionStorage.getItem(handshake)||'null');sessionStorage.removeItem(handshake);history.replaceState(null,'','/');page='Music';
    try{if(!pending||params.get('state')!==pending.nonce||!params.get('code'))throw Error('Spotify connection cancelled or could not be verified.');
      await exchange(pending.id,{grant_type:'authorization_code',code:params.get('code'),redirect_uri:spotifyCallback,code_verifier:pending.verifier});
    }catch(e){alert(e.message)}
  }
  render();void wake();
})();
