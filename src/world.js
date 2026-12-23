import * as T from 'three';
import {Actor} from './actors.js';
import {Landscape,halo,shadow,glowMap} from './scenery.js';
import {stride,kinds,trafficAt} from './route.js';

const pi=Math.PI;
const sign={up:0,down:pi,right:-pi*.5,left:pi*.5};
const light=(color)=>new T.MeshBasicMaterial({color,side:T.DoubleSide});
const gold=light(0xffec92),amber=light(0xffa100),bronze=light(0x8a4404);
const coinDisk=new T.CylinderGeometry(.196,.196,.064,24);
const rim=new T.TorusGeometry(.171,.017,6,32);
const gem=new T.PlaneGeometry(.15,.15);
function coin(){
  const object=new T.Group(),core=new T.Mesh(coinDisk,amber);
  core.rotation.x=pi*.5;
  object.add(core);
  for(const side of [-1,1]){
    const ring=new T.Mesh(rim,gold),cut=new T.Mesh(gem,bronze),face=new T.Mesh(gem,gold);
    ring.position.z=side*.037;
    cut.rotation.z=face.rotation.z=pi/4;
    face.scale.setScalar(.59);cut.position.z=side*.034;face.position.z=side*.039;
    object.add(cut,face,ring);
  }
  const glow=halo(0xff9814,.38);
  glow.scale.set(.92,.92,1);object.add(glow);
  return object;
}
function makeRing(size,width,color){
  const ring=new T.Mesh(new T.RingGeometry(size-width,size,48),light(color));
  ring.rotation.x=-pi*.5;
  ring.position.y=.069;
  return ring;
}
// Wrap flakes around the camera in world space so walking doesn't drag the snow.
class Snowfall {
  constructor(scene){
    const geo=new T.BufferGeometry();
    const count=matchMedia('(prefers-reduced-motion: reduce)').matches?260:2300;
    const seeds=Float32Array.from({length:count*3},()=>Math.random());
    geo.setAttribute('position',new T.BufferAttribute(seeds,3));
    this.focus=new T.Vector2();
    this.time={value:0};
    this.ratio={value:1};
    const material=new T.ShaderMaterial({
      uniforms:{focus:{value:this.focus},time:this.time,ratio:this.ratio},
      transparent:true,depthWrite:false,
      vertexShader:`
        uniform vec2 focus;
        uniform float time,ratio;
        varying float fade;
        void main(){
          float size=fract(position.x*93.+position.y*381.);
          float phase=position.z*62.8;
          vec2 span=vec2(26.,22.);
          vec2 drift=vec2(time*.32+.25*sin(time*1.4+phase),.16*cos(time+phase));
          vec2 ground=mod(position.xz*span+drift-focus+.5*span,span)-.5*span+focus;
          float height=mod(position.y*8.-time*(1.+size*.92),8.);
          vec4 p=modelViewMatrix*vec4(ground.x,height,ground.y,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=ratio*clamp((18.+size*48.)/max(1.,-p.z),1.6,8.);
          fade=smoothstep(.0,.65,height)*(1.-smoothstep(7.,8.,height))*smoothstep(1.6,4.,-p.z)*(.54+.45*size);
        }`,
      fragmentShader:`
        varying float fade;
        void main(){
          float r=length(gl_PointCoord-.5);
          vec3 color=mix(vec3(1.),vec3(.46,.63,.86),smoothstep(.24,.46,r));
          gl_FragColor=vec4(color,fade*(1.-smoothstep(.25,.5,r)));
        }`
    });
    const flakes=new T.Points(geo,material);
    flakes.frustumCulled=false;
    flakes.renderOrder=2;
    scene.add(flakes);
  }
}
class Dust{
  constructor(scene){
    this.life=[];
    const g=new T.BufferGeometry();
    this.pos=new T.BufferAttribute(new Float32Array(160*3),3);
    this.col=new T.BufferAttribute(new Float32Array(160*3),3);
    g.setAttribute('position',this.pos);g.setAttribute('color',this.col);
    const dots=new T.Points(g,new T.PointsMaterial({size:.15,map:glowMap(),transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending}));
    dots.frustumCulled=false;scene.add(dots);
    this.geo=g;
  }
  emit(x,y,z,n,color=0xe3f6ff,speed=.95){
    for(let i=0;i<n;i++)this.life.push({x,y,z,vx:(Math.random()-.5)*speed*1.8,vy:Math.random()*speed,vz:(Math.random()-.5)*speed*1.8,color:new T.Color(color),age:0,life:.26+Math.random()*.44});
  }
  update(dt){
    this.life=this.life.filter(p=>p.age<p.life).slice(-160);
    let i=0;
    for(const p of this.life){
      const f=(1-p.age/p.life)**2;
      p.age+=dt;
      p.vy-=dt*.93;
      this.pos.setXYZ(i,p.x+=p.vx*dt,p.y+=p.vy*dt,p.z+=p.vz*dt);
      this.col.setXYZ(i++,p.color.r*f,p.color.g*f,p.color.b*f);
    }
    this.geo.setDrawRange(0,i);
    this.pos.needsUpdate=this.col.needsUpdate=true;
  }
}

