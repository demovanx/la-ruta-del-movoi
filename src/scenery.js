import * as T from 'three';
import {prop,map} from './actors.js';
import {random,stride} from './route.js';

const plane=new T.PlaneGeometry(1,1);
plane.rotateX(-Math.PI/2);
const cube=new T.BoxGeometry(1,1,1);
const tr=new T.Object3D();
const pi=Math.PI;
const sizes={pine:925,fir:1065,spruce:593,xmas:221,snowman:35,rock:254,lamp:26,lantern:20,lion:71,tower:455};
const frost=new T.Color(1.27,1.28,1.32);
const lightMat=(color,props={})=>new T.MeshLambertMaterial({color,...props});
const flat=(color,props={})=>new T.MeshBasicMaterial({color,...props});
export function glowMap(){
  const c=document.createElement('canvas');
  c.width=c.height=96;
  const g=c.getContext('2d'),a=g.createRadialGradient(48,48,0,48,48,48);
  a.addColorStop(0,'#fff');a.addColorStop(.3,'rgba(255,255,255,.64)');
  a.addColorStop(.7,'rgba(255,255,255,.17)');a.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=a;g.fillRect(0,0,96,96);
  return new T.CanvasTexture(c);
}
const radial=glowMap();
export const halo=(color,opacity=1)=>new T.Sprite(new T.SpriteMaterial({map:radial,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}));
const dark=flat(0x18325a,{map:radial,transparent:true,opacity:.73,depthWrite:false});
export function shadow(parent,w,h){
  const m=new T.Mesh(plane,dark);
  m.scale.set(w,1,h);m.position.y=.025;
  parent.add(m);return m;
}
function fieldMat(type) {
  const mat=lightMat(0xffffff,{map:map(type)});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 floorPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      floorPos = (instanceMatrix*vec4(position,1.)).xyz;`);
    shader.fragmentShader='varying vec3 floorPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv = floorPos.xz;
      float grain=texture2D(map,uv*.28).g;
      float ripple=sin(uv.x*2.+uv.y*4.)*.025+cos(uv.x*4.-uv.y*2.)*.021;
      float across=fract(uv.y/${stride}+.5)-.5;
      float edge=abs(across)*2.;
      vec3 snow=vec3(.85,.91,1.)*(.86+grain*.26+ripple);
      vec3 base=snow;
      ${type==='trail'?`
        // Two shallow ruts and alternating hoof prints in the packed snow.
        float worn=edge+.15*(grain-.5)+ripple;
        vec3 ice=vec3(.39,.55,.74)*(.78+grain*.54+ripple);
        float track=abs(edge-.56+ripple*.67);
        ice*=1.-.34*(1.-smoothstep(.02,.10,track));
        ice+=.13*(1.-smoothstep(.01,.046,abs(track-.10)));
        vec2 hoof=vec2(fract(uv.x*2.)-.5,across*2.9-.21*sign(sin(uv.x*3.14159))+ripple);
        ice*=1.-.27*(1.-smoothstep(.06,.14,length(hoof)));
        base=mix(ice,snow,smoothstep(.76,1.,worn));`:
        `base*=1.-.10*smoothstep(.75,1.,edge);`}
      diffuseColor.rgb *=base;`);
  };
  mat.customProgramCacheKey=()=>type;
  return mat;
}
function waterMat(clock){
  return new T.ShaderMaterial({
    uniforms:{time:clock},
    vertexShader:`varying vec3 pos;
      void main(){
        pos=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`varying vec3 pos;
    uniform float time;
    void main(){
      vec2 p=pos.xz;
      float wave=sin(p.x*4.+p.y*19.+time*2.4)+sin(p.y*33.-p.x*1.6-time*1.7)+sin(p.x*6.+p.y*41.+time*1.7);
      float light=smoothstep(1.96,2.91,wave);
      float edge=abs(fract(p.y/1.28+.5)-.5)*2.;
      float foam=smoothstep(.9,1.,edge+wave*.055);
      vec3 col=mix(vec3(.01,.072,.19),vec3(.035,.31,.45),.5+.35*sin(p.x*1.7+p.y*6.+wave*.14+time)+.10*wave);
      col+=vec3(.55,.72,.90)*(light+.75*foam);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  });
}
class Batch {
  constructor(root,geometry,mat,num,cast,receive){
    this.mesh=new T.InstancedMesh(geometry,mat,num);
    this.mesh.count=0;
    this.mesh.frustumCulled=false;
    this.mesh.castShadow=cast;
    this.mesh.receiveShadow=receive;
    root.add(this.mesh);
  }
  put(x,y,z,w,h,d,angle=0,tint){
    if(this.mesh.count>=this.mesh.instanceMatrix.count)return;
    tr.position.set(x,y,z);tr.scale.set(w,h,d);tr.rotation.set(0,angle,0);tr.updateMatrix();
    if(tint)this.mesh.setColorAt(this.mesh.count,tint);
    this.mesh.setMatrixAt(this.mesh.count++,tr.matrix);
  }
  flush(){
    this.mesh.visible=this.mesh.count!==0;
    this.mesh.instanceMatrix.needsUpdate=true;
    if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
  }
}
export class Landscape{
  constructor(scene){
    this.scene=scene;
    this.batches=[];
    this.clock={value:0};
    this.trees={};
    const add=(g,m,n=44,c=false,r=true)=>{
      const b=new Batch(scene,g,m,n,c,r);
      this.batches.push(b);
      return b;
    };
    for(const key of Object.keys(sizes)){
      const model=prop(key);
      this.trees[key]=model.parts.map((g,i)=>{
        const name=model.textures[i];
        const m=lightMat(frost,{map:map(name),alphaTest:.38,side:T.DoubleSide});
        if(key==='rock'||key==='lion'||key==='tower'){
          m.onBeforeCompile=s=>{
            s.vertexShader='varying float snowCap;\n'+s.vertexShader.replace('#include <begin_vertex>',`
              #include <begin_vertex>
              snowCap=smoothstep(.16,.73,normal.y);`);
            s.fragmentShader='varying float snowCap;\n'+s.fragmentShader.replace('#include <map_fragment>',`
              #include <map_fragment>
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.95,1.),snowCap);`);
          };
        }
        return add(g,m,key==='rock'?160:90,true,true);
      });
    }
    this.drift=add(plane,fieldMat('snow'));
    this.way=add(plane,fieldMat('trail'));
    this.water=add(plane,waterMat(this.clock),24,false,false);
    this.plank=add(cube,lightMat(0xffffff),240,true);
    this.frame=add(cube,lightMat(0x64321c),140,true);
    this.gold=add(cube,lightMat(0xf9ad36),180,true);
    this.red=add(cube,lightMat(0xac2211),160,true);
    this.banks=add(new T.SphereGeometry(1,9,6),lightMat(0xeff8ff),900,false);
    this.shadows=add(plane,dark,500,false,false);
    this.colors=[0xd39758,0xc18044,0xbb783e,0xd39a5c].map(s=>new T.Color(s));
    this.flagMat=lightMat(0xc72312,{side:T.DoubleSide});
    this.flagMat.onBeforeCompile=s=>{
      s.uniforms.wind=this.clock;
      s.vertexShader='uniform float wind;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.z+=uv.x*(.13*sin(uv.x*6.-wind*4.+instanceMatrix[3].x)+.1*sin(uv.y*2.+wind*2.));
      `);
    };
    const banner=new T.PlaneGeometry(.72,.48,10,3);banner.translate(.36,0,0);
    this.banner=add(banner,this.flagMat,50,true);
  }
  place(key,x,z,height,rot=0,y=0){
    const s=height/sizes[key];
    for(const batch of this.trees[key])batch.put(x,y,z,s,s,s,rot);
    this.shadows.put(x,.017,z,height*.8,1,height*.65);
  }
  standard(x,z,h){
    this.red.put(x,h*.5,z,.055,h,.055);
    this.gold.put(x,h,z,.095,.13,.095);
    this.frame.put(x,.105,z,.19,.21,.19);
    this.gold.put(x,.21,z,.2,.04,.2);
    this.banner.put(x,h-.34,z,1,1,1,x<0?pi:0);
  }
  bridge(x,z,r){
    for(const a of [-1,1]){
      const xx=x+a*.415;
      this.frame.put(xx,-.054,z,.095,.16,1.3);
      for(const b of [-1,1]){
        this.red.put(xx,.09,z+b*.44,.095,.34,.095);
        this.gold.put(xx,.265,z+b*.44,.11,.06,.11);
        this.banks.put(xx,.298,z+b*.44,.076,.036,.079);
      }
      this.banks.put(xx,.043,z,.082,.045,.53);
    }
    for(let i=-3;i<=3;i++)this.plank.put(x,.001,z+i*.181,.99+r()*.047,.096,.171,0,this.colors[Math.floor(r()*4)]);
  }
  rebuild(rows){
    for(const b of this.batches)b.mesh.count=0;
    for(const row of rows){
      const {y,type,seed}=row,z=-y*stride,r=random(seed);
      const strip=type==='river'?this.water:type==='grass'?this.drift:this.way;
      strip.put(0,type==='river'?-.071:0,z,64,1,stride+.001);
      if(type==='river'){
        for(const x of row.bridges)this.bridge(x,z,r);
      }else if(type==='grass'){
        for(const side of [-1,1]){
          const x=side*5.8;
          if(y>0&&y%3===0){
            this.place('snowman',x,z,1.19,pi+side*.36);
          }else if(y===0||y===5||y>0&&r()<.42){
            this.standard(x,z,1.94);
            this.place('lamp',x+side*.56,z,1.37);
          }else this.place('lantern',x,z,1.32);
          for(let j=0;j<4;j++){
            const h=r()*2.3+2.05;
            const tree=['pine','fir','spruce'][Math.floor(r()*3)];
            this.place(tree,side*(7.1+j*1.45),z+r()-.5,h,r()*6);
          }
          for(let j=0;j<4;j++)this.place('rock',side*(6.25+r()*4),z+r()-.5,.34+r()*.5,r()*6,-.08);
          if(y===3||y>3&&r()<.28)this.place('tower',side*8,z,4.4,pi);
          if(y===0){
            this.place('lion',side*4,z+1.12,1.5,pi+side*.24);
            this.place('xmas',side*2.68,z+1.89,2.42,pi+side*.48);
          }
          if(y===-2)this.place('fir',side*5.35,z,3.6,side*.9);
        }
      }
      if(type!=='river'){
        for(let j=0;j<32;j++){
          const x=r()*19-9.5;
          if(y<=0&&Math.abs(x)<1.5)continue;
          const size=.036+r()**2*(type==='grass' ? .18 : .084);
          const dz=(r()<.5?-1:1)*(.62-r()**3*.13);
          this.banks.put(x,-.015,z+dz,size*1.95,size*.45,size,r()*.38);
        }
      }
    }
    for(const b of this.batches)b.flush();
  }
}
