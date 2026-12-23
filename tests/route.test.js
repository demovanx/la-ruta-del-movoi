import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Route,phase,lane,kinds,trafficAt,trafficPace,limit} from '../src/route.js';

function advance(r,time){
  for(let i=0;i<Math.round(time*120);i++)r.tick(1/120);
}
function step(r,d){
  r.press(d);
  advance(r,.22);
}
function quiet(r,y){
  const l=r.get(y);
  l.type='grass';
  delete l.speed;
  l.coin=null;
}
test('el Movoi espera en el inicio, sin peligro',()=>{
  const r=new Route(99);
  advance(r,20);
  assert.equal(r.dead,false);
  assert.equal(r.best,0);
  step(r,'down');
  assert.equal(r.y,0);
  for(let i=0;i<8;i++)step(r,'right');
  assert.equal(r.x,5);
});
test('el progreso solo cuenta filas nuevas y no duplica el oro',()=>{
  const r=new Route(0);
  quiet(r,1);quiet(r,2);
  r.press('up');r.press('up');r.press('up');
  advance(r,.66);
  assert.equal(r.y,3);
  assert.equal(r.gold,1);
  step(r,'down');step(r,'up');
  assert.equal(r.gold,1);
  assert.equal(r.best,3);
});
test('la posición de los animales al cruzar el borde coincide con sus colisiones',()=>{
  for(const dir of [-1,1]){
    for(const type of Object.keys(kinds)){
      const r=new Route(10),l=r.get(1);
      Object.assign(l,{type,dir,offset:4.9,speed:2,period:5});
      r.x=r.px=0;r.y=r.py=1;
      r.trafficTime=10;
      assert.ok(phase(l,r.trafficTime)>4.8);
      r.tick(.01);
      assert.equal(r.cause,type);
    }
  }
});
test('cinco monedas protegen contra un choque, con inmunidad temporal',()=>{
  const events=[];
  const r=new Route(14,e=>events.push(e));
  for(let y=1;y<=5;y++){
    quiet(r,y);r.get(y).coin=0;step(r,'up');
  }
  assert.equal(r.charge,5);
  assert.ok(events.includes('protected'));
  Object.assign(r.get(5),{type:'horse',speed:.001,dir:1,period:6,offset:0});
  advance(r,.05);
  assert.equal(r.charge,0);
  assert.equal(r.dead,false);
  assert.ok(events.includes('shield'));
  advance(r,2);
  assert.equal(r.dead,true);
});
test('los puentes salvan al Movoi y caer al agua termina la partida',()=>{
  for(const x of [0,1]){
    const r=new Route(12);
    r.y=r.py=r.best=5;r.x=r.px=x;r.charge=5;
    step(r,'up');
    assert.equal(r.dead,x===0);
    assert.equal(r.best,x===0?5:6);
    if(x===0)assert.equal(r.cause,'river');
  }
});
test('las pasarelas se alinean y las rutas largas tienen descansos',()=>{
  for(let seed=0;seed<30;seed++){
    let last,consecutive=0;
    for(let i=0;i<1200;i++){
      const row=lane(i,seed);
      consecutive=row.type==='grass'?0:consecutive+1;
      assert.ok(consecutive<=3);
      if(row.type==='river'){
        assert.equal(row.bridges.length,3);
        assert.ok(row.bridges.every(x=>Math.abs(x)<=5));
        if(last?.bridges)assert.deepEqual(row.bridges,last.bridges);
      }
      if(row.speed){
        const peak=row.speed*trafficPace(i+4)*(1+row.surge);
        assert.ok((row.period-kinds[row.type].length-.2)/peak>.5);
      }
      last=row;
    }
  }
});

test('hay una sola moneda por tramo de diez pasos y siempre es alcanzable',()=>{
  const positions=new Set();
  for(let seed=0;seed<100;seed++){
    const r=new Route(seed);
    assert.equal(r.get(0).coin,null);
    let count=0;
    for(let y=1;y<=500;y++){
      const row=r.get(y);
      if(row.coin!==null){
        assert.ok(Number.isInteger(row.coin)&&Math.abs(row.coin)<=limit);
        if(row.bridges)assert.ok(row.bridges.includes(row.coin));
        assert.equal(row.coin,lane(y,seed).coin);
        if(y>10&&y<=20)positions.add(y);
        count++;
      }
      if(y%10===0)assert.equal(count,y/10);
    }
  }
  assert.ok(positions.size>1);
});

test('el tráfico acelera según el máximo de la partida, también después de 100 pasos',()=>{
  const r=new Route(9);
  assert.equal(trafficPace(0),1);
  for(let y=1;y<=1000;y++){
    assert.ok(trafficPace(y)>trafficPace(y-1));
    assert.ok(trafficPace(y)<2.7);
  }
  for(let y=1;y<=200;y++){
    quiet(r,y);delete r.get(y).bridges;
    step(r,'up');
    const start=r.trafficTime;
    advance(r,.1);
    assert.ok(Math.abs(r.trafficTime-start-.1*trafficPace(y))<1e-9);
  }
  step(r,'down');
  const start=r.trafficTime;
  step(r,'right');
  assert.ok(Math.abs(r.trafficTime-start-26/120*trafficPace(200))<1e-9);
  const fresh=new Route(9);
  advance(fresh,1);
  assert.ok(Math.abs(fresh.trafficTime-1)<1e-9);
});

test('las variaciones por camino son continuas al cambiar de paso y al cruzar el borde',()=>{
  const r=new Route(22);
  const row=Array.from({length:12},(_,i)=>r.get(130+i)).find(l=>l.speed);
  const rates=[];
  for(let i=0;i<1600;i++){
    const before=trafficAt(row,r.trafficTime);
    r.best=Math.floor(i/8);
    r.tick(1/120);
    const after=trafficAt(row,r.trafficTime);
    const delta=after.travel-before.travel;
    const relative=delta*120/(row.speed*trafficPace(r.best));
    assert.ok(relative>=1-row.surge&&relative<=1+row.surge);
    const dx=after.offset-before.offset+(after.loops-before.loops)*row.period;
    assert.ok(Math.abs(dx-delta*row.dir)<1e-9);
    rates.push(relative);
  }
  assert.ok(Math.max(...rates)-Math.min(...rates)>.15);
});
test('las filas antiguas salen de la memoria en una partida larga',()=>{
  const r=new Route(42);
  for(let y=1;y<=600;y++){
    const l=r.get(y);
    quiet(r,y);delete l.bridges;
    step(r,'up');
  }
  assert.equal(r.best,600);assert.ok(r.rows.size<=12);
  for(let i=0;i<6;i++)step(r,'down');
  assert.equal(r.y,596);
});