export class World{
  constructor(canvas){
    const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    const scene=this.scene=new T.Scene();
    scene.background=new T.Color(0xb4cce3);
    scene.fog=new T.Fog(0xc9e1f7,13.5,23);
    this.camera=new T.PerspectiveCamera(33,1,.15,65);
    const sun=this.sun=new T.DirectionalLight(0xffebd3,2.1);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:43});
    sun.shadow.normalBias=.018;sun.shadow.bias=-.00035;
    scene.add(sun,sun.target,new T.HemisphereLight(0xc3dfff,0xd4e3fc,1.87));
    this.land=new Landscape(scene);
    this.snow=new Snowfall(scene);
    this.dust=new Dust(scene);
    this.hero=new Actor('movoi');
    this.hero.scale.setScalar(.078);
    this.hero.material.emissive.setHex(0x233300);
    this.foot=shadow(scene,1.06,.88);
    this.ring=makeRing(.47,.034,0xffed9a);
    this.outline=makeRing(.49,.02,0xbc5404);
    this.beacon=new T.Group();
    const arrow=new T.Mesh(new T.OctahedronGeometry(.107),light(0xffb519));
    arrow.scale.y=1.52;
    this.beacon.add(arrow);
    const shine=halo(0xffb610,.34);shine.scale.setScalar(.55);this.beacon.add(shine);
    this.bubble=new T.Mesh(new T.SphereGeometry(.86,24,16),new T.MeshPhongMaterial({color:0x44dedd,emissive:0x27ecff,transparent:true,opacity:.19,depthWrite:false}));
    scene.add(this.hero,this.beacon,this.ring,this.bubble,this.outline);
    this.pool=new Map();
    this.tokens=[];
    this.resize();
  }
  resize(){
    const w=innerWidth,h=innerHeight;
    this.camera.aspect=w/h;
    this.mobile=w/h<.9;
    this.camera.fov=this.mobile?43:Math.min(41,Math.max(29,33*(1.55/this.camera.aspect)**.44));
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(2400000/(w*h))));
    this.renderer.setSize(w,h,false);
    this.snow.ratio.value=this.renderer.getPixelRatio();
  }
  reset(route){
    this.route=route;
    this.cx=this.cy=0;
    this.current=null;
    this.dust.life.length=0;
    this.dir='up';
    this.hero.rotation.y=pi;
    this.hero.visible=true;
    this.frame(0);
  }
  effect(event,detail){
    const r=this.route,x=r.px,z=-r.py*stride;
    if(event==='jump')this.dir=detail;
    if(event==='land')this.dust.emit(x,.067,z,10,0xf0faff,.8);
    if(event==='gold')this.dust.emit(x,.38,z,22,0xffd142,1.9);
    if(event==='shield')this.dust.emit(x,.51,z,35,0x80ffff,2);
    if(event==='dead')this.dust.emit(x,.18,z,40,detail==='river'?0xbffaff:0xff562a,2.4);
  }
  group(row){
    const pool=this.pool;
    if(!pool.has(row.skin))pool.set(row.skin,[]);
    const list=pool.get(row.skin);
    let group=list.find(v=>!v.inUse);
    if(group){group.inUse=true;group.visible=true;return group}
    group=new T.Group();
    const mob=new Actor(row.type,row.skin);
    mob.scale.setScalar(kinds[row.type].scale);
    group.add(mob);
    group.mob=mob;
    shadow(group,kinds[row.type].length*1.27,.77);
    group.inUse=true;
    list.push(group);this.scene.add(group);
    return group;
  }
  populate(){
    const r=this.route;
    const first=Math.round(this.cy);
    if(first===this.current)return;
    this.current=first;
    this.rows=[];
    for(let i=first-4;i<=first+11;i++)this.rows.push(r.get(i));
    this.land.rebuild(this.rows);
  }
  traffic(dt){
    const r=this.route,t=r.clock;
    for(const list of this.pool.values())for(const g of list)g.inUse=false;
    let count=0;
    const width=this.mobile?4.5:Math.max(10,5.8*this.camera.aspect);
    for(const l of this.rows){
      if(l.y<this.cy-3||l.y>this.cy+10.5)continue;
      const z=-l.y*stride;
      if(l.coin!==null){
        let token=this.tokens[count];
        if(!token){
          token=coin();this.tokens.push(token);this.scene.add(token);
        }
        count++;token.visible=true;
        token.position.set(l.coin,.47+.066*Math.sin(4*t+l.y),z);
        token.rotation.set(-.45,1.03*Math.sin(t*2.46+l.y*.7),0);
      }
      if(!l.speed)continue;
      const {offset,loops,travel}=trafficAt(l,r.trafficTime);
      for(let i=Math.ceil((this.cx-width-offset)/l.period);i<=(this.cx+width-offset)/l.period;i++){
        const x=offset+i*l.period,group=this.group(l);
        group.position.set(x,.017,z);
        group.mob.rotation.y=-l.dir*pi/2;
        group.mob.animate(l.type==='camel'?'walk':'run',travel/kinds[l.type].cycle+l.y*.27+(i-loops)*.14+3);
        if(Math.random()<dt*9)this.dust.emit(x-l.dir*.64,.048,z,2,0xddefff,.65);
      }
    }
    for(const list of this.pool.values())for(const g of list)g.visible=g.inUse;
    while(count<this.tokens.length)this.tokens[count++].visible=false;
  }
  character(){
    const r=this.route,t=r.clock,dead=r.dead,water=r.cause==='river',elapsed=t-r.deathAt;
    const x=r.px,z=-r.py*stride;
    const target=r.started?sign[this.dir]:pi-.16;
    this.hero.rotation.y=target;
    const dy=r.get(Math.round(r.py)).bridges ? .056 : 0;
    this.hero.position.set(x,.016+r.height+dy-(dead&&water?elapsed*2.5:0),z);
    this.hero.visible=!dead||!water||elapsed<.65;
    this.hero.animate(dead?'die':r.jump?'run':'stand01',dead?elapsed*1.95:r.jump?t*1.35:t,dead);
    this.foot.position.set(x,dy+.031,z);
    this.foot.visible=!dead||!water;
    this.ring.position.set(x,dy+.084,z);
    this.outline.position.copy(this.ring.position);
    this.ring.visible=this.beacon.visible=this.outline.visible=!dead;
    this.ring.material.color.setHex(r.charge===5||r.immune?0x8bfffc:0xffed9a);
    this.beacon.position.set(x,1.71+.068*Math.sin(t*4)+r.height,z);
    this.beacon.rotation.y=t*2.7;
    this.bubble.visible=(r.immune>0||r.charge===5)&&!dead;
    this.bubble.position.set(x,.69+r.height,z);
    this.bubble.material.opacity=.17+.05*Math.cos(4*t);
  }
  frame(dt){
    const r=this.route,t=r.clock;
    const follow=1-Math.exp(-dt*9);
    this.cy+=(r.py-this.cy)*follow;
    this.cx+=(r.px*(this.mobile?1:.68)-this.cx)*follow;
    const targetZ=-this.cy*stride-(this.mobile?1.45:1.94);
    const x=this.cx+(this.mobile ? .21 : .56);
    const shake=r.dead ? .11*Math.max(0,1-(t-r.deathAt)*4) : 0;
    this.camera.position.set(x+(this.mobile?-1:-2.66)+shake*Math.sin(57*t),8.9,8.8+targetZ+shake*Math.cos(t*67));
    this.camera.lookAt(x,0,targetZ);
    this.sun.position.set(x+6.5,12,targetZ-5.2);
    this.sun.target.position.set(x,0,targetZ);
    this.populate();
    this.land.clock.value=t;
    this.snow.focus.set(x,targetZ+2);
    this.snow.time.value=t;
    this.traffic(dt);
    this.character();
    this.dust.update(dt);
    this.renderer.render(this.scene,this.camera);
  }
}
