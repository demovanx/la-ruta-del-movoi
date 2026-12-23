export const stride=1.28;
export const kinds={
  horse:{length:1.46,speed:2.08,scale:.058,cycle:2.18},
  tiger:{length:1.36,speed:2.63,scale:.046,cycle:2.05},
  camel:{length:1.94,speed:1.23,scale:.055,cycle:1.22}
};
export const limit=5;
const jumpTime=.204;
const maxRetreat=4;
export const directions={up:[0,1],left:[-1,0],down:[0,-1],right:[1,0]};
export function random(seed){
  return ()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  };
}
const choose=(rng,list)=>list[Math.floor(rng()*list.length)];
// Each ten-row stretch has a separate coin draw, independent of traffic and bridges.
function coinAt(row,seed){
  if(row.y<=10)return row.y===3?0:null;
  const block=Math.floor((row.y-1)/10);
  const rng=random(Math.imul(seed^Math.imul(block,0x85ebca6b),0x9e3779b1));
  if(row.y!==block*10+2+Math.floor(rng()*7))return null;
  return row.bridges?choose(rng,row.bridges):Math.floor(rng()*7)-3;
}
// The pace keeps increasing beyond 100 steps, approaching 2.7 times the base pace.
export const trafficPace=best=>1+1.7*best/(best+60);
const openings=['grass','horse','horse','grass','camel','grass','river','grass','tiger','horse','grass'];
export function lane(y,seed){
  const rand=random((Math.imul(y+73,0x9e3779b1)^seed)>>>0);
  const chunk=Math.floor((y-11)/12);
  const terraces=random((Math.imul(chunk,0x6c8e9cf5)^seed)>>>0);
  const pattern=choose(terraces,['XX.X.~~.XXX.','X.XX.~.XX.X.','XX.~.XX.XXX.','X.XXX.~~.XX.']);
  const cell=pattern[(y-11)%12];
  const type=y<0?'grass':y<11?openings[y]:cell==='.'?'grass':cell==='~'?'river':choose(rand,['horse','horse','camel','tiger']);
  const l={y,type,seed:Math.floor(rand()*4294967296),coin:null};
  if(type==='river'){
    const n=cell==='~'&&pattern[(y-11)%12-1]==='~'?y-1:y;
    const bridges=random(Math.imul(n,78519467)^seed);
    l.bridges=[choose(bridges,[-4,-3]),choose(bridges,[0,1]),choose(bridges,[3,4])];
    if(y===6) l.bridges=[-3,1,4];
  }else if(kinds[type]){
    const depth=Math.max(0,y-6);
    const k=kinds[type];
    l.dir=y===1?1:y===2?-1:rand()<.5?1:-1;
    l.speed=k.speed*(.9+rand()*.22);
    l.surge=.12*depth/(depth+26);
    // Keep at least half a second clear even at peak speed after backtracking.
    const peak=l.speed*trafficPace(y+maxRetreat)*(1+l.surge);
    const gap=3.6+rand()*1.6-.92*Math.min(1,depth/75);
    l.period=k.length+Math.max(gap,.2+.51*peak);
    l.offset=rand()*l.period;
    l.skin=type==='horse'?choose(rand,['horse','horse2','horse3']):type==='tiger' && rand()<.32?'white':type;
    if(y===1){l.offset=1.7;l.skin='horse'}
    if(y===2){l.offset=.2;l.skin='horse3'}
    l.frequency=.7+rand()*.45;
    l.shift=rand()*Math.PI*2;
  }
  l.coin=coinAt(l,seed);
  return l;
}
// Integrate the lane's smooth speed variations so drawing, gait and hit tests stay in sync.
export function trafficAt(row,time){
  const wave=row.surge
    ? row.surge*(Math.sin(row.frequency*time+row.shift)-Math.sin(row.shift))/row.frequency
    : 0;
  const travel=row.speed*(time+wave);
  const x=row.offset+row.dir*travel;
  const loops=Math.floor(x/row.period);
  return {offset:x-loops*row.period,loops,travel};
}
export const phase=(row,time)=>trafficAt(row,time).offset;
export class Route {
  constructor(seed,notify=()=>{}){
    this.seed=seed;
    this.notify=notify;
    this.rows=new Map();
    this.clock=this.trafficTime=0;
    this.x=this.y=this.best=this.gold=this.charge=0;
    this.bridgesCrossed=0;
    this.px=this.py=this.height=this.immune=this.lastLand=0;
    this.jump=null;
    this.queue=[];
    this.dead=false;
    this.started=false;
  }
  get(y){
    if(!this.rows.has(y))this.rows.set(y,lane(y,this.seed));
    return this.rows.get(y);
  }
  press(dir){
    if(!dir||this.dead)return;
    if(!this.jump)this.begin(dir);
    else if(this.queue.length<2)this.queue.push(dir);
  }
  begin(dir){
    const [dx,dy]=directions[dir],nx=this.x+dx,ny=this.y+dy;
    if(Math.abs(nx)>limit||ny<Math.max(0,this.best-maxRetreat))return;
    this.started=true;
    this.jump={nx,ny,dir,time:0};
    this.notify('jump',dir);
  }
  fail(kind){
    this.dead=true;
    this.deathAt=this.clock;
    this.cause=kind;
    this.notify('dead',kind);
  }
  land(){
    this.x=this.px=this.jump.nx;
    this.y=this.py=this.jump.ny;
    this.lastLand=this.clock;
    this.jump=null;
    this.height=0;
    const l=this.get(this.y);
    if(l.bridges&&!l.bridges.includes(this.x)){
      this.fail('river');
      return;
    }
    if(this.y>this.best){
      this.best=this.y;
      if(!l.bridges&&this.get(this.y-1).bridges)this.bridgesCrossed++;
      this.notify('score',this.best);
      for(const n of this.rows.keys())if(n<this.best-11)this.rows.delete(n);
    }
    if(this.x===l.coin){
      l.coin=null;
      this.gold++;
      if(this.charge<5&&++this.charge===5)this.notify('protected');
      this.notify('gold',this.gold);
    }
    this.notify('land',l.type);
    if(this.queue.length)this.begin(this.queue.shift());
  }
  tick(dt){
    this.clock+=dt;
    // Only future motion speeds up. Scaling elapsed time would teleport the animals.
    this.trafficTime+=dt*trafficPace(this.best);
    if(this.dead)return;
    this.immune=Math.max(0,this.immune-dt);
    if(this.jump){
      const j=this.jump;
      j.time+=dt;
      const f=Math.min(1,j.time/jumpTime);
      this.px=this.x+(j.nx-this.x)*f;
      this.py=this.y+(j.ny-this.y)*f;
      this.height=.34*4*f*(1-f);
      if(f>=1)this.land();
    }
    const l=this.get(Math.round(this.py));
    if(this.dead || this.immune || !l.speed || Math.abs(this.py-l.y)>.36)return;
    const d=this.px-phase(l,this.trafficTime);
    const distance=Math.abs(d-Math.round(d/l.period)*l.period);
    if(distance<kinds[l.type].length*.48+.1){
      if(this.charge===5){
        this.charge=0;
        this.immune=1.85;
        this.notify('shield');
      }else this.fail(l.type);
    }
  }
}
