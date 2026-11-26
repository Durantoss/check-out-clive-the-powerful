// Draw each scene once, then animate the cached image during a transition.
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const visited = new Set(['Dashboard']);
const roomImage = new Image();
roomImage.src = 'basement.webp';
const freshSeed = () => Math.floor(Math.random()*2147483646)+1;
let idleSeed = freshSeed();
let selectedTask = -1;
let completedView = false;
const names = ['Record shop','Stage after soundcheck','Backstage loading dock','Card archive'];
const returns = ['#ff339b','#a34fff','#ee444d','#ff9537','#ffda4e'];
function seeded(seed) {
  let state = seed || 1;
  return () => ((state = state * 16807 % 2147483647)-1)/2147483646;
}
function taskSeed(title) {
  let hash = 19;
  for (const letter of title) hash = (hash*31 + letter.charCodeAt(0)) % 2147483647;
  return hash || 1;
}
function sceneInfo() {
  const task = page==='Tasks' ? d.tasks[selectedTask] : null;
  const title = task?.title || '';
  const seed = task ? taskSeed(title) : idleSeed;
  let kind = seed % names.length;
  if (/basement|room setup/i.test(title)) kind = -1;
  else if (/record|vinyl/i.test(title)) kind = 0;
  else if (/venue|concert|music/i.test(title)) kind = 1;
  else if (/warehouse|dock/i.test(title)) kind = 2;
  else if (/card|collection/i.test(title)) kind = 3;
  return {seed,kind,task};
}
function drawSite(ctx, seed, kind) {
  const random = seeded(seed), angle = .36 + random()*.29;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  function point(x,y,z,edge) {
    const u = 390 + 49*(x*cos-z*sin);
    const v = 340 + 17*(x*sin+z*cos)-49*y;
    const side = x>5 ? (y>3?4:2) : z<-3.7 ? 1 : x<-4.8 ? 0 : z>3.7 ? 3 : -1;
    ctx.fillStyle = edge && side>=0 && random()<.13 ? returns[side] : random()<.7?'#15c8d0':'#76fbf3';
    ctx.globalAlpha = edge ? .8+random()*.2 : .35+random()*.57;
    ctx.fillRect(u,v,edge?1.65:1.25,edge?1.65:1.25);
  }
  function box(x,y,z,w,h,l) {
    // Closely spaced edge returns keep objects legible at small display sizes.
    for(const [dx,dy,dz] of [[w,0,0],[0,h,0],[0,0,l]]){
      const steps=Math.ceil((dx+dy+dz)*25);
      for(const a of [0,1])for(const b of [0,1]){
        const ox=dx?0:a*w, oy=dy?0:(dx?a:b)*h, oz=dz?0:b*l;
        for(let n=0;n<=steps;n++)point(x+ox+dx*n/steps,y+oy+dy*n/steps,z+oz+dz*n/steps,true);
      }
    }
    for (const face of [0,1,2]) {
      const a=face===0?w:face===1?w:l, b=face===0?l:h;
      const count=Math.ceil(a*b*39);
      for(let i=0;i<count;i++){
        const p=random(),q=random(), rim=p<.035||q<.035||p>.965||q>.965;
        if(face===0)point(x+w*p,y+h,z+l*q,rim);
        if(face===1)point(x+w*p,y+h*q,z+l,rim);
        if(face===2)point(x+w,y+h*q,z+l*p,rim);
      }
    }
  }
  box(-6,-.1,-4.5,12,.1,9);
  box(-6,0,-4.5,12,4.4,.1);
  if(kind===1){
    box(-5.4,0,-3.9,10.8,.65,4.1);
    for(const x of [-4.8,4]){box(x,.65,-2.8,.8,2.5,.85);box(x,.65,-3.8,.13,4,.13)}
    box(-4.8,4.55,-3.8,9.1,.18,.17);
    for(let i=0;i<6;i++)box(-3.8+i*1.4,4.1,-3.65,.28,.45,.35);
    for(let i=0;i<3;i++)box(-1.5+i,.65,-2.2,.8,.7+random()*.6,.8);
    for(let i=0;i<4;i++)box(-3+i*2,0,2.6,1.2,.6,.8);
  }else if(kind===2){
    for(let i=0;i<3;i++)box(-5+i*3.6,.2,-4.22,2.7,3.5,.2);
    for(let i=0;i<16;i++)box(-4.8+random()*8.5,0,-1+random()*4,1+random(),.65+random()*1.3,.9);
  }else{
    for(let row=0;row<3;row++){
      const z=-3.7+row*2.7;
      for(let col=0;col<3;col++){
        const x=-4.9+col*3.4;
        box(x,0,z,2.4,1.35,1.05);
        for(let i=0;i<12;i++)box(x+.1+i*.19,1.35,z+.14,.045,kind===3?.39:.8+random()*.3,.77);
      }
    }
  }
  ctx.globalAlpha=1;
}
let frame = 0;
function project(effect='still') {
  cancelAnimationFrame(frame);
  const canvas=document.querySelector('.scene canvas');
  if(!canvas) return;
  const {seed,kind,task}=sceneInfo();
  const layer=document.createElement('canvas');
  layer.width=canvas.width;layer.height=canvas.height;
  const w=layer.width,h=layer.height,paint=layer.getContext('2d');
  if(kind===-1 && roomImage.naturalWidth)paint.drawImage(roomImage,0,0,w,h);
  else drawSite(paint,seed,kind);
  const caption=document.querySelector('.scene figcaption span');
  caption.textContent=task ? task.title : names[kind];
  const rescan=document.querySelector('.scene figcaption button');
  rescan.textContent=task?'Clear selection':'↻ Rescan';
  const ctx=canvas.getContext('2d'),started=performance.now();
  const index=pages.indexOf(page);
  const duration=motion.matches||effect==='still'?0:effect==='build'?660:170+index*12;
  function draw(now){
    const p=duration ? Math.min(1,(now-started)/duration) : 1;
    ctx.clearRect(0,0,w,h);
    if(effect==='build' && p<1){
      const height=Math.max(1,Math.round(h*p));
      ctx.globalAlpha=.12*p;
      ctx.drawImage(layer,0,0);
      ctx.globalAlpha=1;
      ctx.drawImage(layer,0,h-height,w,height,0,h-height,w,height);
    }else{
      ctx.drawImage(layer,0,0);
      if(effect==='glitch' && p<1){
        for(let i=0;i<2+index%3;i++){
          const y=Math.floor(h*(.12+((i*19+index*11)%66)/100)), band=5+index*2;
          ctx.clearRect(0,y,w,band);
          ctx.drawImage(layer,0,y,w,band,Math.sin((p*3+i)*Math.PI)*(1-p)*(14+index*3),y,w,band);
        }
      }
    }
    if(p<1)frame=requestAnimationFrame(draw);
  }
  draw(started);
}
function drawTasks() {
  const work=document.querySelector('.work');
  work.innerHTML='<h2>Task queue</h2><div class="filters"></div><div class="task-list"></div><form class="task-add"><input id="new" type="text" maxlength="120" aria-label="New task" placeholder="New task"><button>Add</button></form>';
  for(const complete of [false,true]){
    const button=document.createElement('button');
    button.textContent=complete?'Completed':'Open';
    button.classList.toggle('active',complete===completedView);
    button.setAttribute('aria-pressed',String(complete===completedView));
    button.onclick=()=>{completedView=complete;selectedTask=-1;render()};
    work.querySelector('.filters').append(button);
  }
  work.querySelector('form').onsubmit=e=>{e.preventDefault();if(!work.querySelector('#new').value.trim())return;completedView=false;add('tasks')};
  const list=work.querySelector('.task-list');
  d.tasks.forEach((task,i)=>{
    if(Boolean(task.done)!==completedView)return;
    const row=document.createElement('div'),check=document.createElement('input'),pick=document.createElement('button');
    row.className='task-entry';check.type='checkbox';check.checked=task.done;
    check.setAttribute('aria-label',(task.done?'Reopen ':'Complete ')+task.title);
    check.onchange=()=>{if(selectedTask===i)selectedTask=-1;toggle('tasks',i)};
    pick.className='pick';pick.textContent=task.title;pick.setAttribute('aria-pressed',String(selectedTask===i));
    pick.onclick=()=>{selectedTask=selectedTask===i?-1:i;render();project('build');document.querySelectorAll('.pick')[Array.from(list.children).indexOf(row)]?.focus()};
    row.append(check,pick);list.append(row);
  });
  if(!list.children.length)list.textContent=completedView?'Completed tasks appear here.':'Your queue is clear.';
}
function mountProjection() {
  const app=document.querySelector('#app'),work=document.createElement('div');
  work.className='work';work.append(...app.childNodes);
  const layout=document.createElement('div');layout.className='projection';
  const scene=document.createElement('figure');scene.className='scene';
  scene.innerHTML='<canvas width="800" height="560" aria-label="LiDAR scene"></canvas><figcaption><span></span><button type="button">↻ Rescan</button></figcaption>';
  scene.querySelector('button').onclick=()=>{if(page==='Tasks' && selectedTask!==-1){selectedTask=-1;render()}else idleSeed=freshSeed();project('build')};
  layout.append(work,scene);app.append(layout);
  if(page==='Tasks')drawTasks();
  project();
}
roomImage.onload=()=>{if(page==='Tasks' && sceneInfo().kind===-1)project()};
function tab(destination) {
  if(page===destination)return;
  const effect=visited.has(destination)?'glitch':'build';
  page=destination;visited.add(page);render();project(effect);
  const work=document.querySelector('.work');
  if(!motion.matches)work.animate(effect==='build' ? [{opacity:.32,transform:'translateY(4px)'},{opacity:1,transform:'none'}] : page==='Dashboard'?dashboardFrames:[{transform:'translateX(-2px)'},{transform:'none'}],{duration:effect==='build'?350:190,easing:'ease-out'});
}
// Sample the wordmark into points and converge on it from several directions.
function bootLogo(canvas){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.font='italic 950 140px system-ui';ctx.fillStyle='#fff';ctx.fillText('CLIVE',12,147);
  const pixels=ctx.getImageData(0,0,w,h).data, points=[];
  const random=seeded(31);
  for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3)if(pixels[(y*w+x)*4+3]>128)points.push([x,y,random()]);
  const start=performance.now();
  function draw(now){
    if(!canvas.closest('dialog').open)return;
    const t=Math.min(1,(now-start)/1900);ctx.clearRect(0,0,w,h);
    for(const [x,y,r] of points){
      const drift=(1-Math.min(1,t*(1.6+r)))**2;
      ctx.fillStyle=r>.976?returns[Math.floor(r*1000)%5]:'#30e6e4';
      ctx.fillRect(x+drift*(r>.5?w:-w)*r,y+drift*(r-.5)*360,2.6,2.6);
    }
    if(t<1)requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
