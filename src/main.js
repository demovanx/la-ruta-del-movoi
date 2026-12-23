import {World} from './world.js';
import {imageReady} from './actors.js';
import {Route,trafficPace} from './route.js';
import logoUrl from '../assets/latino-navidad.png';
import hatUrl from '../assets/gorro.svg';

const el=id=>document.getElementById(id);
// Inline both images so a result can be exported from file:// as well as HTTPS.
const [mark,hat]=el('crest').querySelectorAll('img');
mark.src=logoUrl;
hat.src=hatUrl;
for(const frame of document.querySelectorAll('.wood,#border')){
  for(let corner=0;corner<4;corner++)frame.append(document.createElement('i'));
}
const show=(id,visible)=>el(id).hidden=!visible;
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const setButton=(id,label,name='')=>el(id).querySelector('span').innerHTML=(name?icon(name):'')+label;
const setCircle=(id,label,name)=>{
  const b=el(id);b.title=label;b.setAttribute('aria-label',label);b.innerHTML=icon(name);
};
const load=k=>{try{return Math.max(0,Number(localStorage.getItem('movoi:'+k))||0)}catch{return 0}};
function save(k,value){try{localStorage.setItem('movoi:'+k,String(value))}catch{}}
let record=load('best'),total=load('gold'),mute=!!load('mute'),lastRecord=record;
let leaders=[];
try{
  const parsed=JSON.parse(localStorage.getItem('movoi:leaders')||'[]');
  leaders=parsed.filter(row=>Array.isArray(row)&&row.length===3&&row.every(n=>Number.isSafeInteger(n)&&n>=0)).slice(0,5);
}catch{}
let scene,route,context,mode='home',messageTime=0,last=0,request=0;
const music=el('music'),fall=el('fall');
music.volume=.24;fall.volume=.37;
const keys={KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowRight:'right',ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down',Space:'up'};
const held=new Map();
function soundState(){
  setCircle('sound',mute?'Activar sonido':'Silenciar',mute?'mute':'speaker');
  music.muted=fall.muted=mute;
  if(mute||mode==='pause'||document.hidden)music.pause();
  else if(mode!=='home'||context)music.play().catch(()=>{});
}
function unlock(){
  if(!mute){
    try{
      context??=new AudioContext();
      if(context.state==='suspended')context.resume().catch(()=>{});
    }catch{}
    soundState();
  }
}
function tone(hz,end,duration,volume=.054,delay=0){
  if(!context||mute)return;
  const t=context.currentTime+delay,osc=context.createOscillator(),v=context.createGain();
  osc.type='sine';
  osc.frequency.setValueAtTime(hz,t);
  osc.frequency.exponentialRampToValueAtTime(end,t+duration);
  v.gain.setValueAtTime(.00001,t);v.gain.exponentialRampToValueAtTime(volume,t+.009);
  v.gain.exponentialRampToValueAtTime(.00001,t+duration);
  osc.connect(v);v.connect(context.destination);osc.start(t);osc.stop(t+duration+.02);
}
function chime(){
  tone(587,588,.23,.064);tone(880,880,.34,.05,.08);
}
function setMode(value){
  cancelAnimationFrame(request);
  mode=document.body.dataset.screen=value;
  const playing=['play','dying','pause','over','quit','results'].includes(mode);
  show('hud',playing);
  show('cover',!playing);show('pauser',mode==='play');
  held.clear();
  if(route)route.queue.length=0;
  if(el('panel').open)el('panel').close();
  if(playing)el('game').focus({preventScroll:true});
  soundState();
}
function home(){
  setMode('home');
  el('best').textContent=record;
  el('goldTotal').textContent=total;
  el('start').disabled=false;
  setButton('start','Jugar');
}
function panel(title,content,primary,label,actionIcon,secondary=home,secondaryLabel='Menú principal'){
  el('heading').textContent=title;
  el('content').innerHTML=content;
  setButton('primary',label);
  el('primary').onclick=primary;
  show('sharing',mode==='over');
  show('closePanel',mode==='over'||mode==='help'||mode==='quit'||mode==='results');
  el('closePanel').textContent=mode==='quit'?'Seguir jugando':mode==='results'?'Ver resultado':'Volver al menú';
  show('secondary',!!secondaryLabel);
  if(secondaryLabel){
    setButton('secondary',secondaryLabel);
    el('secondary').onclick=secondary;
  }
  el('panel').showModal();el('primary').focus();
}
function help(){
  setMode('help');unlock();chime();
  panel('Cómo jugar',`
    <p>Cada nueva fila suma un paso. Cuanto más lejos llegues, más rápido correrán los animales.</p>
    <p><strong class="keyboard">Usa las flechas o WASD.</strong><strong class="touch">Desliza el dedo o pulsa las flechas.</strong> Espera en la nieve blanca y observa el ritmo de cada camino antes de cruzar.</p>
    <p>Cruza el río por las <strong>pasarelas de madera</strong>. Si caes al agua, termina la partida.</p>
    <p>Hay una moneda por cada 10 pasos. Reúne <strong>5 monedas</strong> para resistir un choque.</p>
    <p class="keyboard">Pulsa Esc o P para pausar.</p>`,start,'Jugar','',home,'');
}
function pause(){
  if(mode!=='play')return;
  setMode('pause');
  panel('En pausa',stats(),resume,'Continuar','');
}
function resume(){
  if(mode!=='pause'&&mode!=='quit')return;
  setMode('play');last=performance.now();chime();request=requestAnimationFrame(frame);
}
function stats(){
  return `<div class="sheet"><div class="result">${route.best} ${route.best===1?'paso':'pasos'}</div>
    ${record>lastRecord&&mode==='over'?'<small>¡Nuevo récord!</small>':''}
    <div class="stats"><span>Oro recogido<b>${route.gold}</b></span>
    <span>Puentes<b>${route.bridgesCrossed}</b></span><span>Récord<b>${record}</b></span></div></div>`;
}
function ranking(){
  const replay=mode==='over';
  setMode(replay?'results':'ranking');
  const list=leaders.map(([steps,gold,bridges],i)=>`<tr><td>${i+1}</td><td>${steps}</td><td>${gold}</td><td>${bridges}</td></tr>`).join('');
  const scores=list?'<div class="sheet"><table><thead><tr><th>Puesto</th><th>Pasos</th><th>Oro</th><th>Puentes</th></tr></thead><tbody>'+list+'</tbody></table></div>':'<p>Termina una partida para registrar tu primera marca.</p>';
  panel('Clasificación',scores+'<p>Las cinco mejores partidas de este navegador.</p>',start,'Jugar','',home,'Menú principal');
}
function quit(){
  if(mode==='play'){
    setMode('quit');
    panel('¿Salir del juego?','<p>Tu récord y el oro se guardarán. El recorrido actual terminará.</p>',resume,'Continuar','',home,'Salir al menú');
    show('closePanel',false);
  }else if(mode==='home'){
    setMode('exit');
    panel('Silkroad Latino','<p>Tu récord y tu oro se guardan en este navegador.</p><p><a href="https://silkroadlatino.com/navidad/" target="_blank" rel="noopener noreferrer">Ir a Juegos de Navidad ↗</a></p>',home,'Volver al menú','',home,'');
  }
}
function results(){
  const reason={river:'¡El Movoi cayó al río!',horse:'¡Un caballo te arrolló!',camel:'¡Chocaste con un camello!',tiger:'¡Un tigre te alcanzó!'};
  setMode('over');
  panel(reason[route.cause],stats()+'<p id="feedback" role="status">Tu marca se guardó en este navegador.</p>',start,'Jugar otra vez','',ranking,'Ver clasificación');
  setButton('secondary','Ver clasificación','trophy');
}
function over(){
  leaders.push([route.best,route.gold,route.bridgesCrossed]);
  leaders.sort((a,b)=>b[0]-a[0]||b[1]-a[1]||b[2]-a[2]);
  leaders=leaders.slice(0,5);
  save('leaders',JSON.stringify(leaders));
  results();
}
function close(){
  if(mode==='pause'||mode==='quit')resume();
  else if(mode==='results')results();
  else home();
}
function download(){
  scene.frame(0);
  const canvas=document.createElement('canvas');
  canvas.width=game.width;canvas.height=game.height;
  const g=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height,s=Math.min(w/900,h/550);
  g.drawImage(game,0,0);g.textAlign='center';
  if(mark.naturalWidth&&hat.naturalWidth){
    g.save();
    g.translate(w/2-75*s,20*s);g.scale(s,s);
    g.shadowColor='#101522';g.shadowBlur=4*s;g.shadowOffsetY=2*s;
    g.drawImage(mark,0,0,150,150*mark.naturalHeight/mark.naturalWidth);
    g.translate(3+19.875,-5.05+24.375);g.rotate(-14*Math.PI/180);
    g.drawImage(hat,-19.875,-24.375,37.5,31.25);
    g.restore();
  }
  g.fillStyle='#1b120fe8';g.fillRect(0,h-157*s,w,157*s);
  g.strokeStyle='#d7ad63';g.lineWidth=3*s;g.strokeRect(7*s,7*s,w-14*s,h-14*s);
  g.fillStyle='#fff1d0';g.font='bold '+29*s+'px Cambria,serif';
  g.fillText('La ruta del Movoi · Silkroad Latino',w/2,h-113*s);
  g.fillStyle='#ffd784';g.font='bold '+54*s+'px Cambria,serif';
  g.fillText(route.best+(route.best===1?' paso':' pasos'),w/2,h-61*s);
  g.fillStyle='#fff1d0';g.font=25*s+'px Alegreya,sans-serif';
  g.fillText('Oro recogido  '+route.gold+'     •     Puentes  '+route.bridgesCrossed+'     •     Récord  '+record,w/2,h-26*s);
  const link=document.createElement('a');
  link.download='La-ruta-del-Movoi-'+route.best+'.png';link.href=canvas.toDataURL('image/png');link.click();
}
async function share(){
  const text='Llegué a '+route.best+(route.best===1?' paso':' pasos')+' en La ruta del Movoi y conseguí '+route.gold+' de oro. ¿Puedes superar mi marca?';
  const feedback=el('feedback');
  try{
    if(navigator.share){await navigator.share({title:'La ruta del Movoi',text});return}
    await navigator.clipboard.writeText(text);feedback.textContent='Resultado copiado para compartir.';
  }catch(e){if(e.name!=='AbortError'){feedback.textContent=text;feedback.style.userSelect='text'}}
}
function hud(){
  el('score').textContent=route.best;
  el('unit').textContent=route.best===1?'paso':'pasos';
  el('coins').textContent=route.gold;
  document.querySelectorAll('.meter i').forEach((dot,i)=>dot.classList.toggle('charged',route.charge>i));
  document.querySelector('.shield').classList.toggle('on',route.charge===5);
}
function toast(text){
  el('message').textContent=text;
  el('message').style.opacity=1;
  messageTime=route.clock+1.6;
}
function notify(name,value){
  scene.effect(name,value);
  if(name==='jump'){
    show('prompt',false);
    tone(275,542,.135,.047);
  }
  if(name==='dead'){
    held.clear();
    mode='dying';show('pauser',false);
    fall.currentTime=0;
    if(!mute)fall.play().catch(()=>{});
    tone(200,60,.45,.08);
  }
  if(name==='score'){
    if(value>record){record=value;save('best',record)}
    if(value%25===0){
      const pace=trafficPace(value).toFixed(2).replace('.',',');
      toast(value+' pasos · Tráfico ×'+pace);
      chime();
    }
    hud();
  }
  if(name==='gold'){
    total++;save('gold',total);
    tone(1047,1047,.14,.088);tone(1568,1568,.32,.073,.073);
    hud();
  }
  if(name==='protected')toast('¡Escudo activo!');
  if(name==='shield'){toast('¡El escudo te protegió!');tone(1120,230,.48,.12);hud()}
}
async function start(){
  if(mode==='loading')return;
  setMode('loading');unlock();chime();
  el('start').disabled=true;
  setButton('start','Cargando…');
  lastRecord=record;
  try{
    await imageReady;
    if(mode!=='loading')return;
    scene??=new World(el('game'));
    route=new Route(Math.floor(Math.random()*4294967296),notify);
    scene.reset(route);
  }catch(err){
    console.error(err);
    setMode('error');
    panel('No se pudo abrir','<p>Comprueba que el navegador admita WebGL 2 y que la aceleración gráfica esté activada.</p>',home,'Volver','',home,'');
    return;
  }
  hud();show('prompt',true);
  el('message').style.opacity=0;
  setMode('play');
  last=performance.now();request=requestAnimationFrame(frame);
}
function frame(now){
  if(mode!=='play'&&mode!=='dying')return;
  const delta=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
  const steps=Math.max(1,Math.ceil(delta*120));
  for(let i=0;i<steps;i++){
    const active=Array.from(held.values()).at(-1);
    if(active&&!route.jump&&route.clock>=active.next){
      route.press(active.dir);active.next=route.clock+.225;
    }
    route.tick(delta/steps);
  }
  if(route.clock>messageTime)el('message').style.opacity=0;
  scene.frame(delta);
  if(route.dead&&route.clock-route.deathAt>1.08)over();
  else request=requestAnimationFrame(frame);
}
function press(key,dir){
  if(mode!=='play')return;
  held.set(key,{dir,next:route.clock+.275});
  route.press(dir);
}
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(e.code==='KeyM'){el('sound').click();return}
  if(mode==='play'&&(e.code==='Escape'||e.code==='KeyP')){e.preventDefault();pause();return}
  if(mode==='pause'&&e.code==='KeyP'){resume();return}
  if(e.target instanceof HTMLButtonElement&&['Space','Enter'].includes(e.code))return;
  if(mode==='play'&&keys[e.code]){
    e.preventDefault();press(e.code,keys[e.code]);
  }else if(mode==='home'&&(e.code==='Enter'||e.code==='Space')){
    e.preventDefault();start();
  }
});
window.addEventListener('keyup',e=>held.delete(e.code));
let swipe;
const game=el('game');
game.onpointerdown=e=>{
  if(mode!=='play')return;
  swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
  game.setPointerCapture(e.pointerId);
};
game.onpointerup=e=>{
  if(e.pointerId!==swipe?.id||mode!=='play')return;
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
  const dir=Math.max(Math.abs(dx),Math.abs(dy))<16?'up':Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up';
  route.press(dir);swipe=null;
};
game.onpointercancel=()=>{swipe=null};
for(const b of document.querySelectorAll('#pad button')){
  b.onpointerdown=e=>{
    e.preventDefault();b.setPointerCapture(e.pointerId);
    press(e.pointerId,keys[b.dataset.key]);
  };
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>held.delete(e.pointerId);
  b.onclick=e=>{if(e.detail===0&&mode==='play')route.press(keys[b.dataset.key])};
}
el('start').onclick=start;
el('shareButton').onclick=share;
el('downloadButton').onclick=download;
el('ranking').onclick=ranking;
el('exit').onclick=quit;
el('instructions').onclick=help;
el('pauser').onclick=pause;
el('closePanel').onclick=close;
el('panel').oncancel=e=>{e.preventDefault();close()};
el('sound').onclick=()=>{
  mute=!mute;save('mute',Number(mute));
  soundState();unlock();chime();
  if(mode==='play')game.focus();
};
el('fullscreen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{show('fullscreen',false)}
  if(mode==='play')game.focus();
};
show('fullscreen',!!document.fullscreenEnabled);
document.addEventListener('fullscreenchange',()=>{
  const full=document.fullscreenElement;
  setCircle('fullscreen',full?'Salir de pantalla completa':'Pantalla completa',full?'shrink':'expand');
});
window.addEventListener('resize',()=>{
  if(scene){scene.resize();if(mode==='pause'||mode==='over')scene.frame(0)}
});
window.addEventListener('blur',()=>{held.clear();pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();soundState()});
for(let i=0;i<Math.min(140,Math.max(60,innerWidth/10));i++){
  const p=document.createElement('i'),r=Math.random;
  const size=1.4+3.2*r(),duration=18-size*2.2;
  p.style.cssText=`--x:${r()*104-4}%;--sway:${r()*6-2}vw;--s:${size}px;--t:${duration}s;--d:${-duration*r()}s;--a:${.38+r()*.58}`;
  el('snowfall').append(p);
}
home();
