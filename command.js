'use strict';
const extraPages = ['Music','Mission Mode','Memory','Daily briefing'];
pages.push(...extraPages);
const today = (date = new Date()) => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
function extendProgress() {
  d.console ??= {notes:[],awards:{},days:[],activity:[],cases:[],reminders:[],missions:[],paused:false,reaction:'Ambient'};
  return d.console;
}
const state = () => extendProgress();
const activity = line => {state().activity.unshift({date:new Date().toISOString(),line});state().activity.length=Math.min(180,state().activity.length);};
function el(tag,text,props={}) {
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  Object.assign(node,props);
  return node;
}
function action(title,handler) {
  const b=el('button',title,{type:'button'});
  b.onclick=async()=>{b.disabled=true;try{await handler()}catch(e){alert(e.message||'Unable to finish this action.')}finally{b.disabled=false}};
  return b;
}
function section(title,description) {
  const node=el('section',null,{className:'console-card'});
  node.append(el('h3',title));if(description)node.append(el('p',description));
  document.querySelector('.work').append(node);return node;
}
function field(parent,label,control) {const l=el('label',label+' ');l.append(control);parent.append(l);return control;}
function choices(values){const s=el('select');values.forEach(v=>s.append(el('option',v,{value:v})));return s;}
function refresh(){save();render()}
const oldReact=reactToAction;
reactToAction=function(key,type,title,before){
  oldReact(key,type,title,before);
  const s=state(),date=new Date().toISOString();
  d.unlocked.slice(before).forEach(i=>s.awards[i]={date});
  if(type==='finish'||type==='record'){
    if(!s.days.includes(today()))s.days.push(today());
  }
  activity(type+' · '+key+(title?' · '+title:''));
  save();
};
function streak(){
  const days=new Set(state().days),date=new Date();
  if(!days.has(today(date)))date.setDate(date.getDate()-1);
  let n=0;while(days.has(today(date))){n++;date.setDate(date.getDate()-1)}return n;
}
const priorSnapshot=dashboardSnapshot;
dashboardSnapshot=function(){
  const result=priorSnapshot();
  result.localTime=new Date().toLocaleString();
  if(!state().paused)result.approvedMemory=state().notes.filter(x=>x.share).slice(-4).map(x=>({kind:x.kind,text:x.text.slice(0,230)}));
  return result;
};
function memoryView(){
  const s=state(),box=section('Memory','Keep selected details on this device. Only entries marked for AI recall accompany live chat requests. Current chat messages and the dashboard summary also go to the AI provider.');
  box.append(action(s.paused?'Resume memory':'Pause memory',()=>{s.paused=!s.paused;refresh()}));
  function editor(entry){
    const form=el('form'),kind=field(form,'Source',choices(['User-confirmed','Uncertain','Conversation excerpt']));
    const note=field(form,'Memory',el('textarea',null,{maxLength:700,required:true,value:entry?.text||''}));
    const share=field(form,'Allow AI recall',el('input',null,{type:'checkbox',checked:entry?.share||false}));
    kind.value=entry?.kind||'User-confirmed';
    const submit=el('button',entry?'Save changes':'Save memory',{disabled:s.paused});
    form.append(submit);form.onsubmit=e=>{e.preventDefault();if(s.paused||!note.value.trim())return;
      const item={text:note.value.trim(),kind:kind.value,share:share.checked};
      if(entry)Object.assign(entry,item);else s.notes.push(item);refresh()};
    return form;
  }
  box.append(editor());
  if(turns.length&&!s.paused)box.append(action('Use latest conversation as a draft',()=>{
    box.querySelector('textarea').value=turns.slice(-2).map(t=>t.role+': '+t.content).join('\n').slice(0,700);
    box.querySelector('select').value='Conversation excerpt';
  }));
  s.notes.forEach(entry=>{const item=el('details');item.append(el('summary',entry.kind+' · '+entry.text.slice(0,80)),editor(entry),action('Delete memory',()=>{s.notes.splice(s.notes.indexOf(entry),1);refresh()}));box.append(item)});
}
const bytes64=bytes=>Array.from(new Uint8Array(bytes),b=>String.fromCharCode(b)).join('');
const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function backupKey(pass,salt){
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function backups(){
  document.getElementById('backup-download')?.closest('section')?.remove();
  const box=section('Encrypted backup','Save your progress and memories with a passphrase. Keep it somewhere safe so you can restore the file. Music credentials are excluded.');
  const pass=field(box,'Passphrase',el('input',null,{type:'password',autocomplete:'off'}));
  box.append(action('Export encrypted backup',async()=>{
    if(pass.value.length<10)throw Error('Use a passphrase of at least 10 characters.');
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await backupKey(pass.value,salt),new TextEncoder().encode(JSON.stringify(d)));
    const payload={version:2,salt:btoa(bytes64(salt)),iv:btoa(bytes64(iv)),data:btoa(bytes64(cipher))};
    if(window.webkit?.messageHandlers?.backup){
      window.webkit.messageHandlers.backup.postMessage(JSON.stringify(payload));pass.value='';return;
    }
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));
    el('a',null,{href:url,download:'clive-'+today()+'.json'}).click();setTimeout(()=>URL.revokeObjectURL(url),30000);pass.value='';
  }));
  const file=field(box,'Backup file',el('input',null,{type:'file',accept:'.json'}));
  box.append(action('Restore backup',async()=>{
    const f=file.files[0];if(!f||f.size>8000000)throw Error('Choose a backup under 8 MB.');
    let p=JSON.parse(await f.text()),extra;
    if(p.version===2){
      try{const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(p.iv)},await backupKey(pass.value,unpack(p.salt)),unpack(p.data));
        p=JSON.parse(new TextDecoder().decode(raw));extra=p.console;
        if(!extra||!['notes','days','cases','missions','activity','reminders'].every(k=>Array.isArray(extra[k])))throw Error();
      }catch{throw Error('Could not unlock this backup. Check the file and passphrase.')}
    }
    const restored=validProgress(p.progress||p);
    if(!confirm('Replace progress and memories on this device with this backup?'))return;
    if(extra)restored.console=extra;
    localStorage.setItem(K,JSON.stringify(restored));d=restored;cliveNames.set(d.profanity);extendProgress();selectedTask=-1;render();
  }));
}
function hall(){
  const s=state(),points=holoValue('aura'),box=section('Hall of Fame','Level '+(1+Math.floor(points/250))+' · '+points+' Aura · '+streak()+' day streak');
  if(!d.unlocked.length)box.append(el('p','Complete your first task to earn a medal.'));
  for(const i of [...d.unlocked].reverse()){
    const a=A[i],date=s.awards[i]?.date;
    box.append(el('article',(d.profanity?a[1]:a[4])+' · '+(date?new Date(date).toLocaleDateString():'Earned before date tracking')+'\n'+a[4]+' — '+a[d.profanity?5:6]));
  }
}
function daily(){
  const s=state(),box=section('Daily briefing',new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}));
  const open=d.tasks.filter(x=>!x.done);box.append(el('p',open.length+' open tasks · '+(open[0]?'Next up: '+open[0].title:'Queue clear')));
  const form=el('form'),title=field(form,'Reminder',el('input',null,{required:true,maxLength:120})),when=field(form,'Due',el('input',null,{type:'datetime-local',required:true}));
  form.append(el('button','Add reminder'));form.onsubmit=e=>{e.preventDefault();s.reminders.push({title:title.value.trim(),due:new Date(when.value).toISOString(),done:false});refresh()};box.append(form);
  s.reminders.filter(x=>!x.done).sort((a,b)=>a.due.localeCompare(b.due)).forEach(r=>{const row=el('article',r.title+' · '+new Date(r.due).toLocaleString());row.append(action('Dismiss',()=>{r.done=true;refresh()}));box.append(row)});
  const history=section('Recent activity');s.activity.slice(0,20).forEach(a=>history.append(el('p',new Date(a.date).toLocaleString()+' · '+a.line)));
}
function casesView(){
  const box=section('Application tracker','Record employer developments here. Interview invitations, offers and deadlines appear in your briefing.');
  const form=el('form'),name=field(form,'Employer and role',el('input',null,{required:true,maxLength:140})),stage=field(form,'Status',choices(['Researching','Applied','Interview invitation','Offer','Deadline','Closed']));
  form.append(el('button','Save development'));box.append(form);
  form.onsubmit=e=>{e.preventDefault();const title=name.value.trim();if(!title)return;
    const prior=state().cases.find(c=>c.title.toLowerCase()===title.toLowerCase());
    if(prior&&prior.stage===stage.value)return;
    const item={title,stage:stage.value,date:new Date().toISOString()};if(prior)Object.assign(prior,item);else state().cases.push(item);
    activity(stage.value+' · '+title);refresh()};
  state().cases.forEach(c=>{const row=el('article',c.title+' · '+c.stage);row.append(action('Update',()=>{name.value=c.title;stage.value=c.stage;stage.focus()}),action('Prepare application draft',()=>{
    openDashboardCommands();
    commsInput.value='Help me draft application materials for '+c.title+'. Ask for the posting and my actual work history before making qualification claims.';commsInput.focus();
  }));box.append(row)});
}
function dashboard(){
  const grid=document.querySelector('.holo-grid');if(!grid)return;
  grid.querySelectorAll('.holo').forEach(x=>x.remove());
  const stations=[['Tasks','Tasks',d.tasks.filter(x=>!x.done).length+' open'],['Career','Career','Application tracker'],['Projects','Housing & Projects','Project command'],['Music','Music','Music awareness'],['Aura','Aura Awards',holoValue('aura')+' points'],['Goals','Milestones','Personal milestones'],['Memory','Memory',state().paused?'Recall paused':'Local notebook'],['Missions','Mission Mode','Activity and permissions'],['Now playing','Music',window.cliveTrack||'Connect a music service']];
  const panelOrderKey='clive-station-order';
  let savedOrder=[];
  try{const stored=JSON.parse(localStorage.getItem(panelOrderKey));if(Array.isArray(stored))savedOrder=stored}catch{}
  const sidePanels=stations.slice(0,8);
  // On Home the stations already provide department navigation.
  const stationPages = new Set(stations.map(([,destination]) => destination));
  document.querySelectorAll('#nav button').forEach(button => {
    if (stationPages.has(button.dataset.sectionName) || button.dataset.sectionName === 'Dashboard') button.remove();
  });
  const names=[...new Set([...savedOrder,...sidePanels.map(p=>p[0])])].filter(name=>sidePanels.some(p=>p[0]===name));
  function movePanel(from,to){
    if(from===to||!names.includes(from)||!names.includes(to))return;
    const at=names.indexOf(to);names.splice(names.indexOf(from),1);names.splice(at,0,from);
    localStorage.setItem(panelOrderKey,JSON.stringify(names));render();
    document.querySelectorAll('.station').forEach(button=>{if(button.dataset.panel===from)button.focus()});
  }
  [...names.map(name=>sidePanels.find(p=>p[0]===name)),stations[8]].forEach(([name,dest,detail],i)=>{const b=i<8 ? action(name,()=>tab(dest)) : el('div');b.className='station';b.dataset.panel=name;
    if(i<8){
      b.draggable=true;b.title='Drag to reorder, or use the left and right arrow keys.';
      b.ondragstart=e=>e.dataTransfer.setData('text/plain',name);
      b.ondragover=e=>e.preventDefault();
      b.ondrop=e=>{e.preventDefault();movePanel(e.dataTransfer.getData('text/plain'),name)};
      b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();movePanel(name,names[i+(e.key==='ArrowLeft'?-1:1)])}};
    }
    const title=el('strong',name);
    title.dataset.sectionName = name==='Now playing' ? name : dest;
    b.replaceChildren(title,el('small',detail));b.style.gridArea=(i===8?5:i%4+1)+' / '+(i<4||i===8?1:3);grid.append(b)});
  const caption=document.querySelector('.systemline');if(caption)caption.replaceChildren(el('span','CLIVE 2.0'),el('span','COMMAND CENTER'));
  grid.nextElementSibling?.remove();
}
const originalRender=render;
render=function(){
  extendProgress();originalRender();
  const homeLink=document.querySelector('.workspace-nav a[href="/"]');
  if (page==='Dashboard') {
    homeLink.setAttribute('aria-current','page');
    dashboard();
  } else {
    homeLink.removeAttribute('aria-current');
    Array.from(document.querySelectorAll('#nav button')).find(button=>button.dataset.sectionName==='Dashboard')?.remove();
  }
  if(page==='Memory')memoryView();
  if(page==='Settings'){
    backups();
    document.querySelector('.work').append(action('Dashboard commands',openDashboardCommands));
  }
  if(page==='Daily briefing'){daily();state().cases.filter(x=>['Interview invitation','Offer','Deadline'].includes(x.stage)).forEach(c=>document.querySelector('.console-card').append(el('p',c.stage+' · '+c.title)))}
  if(page==='Aura Awards')hall();
  if(page==='Career')casesView();
  if(!d.profanity&&page==='Aura Awards')document.querySelectorAll('.aura strong').forEach((n,i)=>n.textContent=A[i][4]);
  window.renderDepartments?.();
  cliveNames.apply(d.profanity);
  window.webkit?.messageHandlers?.progress?.postMessage({tasks:d.tasks.filter(x=>!x.done).length,awards:d.unlocked.length,reminders:state().reminders.filter(x=>!x.done).length});
};
const nativeReminders=window.webkit?.messageHandlers?.reminders;
if(nativeReminders){
  const previousRender=render;
  render=function(){
    previousRender();
    const upcoming=state().reminders.filter(r=>!r.done&&Date.parse(r.due)>Date.now()).map(r=>Date.parse(r.due)).sort((a,b)=>a-b).slice(0,60);
    nativeReminders.postMessage({times:upcoming,request:false});
    if(page==='Daily briefing'){
      const box=section('iPhone reminder alerts','Lock Screen alerts use a generic message. Open the briefing to see the reminder.');
      box.append(action('Enable iPhone reminder alerts',()=>nativeReminders.postMessage({times:upcoming,request:true})));
    }
  };
}
// Returning to the dashboard keeps this session's inline conversation open.
document.querySelector('.workspace-nav a[href="/"]').addEventListener('click', event => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  tab('Dashboard');
});
document.addEventListener('clive-tone-sync', event => {
  if (d.profanity === event.detail) return;
  d.profanity = event.detail;
  tuneRadio();
  render();
});
const requested=new URLSearchParams(location.search).get('screen');
if(pages.includes(requested))page=requested;
render();


/* Clive Direct: face-to-chat shortcut. This script runs after the dashboard renders. */
(function installCliveDirectShortcut(){
  const portrait=document.getElementById('portrait');
  if(!portrait||document.getElementById('clive-face-chat-shortcut'))return;
  const style=document.createElement('style');
  style.textContent='#portrait{pointer-events:none!important}#clive-face-chat-shortcut{position:absolute;z-index:20;left:22%;top:8%;width:56%;height:84%;border:0;background:transparent;cursor:pointer;pointer-events:auto;touch-action:manipulation;border-radius:45%;padding:0}#clive-face-chat-shortcut:hover{background:radial-gradient(ellipse,#67f4fa12,transparent 70%)}#clive-face-chat-shortcut:focus-visible{outline:3px solid #f2d369;outline-offset:-4px}';
  document.head.append(style);
  const faceButton=document.createElement('button');
  faceButton.id='clive-face-chat-shortcut';
  faceButton.type='button';
  faceButton.setAttribute('aria-label','Open dedicated Clive Chat');
  faceButton.title='Talk to Clive';
  faceButton.addEventListener('click',()=>{window.location.assign('/clive-chat.html')});
  portrait.append(faceButton);

})();
