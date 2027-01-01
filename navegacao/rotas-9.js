// Distâncias locais em metros, tempo estimado em segundos, rumos em graus.
(function(root){
'use strict';
const X=.09684,Y=.11085,xy=p=>[(p[1]+51)*1e6*X,(p[0]+29.64)*1e6*Y];
const ll=p=>[p[1]/Y/1e6-29.64,p[0]/X/1e6-51];
const length=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const bearing=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI;
const delta=(a,b)=>((b-a+540)%360)-180;
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/^(rua|r|avenida|av|rodovia|estrada)\.?\s+/,'').replace(/[^a-z0-9]/g,'');
function project(p,a,b){
  const x=b[0]-a[0],y=b[1]-a[1];
  const t=Math.min(1,Math.max(0,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));
  const at=[a[0]+t*x,a[1]+t*y];
  return {at,t,d:length(p,at)}
}
class Heap{
  constructor(){this.h=[]}
  push(v){
    let i=this.h.length;
    while(i){const k=(i-1)>>1;if(this.h[k].score<=v.score)break;this.h[i]=this.h[k];i=k}
    this.h[i]=v
  }
  pop(){
    const top=this.h[0],tail=this.h.pop();
    if(this.h.length){
      let i=0;
      while(i*2+1<this.h.length){
        let c=i*2+1;
        if(c+1<this.h.length&&this.h[c+1].score<this.h[c].score)c++;
        if(this.h[c].score>=tail.score)break;
        this.h[i]=this.h[c];i=c
      }
      this.h[i]=tail
    }
    return top
  }
}
function graph(data){
  if(data.v!==9||!data.nodes.length||!data.ways.length)throw Error('Base de ruas incompatível.');
  const nodes=[],adj=[],rules=new Map(),via=new Map(),grid=new Map(),index=(x,y)=>x*1024+y;
  let serial=0;
  for(let i=0;i<data.nodes.length;i+=2){
    nodes.push([data.nodes[i]*X,data.nodes[i+1]*Y]);adj.push([])
  }
  for(const [from,mid,to,only,viaWay] of data.rules){
    const m=viaWay?via:rules;
    if(!m.has(mid))m.set(mid,[]);
    m.get(mid).push({from,to,only})
  }
  for(const row of data.ways){
    const [id,n,level,flags,speed]=row;
    const road={id,name:data.names[n],normalized:norm(data.names[n]),level,ring:!!(flags&2),dirt:!!(flags&4),link:!!(flags&8),speed};
    function edge(a,b){
      const start=nodes[a],end=nodes[b];
      const e={id:serial++,a,b,road,start,end,angle:bearing(start,end)};
      adj[a].push(e);return e
    }
    for(let i=6;i<row.length;i++){
      const u=row[i-1],v=row[i],a=nodes[u],b=nodes[v];
      if(length(a,b)<.05)continue;
      const seg={a,b,road,dir:[]};
      if(!(flags&16)){
        seg.dir.push(edge(u,v));
        if(!(flags&1))seg.dir.push(edge(v,u))
      }
      for(let x=Math.floor(Math.min(a[0],b[0])/120);x<=Math.floor(Math.max(a[0],b[0])/120);x++){
        for(let y=Math.floor(Math.min(a[1],b[1])/120);y<=Math.floor(Math.max(a[1],b[1])/120);y++){
          const k=index(x,y);
          if(!grid.has(k))grid.set(k,[]);
          grid.get(k).push(seg)
        }
      }
    }
  }
  function snap(p,name='',course=null){
    let best=null,blocked=Infinity;
    const x=Math.floor(p[0]/120),y=Math.floor(p[1]/120),street=norm(name);
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
      for(const s of grid.get(index(i,j))||[]){
        const q=project(p,s.a,s.b);
        if(!s.dir.length){blocked=Math.min(blocked,q.d);continue}
        if(q.d>75)continue;
        const away=Number.isFinite(course)&&s.dir.every(e=>Math.abs(delta(course,e.angle))>115);
        const score=q.d+(street&&street!==s.road.normalized?14:0)+(away?12:0);
        if(!best||score<best.score)best={...q,s,score}
      }
    }
    if(best&&blocked+3<best.d)return null;
    return best
  }
  function forbidden(list,from,to){
    if(!list)return false;
    let only=false,match=false;
    for(const r of list)if(r.from===from){
      if(!r.only&&r.to===to)return true;
      if(r.only){only=true;if(r.to===to)match=true}
    }
    return only&&!match
  }
  function allows(prev,e,fromWay=-1){
    if(prev.a===e.b||Math.abs(delta(prev.angle,e.angle))>164)return false;
    if(forbidden(rules.get(prev.b),prev.road.id,e.road.id))return false;
    return prev.road.id===e.road.id||!forbidden(via.get(prev.road.id),fromWay,e.road.id)
  }
  // A* por aresta de entrada. Manter a via de origem nas restrições com via intermediária.
  function route(source,target,street='',course=null){
    const start=xy(source),finish=xy(target);
    const a=snap(start,'',course),b=snap(finish,street);
    if(!a||a.d>55)throw Error('Aproxime-se de uma rua mapeada com acesso permitido e tente de novo.');
    if(!b)throw Error('Não há acesso mapeado perto do destino. Confira o ponto da ordem.');
    const best=new Map(),queue=new Heap(),targetEdges=new Set(b.s.dir);
    let winner=null,limit=Infinity;
    function traverse(prev,e,start,end,delay,done){
      const d=length(start,end),r=e.road,seconds=d*3.6/r.speed+delay;
      const cost=(prev?.cost||0)+(r.dirt?2.4:1)*(r.level===1?1.8:r.level===2?1.13:1)*seconds;
      if(cost>=limit)return;
      const fromWay=via.has(r.id)?(prev?.e.road.id===r.id?prev.fromWay:(prev?.e.road.id??-1)):-1;
      const key=fromWay<0?e.id:e.id+':'+fromWay;
      if(!done&&best.has(key)&&best.get(key)<=cost)return;
      const node={prev,e,start,end,d,seconds,cost,fromWay,key,score:cost+length(end,b.at)*3.6/50};
      if(done){limit=cost;winner=node;return}
      best.set(key,cost);queue.push(node)
    }
    for(const e of a.s.dir){
      if(Number.isFinite(course)&&Math.abs(delta(course,e.angle))>112)continue;
      if(targetEdges.has(e)&&length(e.start,a.at)<=length(e.start,b.at)+.01)traverse(null,e,a.at,b.at,0,true);
      traverse(null,e,a.at,e.end,0,false)
    }
    while(queue.h.length){
      const cur=queue.pop();
      if(cur.score>=limit)break;
      if(cur.cost>best.get(cur.key))continue;
      for(const e of adj[cur.e.b]){
        if(!allows(cur.e,e,cur.fromWay))continue;
        const turn=delta(cur.e.angle,e.angle);
        const delay=cur.e.road.ring&&e.road.ring?0:Math.abs(turn)<32?0:turn<-48?8:4;
        if(targetEdges.has(e))traverse(cur,e,e.start,b.at,delay,true);
        traverse(cur,e,e.start,e.end,delay,false)
      }
    }
    if(!winner)throw Error('Confira o ponto e o sentido de saída. Não encontrei um trajeto pelas vias disponíveis.');
    const parts=[];
    for(let k=winner;k;k=k.prev)if(k.d>.01)parts.push({start:k.start,end:k.end,metres:k.d,seconds:k.seconds,e:k.e});
    parts.reverse();
    if(!parts.length&&length(start,finish)>35)throw Error('Confira o ponto marcado e a rua de acesso.');
    let metres=0,seconds=0;
    for(const p of parts){
      p.at=metres;p.elapsed=seconds;metres+=p.metres;seconds+=p.seconds;
      p.ll=ll(p.start)
    }
    return {parts,metres,seconds,origin:ll(a.at),arrival:ll(b.at),target,approach:Math.round(b.d),
      access:b.s.road.name,rough:parts.some(p=>p.e.road.dirt),steps:instructions(parts)}
  }
  function instructions(parts){
    const out=[];
    for(let i=1;i<parts.length;i++){
      const p=parts[i-1],q=parts[i],a=p.e.road,b=q.e.road;
      if(a.ring)continue;
      if(b.ring){
        let j=i;
        while(j<parts.length&&parts[j].e.road.ring)j++;
        const name=parts[j]?.e.road.name||'';
        out.push({at:q.at,i,type:'round',say:'Na rotatória',name:name?'Saia em '+name:'Siga o traçado',exit:parts[j]?.at||q.at});continue
      }
      const diff=delta(p.e.angle,q.e.angle),degrees=Math.abs(diff);
      const fork=adj[p.e.b].some(e=>e.b!==p.e.a&&e.id!==q.e.id&&allows(p.e,e));
      const rename=a.name&&b.name&&a.name!==b.name;
      if(!fork&&!rename&&!b.link||degrees<22||!fork&&degrees<50)continue;
      const right=diff>0,say=degrees<45?'Mantenha-se à ':'Vire à ';
      out.push({at:q.at,i,type:right?'right':'left',say:say+(right?'direita':'esquerda'),name:b.name||(b.link?'Acesso':'Via sem nome')})
    }
    return out
  }
  return {route,nodes,adj,allows,snap}
}
function progress(path,position,previous=0,elapsed=1){
  const point=xy(position),max=Math.max(85,elapsed*32+32);
  let closest=null;
  for(let i=0;i<path.parts.length;i++){
    const part=path.parts[i];
    if(part.at+part.metres<previous-32||part.at>previous+max)continue;
    const q=project(point,part.start,part.end),along=part.at+q.t*part.metres;
    if(along>previous+max||along<previous-40)continue;
    const score=q.d+Math.abs(along-previous)*.025;
    if(!closest||score<closest.score)closest={i,along,score,offset:q.d,projected:ll(q.at),elapsed:part.elapsed+q.t*part.seconds}
  }
  if(!path.parts.length)return {i:0,along:0,offset:length(point,xy(path.arrival)),projected:path.arrival,elapsed:0};
  return closest
}
root.TERoutes={graph,progress,xy,ll,bearing,length,delta}
})(typeof window==='undefined'?module.exports:window);
