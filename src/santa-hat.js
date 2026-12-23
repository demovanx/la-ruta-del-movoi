import * as T from 'three';

// Sweep the fabric around a curved centreline, tapering down to the pompom.
function felt(){
  const axis=new T.CatmullRomCurve3([
    [0,-.25,0],[0,.83,0],[-.5,1.98,0],[-1.62,2.68,.06],
    [-3.05,2.45,.14],[-4.06,1.41,.05],[-4.67,.18,-.2]
  ].map(p=>new T.Vector3(...p)));
  const radii=[3.15,2.98,2.08,1.31,.91,.55,.12];
  const vertices=[],triangles=[],around=36,along=30;
  for(let i=0;i<=along;i++){
    const u=i/along,point=axis.getPoint(u),t=axis.getTangent(u);
    const k=Math.min(5,Math.floor(u*6));
    const width=T.MathUtils.lerp(radii[k],radii[k+1],u*6-k);
    for(let j=0;j<around;j++){
      const a=j*2*Math.PI/around;
      const r=width*(1+.038*Math.sin(6*a+4*u)+.022*Math.sin(9*a-5*u));
      const side=r*Math.cos(a);
      vertices.push(point.x-t.y*side,point.y+t.x*side,point.z+.92*r*Math.sin(a));
      if(i===along)continue;
      const a0=i*around+j,a1=i*around+(j+1)%around;
      triangles.push(a0,a1,a0+around,a1,a1+around,a0+around);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
}

// Fold the two tall flower stalks under the hat, leaving the mushroom and twig intact.
function tuckFlowers(mesh){
  mesh.geometry=mesh.geometry.clone();
  const {position,uv}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),y=position.getY(i);
    if(u>.655&&u<.76&&v>.57&&v<.87&&y>11.6)position.setY(i,11.6+(y-11.6)*.15);
  }
}

export function dressMovoi(actor){
  tuckFlowers(actor.children.find(child=>child.isSkinnedMesh));
  const hat=new T.Group();
  const wool=new T.MeshLambertMaterial({color:0xfffaf3,emissive:0x484044});
  const red=new T.MeshPhongMaterial({color:0xbf0822,emissive:0x49020a,specular:0x3d1014,shininess:8});
  const cap=new T.Mesh(felt(),red);
  const band=new T.Mesh(new T.TorusGeometry(3.05,.63,12,56),wool);
  band.rotation.x=Math.PI/2;
  band.scale.set(1,.93,1.16);
  const pom=new T.Mesh(new T.SphereGeometry(.89,20,14),wool);
  pom.position.set(-4.74,-.09,-.2);
  hat.add(cap,band,pom);
  for(const mesh of hat.children)mesh.castShadow=mesh.receiveShadow=true;
  // Attach to Bip01 Head in the bind pose, before the idle or jump clip plays.
  hat.position.set(-1.22,11.73,-1.22);
  hat.rotation.z=.2;
  actor.joints[6].attach(hat);
}
