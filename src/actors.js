import * as T from 'three';
import {dressMovoi} from './santa-hat.js';
const [assets,pictures]=window.Archive;
const read=(txt,Type=Float32Array)=>new Type(Uint8Array.from(atob(txt),c=>c.charCodeAt(0)).buffer);
const maps={},models={};
export const imageReady=Promise.all(Object.entries(pictures).map(([key,url])=>new Promise(resolve=>{
  const tex=maps[key]=new T.TextureLoader().load(url,resolve,undefined,resolve);
  tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.flipY=false;
  tex.anisotropy=4;
})));
export function map(key){return maps[key]}
function geometry(part) {
  const geom=new T.BufferGeometry(), data=new T.InterleavedBuffer(read(part.v),8);
  for(const [name,dim,offset] of [['position',3,0],['normal',3,3],['uv',2,6]]){
    geom.setAttribute(name,new T.InterleavedBufferAttribute(data,dim,offset));
  }
  geom.setIndex(new T.BufferAttribute(read(part.i,Uint16Array),1));
  if(part.w){
    const weights=read(part.w),joints=[],influence=[];
    for(let i=0;i<weights.length;i+=3){
      joints.push(weights[i],weights[i+1],0,0);
      influence.push(weights[i+2],1-weights[i+2],0,0);
    }
    geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    geom.setAttribute('skinWeight',new T.Float32BufferAttribute(influence,4));
  }
  return geom;
}
for(const [key,m] of Object.entries(assets)){
  const clips={};
  for(const [name,[duration,times,values]] of Object.entries(m.clips)){
    clips[name]={duration,times,values:read(values)};
  }
  models[key]={clips,parts:m.parts.map(geometry),bones:m.bones,textures:m.parts.map(p=>p.map)};
}
export function prop(key){return models[key]}
const other=new T.Quaternion();
export class Actor extends T.Group {
  constructor(key,tex=key){
    super();
    this.kind=key;
    const {clips,bones,parts}=models[key];
    this.clips=clips;
    this.joints=bones.map(([parent,rest])=>{
      const b=new T.Bone();
      b.position.fromArray(rest,4);
      b.quaternion.fromArray(rest);
      return b;
    });
    bones.forEach(([p],i)=>(p===-1?this:this.joints[p]).add(this.joints[i]));
    this.updateMatrixWorld(true);
    this.rig=new T.Skeleton(this.joints);
    const mat=new T.MeshLambertMaterial({map:maps[tex],side:T.DoubleSide,alphaTest:0.38});
    for(const g of parts){
      const mesh=new T.SkinnedMesh(g,mat);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.frustumCulled=false;
      mesh.bind(this.rig,new T.Matrix4());
      this.add(mesh);
    }
    this.material=mat;
    if(key==='movoi')dressMovoi(this);
    this.animate(Object.keys(clips)[0],0);
  }
  animate(clip,t,once=false){
    const {duration,times,values}=this.clips[clip];
    const ms=once?Math.min(duration,t*1000):t*1000%duration;
    let j=1;
    while(j<times.length-1 && times[j]<ms)j++;
    const f=Math.min(1,(ms-times[j-1])/(times[j]-times[j-1]||1));
    for(let i=0;i<this.joints.length;i++){
      const bone=this.joints[i],a=(i*times.length+j-1)*7,b=a+7;
      bone.quaternion.fromArray(values,a).slerp(other.fromArray(values,b),f);
      bone.position.set(values[a+4]*(1-f)+values[b+4]*f,values[a+5]*(1-f)+values[b+5]*f,values[a+6]*(1-f)+values[b+6]*f);
    }
  }
}
